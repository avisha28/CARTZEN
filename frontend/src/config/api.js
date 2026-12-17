const backendBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export const seedDataEnabled = import.meta.env.VITE_ENABLE_SEED_DATA === 'true';

export const API = Object.freeze({
  session: '/session/', login: '/auth/login/', register: '/auth/register/', google: '/auth/google/', logout: '/auth/logout/',
  home: '/home/', products: '/products/', product: (id) => `/products/${id}/`,
  cart: '/cart/', cartAdd: (id) => `/cart/add/${id}/`, cartItem: (id) => `/cart/item/${id}/`,
  wishlist: '/wishlist/', wishlistToggle: (id) => `/wishlist/toggle/${id}/`,
  addresses: '/addresses/', address: (id) => `/addresses/${id}/`, addressDefault: (id) => `/addresses/${id}/default/`,
  checkout: '/checkout/', orders: '/orders/', cancelOrder: (id) => `/orders/${id}/cancel/`,
  dashboard: '/dashboard/', help: '/help/', productReviews: (id) => `/products/${id}/reviews/`,
  review: (id) => `/reviews/${id}/`, payment: (id) => `/orders/${id}/payment/`,
  staffDashboard: '/staff/dashboard/', staffProducts: '/staff/products/',
  staffProduct: (id) => `/staff/products/${id}/`, staffOrders: '/staff/orders/',
  staffOrder: (id) => `/staff/orders/${id}/`, staffCategories: '/staff/categories/',
});

export function apiUrl(endpoint) {
  const cleanPath = String(endpoint).replace(/^\/api(?=\/)/, '');
  return backendBase ? `${backendBase}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}` : `/api${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
}
