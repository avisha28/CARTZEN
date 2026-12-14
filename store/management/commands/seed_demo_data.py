from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.utils import timezone
from datetime import timedelta
from store.models import Category, Product, CustomerDetails, CustomerAddress, Order, OrderDetail, Payment, Delivery, ProductReview, DeliveryEvent
import uuid

DATA = {
 'Electronics':['Apple iPhone 16|Apple|69900|10','Samsung Galaxy S24|Samsung|64999|18','OnePlus Nord CE|OnePlus|24999|12','HP Pavilion Laptop|HP|58990|15','Dell Inspiron Laptop|Dell|62990|10','Sony WH-CH520 Headphones|Sony|4490|20','boAt Airdopes 141|boAt|1299|25','Samsung 43-inch Smart TV|Samsung|32990|16','Lenovo Tab M11|Lenovo|17999|10'],
 'Clothing':['Mens Casual Shirt|Roadster|1499|35','Womens Cotton Kurti|Biba|1899|25','Mens Slim Jeans|Levis|2999|20','Womens Floral Dress|Aurelia|2499|30','Winter Puffer Jacket|Wildcraft|4999|25'],
 'Footwear':['Nike Revolution Running Shoes|Nike|4995|15','Adidas Grand Court Sneakers|Adidas|5999|20','Mens Casual Loafers|Red Tape|2799|30','Womens Comfort Sandals|Bata|1299|25'],
 'Accessories':['Noise ColorFit Smartwatch|Noise|3999|25','Skybags Casual Backpack|Skybags|2199|20','Leather Wallet|Hidesign|1899|25','UV Protection Sunglasses|Fastrack|1499|30','Analog Watch|Titan|5995|20'],
 'Home & Kitchen':['Prestige Mixer Grinder|Prestige|3499|15','Bajaj Electric Kettle|Bajaj|1299|20','Philips Air Fryer|Philips|8999|18','Cotton Bedsheet Set|Spaces|1999|30','Modern Table Lamp|Wipro|1599|25'],
 'Beauty & Personal Care':['Vitamin C Face Serum|Minimalist|699|20','Daily Sunscreen SPF 50|Aqualogica|499|15','Hair Dryer 1800W|Philips|1999|20','Hydrating Face Wash|Cetaphil|399|10','Fragrance Gift Set|Engage|799|25'],
 'Books':['Atomic Habits|James Clear|599|15','The Alchemist|Paulo Coelho|399|20','Ikigai|Hector Garcia|450|15','Wings of Fire|A P J Abdul Kalam|350|10','The Psychology of Money|Morgan Housel|499|20'],
 'Sports & Fitness':['Yoga Mat 6mm|Boldfit|899|25','Adjustable Dumbbell Set|Kore|3499|20','Insulated Steel Bottle|Milton|799|15','Cricket Bat Kashmir Willow|SG|2499|15','Skipping Rope|Strauss|399|10'],
 'Grocery':['Premium Basmati Rice 5kg|India Gate|699|8','Cold Pressed Groundnut Oil 1L|Wood Pressed|399|10','Assorted Dry Fruits 500g|Happilo|649|12','Organic Tur Dal 1kg|24 Mantra|199|5','Green Tea Bags 100pc|Twinings|499|10']}

CATEGORY_IMAGES = {
 'Electronics':'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=85',
 'Clothing':'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=85',
 'Footwear':'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85',
 'Accessories':'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=85',
 'Home & Kitchen':'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=900&q=85',
 'Beauty & Personal Care':'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=85',
 'Books':'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=85',
 'Sports & Fitness':'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=900&q=85',
 'Grocery':'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=85',
}

# Each demo product gets a photo chosen for its product type. Product image
# uploads and any staff-edited URLs are left untouched by this seed command.
PRODUCT_PHOTOS = {
 'Electronics': [
  '1636462061046-33ffdc7a0993','1612477691321-967456bc1c30','1592899677977-9c10ca588bbd',
  '1496181133206-80ce9b88a853','1588872657578-7efd1f1555ed','1505740420928-5e560c06d30e',
  '1606220945770-b5b6c2c55bf1','1593359677879-a4bb92f829d1','1544244015-0df4b3ffc6b0'],
 'Clothing': [
  '1596755094514-f87e34085b2c','1594633312681-425c7b97ccd1','1542272604-787c3835535d',
  '1595777457583-95e059d581b8','1551028719-00167b16eac5'],
 'Footwear': [
  '1542291026-7eec264c27ff','1600185365483-26d7a4cc7519','1552346154-21d32810aba3',
  '1562273138-f46be4ebdf33'],
 'Accessories': [
  '1523275335684-37898b6baf30','1553062407-98eeb64c6a62','1627123424574-724758594e93',
  '1511499767150-a48a237f0083','1524805444758-089113d48a6d'],
 'Home & Kitchen': [
  '1570222094114-d054a817e56b','1602143407151-7111542de6e8','1626082927389-6cd097cdc6ec',
  '1505693416388-ac5ce068fe85','1507473885765-e6ed057f782c'],
 'Beauty & Personal Care': [
  '1596462502278-27bfdc403348','1608248543803-ba4f8c70ae0b','1522335789203-aabd1fc54bc9',
  '1608248543803-ba4f8c70ae0b','1547887538-e3a2f32cb1cc'],
 'Books': [
  '1544947950-fa07a98d237f','1512820790803-83ca734da794','1543002588-bfa74002ed7e',
  '1519682337058-a94d519337bc','1544947950-fa07a98d237f'],
 'Sports & Fitness': [
  '1575052814086-f385e2e2ad1b','1583454110551-21f2fa2afe61','1602143407151-7111542de6e8',
  '1531415074968-036ba1b575da','1430243730394-8f9a2f2c9eaa'],
 'Grocery': [
  '1586201375761-83865001e31c','1474979266404-7eaacbcd87c5','1603048719539-9ecb4aa40f1b',
  '1515543904379-3d757afe72e4','1544787219-7f47ccb76574'],
}

SPECIAL_PRODUCT_IMAGES = {
 'Skipping Rope':'https://strausssport.com/cdn/shop/files/61KNnqJckyL.jpg?v=1738597625',
 'Assorted Dry Fruits 500g':'https://images.unsplash.com/photo-1693812879901-7318eac71487?auto=format&fit=crop&w=900&q=85',
}

class Command(BaseCommand):
    help='Create or update fictional product catalog demo data.'
    def handle(self,*args,**kwargs):
        count=0
        managed_ids={photo for photos in PRODUCT_PHOTOS.values() for photo in photos}
        for idx,(name,rows) in enumerate(DATA.items()):
            category=Category.objects.filter(name=name).first() or Category.objects.filter(code=f'cat-{idx+1}').first()
            if category is None:
                category=Category.objects.create(code=f'cat-{idx+1}',name=name,description=f'Explore our {name} collection.',image_url=CATEGORY_IMAGES[name])
            elif not category.image_url:
                category.image_url=CATEGORY_IMAGES[name]; category.save(update_fields=['image_url'])
            for n,row in enumerate(rows.splitlines() if isinstance(rows,str) else rows):
                title,brand,price,discount=row.split('|')
                image_url=SPECIAL_PRODUCT_IMAGES.get(title) or f'https://images.unsplash.com/photo-{PRODUCT_PHOTOS[name][n]}?auto=format&fit=crop&w=900&q=85'
                product,created=Product.objects.get_or_create(name=title,defaults={'category':category,'brand':brand,'description':f'{title} from {brand}. A quality everyday pick with dependable performance and great value.','price':price,'discount_percent':int(discount),'stock':18+n%17,'rating':4.0+(n%10)/10,'image_url':image_url,'is_active':True,'popularity':50-n})
                is_seed_image=any(f'photo-{photo}' in product.image_url for photo in managed_ids) or any(legacy in product.image_url for legacy in ('photo-1523275335684-37898b6baf30','photo-1505740420928-5e560c06d30e'))
                if not created and (not product.image_url or is_seed_image):
                    product.image_url=image_url; product.save(update_fields=['image_url'])
                count+=1
        names=[('demo_asha','Asha','Rao','asha@example.test'),('demo_rahul','Rahul','Mehta','rahul@example.test'),('demo_meera','Meera','Nair','meera@example.test'),('demo_arjun','Arjun','Shah','arjun@example.test')]
        customers=[]
        for username,first,last,email in names:
            user,created=User.objects.get_or_create(username=username,defaults={'first_name':first,'last_name':last,'email':email,'is_active':False})
            if created:
                user.set_unusable_password(); user.save(update_fields=['password'])
                CustomerDetails.objects.get_or_create(user=user,defaults={'phone':'9000000000'})
            if user.email == email: customers.append(user)
        status_names=['Pending','Confirmed','Processing','Shipped','Out for Delivery','Delivered','Cancelled']
        products=list(Product.objects.order_by('id')[:12])
        demo_order_count=0
        for idx,status in enumerate(status_names):
            if not customers: break
            customer=customers[idx % len(customers)]
            address,created=CustomerAddress.objects.get_or_create(customer=customer,full_name=customer.get_full_name(),house='12 Demo Lane',street='Sample Road',city='Bengaluru',state='Karnataka',pincode='560001',defaults={'phone':'9000000000','address_type':'Home','is_default':True})
            if not customer.addresses.filter(is_default=True).exists():
                address.is_default=True; address.save(update_fields=['is_default'])
            CustomerAddress.objects.get_or_create(customer=customer,full_name=customer.get_full_name(),house='4 Market View',street='Park Street',city='Bengaluru',state='Karnataka',pincode='560002',defaults={'phone':'9000000000','address_type':'Work'})
            if not Order.objects.filter(customer=customer,status=status).exists():
                product=products[idx]
                total=product.selling_price
                order=Order.objects.create(customer=customer,address=address,total_amount=total,status=status,payment_status='Paid (demo)' if status in ['Confirmed','Processing','Shipped','Out for Delivery','Delivered'] else 'Pending')
                OrderDetail.objects.create(order=order,product=product,quantity=1,unit_price=product.selling_price)
                Payment.objects.create(order=order,method=['COD','UPI','CARD'][idx%3],amount=total,status=order.payment_status,reference='DEMO'+uuid.uuid4().hex[:12].upper())
                Delivery.objects.create(order=order,address_text=str(address),tracking_number='DEMO'+uuid.uuid4().hex[:12].upper(),status=status,expected_date=(timezone.localdate()+timedelta(days=3)))
                demo_order_count+=1
        delivered=Order.objects.filter(status='Delivered').select_related('customer').prefetch_related('items__product').first()
        if delivered:
            purchased=delivered.items.select_related('product').first()
            if purchased:
                ProductReview.objects.get_or_create(customer=delivered.customer,product=purchased.product,defaults={'rating':5,'title':'A lovely everyday find','body':'Exactly what I hoped for. Great value and a smooth delivery.'})
        for delivery in Delivery.objects.all():
            DeliveryEvent.objects.get_or_create(delivery=delivery,status=delivery.status,defaults={'note':f'Demo tracking update: {delivery.status}.'})
        self.stdout.write(self.style.SUCCESS(f'Demo data ready: {len(DATA)} categories, {count} products, {len(customers)} fictional customers, up to {len(status_names)} sample orders added.'))
