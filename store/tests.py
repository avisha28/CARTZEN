from decimal import Decimal
from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from .models import (Category, Product, ShoppingCart, Order, OrderDetail,
                     CustomerAddress, ProductReview, Payment, Delivery, WishlistItem)

class ShopFlowTests(TestCase):
    def setUp(self):
        self.category=Category.objects.create(name='Electronics',code='electronics')
        self.product=Product.objects.create(category=self.category,name='Demo Phone',brand='Example',description='A test item',price=Decimal('1000.00'),discount_percent=10,stock=5,rating=Decimal('4.5'))
        self.user=User.objects.create_user(username='shopper',password='StrongTestPass123!',first_name='Asha')
        self.address=CustomerAddress.objects.create(customer=self.user,full_name='Asha Rao',phone='9876543210',house='12 Lake Road',street='Indiranagar',city='Bengaluru',state='Karnataka',pincode='560038',address_type='Home',is_default=True)

    def put_in_cart(self,quantity=1):
        cart=ShoppingCart.objects.get_or_create(customer=self.user)[0]
        cart.items.get_or_create(product=self.product,defaults={'quantity':quantity,'unit_price':self.product.selling_price})
        return cart

    def create_order(self,status='Delivered',method='COD'):
        order=Order.objects.create(customer=self.user,address=self.address,total_amount=Decimal('900.00'),status=status,payment_status='Pending')
        OrderDetail.objects.create(order=order,product=self.product,quantity=1,unit_price=Decimal('900.00'))
        Payment.objects.create(order=order,method=method,amount=Decimal('900.00'),status='Pending',reference=f'TEST{order.pk}')
        Delivery.objects.create(order=order,address_text=str(self.address),tracking_number=f'TEST{order.pk}',status=status)
        return order

    def test_home_search_and_product_detail(self):
        home=self.client.get('/')
        self.assertEqual(home.status_code,200)
        self.assertContains(home,'CARTZEN')
        self.assertContains(home,'id="root"')
        from pathlib import Path
        css=(Path(__file__).parent/'static'/'store'/'css'/'shop.css').read_text(encoding='utf-8')
        self.assertIn('prefers-reduced-motion',css)
        self.assertIn('.category-tile:hover .category-image',css)
        self.assertEqual(self.client.get('/api/products/',{'q':'Demo'}).json()['items'][0]['name'],'Demo Phone')
        self.assertEqual(self.client.get(f'/api/products/{self.product.pk}/').json()['reviews'],[])

    def test_home_sale_offer_and_sale_listing_use_configured_discounts(self):
        full_price=Product.objects.create(category=self.category,name='Full Price Item',brand='Example',description='No promotion',price=Decimal('500.00'),discount_percent=0,stock=4)
        out_of_stock=Product.objects.create(category=self.category,name='Unavailable Discount',brand='Example',description='No inventory',price=Decimal('500.00'),discount_percent=50,stock=0)
        home=self.client.get('/')
        self.assertEqual(self.client.get('/api/home/').json()['sale_discount'],10)
        sale=self.client.get('/api/products/',{'sale':'1'}).json()['items']
        self.assertIn('Demo Phone',[p['name'] for p in sale])
        self.assertNotIn(full_price.name,[p['name'] for p in sale])
        self.assertNotIn(out_of_stock.name,[p['name'] for p in sale])

    def test_register_hashes_password(self):
        response=self.client.post('/register/',{'first_name':'Asha','username':'asha','email':'asha@example.test','phone':'9876543210','password1':'ShoporaPass123!','password2':'ShoporaPass123!'})
        self.assertEqual(response.status_code,302)
        self.assertTrue(User.objects.get(username='asha').check_password('ShoporaPass123!'))

    def test_cart_rejects_quantity_over_stock(self):
        self.client.force_login(self.user); self.put_in_cart(2)
        item=ShoppingCart.objects.get(customer=self.user).items.get(product=self.product)
        self.client.post(f'/cart/update/{item.pk}/',{'quantity':6}); item.refresh_from_db()
        self.assertEqual(item.quantity,2)

    def test_ajax_cart_add_reports_backend_count_and_rejects_invalid_quantity(self):
        self.client.force_login(self.user)
        url=f'/cart/add/{self.product.pk}/'
        first=self.client.post(url,{'quantity':2},HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(first.status_code,200)
        self.assertEqual(first.json(),{'success':True,'count':2,'product':'Demo Phone','image':''})
        second=self.client.post(url,{'quantity':1},HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(second.json()['count'],3)
        failed=self.client.post(url,{'quantity':6},HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(failed.status_code,409)
        invalid=self.client.post(url,{'quantity':0},HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(invalid.status_code,400)
        item=ShoppingCart.objects.get(customer=self.user).items.get(product=self.product)
        self.assertEqual(item.quantity,3)

    def test_address_crud_default_and_owner_boundary(self):
        self.client.force_login(self.user)
        resp=self.client.post('/addresses/',{'full_name':'Asha Rao','phone':'9123456789','house':'7 Hill St','street':'Central','landmark':'Library','city':'Pune','state':'Maharashtra','pincode':'411001','address_type':'Work','is_default':'on'})
        self.assertEqual(resp.status_code,302)
        self.assertFalse(CustomerAddress.objects.get(pk=self.address.pk).is_default)
        created=CustomerAddress.objects.get(house='7 Hill St')
        other=User.objects.create_user(username='other',password='StrongTestPass123!')
        self.client.force_login(other)
        self.assertEqual(self.client.put(f'/api/addresses/{created.pk}/',data='{}',content_type='application/json').status_code,404)
        self.assertEqual(self.client.delete(f'/api/addresses/{created.pk}/').status_code,404)

    def test_address_delete_protected_if_used_by_order(self):
        self.client.force_login(self.user); self.create_order()
        response=self.client.post(f'/addresses/{self.address.pk}/delete/')
        self.assertRedirects(response,'/addresses/')
        self.assertTrue(CustomerAddress.objects.filter(pk=self.address.pk).exists())

    def test_invalid_address_fields_are_rejected(self):
        self.client.force_login(self.user)
        response=self.client.post('/addresses/',{'full_name':'Bad','phone':'123','house':'A','street':'B','city':'Pune','state':'MH','pincode':'123','address_type':'Home'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(CustomerAddress.objects.filter(customer=self.user).count(),1)

    def test_review_requires_delivered_purchase_and_can_edit_delete(self):
        self.client.force_login(self.user)
        response=self.client.post(f'/product/{self.product.pk}/reviews/',{'rating':'5','title':'Lovely','body':'Works great.'})
        self.assertRedirects(response,f'/product/{self.product.pk}/')
        self.assertFalse(ProductReview.objects.exists())
        self.create_order()
        self.client.post(f'/product/{self.product.pk}/reviews/',{'rating':'5','title':'Lovely','body':'Works great.'})
        review=ProductReview.objects.get()
        self.assertEqual(self.client.get(f'/api/products/{self.product.pk}/').json()['reviews'][0]['title'],'Lovely')
        self.client.post(f'/reviews/{review.pk}/edit/',{'rating':'4','title':'Updated','body':'Still good.'})
        review.refresh_from_db(); self.assertEqual(review.rating,4)
        self.client.post(f'/product/{self.product.pk}/reviews/',{'rating':'5','title':'Duplicate','body':'Again'})
        self.assertEqual(ProductReview.objects.filter(customer=self.user,product=self.product).count(),1)
        self.client.post(f'/reviews/{review.pk}/delete/')
        self.assertFalse(ProductReview.objects.exists())

    def test_checkout_saved_address_cod_and_stock_atomic(self):
        self.client.force_login(self.user); cart=self.put_in_cart(2)
        response=self.client.post('/checkout/',{'address_id':self.address.pk,'payment_method':'COD'})
        self.assertRedirects(response,'/orders/')
        order=Order.objects.get(customer=self.user)
        self.assertEqual(order.payment.method,'COD'); self.assertEqual(order.status,'Confirmed')
        self.assertEqual(order.payment_status,'Pending')
        self.product.refresh_from_db(); self.assertEqual(self.product.stock,3)
        self.assertEqual(cart.items.count(),0)

    def test_checkout_simulated_upi_and_card_only_pending_until_simulated(self):
        for method in ('UPI','CARD'):
            user=User.objects.create_user(username=f'{method.lower()}user',password='StrongTestPass123!')
            address=CustomerAddress.objects.create(customer=user,full_name='Demo',phone='9876543210',house='A',street='B',city='Pune',state='Maharashtra',pincode='411001')
            cart=ShoppingCart.objects.create(customer=user); cart.items.create(product=self.product,quantity=1,unit_price=self.product.selling_price)
            self.client.force_login(user)
            response=self.client.post('/checkout/',{'address_id':address.pk,'payment_method':method})
            order=Order.objects.get(customer=user)
            self.assertRedirects(response,f'/orders/{order.pk}/payment/')
            self.assertEqual(order.payment_status,'Pending')
            self.assertContains(self.client.get(f'/orders/{order.pk}/payment/'),'id="root"')
            response=self.client.post(f'/orders/{order.pk}/payment/',{'outcome':'success','upi_reference':'DEMO-123','demo_card':'4242424242424242'})
            self.assertRedirects(response,'/orders/')
            order.refresh_from_db(); self.assertEqual(order.payment_status,'Paid (demo)')
            if method=='UPI': self.assertEqual(order.payment.customer_reference,'DEMO-123')
            else: self.assertEqual(order.payment.customer_reference,'')

    def test_failed_demo_payment_and_duplicate_post_are_safe(self):
        self.client.force_login(self.user); self.product.stock-=1; self.product.save(update_fields=['stock']); order=self.create_order(status='Pending',method='UPI')
        self.client.post(f'/orders/{order.pk}/payment/',{'outcome':'failure','upi_reference':'DEMO-FAIL'})
        order.refresh_from_db(); self.assertEqual(order.payment_status,'Failed (demo)'); self.assertEqual(order.status,'Cancelled')
        self.product.refresh_from_db(); self.assertEqual(self.product.stock,5)
        ref=order.payment.reference
        self.client.post(f'/orders/{order.pk}/payment/',{'outcome':'success','upi_reference':'DEMO-RETRY'})
        order.payment.refresh_from_db(); self.assertEqual(order.payment.reference,ref)
        self.assertEqual(order.payment.status,'Failed (demo)')

    def test_customer_routes_are_scoped_and_render(self):
        order=self.create_order(); self.client.force_login(self.user)
        for url in ['/cart/','/wishlist/','/dashboard/','/orders/','/addresses/']:
            with self.subTest(url=url): self.assertEqual(self.client.get(url).status_code,200)
        other=User.objects.create_user(username='visitor',password='StrongTestPass123!')
        self.client.force_login(other)
        self.assertContains(self.client.get(f'/orders/{order.pk}/payment/'),'id="root"')
        self.assertEqual(self.client.get('/api/orders/').json()['items'],[])

    def test_wishlist_add_and_remove_for_signed_in_customer(self):
        self.client.force_login(self.user)
        response=self.client.post(f'/wishlist/toggle/{self.product.pk}/',HTTP_REFERER='/products/')
        self.assertRedirects(response,'/products/')
        self.assertTrue(WishlistItem.objects.filter(customer=self.user,product=self.product).exists())
        self.assertEqual(self.client.get('/api/wishlist/').json()['items'][0]['id'],self.product.pk)
        response=self.client.post(f'/wishlist/toggle/{self.product.pk}/',HTTP_REFERER='/products/')
        self.assertRedirects(response,'/products/')
        self.assertFalse(WishlistItem.objects.filter(customer=self.user,product=self.product).exists())
        self.assertEqual(self.client.get('/api/wishlist/').json()['items'],[])

    def test_guest_wishlist_action_completes_after_sign_in(self):
        response=self.client.post(f'/wishlist/toggle/{self.product.pk}/',HTTP_REFERER=f'/product/{self.product.pk}/')
        self.assertRedirects(response,'/login/')
        response=self.client.post('/login/',{'username':'shopper','password':'StrongTestPass123!'})
        self.assertRedirects(response,f'/product/{self.product.pk}/')
        self.assertTrue(WishlistItem.objects.filter(customer=self.user,product=self.product).exists())

    def test_staff_protected_admin_and_order_transition(self):
        self.client.force_login(self.user); self.assertEqual(self.client.get('/api/staff/dashboard/').status_code,403)
        order=self.create_order(status='Pending')
        staff=User.objects.create_user(username='staff',password='StrongTestPass123!',is_staff=True)
        self.client.force_login(staff); self.assertEqual(self.client.get('/admin-panel/orders/').status_code,200)
        self.assertEqual(self.client.get('/admin-panel/products/').status_code,200)
        self.assertEqual(self.client.get('/admin-panel/categories/').status_code,200)
        self.client.post('/admin-panel/products/',{'category':self.category.pk,'name':'Staff Product','brand':'Staff Brand','description':'Staff made','price':'2000.00','discount_percent':'5','stock':'9','rating':'4.2','is_active':'on'})
        managed=Product.objects.get(name='Staff Product')
        self.client.post(f'/admin-panel/products/{managed.pk}/edit/',{'category':self.category.pk,'name':'Staff Product','brand':'Staff Brand','description':'Updated','price':'2100.00','discount_percent':'5','stock':'11','rating':'4.2','is_active':'on'})
        managed.refresh_from_db(); self.assertEqual(managed.stock,11)
        self.client.post(f'/admin-panel/products/{managed.pk}/delete/')
        managed.refresh_from_db(); self.assertFalse(managed.is_active)
        self.client.post('/admin-panel/categories/',{'name':'Books','code':'books','description':'Demo books','is_active':'on'})
        self.assertTrue(Category.objects.filter(code='books').exists())
        self.client.post(f'/admin-panel/orders/{order.pk}/',{'status':'Processing','partner':'Demo Post'})
        order.refresh_from_db(); self.assertEqual(order.status,'Pending')
        self.client.post(f'/admin-panel/orders/{order.pk}/',{'status':'Confirmed','partner':'Demo Post'})
        order.refresh_from_db(); self.assertEqual(order.status,'Confirmed'); self.assertEqual(order.delivery.partner,'Demo Post')

    def test_seed_command_is_idempotent_and_preserves_catalog_changes(self):
        call_command('seed_demo_data',verbosity=0)
        from .models import Category
        from .management.commands.seed_demo_data import CATEGORY_IMAGES, DATA, PRODUCT_PHOTOS, SPECIAL_PRODUCT_IMAGES
        self.assertTrue(all(Category.objects.filter(name=name).exclude(image_url='').exists() for name in CATEGORY_IMAGES))
        for category_name,rows in DATA.items():
            for index,row in enumerate(rows):
                product=Product.objects.get(name=row.split('|')[0])
                expected=SPECIAL_PRODUCT_IMAGES.get(product.name) or f'photo-{PRODUCT_PHOTOS[category_name][index]}'
                self.assertIn(expected,product.image_url)
        counts=(Category.objects.count(),Product.objects.count(),Order.objects.count())
        self.product.stock=2; self.product.save(update_fields=['stock'])
        featured=Product.objects.get(name='Apple iPhone 16'); featured.image_url='https://example.test/custom-product.jpg'; featured.save(update_fields=['image_url'])
        call_command('seed_demo_data',verbosity=0)
        self.product.refresh_from_db(); self.assertEqual(self.product.stock,2)
        featured.refresh_from_db(); self.assertEqual(featured.image_url,'https://example.test/custom-product.jpg')
        self.assertEqual((Category.objects.count(),Product.objects.count(),Order.objects.count()),counts)

