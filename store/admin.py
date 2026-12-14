from django.contrib import admin
from .models import Category, Product, CustomerDetails, CustomerAddress, ShoppingCart, CartItem, Order, OrderDetail, Payment, Delivery, DeliveryEvent, WishlistItem, ProductReview

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display=('name','brand','category','price','discount_percent','stock','is_featured','is_active')
    list_filter=('category','is_active','brand')
    search_fields=('name','brand','description')

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display=('id','customer','order_date','total_amount','status','payment_status')
    list_filter=('status','payment_status','order_date')
    search_fields=('customer__username','customer__email','id')

@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display=('tracking_number','order','partner','status','expected_date')
    list_filter=('status','partner')
    search_fields=('tracking_number','order__customer__username')

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display=('order','method','amount','status','transaction_date','reference','customer_reference')
    list_filter=('method','status','transaction_date')
    search_fields=('reference','order__customer__username')

for model in [Category,CustomerDetails,CustomerAddress,ShoppingCart,CartItem,OrderDetail,DeliveryEvent,WishlistItem,ProductReview]:
    admin.site.register(model)
