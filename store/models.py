from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.db.models import UniqueConstraint, CheckConstraint, Q


class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    code = models.SlugField(max_length=90, unique=True)
    description = models.TextField(blank=True)
    image_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    def __str__(self): return self.name


class Product(models.Model):
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='products')
    name = models.CharField(max_length=180, db_index=True)
    brand = models.CharField(max_length=100, db_index=True)
    description = models.TextField()
    price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    discount_percent = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(90)])
    stock = models.PositiveIntegerField(default=0)
    image_url = models.URLField(blank=True)
    image = models.ImageField(upload_to='products/', blank=True)
    rating = models.DecimalField(max_digits=2, decimal_places=1, default=4.2, validators=[MinValueValidator(0), MaxValueValidator(5)])
    is_active = models.BooleanField(default=True)
    popularity = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    @property
    def selling_price(self): return (self.price * (100-self.discount_percent) / 100).quantize(self.price)
    def __str__(self): return self.name


class CustomerDetails(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='customer_details')
    phone = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)


class GoogleIdentity(models.Model):
    """A verified Google subject linked to one local Django account."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='google_identity')
    google_sub = models.CharField(max_length=255, unique=True)
    email = models.EmailField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self): return f'Google identity for user {self.user_id}'


class CustomerAddress(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='addresses')
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    house = models.CharField(max_length=120)
    street = models.CharField(max_length=180)
    landmark = models.CharField(max_length=180, blank=True)
    city = models.CharField(max_length=80)
    state = models.CharField(max_length=80)
    pincode = models.CharField(max_length=10)
    address_type = models.CharField(max_length=20, default='Home')
    is_default = models.BooleanField(default=False)
    class Meta:
        constraints = [UniqueConstraint(fields=['customer'], condition=Q(is_default=True), name='one_default_address_per_customer')]
    def __str__(self): return f'{self.full_name}, {self.city}'


class ShoppingCart(models.Model):
    customer = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='shopping_cart')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class CartItem(models.Model):
    cart = models.ForeignKey(ShoppingCart, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    class Meta:
        constraints = [UniqueConstraint(fields=['cart','product'], name='unique_cart_product'), CheckConstraint(condition=Q(quantity__gte=1), name='cart_quantity_positive')]
    @property
    def subtotal(self): return self.unit_price * self.quantity


class Order(models.Model):
    STATUSES = [(s,s) for s in ['Pending','Confirmed','Processing','Shipped','Out for Delivery','Delivered','Cancelled']]
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='orders')
    address = models.ForeignKey(CustomerAddress, on_delete=models.PROTECT)
    order_date = models.DateTimeField(auto_now_add=True)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=24, choices=STATUSES, default='Pending')
    payment_status = models.CharField(max_length=20, default='Pending')
    def __str__(self): return f'Order #{self.pk}'


class OrderDetail(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    @property
    def subtotal(self): return self.unit_price * self.quantity


class Payment(models.Model):
    METHODS = [('COD','Cash on Delivery'),('UPI','UPI (simulated)'),('CARD','Card (simulated)')]
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name='payment')
    method = models.CharField(max_length=8, choices=METHODS)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=20, default='Pending')
    transaction_date = models.DateTimeField(auto_now_add=True)
    reference = models.CharField(max_length=40, unique=True)
    customer_reference = models.CharField(max_length=40, blank=True)


class Delivery(models.Model):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name='delivery')
    address_text = models.TextField()
    tracking_number = models.CharField(max_length=32, unique=True)
    status = models.CharField(max_length=24, default='Preparing')
    partner = models.CharField(max_length=80, blank=True)
    expected_date = models.DateField(null=True, blank=True)
    actual_date = models.DateField(null=True, blank=True)


class WishlistItem(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='wishlist_items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    class Meta: constraints = [UniqueConstraint(fields=['customer','product'], name='unique_wishlist_product')]


class ProductReview(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='reviews')
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    title = models.CharField(max_length=120, default='A customer review')
    body = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta: constraints = [UniqueConstraint(fields=['customer','product'], name='unique_customer_product_review')]


class DeliveryEvent(models.Model):
    delivery = models.ForeignKey(Delivery, on_delete=models.CASCADE, related_name='events')
    status = models.CharField(max_length=24)
    note = models.CharField(max_length=180, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta: ordering = ['created_at']
