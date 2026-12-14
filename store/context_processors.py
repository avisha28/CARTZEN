from .models import ShoppingCart

def shop_context(request):
    count = 0
    wishlist_product_ids = set()
    if request.user.is_authenticated:
        cart = ShoppingCart.objects.filter(customer=request.user).first()
        if cart: count = sum(i.quantity for i in cart.items.all())
        from .models import WishlistItem
        wishlist_product_ids = set(WishlistItem.objects.filter(customer=request.user).values_list('product_id', flat=True))
    from .models import Category
    return {'nav_cart_count': count, 'categories': Category.objects.filter(is_active=True)[:9], 'wishlist_product_ids': wishlist_product_ids}
