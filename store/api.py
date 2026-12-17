"""JSON endpoints for the React storefront. Business data remains in Django."""
import json
import uuid
from decimal import Decimal
from functools import wraps

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.forms import AuthenticationForm
from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, F, Max, Q, Sum
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.dateparse import parse_date
from django.views.decorators.http import require_http_methods

from .forms import AddressForm, ProductForm, RegisterForm, ReviewForm
from .models import (
    Category, CartItem, CustomerAddress, CustomerDetails, Delivery, GoogleIdentity,
    DeliveryEvent, Order, OrderDetail, Payment, Product, ProductReview,
    ShoppingCart, WishlistItem,
)


def payload(request):
    if request.content_type == 'application/json':
        try:
            return json.loads(request.body or '{}')
        except (json.JSONDecodeError, UnicodeDecodeError):
            return {}
    return request.POST


def error(message, status=400, errors=None):
    data = {'error': message}
    if errors:
        data['errors'] = errors
    return JsonResponse(data, status=status)


def authenticated(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return error('Sign in to continue.', 401)
        return view(request, *args, **kwargs)
    return wrapped


def staff_only(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return error('Sign in to continue.', 401)
        if not request.user.is_staff:
            return error('Staff access is required.', 403)
        return view(request, *args, **kwargs)
    return wrapped


def user_json(user):
    if not user or not user.is_authenticated:
        return None
    return {'id': user.pk, 'username': user.username, 'name': user.first_name or user.username,
            'email': user.email, 'is_staff': user.is_staff}


def category_json(category):
    return {'id': category.pk, 'name': category.name, 'code': category.code,
            'description': category.description, 'image_url': category.image_url}


def product_json(product):
    image = ''
    if product.image:
        try:
            image = product.image.url
        except (ValueError, OSError):
            image = ''
    image = image or product.image_url or '/static/store/images/product-placeholder.svg'
    return {
        'id': product.pk, 'name': product.name, 'brand': product.brand,
        'description': product.description, 'category': category_json(product.category),
        'price': str(product.price), 'selling_price': str(product.selling_price),
        'discount_percent': product.discount_percent, 'stock': product.stock,
        'image': image, 'rating': float(getattr(product, 'avg_rating', None) or product.rating),
        'review_count': getattr(product, 'review_count', 0), 'popularity': product.popularity,
        'is_featured': product.is_featured, 'is_active': product.is_active,
        'image_url': product.image_url, 'created_at': product.created_at.isoformat(),
    }


def address_json(address):
    return {'id': address.pk, 'full_name': address.full_name, 'phone': address.phone,
            'house': address.house, 'street': address.street, 'landmark': address.landmark,
            'city': address.city, 'state': address.state, 'pincode': address.pincode,
            'address_type': address.address_type, 'is_default': address.is_default,
            'text': str(address)}


def order_json(order):
    lines = []
    for item in order.items.select_related('product', 'product__category').all():
        product = product_json(item.product)
        lines.append({'id': item.pk, 'product': product, 'quantity': item.quantity,
                      'unit_price': str(item.unit_price), 'subtotal': str(item.subtotal)})
    delivery = getattr(order, 'delivery', None)
    payment = getattr(order, 'payment', None)
    events = []
    if delivery:
        events = [{'status': e.status, 'note': e.note, 'created_at': e.created_at.isoformat()}
                  for e in delivery.events.all()]
    return {
        'id': order.pk, 'date': order.order_date.isoformat(), 'status': order.status,
        'payment_status': order.payment_status, 'total': str(order.total_amount),
        'address': str(order.address), 'items': lines,
        'payment': {'method': payment.method, 'status': payment.status} if payment else None,
        'delivery': {'tracking_number': delivery.tracking_number, 'status': delivery.status,
                     'partner': delivery.partner, 'events': events} if delivery else None,
    }


def annotated_products():
    return Product.objects.filter(is_active=True).select_related('category').annotate(
        avg_rating=Avg('reviews__rating'), review_count=Count('reviews', distinct=True))


def cart_json(user):
    cart = ShoppingCart.objects.filter(customer=user).first()
    if not cart:
        return {'items': [], 'count': 0, 'subtotal': '0.00'}
    items = []
    for item in cart.items.select_related('product', 'product__category').all():
        items.append({'id': item.pk, 'quantity': item.quantity, 'unit_price': str(item.unit_price),
                      'subtotal': str(item.subtotal), 'product': product_json(item.product)})
    return {'items': items, 'count': sum(i['quantity'] for i in items),
            'subtotal': str(sum((Decimal(i['subtotal']) for i in items), Decimal('0.00')))}


@require_http_methods(['GET'])
def session(request):
    count = 0
    wishlist_ids = []
    if request.user.is_authenticated:
        cart = ShoppingCart.objects.filter(customer=request.user).first()
        if cart:
            count = cart.items.aggregate(total=Sum('quantity'))['total'] or 0
        wishlist_ids = list(WishlistItem.objects.filter(customer=request.user).values_list('product_id', flat=True))
    return JsonResponse({'user': user_json(request.user), 'csrfToken': get_token(request),
                         'cartCount': count, 'wishlistIds': wishlist_ids,
                         'categories': [category_json(c) for c in Category.objects.filter(is_active=True)[:9]]})


@require_http_methods(['POST'])
def auth_login(request):
    data = payload(request)
    form = AuthenticationForm(request, data=data)
    if not form.is_valid():
        return error('Username or password was not accepted.', 400, form.errors.get_json_data())
    login(request, form.get_user())
    return JsonResponse({'user': user_json(request.user), 'csrfToken': get_token(request)})


@require_http_methods(['POST'])
def auth_register(request):
    data = payload(request)
    form = RegisterForm(data)
    if not form.is_valid():
        return error('Please correct the highlighted fields.', 400, form.errors.get_json_data())
    user = form.save()
    user.email = form.cleaned_data['email']
    user.save(update_fields=['email'])
    CustomerDetails.objects.create(user=user, phone=form.cleaned_data.get('phone', ''))
    login(request, user)
    return JsonResponse({'user': user_json(user), 'csrfToken': get_token(request)}, status=201)


@require_http_methods(['POST'])
def auth_google(request):
    """Verify a Google Identity Services ID token and start a Django session."""
    if not settings.GOOGLE_CLIENT_ID:
        return error('Google sign-in is not configured on this server.', 503)
    credential = payload(request).get('credential', '')
    if not isinstance(credential, str) or not credential or len(credential) > 16384:
        return error('A valid Google ID token is required.')
    try:
        from google.auth.exceptions import GoogleAuthError, TransportError
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2.id_token import verify_oauth2_token
    except ImportError:
        return error('Google sign-in dependencies are not installed on this server.', 503)
    try:
        claims = verify_oauth2_token(credential, GoogleRequest(), audience=settings.GOOGLE_CLIENT_ID)
    except TransportError:
        return error('Google verification is temporarily unavailable. Please try again.', 503)
    except (ValueError, GoogleAuthError):
        return error('Google could not verify this sign-in. Please try again.', 401)

    google_sub = claims.get('sub')
    email = (claims.get('email') or '').strip().lower()
    if not google_sub or not email or claims.get('email_verified') is not True:
        return error('Google must provide a verified email for this account.', 401)

    identity = GoogleIdentity.objects.select_related('user').filter(google_sub=google_sub).first()
    if identity:
        user = identity.user
        login(request, user, backend='django.contrib.auth.backends.ModelBackend')
        return JsonResponse({'user': user_json(user), 'csrfToken': get_token(request)})

    # Do not silently attach a Google identity to an existing password account.
    if User.objects.filter(email__iexact=email).exists():
        return error('An account with this email already exists. Sign in with its password first; automatic account linking is unavailable.', 409)

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=f'google_{uuid.uuid4().hex}', email=email,
                first_name=(claims.get('given_name') or claims.get('name') or '')[:150],
                last_name=(claims.get('family_name') or '')[:150],
            )
            user.set_unusable_password()
            user.save(update_fields=['password'])
            CustomerDetails.objects.get_or_create(user=user)
            GoogleIdentity.objects.create(user=user, google_sub=google_sub, email=email)
    except IntegrityError:
        # Another request may have completed first for the same Google subject.
        identity = GoogleIdentity.objects.select_related('user').filter(google_sub=google_sub).first()
        if not identity:
            return error('This Google account could not be linked safely. Contact support.', 409)
        user = identity.user

    login(request, user, backend='django.contrib.auth.backends.ModelBackend')
    return JsonResponse({'user': user_json(user), 'csrfToken': get_token(request)}, status=201)


@require_http_methods(['POST'])
def auth_logout(request):
    logout(request)
    return JsonResponse({'ok': True, 'csrfToken': get_token(request)})


@require_http_methods(['GET'])
def home(request):
    base = annotated_products()
    available = base.filter(stock__gt=0, discount_percent__gt=0)
    featured = list(available.order_by('-discount_percent', '-popularity')[:5])
    featured_ids = [p.pk for p in featured]
    popular = list(base.exclude(pk__in=featured_ids).order_by('-popularity')[:8])
    newest = list(base.exclude(pk__in=featured_ids + [p.pk for p in popular]).order_by('-created_at')[:8])
    return JsonResponse({'categories': [category_json(c) for c in Category.objects.filter(is_active=True)],
                         'featured': [product_json(p) for p in featured],
                         'popular': [product_json(p) for p in popular],
                         'newest': [product_json(p) for p in newest],
                         'sale_discount': available.aggregate(value=Max('discount_percent'))['value'] or 0})


@require_http_methods(['GET'])
def products(request):
    qs = annotated_products()
    params = request.GET
    term = params.get('q', '').strip()
    if term:
        qs = qs.filter(Q(name__icontains=term) | Q(brand__icontains=term) | Q(category__name__icontains=term))
    category = params.get('category', '')
    if category:
        qs = qs.filter(category__code=category)
    if params.get('sale') == '1':
        qs = qs.filter(stock__gt=0, discount_percent__gt=0)
    if params.get('brand'):
        qs = qs.filter(brand__icontains=params['brand'])
    if params.get('min'):
        qs = qs.filter(price__gte=params['min'])
    if params.get('max'):
        qs = qs.filter(price__lte=params['max'])
    if params.get('available'):
        qs = qs.filter(stock__gt=0)
    sort = params.get('sort', 'newest')
    qs = qs.order_by({'price_low': 'price', 'price_high': '-price', 'rating': '-rating',
                      'popular': '-popularity', 'newest': '-created_at'}.get(sort, '-created_at'))
    count = qs.count()
    page = Paginator(qs, 12).get_page(params.get('page'))
    return JsonResponse({'items': [product_json(p) for p in page], 'count': count,
                         'page': page.number, 'pages': page.paginator.num_pages,
                         'categories': [category_json(c) for c in Category.objects.filter(is_active=True)],
                         'filters': {'q': term, 'category': category, 'brand': params.get('brand', ''),
                                     'min': params.get('min', ''), 'max': params.get('max', ''),
                                     'sale': params.get('sale') == '1', 'sort': sort,
                                     'available': params.get('available') == '1'}})


@require_http_methods(['GET'])
def product_detail(request, pk):
    product = annotated_products().filter(pk=pk).first()
    if not product:
        return error('Product not found.', 404)
    reviews = product.reviews.select_related('customer').order_by('-created_at')[:20]
    verified = OrderDetail.objects.filter(product=product, order__customer=request.user,
                                           order__status='Delivered').exists() if request.user.is_authenticated else False
    prior = ProductReview.objects.filter(product=product, customer=request.user).first() if request.user.is_authenticated else None
    data = product_json(product)
    data['reviews'] = [{'id': r.pk, 'rating': r.rating, 'title': r.title, 'body': r.body,
                        'customer': r.customer.first_name or r.customer.username,
                        'date': r.created_at.isoformat()} for r in reviews]
    data['can_review'] = verified
    data['own_review'] = {'id': prior.pk, 'rating': prior.rating, 'title': prior.title, 'body': prior.body} if prior else None
    data['related'] = [product_json(p) for p in annotated_products().filter(category=product.category).exclude(pk=pk)[:4]]
    return JsonResponse(data)


@require_http_methods(['GET'])
@authenticated
def cart(request):
    return JsonResponse(cart_json(request.user))


@require_http_methods(['POST'])
@authenticated
def cart_add(request, pk):
    data = payload(request)
    product = Product.objects.filter(pk=pk, is_active=True).first()
    if not product:
        return error('Product not found.', 404)
    try:
        quantity = int(data.get('quantity', 1))
    except (TypeError, ValueError):
        quantity = 0
    if quantity < 1:
        return error('Choose a valid quantity.')
    if product.stock < 1:
        return error('This item is currently out of stock.', 409)
    cart_obj = ShoppingCart.objects.get_or_create(customer=request.user)[0]
    item = CartItem.objects.filter(cart=cart_obj, product=product).first()
    if item and item.quantity + quantity > product.stock:
        return error('Requested quantity exceeds available stock.', 409)
    if not item and quantity > product.stock:
        return error('Requested quantity exceeds available stock.', 409)
    if item:
        item.quantity += quantity
        item.unit_price = product.selling_price
        item.save(update_fields=['quantity', 'unit_price'])
    else:
        CartItem.objects.create(cart=cart_obj, product=product, quantity=quantity, unit_price=product.selling_price)
    return JsonResponse({**cart_json(request.user), 'message': f'{product.name} added to your cart.'})


@require_http_methods(['PATCH', 'DELETE'])
@authenticated
def cart_item(request, pk):
    item = CartItem.objects.filter(pk=pk, cart__customer=request.user).first()
    if not item:
        return error('Cart item not found.', 404)
    if request.method == 'DELETE':
        item.delete()
    else:
        try:
            quantity = int(payload(request).get('quantity', 0))
        except (TypeError, ValueError):
            quantity = 0
        if quantity < 1:
            item.delete()
        elif quantity > item.product.stock:
            return error('Requested quantity exceeds available stock.', 409)
        else:
            item.quantity = quantity
            item.save(update_fields=['quantity'])
    return JsonResponse(cart_json(request.user))


@require_http_methods(['GET'])
@authenticated
def wishlist(request):
    qs = Product.objects.filter(wishlistitem__customer=request.user, is_active=True).select_related('category').annotate(
        avg_rating=Avg('reviews__rating'), review_count=Count('reviews', distinct=True))
    return JsonResponse({'items': [product_json(p) for p in qs]})


@require_http_methods(['POST'])
@authenticated
def wishlist_toggle(request, pk):
    product = Product.objects.filter(pk=pk, is_active=True).first()
    if not product:
        return error('Product not found.', 404)
    item = WishlistItem.objects.filter(customer=request.user, product=product).first()
    if item:
        item.delete()
        added = False
    else:
        WishlistItem.objects.create(customer=request.user, product=product)
        added = True
    ids = list(WishlistItem.objects.filter(customer=request.user).values_list('product_id', flat=True))
    return JsonResponse({'added': added, 'wishlistIds': ids, 'message': 'Saved to wishlist.' if added else 'Removed from wishlist.'})


@require_http_methods(['GET', 'POST'])
@authenticated
def addresses(request):
    if request.method == 'GET':
        return JsonResponse({'items': [address_json(a) for a in request.user.addresses.all()]})
    form = AddressForm(payload(request))
    if not form.is_valid():
        return error('Please correct the address details.', 400, form.errors.get_json_data())
    address = form.save(commit=False)
    address.customer = request.user
    if address.is_default:
        CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
    address.save()
    return JsonResponse(address_json(address), status=201)


@require_http_methods(['PUT', 'DELETE'])
@authenticated
def address_item(request, pk):
    address = CustomerAddress.objects.filter(pk=pk, customer=request.user).first()
    if not address:
        return error('Address not found.', 404)
    if request.method == 'DELETE':
        if address.order_set.exists():
            return error('This address is attached to an order and cannot be deleted.', 409)
        address.delete()
        return JsonResponse({'ok': True})
    form = AddressForm(payload(request), instance=address)
    if not form.is_valid():
        return error('Please correct the address details.', 400, form.errors.get_json_data())
    updated = form.save(commit=False)
    if updated.is_default:
        CustomerAddress.objects.filter(customer=request.user).exclude(pk=updated.pk).update(is_default=False)
    updated.save()
    return JsonResponse(address_json(updated))


@require_http_methods(['POST'])
@authenticated
def address_default(request, pk):
    address = CustomerAddress.objects.filter(pk=pk, customer=request.user).first()
    if not address:
        return error('Address not found.', 404)
    CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
    address.is_default = True
    address.save(update_fields=['is_default'])
    return JsonResponse(address_json(address))


@require_http_methods(['GET', 'POST'])
@authenticated
def checkout(request):
    cart_obj = ShoppingCart.objects.filter(customer=request.user).first()
    items = list(cart_obj.items.select_related('product', 'product__category').all()) if cart_obj else []
    subtotal = sum((item.subtotal for item in items), Decimal('0.00'))
    fee = Decimal('79.00') if subtotal and subtotal < Decimal('999.00') else Decimal('0.00')
    if request.method == 'GET':
        return JsonResponse({'items': cart_json(request.user)['items'], 'subtotal': str(subtotal),
                             'delivery_fee': str(fee), 'total': str(subtotal + fee),
                             'addresses': [address_json(a) for a in request.user.addresses.all()]})
    if not items:
        return error('Your cart is empty.', 409)
    data = payload(request)
    address = None
    if data.get('address_id'):
        address = request.user.addresses.filter(pk=data.get('address_id')).first()
        if not address:
            return error('Choose a valid saved address.')
    else:
        address_data = data.get('address') or data
        form = AddressForm(address_data)
        if not form.is_valid():
            return error('Please complete a valid delivery address.', 400, form.errors.get_json_data())
        address = form.save(commit=False)
        address.customer = request.user
        if address.is_default:
            CustomerAddress.objects.filter(customer=request.user).update(is_default=False)
        address.save()
    method = data.get('payment_method', 'COD')
    method = method if method in {'COD', 'UPI', 'CARD'} else 'COD'
    with transaction.atomic():
        locked = list(CartItem.objects.select_for_update().filter(cart=cart_obj).select_related('product'))
        if not locked:
            return error('Your cart is empty.', 409)
        if any(item.quantity > item.product.stock for item in locked):
            return error('Stock changed; please review your cart.', 409)
        subtotal = sum((item.product.selling_price * item.quantity for item in locked), Decimal('0.00'))
        total = subtotal + (Decimal('79.00') if subtotal < Decimal('999.00') else Decimal('0.00'))
        order = Order.objects.create(customer=request.user, address=address, total_amount=total,
                                     status='Pending' if method != 'COD' else 'Confirmed', payment_status='Pending')
        for item in locked:
            OrderDetail.objects.create(order=order, product=item.product, quantity=item.quantity,
                                       unit_price=item.product.selling_price)
            item.product.stock -= item.quantity
            item.product.popularity += item.quantity
            item.product.save(update_fields=['stock', 'popularity'])
        Payment.objects.create(order=order, method=method, amount=total, status='Pending',
                               reference=uuid.uuid4().hex[:20].upper())
        delivery = Delivery.objects.create(order=order, address_text=str(address),
                                           tracking_number='SHP' + uuid.uuid4().hex[:12].upper(),
                                           status='Preparing', partner='CARTZEN Demo Logistics')
        DeliveryEvent.objects.create(delivery=delivery, status='Preparing', note='Your order is being prepared.')
        cart_obj.items.all().delete()
    return JsonResponse({'order': order_json(order), 'payment_url': f'/orders/{order.pk}/payment/' if method in {'UPI', 'CARD'} else None,
                         'redirect': f'/orders/{order.pk}/payment/' if method in {'UPI', 'CARD'} else '/orders/'}, status=201)


@require_http_methods(['GET'])
@authenticated
def orders(request):
    qs = Order.objects.filter(customer=request.user).select_related('payment', 'delivery', 'address').prefetch_related('items__product', 'items__product__category', 'delivery__events').order_by('-order_date')
    return JsonResponse({'items': [order_json(order) for order in qs]})


@require_http_methods(['POST'])
@authenticated
def cancel_order(request, pk):
    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('payment', 'delivery').filter(pk=pk, customer=request.user).first()
        if not order:
            return error('Order not found.', 404)
        if order.status not in {'Pending', 'Confirmed', 'Processing'}:
            return error('This order can no longer be cancelled online.', 409)
        for item in order.items.select_related('product').select_for_update():
            Product.objects.filter(pk=item.product_id).update(stock=F('stock') + item.quantity)
        order.status = 'Cancelled'
        order.save(update_fields=['status'])
        order.delivery.status = 'Cancelled'
        order.delivery.save(update_fields=['status'])
        DeliveryEvent.objects.create(delivery=order.delivery, status='Cancelled', note='Cancelled by the customer before dispatch; stock was returned.')
        if order.payment.method != 'COD' and order.payment.status in {'Pending', 'Paid (demo)'}:
            order.payment.status = 'Refunded (demo)' if order.payment.status == 'Paid (demo)' else 'Cancelled'
            order.payment.save(update_fields=['status'])
            order.payment_status = order.payment.status
            order.save(update_fields=['payment_status'])
    return JsonResponse(order_json(order))


@require_http_methods(['GET'])
@authenticated
def dashboard(request):
    qs = Order.objects.filter(customer=request.user)
    return JsonResponse({'user': user_json(request.user), 'orders': [order_json(o) for o in qs.select_related('address', 'payment', 'delivery').prefetch_related('items__product', 'items__product__category', 'delivery__events').order_by('-order_date')[:5]],
                         'total_orders': qs.count(), 'pending_orders': qs.filter(status__in=['Pending', 'Confirmed', 'Processing']).count(),
                         'delivered_orders': qs.filter(status='Delivered').count(),
                         'wishlist_count': WishlistItem.objects.filter(customer=request.user).count(),
                         'spending': str(qs.exclude(status='Cancelled').aggregate(value=Sum('total_amount'))['value'] or 0)})


@require_http_methods(['GET'])
def help_center(request):
    return JsonResponse({'title': 'How can we help?', 'sections': [
        {'title': 'Orders & delivery', 'body': 'Find your recent orders and delivery status in My Orders. Delivery dates and tracking details appear as your order progresses.'},
        {'title': 'Returns & cancellations', 'body': 'Eligible orders can be cancelled from My Orders before dispatch. For help with a return or refund, contact hello@CARTZEN.example.'},
        {'title': 'Payments', 'body': 'Cash on Delivery is available. UPI and card flows in this demo are simulated; no real money is charged.'},
        {'title': 'Account & wishlist', 'body': 'Sign in to manage saved addresses, wishlist items, reviews and order history.'},
    ]})


@require_http_methods(['POST'])
@authenticated
def review_create(request, pk):
    product = Product.objects.filter(pk=pk, is_active=True).first()
    if not product:
        return error('Product not found.', 404)
    if not OrderDetail.objects.filter(product=product, order__customer=request.user, order__status='Delivered').exists():
        return error('A delivered order is required to leave a verified purchase review.', 403)
    data = payload(request)
    form = ReviewForm(data)
    if not form.is_valid():
        return error('Please complete the review fields.', 400, form.errors.get_json_data())
    review, created = ProductReview.objects.update_or_create(
        customer=request.user, product=product,
        defaults={'rating': form.cleaned_data['rating'], 'title': form.cleaned_data['title'], 'body': form.cleaned_data['body']})
    return JsonResponse({'id': review.pk, 'message': 'Thank you for sharing your review.'}, status=201 if created else 200)


@require_http_methods(['GET', 'PUT', 'DELETE'])
@authenticated
def review_item(request, pk):
    review = ProductReview.objects.filter(pk=pk, customer=request.user).first()
    if not review:
        return error('Review not found.', 404)
    if request.method == 'GET':
        return JsonResponse({'id': review.pk, 'rating': review.rating, 'title': review.title,
                             'body': review.body, 'product_id': review.product_id})
    if request.method == 'DELETE':
        review.delete()
        return JsonResponse({'ok': True})
    form = ReviewForm(payload(request), instance=review)
    if not form.is_valid():
        return error('Please complete the review fields.', 400, form.errors.get_json_data())
    form.save()
    return JsonResponse({'id': review.pk, 'message': 'Your review has been updated.'})


@require_http_methods(['POST'])
@authenticated
def demo_payment(request, pk):
    order = Order.objects.select_related('payment', 'delivery').filter(pk=pk, customer=request.user).first()
    if not order:
        return error('Order not found.', 404)
    payment = order.payment
    if payment.method == 'COD':
        return error('This order uses Cash on Delivery.', 409)
    if payment.status != 'Pending':
        return error('This demo payment has already been processed.', 409)
    data = payload(request)
    outcome = data.get('outcome')
    if outcome not in {'success', 'failure'}:
        return error('Choose a payment outcome.')
    if payment.method == 'UPI' and not str(data.get('upi_reference', '')).strip():
        return error('Enter the demo UPI reference.')
    with transaction.atomic():
        payment.status = 'Paid (demo)' if outcome == 'success' else 'Failed (demo)'
        payment.reference = 'SIM' + uuid.uuid4().hex[:16].upper()
        if payment.method == 'UPI':
            payment.customer_reference = str(data['upi_reference']).strip()[:40]
        payment.save(update_fields=['status', 'reference', 'customer_reference'])
        order.payment_status = payment.status
        if outcome == 'success':
            order.status = 'Confirmed'
        else:
            order.status = 'Cancelled'
            for line in order.items.all():
                Product.objects.filter(pk=line.product_id).update(stock=F('stock') + line.quantity)
            order.delivery.status = 'Cancelled'
            order.delivery.save(update_fields=['status'])
            DeliveryEvent.objects.create(delivery=order.delivery, status='Cancelled', note='Demo payment did not complete; reserved stock was released.')
        order.save(update_fields=['payment_status', 'status'])
    return JsonResponse({'order': order_json(order), 'message': 'Demo payment succeeded. No money was charged.' if outcome == 'success' else 'Demo payment failed. No money was charged.'})


@require_http_methods(['GET'])
@staff_only
def staff_dashboard(request):
    return JsonResponse({'products_count': Product.objects.count(), 'categories_count': Category.objects.count(),
                         'customers_count': User.objects.filter(is_staff=False).count(), 'orders_count': Order.objects.count(),
                         'revenue': str(Order.objects.exclude(status='Cancelled').aggregate(value=Sum('total_amount'))['value'] or 0),
                         'pending': Order.objects.filter(status__in=['Pending', 'Confirmed']).count()})


@require_http_methods(['GET', 'POST'])
@staff_only
def staff_products(request):
    if request.method == 'GET':
        qs = Product.objects.select_related('category').order_by('-created_at')
        return JsonResponse({'items': [product_json(p) for p in qs], 'categories': [category_json(c) for c in Category.objects.all()]})
    form = ProductForm(payload(request), request.FILES or None)
    if not form.is_valid():
        return error('Please correct the product fields.', 400, form.errors.get_json_data())
    product = form.save()
    return JsonResponse(product_json(product), status=201)


@require_http_methods(['PUT', 'DELETE'])
@staff_only
def staff_product_item(request, pk):
    product = Product.objects.filter(pk=pk).first()
    if not product:
        return error('Product not found.', 404)
    if request.method == 'DELETE':
        product.is_active = False
        product.save(update_fields=['is_active'])
        return JsonResponse({'ok': True})
    form = ProductForm(payload(request), request.FILES or None, instance=product)
    if not form.is_valid():
        return error('Please correct the product fields.', 400, form.errors.get_json_data())
    return JsonResponse(product_json(form.save()))


@require_http_methods(['GET'])
@staff_only
def staff_orders(request):
    qs = Order.objects.select_related('customer', 'address', 'payment', 'delivery').prefetch_related('items__product', 'items__product__category', 'delivery__events').order_by('-order_date')
    term = request.GET.get('q', '').strip()
    status = request.GET.get('status', '')
    if term:
        qs = qs.filter(Q(pk__icontains=term) | Q(customer__username__icontains=term) | Q(customer__email__icontains=term))
    if status:
        qs = qs.filter(status=status)
    if start := parse_date(request.GET.get('date_from', '')):
        qs = qs.filter(order_date__date__gte=start)
    if end := parse_date(request.GET.get('date_to', '')):
        qs = qs.filter(order_date__date__lte=end)
    return JsonResponse({'items': [{**order_json(o), 'customer': user_json(o.customer), 'partner': o.delivery.partner,
                                    'payment_method': o.payment.method, 'statuses': [v for v, _ in Order.STATUSES]}
                                   for o in qs]})


@require_http_methods(['PATCH'])
@staff_only
def staff_order_item(request, pk):
    order = Order.objects.select_related('payment', 'delivery').filter(pk=pk).first()
    if not order:
        return error('Order not found.', 404)
    data = payload(request)
    new_status = data.get('status')
    transitions = {'Pending': {'Confirmed', 'Cancelled'}, 'Confirmed': {'Processing', 'Cancelled'},
                   'Processing': {'Shipped', 'Cancelled'}, 'Shipped': {'Out for Delivery', 'Delivered'},
                   'Out for Delivery': {'Delivered'}, 'Delivered': set(), 'Cancelled': set()}
    if new_status and new_status != order.status:
        if new_status not in transitions.get(order.status, set()):
            return error('That order status transition is not allowed.', 409)
        order.status = new_status
        order.save(update_fields=['status'])
        delivery_status = 'Delivered' if new_status == 'Delivered' else new_status
        order.delivery.status = delivery_status
        order.delivery.save(update_fields=['status'])
        DeliveryEvent.objects.create(delivery=order.delivery, status=delivery_status, note='Status updated by CARTZEN staff.')
    pay_status = data.get('payment_status')
    if pay_status in {'Pending', 'Paid (demo)', 'Failed (demo)', 'Refunded (demo)'} and order.payment.method != 'COD':
        order.payment.status = pay_status
        order.payment.save(update_fields=['status'])
        order.payment_status = pay_status
        order.save(update_fields=['payment_status'])
    if data.get('partner'):
        order.delivery.partner = str(data['partner']).strip()[:80]
        order.delivery.save(update_fields=['partner'])
    return JsonResponse(order_json(order))


@require_http_methods(['GET', 'POST'])
@staff_only
def staff_categories(request):
    if request.method == 'GET':
        return JsonResponse({'items': [category_json(c) for c in Category.objects.all().order_by('name')]})
    data = payload(request)
    category_id = data.get('id')
    category = Category.objects.filter(pk=category_id).first() if category_id else None
    if category:
        category.name = data.get('name', category.name)
        category.code = data.get('code', category.code)
        category.description = data.get('description', category.description)
        category.image_url = data.get('image_url', category.image_url)
        category.is_active = str(data.get('is_active', category.is_active)).lower() not in {'false', '0', 'off'}
        category.save()
    else:
        category = Category.objects.create(name=data.get('name', '').strip(), code=data.get('code', '').strip(),
                                           description=data.get('description', ''), image_url=data.get('image_url', ''),
                                           is_active=str(data.get('is_active', True)).lower() not in {'false', '0', 'off'})
    return JsonResponse(category_json(category), status=201 if not category_id else 200)
