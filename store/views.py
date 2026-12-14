import uuid
from pathlib import Path
from decimal import Decimal, InvalidOperation
from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.views import LoginView
from django.contrib.auth.decorators import login_required, user_passes_test
from django.core.paginator import Paginator
from django.db import transaction, IntegrityError
from django.db.models import Q, Sum, Avg, Count, F, Max
from django.shortcuts import get_object_or_404, redirect, render
from django.http import JsonResponse
from django.http import HttpResponse
from django.urls import reverse
from django.utils.http import url_has_allowed_host_and_scheme
from django.utils.dateparse import parse_date
from django.views.decorators.http import require_POST
from django import forms
from .forms import RegisterForm, AddressForm, ProductForm, ReviewForm
from .models import Category, Product, CustomerDetails, CustomerAddress, ShoppingCart, CartItem, WishlistItem, Order, OrderDetail, Payment, Delivery, ProductReview, DeliveryEvent

def spa_app(request, path='', **route_params):
    """Serve the built React application for browser routes."""
    app_file=Path(__file__).resolve().parent/'static'/'store'/'react'/'index.html'
    if not app_file.exists():
        return HttpResponse('React assets are not built yet. Run npm install and npm run build from the project root.',status=503,content_type='text/plain; charset=utf-8')
    return HttpResponse(app_file.read_text(encoding='utf-8'),content_type='text/html; charset=utf-8')

def home(request):
    base=Product.objects.filter(is_active=True).select_related('category').annotate(avg_rating=Avg('reviews__rating'),review_count=Count('reviews'))
    sale_products=base.filter(stock__gt=0,discount_percent__gt=0)
    sale_data=sale_products.aggregate(max_discount=Max('discount_percent'),count=Count('pk',distinct=True))
    featured=list(base.filter(stock__gt=0,discount_percent__gt=0).order_by('-discount_percent','-popularity')[:5])
    featured_ids=[p.pk for p in featured]
    popular=list(base.exclude(pk__in=featured_ids).order_by('-popularity')[:8])
    used_ids=featured_ids+[p.pk for p in popular]
    newest=list(base.exclude(pk__in=used_ids).order_by('-created_at')[:8])
    return render(request,'store/home.html',{'categories':Category.objects.filter(is_active=True),'featured':featured,'popular':popular,'newest':newest,'sale_discount':sale_data['max_discount'] or 0,'sale_count':sale_data['count']})

def products(request, code=None):
    qs=Product.objects.filter(is_active=True).select_related('category').annotate(avg_rating=Avg('reviews__rating'),review_count=Count('reviews'))
    filter_error=None
    term=request.GET.get('q','').strip()
    if term: qs=qs.filter(Q(name__icontains=term)|Q(brand__icontains=term)|Q(category__name__icontains=term))
    selected=code or request.GET.get('category','')
    if selected: qs=qs.filter(category__code=selected)
    sale_only=request.GET.get('sale')=='1'
    if sale_only: qs=qs.filter(stock__gt=0,discount_percent__gt=0)
    if request.GET.get('brand'): qs=qs.filter(brand__icontains=request.GET['brand'])
    min_price=request.GET.get('min','').strip()
    max_price=request.GET.get('max','').strip()
    try:
        min_value=Decimal(min_price) if min_price else None
        max_value=Decimal(max_price) if max_price else None
        if min_value is not None and max_value is not None and min_value > max_value:
            filter_error='Minimum price must be less than or equal to maximum price.'
        else:
            if min_value is not None: qs=qs.filter(price__gte=min_value)
            if max_value is not None: qs=qs.filter(price__lte=max_value)
    except InvalidOperation:
        filter_error='Enter a valid minimum and maximum price.'
    if filter_error: qs=qs.none()
    if request.GET.get('available'): qs=qs.filter(stock__gt=0)
    order=request.GET.get('sort','newest')
    qs=qs.order_by({'price_low':'price','price_high':'-price','rating':'-rating','popular':'-popularity','newest':'-created_at'}.get(order,'-created_at'))
    page=Paginator(qs,12).get_page(request.GET.get('page'))
    return render(request,'store/products.html',{'page':page,'categories':Category.objects.filter(is_active=True),'brands':Product.objects.filter(is_active=True).exclude(brand='').order_by('brand').values_list('brand',flat=True).distinct(),'count':qs.count(),'selected':selected,'sale_only':sale_only,'filter_error':filter_error})

def product_detail(request,pk):
    product=get_object_or_404(Product.objects.select_related('category'),pk=pk,is_active=True)
    reviews=product.reviews.select_related('customer').annotate(verified=Count('customer__orders',filter=Q(customer__orders__status='Delivered',customer__orders__items__product=product),distinct=True)).order_by('-created_at')
    page=Paginator(reviews,6).get_page(request.GET.get('reviews_page'))
    rating_data=product.reviews.aggregate(average=Avg('rating'),count=Count('id'))
    prior=ProductReview.objects.filter(customer=request.user,product=product).first() if request.user.is_authenticated else None
    verified=OrderDetail.objects.filter(product=product,order__customer=request.user,order__status='Delivered').exists() if request.user.is_authenticated else False
    return render(request,'store/product_detail.html',{'product':product,'related':Product.objects.filter(category=product.category,is_active=True).exclude(pk=pk).annotate(avg_rating=Avg('reviews__rating'),review_count=Count('reviews'))[:4],'review_page':page,'avg_rating':rating_data['average'] or product.rating,'review_count':rating_data['count'],'review_form':ReviewForm(instance=prior),'own_review':prior,'can_review':verified})

def _save_pending_wishlist(request):
    product_id=request.session.pop('pending_wishlist_product',None)
    return_to=request.session.pop('pending_wishlist_return_to',None)
    if not product_id:
        return None
    product=Product.objects.filter(pk=product_id,is_active=True).first()
    if product:
        WishlistItem.objects.get_or_create(customer=request.user,product=product)
        messages.success(request,f'{product.name} was added to your wishlist.')
    return redirect(return_to or 'wishlist')

class StoreLoginView(LoginView):
    template_name='registration/login.html'
    def form_valid(self,form):
        response=super().form_valid(form)
        return _save_pending_wishlist(self.request) or response

def register(request):
    form=RegisterForm(request.POST or None)
    if request.method=='POST' and form.is_valid():
        user=form.save(); user.email=form.cleaned_data['email']; user.save()
        CustomerDetails.objects.create(user=user,phone=form.cleaned_data.get('phone',''))
        login(request,user); messages.success(request,'Welcome! Your account is ready.')
        return _save_pending_wishlist(request) or redirect('home')
    return render(request,'registration/register.html',{'form':form})

def _cart(user): return ShoppingCart.objects.get_or_create(customer=user)[0]

@login_required
def cart_add(request,pk):
    p=get_object_or_404(Product,pk=pk,is_active=True)
    if request.method=='POST':
        c=_cart(request.user); item,created=CartItem.objects.get_or_create(cart=c,product=p,defaults={'unit_price':p.selling_price})
        try: qty=int(request.POST.get('quantity',1))
        except (TypeError,ValueError): qty=0
        if qty<1:
            if created: item.delete()
            if request.headers.get('x-requested-with')=='XMLHttpRequest': return JsonResponse({'success':False,'error':'Choose a valid quantity.'},status=400)
            messages.error(request,'Choose a valid quantity.')
            return redirect(request.META.get('HTTP_REFERER','cart'))
        if p.stock < 1 or (not created and item.quantity + qty > p.stock) or (created and qty > p.stock):
            if created: item.delete()
            error='This item is currently out of stock.' if p.stock < 1 else 'Requested quantity exceeds available stock.'
            if request.headers.get('x-requested-with')=='XMLHttpRequest': return JsonResponse({'success':False,'error':error},status=409)
            messages.error(request,error)
        else:
            item.quantity=item.quantity+qty if not created else qty; item.unit_price=p.selling_price; item.save()
            if request.headers.get('x-requested-with')=='XMLHttpRequest':
                return JsonResponse({'success':True,'count':c.items.aggregate(total=Sum('quantity'))['total'] or 0,'product':p.name,'image':p.image.url if p.image else p.image_url or ''})
            messages.success(request,f'{p.name} added to your cart.')
    return redirect(request.META.get('HTTP_REFERER','cart'))

@login_required
def cart(request):
    c=_cart(request.user); items=c.items.select_related('product','product__category').all()
    return render(request,'store/cart.html',{'items':items,'total':sum((i.subtotal for i in items),Decimal('0.00'))})

@login_required
def cart_update(request,pk):
    item=get_object_or_404(CartItem,pk=pk,cart__customer=request.user)
    if request.method=='POST':
        try: qty=int(request.POST.get('quantity',1))
        except ValueError: qty=1
        if qty<1: item.delete()
        elif qty<=item.product.stock: item.quantity=qty; item.save(update_fields=['quantity'])
        else: messages.error(request,'Requested quantity exceeds available stock.')
    return redirect('cart')

@login_required
def cart_remove(request,pk):
    if request.method=='POST': CartItem.objects.filter(pk=pk,cart__customer=request.user).delete()
    return redirect('cart')

@login_required
def wishlist(request): return render(request,'store/wishlist.html',{'items':WishlistItem.objects.filter(customer=request.user).select_related('product').annotate(avg_rating=Avg('product__reviews__rating'),review_count=Count('product__reviews'))})

@require_POST
def wishlist_toggle(request,pk):
    product=get_object_or_404(Product,pk=pk,is_active=True)
    return_to=request.META.get('HTTP_REFERER','')
    if not url_has_allowed_host_and_scheme(return_to,allowed_hosts={request.get_host()},require_https=request.is_secure()):
        return_to=reverse('wishlist')
    if not request.user.is_authenticated:
        request.session['pending_wishlist_product']=product.pk
        request.session['pending_wishlist_return_to']=return_to
        messages.info(request,'Sign in or create an account to save this item. We’ll add it to your wishlist afterward.')
        return redirect('login')
    entry,created=WishlistItem.objects.get_or_create(customer=request.user,product=product)
    if created:
        messages.success(request,f'{product.name} was added to your wishlist.')
    else:
        entry.delete()
        messages.info(request,f'{product.name} was removed from your wishlist.')
    return redirect(return_to or 'wishlist')

@login_required
def checkout(request):
    c=_cart(request.user); items=list(c.items.select_related('product').all()); addresses=request.user.addresses.all()
    if not items: messages.info(request,'Your cart is empty.'); return redirect('cart')
    if addresses.exists() and not addresses.filter(is_default=True).exists():
        first_address=addresses.first(); first_address.is_default=True; first_address.save(update_fields=['is_default'])
    if request.method=='POST':
        af=AddressForm(request.POST, prefix='address'); address_id=request.POST.get('address_id')
        address=get_object_or_404(addresses,pk=address_id) if address_id else None
        if not address and af.is_valid():
            address=af.save(commit=False); address.customer=request.user
            if address.is_default: CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
            address.save()
        if not address:
            subtotal=sum((i.subtotal for i in items),Decimal('0.00'))
            fee=Decimal('79.00') if subtotal < Decimal('999.00') else Decimal('0.00')
            return render(request,'store/checkout.html',{'items':items,'total':subtotal+fee,'subtotal':subtotal,'delivery_fee':fee,'addresses':addresses,'form':af})
        with transaction.atomic():
            locked=list(CartItem.objects.select_for_update().filter(cart=c).select_related('product'))
            if not locked: return redirect('cart')
            if any(i.quantity>i.product.stock for i in locked): messages.error(request,'Stock changed; please review your cart.'); return redirect('cart')
            subtotal=sum((i.product.selling_price*i.quantity for i in locked),Decimal('0.00'))
            total=subtotal+(Decimal('79.00') if subtotal < Decimal('999.00') else Decimal('0.00'))
            method=request.POST.get('payment_method','COD')
            method=method if method in ('COD','UPI','CARD') else 'COD'
            status='Pending'
            order=Order.objects.create(customer=request.user,address=address,total_amount=total,status='Pending' if method!='COD' else 'Confirmed',payment_status=status)
            for i in locked:
                OrderDetail.objects.create(order=order,product=i.product,quantity=i.quantity,unit_price=i.product.selling_price)
                i.product.stock-=i.quantity; i.product.popularity+=i.quantity; i.product.save(update_fields=['stock','popularity'])
            Payment.objects.create(order=order,method=method,amount=total,status=status,reference=uuid.uuid4().hex[:20].upper())
            delivery=Delivery.objects.create(order=order,address_text=str(address),tracking_number='SHP'+uuid.uuid4().hex[:12].upper(),status='Preparing',partner='CARTZEN Demo Logistics')
            DeliveryEvent.objects.create(delivery=delivery,status='Preparing',note='Your order is being prepared.')
            c.items.all().delete()
        return redirect('demo_payment',pk=order.pk) if method in ('UPI','CARD') else redirect('orders')
    subtotal=sum((i.subtotal for i in items),Decimal('0.00'))
    fee=Decimal('79.00') if subtotal < Decimal('999.00') else Decimal('0.00')
    return render(request,'store/checkout.html',{'items':items,'total':subtotal+fee,'subtotal':subtotal,'delivery_fee':fee,'addresses':addresses,'form':AddressForm(prefix='address')})

@login_required
def orders(request): return render(request,'store/orders.html',{'orders':Order.objects.filter(customer=request.user).select_related('payment','delivery').prefetch_related('items__product','delivery__events').order_by('-order_date')})

def help_center(request):
    return render(request,'store/help_center.html')

@login_required
@require_POST
def cancel_order(request,pk):
    with transaction.atomic():
        order=get_object_or_404(Order.objects.select_for_update().select_related('payment','delivery'),pk=pk,customer=request.user)
        if order.status not in {'Pending','Confirmed','Processing'}:
            messages.error(request,'This order can no longer be cancelled online. Please contact support for help.')
            return redirect('orders')
        for item in order.items.select_related('product').select_for_update():
            Product.objects.filter(pk=item.product_id).update(stock=F('stock')+item.quantity)
        order.status='Cancelled'
        order.save(update_fields=['status'])
        order.delivery.status='Cancelled'
        order.delivery.save(update_fields=['status'])
        DeliveryEvent.objects.create(delivery=order.delivery,status='Cancelled',note='Cancelled by the customer before dispatch; stock was returned.')
        if order.payment.method!='COD' and order.payment.status in {'Pending','Paid (demo)'}:
            order.payment.status='Refunded (demo)' if order.payment.status=='Paid (demo)' else 'Cancelled'
            order.payment.save(update_fields=['status'])
            order.payment_status=order.payment.status
            order.save(update_fields=['payment_status'])
    messages.success(request,'Your order was cancelled. Any payment shown as refunded is only a demo status; no real payment was taken.')
    return redirect('orders')

@login_required
def dashboard(request):
    qs=Order.objects.filter(customer=request.user)
    return render(request,'store/dashboard.html',{'orders':qs.order_by('-order_date')[:5],'total_orders':qs.count(),'pending_orders':qs.filter(status__in=['Pending','Confirmed','Processing']).count(),'delivered_orders':qs.filter(status='Delivered').count(),'wishlist_count':WishlistItem.objects.filter(customer=request.user).count(),'spending':qs.exclude(status='Cancelled').aggregate(s=Sum('total_amount'))['s'] or 0,'form':AddressForm()})

def staff(user): return user.is_staff

@user_passes_test(staff)
def admin_dashboard(request):
    from django.contrib.auth.models import User
    return render(request,'store/admin_dashboard.html',{'products_count':Product.objects.count(),'categories_count':Category.objects.count(),'customers_count':User.objects.filter(is_staff=False).count(),'orders_count':Order.objects.count(),'revenue':Order.objects.exclude(status='Cancelled').aggregate(s=Sum('total_amount'))['s'] or 0,'pending':Order.objects.filter(status__in=['Pending','Confirmed']).count()})

@login_required
def addresses(request):
    form=AddressForm(request.POST or None)
    if request.method=='POST' and form.is_valid():
        address=form.save(commit=False); address.customer=request.user
        if address.is_default: CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
        address.save(); messages.success(request,'Address saved.'); return redirect('addresses')
    return render(request,'store/addresses.html',{'addresses':request.user.addresses.all(),'form':form})

@login_required
def address_edit(request,pk):
    address=get_object_or_404(CustomerAddress,pk=pk,customer=request.user)
    form=AddressForm(request.POST or None,instance=address)
    if request.method=='POST' and form.is_valid():
        obj=form.save(commit=False); obj.customer=request.user
        if obj.is_default: CustomerAddress.objects.filter(customer=request.user).exclude(pk=obj.pk).update(is_default=False)
        obj.save(); messages.success(request,'Address updated.'); return redirect('addresses')
    return render(request,'store/address_edit.html',{'form':form,'address':address})

@login_required
@require_POST
def address_delete(request,pk):
    address=get_object_or_404(CustomerAddress,pk=pk,customer=request.user)
    if address.order_set.exists(): messages.error(request,'This address is attached to an order and cannot be deleted.')
    else: address.delete(); messages.success(request,'Address deleted.')
    return redirect('addresses')

@login_required
@require_POST
def address_default(request,pk):
    address=get_object_or_404(CustomerAddress,pk=pk,customer=request.user)
    CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
    address.is_default=True; address.save(update_fields=['is_default'])
    return redirect('addresses')

@login_required
@require_POST
def review_create(request,pk):
    product=get_object_or_404(Product,pk=pk,is_active=True)
    if not OrderDetail.objects.filter(product=product,order__customer=request.user,order__status='Delivered').exists():
        messages.error(request,'A delivered order is required to leave a verified purchase review.')
        return redirect('product_detail',pk=pk)
    existing=ProductReview.objects.filter(product=product,customer=request.user).first()
    if existing: return redirect('review_edit',pk=existing.pk)
    form=ReviewForm(request.POST)
    if form.is_valid():
        review=form.save(commit=False); review.customer=request.user; review.product=product
        try: review.save(); messages.success(request,'Thank you for sharing your review.')
        except IntegrityError: messages.error(request,'You have already reviewed this product.')
    else: messages.error(request,'Please choose a star rating and complete the review fields.')
    return redirect('product_detail',pk=pk)

@login_required
def review_edit(request,pk):
    review=get_object_or_404(ProductReview,pk=pk,customer=request.user)
    form=ReviewForm(request.POST or None,instance=review)
    if request.method=='POST' and form.is_valid():
        form.save(); messages.success(request,'Your review has been updated.'); return redirect('product_detail',pk=review.product_id)
    return render(request,'store/review_edit.html',{'form':form,'review':review})

@login_required
@require_POST
def review_delete(request,pk):
    review=get_object_or_404(ProductReview,pk=pk,customer=request.user); product_id=review.product_id
    review.delete(); messages.success(request,'Your review was removed.')
    return redirect('product_detail',pk=product_id)

class DemoPaymentForm(forms.Form):
    outcome=forms.ChoiceField(choices=[('success','Simulate success'),('failure','Simulate failure')],widget=forms.RadioSelect)
    upi_reference=forms.CharField(max_length=40,required=False)
    demo_card=forms.CharField(max_length=19,required=False,label='Demo card number (optional)')
    def __init__(self,*args,method='UPI',**kwargs):
        super().__init__(*args,**kwargs)
        if method=='UPI': self.fields['upi_reference'].required=True; self.fields.pop('demo_card')
        else: self.fields.pop('upi_reference')

@login_required
def demo_payment(request,pk):
    order=get_object_or_404(Order.objects.select_related('payment'),pk=pk,customer=request.user)
    payment=order.payment
    if payment.method=='COD': return redirect('orders')
    form=DemoPaymentForm(request.POST or None,method=payment.method)
    if request.method=='POST' and form.is_valid():
        with transaction.atomic():
            payment=Payment.objects.select_for_update().get(pk=payment.pk)
            order=Order.objects.select_for_update().get(pk=order.pk)
            if payment.status != 'Pending':
                messages.info(request,'This demo payment has already been processed.')
                return redirect('orders')
            success=form.cleaned_data['outcome']=='success'
            payment.status='Paid (demo)' if success else 'Failed (demo)'
            payment.reference='SIM'+uuid.uuid4().hex[:16].upper()
            if payment.method=='UPI': payment.customer_reference=form.cleaned_data['upi_reference'].strip()
            payment.save(update_fields=['status','reference','customer_reference'])
            order.payment_status=payment.status
            if success: order.status='Confirmed'
            else:
                order.status='Cancelled'
                for line in order.items.select_related('product'):
                    Product.objects.filter(pk=line.product_id).update(stock=F('stock')+line.quantity)
                order.delivery.status='Cancelled'; order.delivery.save(update_fields=['status'])
                DeliveryEvent.objects.create(delivery=order.delivery,status='Cancelled',note='Demo payment did not complete; reserved stock was released.')
            order.save(update_fields=['payment_status','status'])
        if success: messages.success(request,'Demo payment succeeded. No money was charged.')
        else: messages.error(request,'Demo payment failed. No money was charged; the order was cancelled and stock was released.')
        return redirect('orders')
    return render(request,'store/demo_payment.html',{'order':order,'payment':payment,'form':form})

def staff_required(view):
    return user_passes_test(lambda u: u.is_authenticated and u.is_staff)(view)

@staff_required
def admin_products(request):
    form=ProductForm(request.POST or None,request.FILES or None)
    if request.method=='POST' and form.is_valid(): form.save(); messages.success(request,'Product saved.'); return redirect('admin_products')
    return render(request,'store/admin_products.html',{'form':form,'products':Product.objects.select_related('category').order_by('-created_at')})

@staff_required
def admin_product_edit(request,pk):
    product=get_object_or_404(Product,pk=pk); form=ProductForm(request.POST or None,request.FILES or None,instance=product)
    if request.method=='POST' and form.is_valid(): form.save(); messages.success(request,'Product updated.'); return redirect('admin_products')
    return render(request,'store/admin_product_edit.html',{'form':form,'product':product})

@staff_required
def admin_product_delete(request,pk):
    if request.method=='POST':
        product=get_object_or_404(Product,pk=pk); product.is_active=False; product.save(update_fields=['is_active']); messages.success(request,'Product deactivated.')
    return redirect('admin_products')

@staff_required
def admin_orders(request):
    qs=Order.objects.select_related('customer','payment','delivery').order_by('-order_date')
    term=request.GET.get('q','').strip(); status=request.GET.get('status','')
    if term: qs=qs.filter(Q(pk__icontains=term)|Q(customer__username__icontains=term)|Q(customer__email__icontains=term))
    if status: qs=qs.filter(status=status)
    if start:=parse_date(request.GET.get('date_from','')): qs=qs.filter(order_date__date__gte=start)
    if end:=parse_date(request.GET.get('date_to','')): qs=qs.filter(order_date__date__lte=end)
    return render(request,'store/admin_orders.html',{'orders':qs,'statuses':Order.STATUSES})

@staff_required
@require_POST
def admin_order_edit(request,pk):
    order=get_object_or_404(Order.objects.select_related('payment','delivery'),pk=pk)
    new_status=request.POST.get('status')
    valid={v for v,_ in Order.STATUSES}
    transitions={'Pending':{'Confirmed','Cancelled'},'Confirmed':{'Processing','Cancelled'},'Processing':{'Shipped','Cancelled'},'Shipped':{'Out for Delivery','Delivered'},'Out for Delivery':{'Delivered'},'Delivered':set(),'Cancelled':set()}
    if new_status in transitions.get(order.status,set()):
        order.status=new_status; order.save(update_fields=['status'])
        delivery_status='Delivered' if new_status=='Delivered' else new_status
        order.delivery.status=delivery_status; order.delivery.save(update_fields=['status'])
        DeliveryEvent.objects.create(delivery=order.delivery,status=delivery_status,note='Status updated by CARTZEN staff.')
        messages.success(request,'Order and delivery status updated.')
    else: messages.error(request,'That order status transition is not allowed.')
    pay_status=request.POST.get('payment_status')
    if pay_status in {'Pending','Paid (demo)','Failed (demo)','Refunded (demo)'} and order.payment.method!='COD':
        order.payment.status=pay_status; order.payment.save(update_fields=['status'])
        order.payment_status=pay_status; order.save(update_fields=['payment_status'])
    partner=request.POST.get('partner','').strip()[:80]
    if partner: order.delivery.partner=partner; order.delivery.save(update_fields=['partner'])
    return redirect('admin_orders')

class CategoryForm(forms.ModelForm):
    class Meta:
        model=Category
        fields=['name','code','description','image_url','is_active']

@staff_required
def admin_categories(request):
    form=CategoryForm(request.POST or None)
    if request.method=='POST' and form.is_valid(): form.save(); messages.success(request,'Category saved.'); return redirect('admin_categories')
    return render(request,'store/admin_categories.html',{'form':form,'categories':Category.objects.all()})

