from django.urls import include, path
from django.contrib.auth import views as auth_views
from . import views

def react_or_legacy(view):
    def dispatch(request, *args, **kwargs):
        if request.method == 'GET':
            return views.spa_app(request)
        return view(request, *args, **kwargs)
    return dispatch

# The SPA owns browser routes; Django's data and actions are exposed under /api/.
urlpatterns = [
    path('api/', include('store.api_urls')),
    path('', views.spa_app, name='home'),
    path('products/', views.products, name='products'),
    path('category/<slug:code>/', views.products, name='category'),
    path('product/<int:pk>/', views.spa_app, name='product_detail'),
    path('register/', react_or_legacy(views.register), name='register'),
    path('login/', react_or_legacy(views.StoreLoginView.as_view()), name='login'),
    path('logout/', react_or_legacy(auth_views.LogoutView.as_view()), name='logout'),
    path('cart/', views.spa_app, name='cart'),
    path('cart/add/<int:pk>/', react_or_legacy(views.cart_add), name='cart_add'),
    path('cart/update/<int:pk>/', react_or_legacy(views.cart_update), name='cart_update'),
    path('cart/remove/<int:pk>/', react_or_legacy(views.cart_remove), name='cart_remove'),
    path('wishlist/', views.spa_app, name='wishlist'),
    path('wishlist/toggle/<int:pk>/', react_or_legacy(views.wishlist_toggle), name='wishlist_toggle'),
    path('checkout/', react_or_legacy(views.checkout), name='checkout'),
    path('orders/', views.spa_app, name='orders'),
    path('dashboard/', views.spa_app, name='dashboard'),
    path('help/', views.spa_app, name='help_center'),
    path('orders/<int:pk>/cancel/', react_or_legacy(views.cancel_order), name='cancel_order'),
    path('addresses/', react_or_legacy(views.addresses), name='addresses'),
    path('addresses/<int:pk>/edit/', react_or_legacy(views.address_edit), name='address_edit'),
    path('addresses/<int:pk>/delete/', react_or_legacy(views.address_delete), name='address_delete'),
    path('addresses/<int:pk>/default/', react_or_legacy(views.address_default), name='address_default'),
    path('product/<int:pk>/reviews/', react_or_legacy(views.review_create), name='review_create'),
    path('reviews/<int:pk>/edit/', react_or_legacy(views.review_edit), name='review_edit'),
    path('reviews/<int:pk>/delete/', react_or_legacy(views.review_delete), name='review_delete'),
    path('orders/<int:pk>/payment/', react_or_legacy(views.demo_payment), name='demo_payment'),
    path('admin-panel/', views.spa_app, name='admin_dashboard'),
    path('admin-panel/products/', react_or_legacy(views.admin_products), name='admin_products'),
    path('admin-panel/products/<int:pk>/edit/', react_or_legacy(views.admin_product_edit), name='admin_product_edit'),
    path('admin-panel/products/<int:pk>/delete/', react_or_legacy(views.admin_product_delete), name='admin_product_delete'),
    path('admin-panel/orders/', views.spa_app, name='admin_orders'),
    path('admin-panel/orders/<int:pk>/', react_or_legacy(views.admin_order_edit), name='admin_order_edit'),
    path('admin-panel/categories/', react_or_legacy(views.admin_categories), name='admin_categories'),
    path('<path:path>', views.spa_app, name='spa_fallback'),
]
