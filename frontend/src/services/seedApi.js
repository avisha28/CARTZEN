import { initialSeedState } from './seedData.js';

const STORAGE_KEY = 'cartzenSeedStateV1';
const statuses = ['Pending','Confirmed','Processing','Shipped','Out for Delivery','Delivered','Cancelled'];
let memoryState;

function readState() {
  if (memoryState) return memoryState;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    memoryState = saved ? JSON.parse(saved) : initialSeedState();
  } catch { memoryState = initialSeedState(); }
  return memoryState;
}
function saveState(state) {
  memoryState = state;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* demo continues in memory when storage is unavailable */ }
}
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
async function passwordDigest(password, salt) {
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:120000,hash:'SHA-256'},key,256);
  return [...new Uint8Array(bits)].map((b)=>b.toString(16).padStart(2,'0')).join('');
}
function bodyOf(body) {
  if (body instanceof FormData) {
    const values=Object.fromEntries(body.entries());
    if(!body.has('is_active'))values.is_active=false;
    if(!body.has('is_featured'))values.is_featured=false;
    return values;
  }
  if (typeof body === 'string') { try { return JSON.parse(body); } catch { return {}; } }
  return body || {};
}
function sessionOf(s) {
  const count = s.user ? s.cart.reduce((sum, item) => sum + Number(item.quantity), 0) : 0;
  return { user:s.user, csrfToken:'seed-session', cartCount:count,
    wishlistIds:s.user ? [...s.wishlistIds] : [], categories:s.categories };
}
function requireUser(s) { if (!s.user) fail('Sign in to continue.', 401); return s.user; }
function requireStaff(s) { const user = requireUser(s); if (!user.is_staff) fail('Staff access is required.', 403); return user; }
function cartResult(s) {
  const items = s.user ? s.cart.map((item) => ({ ...item, subtotal:(Number(item.unit_price)*item.quantity).toFixed(2) })) : [];
  return { items, count:items.reduce((sum,item)=>sum+item.quantity,0), subtotal:items.reduce((sum,item)=>sum+Number(item.subtotal),0).toFixed(2) };
}
function enrichOrder(order) { return { ...order, statuses }; }
function queryProducts(s, params) {
  let items = s.products.filter((product)=>product.is_active);
  const q=(params.get('q')||'').toLowerCase();
  if(q) items=items.filter((p)=>`${p.name} ${p.brand} ${p.category.name}`.toLowerCase().includes(q));
  if(params.get('category')) items=items.filter((p)=>p.category.code===params.get('category'));
  if(params.get('sale')==='1') items=items.filter((p)=>p.stock>0&&p.discount_percent>0);
  if(params.get('brand')) items=items.filter((p)=>p.brand.toLowerCase().includes(params.get('brand').toLowerCase()));
  if(params.get('min')) items=items.filter((p)=>Number(p.price)>=Number(params.get('min')));
  if(params.get('max')) items=items.filter((p)=>Number(p.price)<=Number(params.get('max')));
  if(params.get('available')==='1') items=items.filter((p)=>p.stock>0);
  const sort=params.get('sort')||'newest';
  if(sort==='price_low') items.sort((a,b)=>Number(a.price)-Number(b.price));
  else if(sort==='price_high') items.sort((a,b)=>Number(b.price)-Number(a.price));
  else if(sort==='rating') items.sort((a,b)=>b.rating-a.rating);
  else if(sort==='popular') items.sort((a,b)=>b.popularity-a.popularity);
  else items.sort((a,b)=>b.id-a.id);
  const count=items.length, pageSize=12, pages=Math.max(1,Math.ceil(count/pageSize));
  const page=Math.min(pages,Math.max(1,Number(params.get('page'))||1));
  return { items:items.slice((page-1)*pageSize,page*pageSize),count,page,pages,categories:s.categories,
    filters:{q:params.get('q')||'',category:params.get('category')||'',brand:params.get('brand')||'',min:params.get('min')||'',max:params.get('max')||'',sale:params.get('sale')==='1',sort,available:params.get('available')==='1'} };
}

export async function seedApi(endpoint, options = {}) {
  const parsed=new URL(endpoint,window.location.origin);
  const path=parsed.pathname.replace(/^\/api(?=\/)/,'').replace(/\/+$/,'')||'/';
  const method=(options.method||'GET').toUpperCase();
  const body=bodyOf(options.body);
  const s=readState();
  const product=(id)=>s.products.find((p)=>String(p.id)===String(id)&&p.is_active);
  const orderForUser=(id)=>s.orders.find((o)=>String(o.id)===String(id)&&o.user_id===s.user?.id);

  if(path==='/session'&&method==='GET') return sessionOf(s);
  if(path==='/auth/login'&&method==='POST') {
    const name=String(body.username||'').trim();
    const password=body.password||body.password1;
    if(!name||!password) fail('Enter your username and password.');
    if(['staff','staff@cartzen.local'].includes(name.toLowerCase())&&password==='cartzen-demo') s.user={id:'demo-staff',username:'staff',name:'Cartzen Staff',email:'staff@cartzen.local',is_staff:true};
    else if(['demo','asha','demo@cartzen.local'].includes(name.toLowerCase())&&password==='cartzen-demo') s.user={id:'demo-customer',username:'demo',name:'Asha',email:'demo@cartzen.local',is_staff:false};
    else {
      const account=(s.accounts||[]).find((item)=>item.username.toLowerCase()===name.toLowerCase()||item.email.toLowerCase()===name.toLowerCase());
      if(!account||await passwordDigest(password,account.salt)!==account.password_digest) fail('That username or password was not recognized.');
      s.user={id:account.id,username:account.username,name:account.first_name,email:account.email,is_staff:false};
    }
    saveState(s); return sessionOf(s);
  }
  if(path==='/auth/register'&&method==='POST') {
    if(!body.username||!body.email||!body.first_name) fail('Please complete your name, email, and username.');
    if((body.password1||'').length<8) fail('Use a password with at least 8 characters.');
    if((body.password1||'')!== (body.password2||'')) fail('The passwords do not match.');
    s.accounts=s.accounts||[];
    if(s.accounts.some((item)=>item.username.toLowerCase()===String(body.username).toLowerCase()||item.email.toLowerCase()===String(body.email).toLowerCase()))fail('An account with that username or email already exists.',409);
    const id=`local-${Date.now()}`,salt=crypto.randomUUID();
    s.accounts.push({id,username:String(body.username),email:String(body.email),first_name:String(body.first_name),salt,password_digest:await passwordDigest(body.password1,salt)});
    s.user={id,username:String(body.username),name:String(body.first_name),email:String(body.email),is_staff:false};
    saveState(s); return sessionOf(s);
  }
  if(path==='/auth/logout'&&method==='POST') { s.user=null; saveState(s); return sessionOf(s); }
  if(path==='/home'&&method==='GET') {
    const available=s.products.filter((p)=>p.is_active&&p.stock>0&&p.discount_percent>0);
    const featured=[...available].sort((a,b)=>b.discount_percent-a.discount_percent).slice(0,5);
    const ids=new Set([...featured,...s.products.filter((p)=>!featured.includes(p)).sort((a,b)=>b.popularity-a.popularity).slice(0,8)].map((p)=>p.id));
    const popular=s.products.filter((p)=>p.is_active&&!featured.includes(p)).sort((a,b)=>b.popularity-a.popularity).slice(0,8);
    const used=new Set([...featured,...popular].map((p)=>p.id));
    const newest=s.products.filter((p)=>p.is_active&&!used.has(p.id)).slice(0,8);
    return {categories:s.categories.filter((c)=>c.is_active!==false),featured,popular,newest,sale_discount:Math.max(0,...available.map((p)=>p.discount_percent))};
  }
  if(path==='/products'&&method==='GET') return queryProducts(s,parsed.searchParams);
  const detailMatch=path.match(/^\/products\/(\d+)$/);
  if(detailMatch&&method==='GET') {
    const p=product(detailMatch[1]); if(!p) fail('Product not found.',404);
    const reviews=s.reviews.filter((r)=>r.product_id===p.id);
    const own=reviews.find((r)=>r.user_id===s.user?.id);
    return {...p,reviews,can_review:s.user?.id==='demo-customer'&&s.orders.some((o)=>o.user_id===s.user.id&&o.status==='Delivered'&&o.items.some((i)=>i.product.id===p.id)),own_review:own||null,related:s.products.filter((other)=>other.category.id===p.category.id&&other.id!==p.id&&other.is_active).slice(0,4)};
  }
  if(path==='/cart'&&method==='GET') { requireUser(s); return cartResult(s); }
  const addMatch=path.match(/^\/cart\/add\/(\d+)$/);
  if(addMatch&&method==='POST') {
    requireUser(s); const p=product(addMatch[1]); if(!p) fail('Product not found.',404);
    const qty=Number(body.quantity||1); if(!Number.isInteger(qty)||qty<1||qty>p.stock) fail('Requested quantity exceeds available stock.',409);
    const item=s.cart.find((i)=>i.product.id===p.id);
    if(item) { if(item.quantity+qty>p.stock) fail('Requested quantity exceeds available stock.',409); item.quantity+=qty; }
    else s.cart.push({id:s.nextId++,product:p,quantity:qty,unit_price:p.selling_price});
    saveState(s); return {...cartResult(s),message:`${p.name} added to your cart.`};
  }
  const cartItemMatch=path.match(/^\/cart\/item\/(\d+)$/);
  if(cartItemMatch&&(method==='PATCH'||method==='DELETE')) {
    requireUser(s); const index=s.cart.findIndex((i)=>String(i.id)===cartItemMatch[1]); if(index<0) fail('Cart item not found.',404);
    if(method==='DELETE'||Number(body.quantity)<1) s.cart.splice(index,1);
    else { const qty=Number(body.quantity); if(qty>s.cart[index].product.stock) fail('Requested quantity exceeds available stock.',409); s.cart[index].quantity=qty; }
    saveState(s); return cartResult(s);
  }
  if(path==='/wishlist'&&method==='GET') { requireUser(s); return {items:s.products.filter((p)=>s.wishlistIds.includes(p.id)&&p.is_active)}; }
  const wishMatch=path.match(/^\/wishlist\/toggle\/(\d+)$/);
  if(wishMatch&&method==='POST') {
    requireUser(s); const p=product(wishMatch[1]); if(!p) fail('Product not found.',404);
    const exists=s.wishlistIds.includes(p.id); s.wishlistIds=exists?s.wishlistIds.filter((id)=>id!==p.id):[...s.wishlistIds,p.id];
    saveState(s); return {added:!exists,wishlistIds:s.wishlistIds,message:exists?'Removed from wishlist.':'Saved to wishlist.'};
  }
  if(path==='/addresses'&&method==='GET') { requireUser(s); return {items:s.addresses.filter((a)=>a.user_id===s.user.id)}; }
  if(path==='/addresses'&&method==='POST') {
    requireUser(s); if(!body.full_name||!body.phone||!body.house||!body.street||!body.city||!body.state||!body.pincode) fail('Please complete all required address fields.');
    if(body.is_default) s.addresses.forEach((a)=>{if(a.user_id===s.user.id)a.is_default=false;});
    const a={...body,id:s.nextId++,user_id:s.user.id,is_default:Boolean(body.is_default)}; s.addresses.push(a); saveState(s); return a;
  }
  const addressMatch=path.match(/^\/addresses\/(\d+)(?:\/default)?$/);
  if(addressMatch&&path.endsWith('/default')&&method==='POST') {
    requireUser(s); const a=s.addresses.find((x)=>String(x.id)===addressMatch[1]&&x.user_id===s.user.id); if(!a) fail('Address not found.',404);
    s.addresses.forEach((x)=>{if(x.user_id===s.user.id)x.is_default=x.id===a.id;}); saveState(s); return a;
  }
  if(addressMatch&&(method==='PUT'||method==='DELETE')) {
    requireUser(s); const i=s.addresses.findIndex((a)=>String(a.id)===addressMatch[1]&&a.user_id===s.user.id); if(i<0) fail('Address not found.',404);
    if(method==='DELETE') s.addresses.splice(i,1); else s.addresses[i]={...s.addresses[i],...body};
    saveState(s); return {ok:true};
  }
  if(path==='/checkout'&&method==='GET') {
    requireUser(s); const cart=cartResult(s), fee=Number(cart.subtotal)>0&&Number(cart.subtotal)<999?79:0;
    return {...cart,delivery_fee:fee.toFixed(2),total:(Number(cart.subtotal)+fee).toFixed(2),addresses:s.addresses.filter((a)=>a.user_id===s.user.id)};
  }
  if(path==='/checkout'&&method==='POST') {
    const user=requireUser(s); if(!s.cart.length) fail('Your cart is empty.',409);
    let address=s.addresses.find((a)=>String(a.id)===String(body.address_id)&&a.user_id===user.id);
    if(!body.address_id) {
      const a=body.address||body;
      if(!a.full_name||!a.phone||!a.house||!a.street||!a.city||!a.state||!a.pincode) fail('Please complete a valid delivery address.');
      address={...a,id:s.nextId++,user_id:user.id,is_default:Boolean(a.is_default)};
      if(address.is_default) s.addresses.forEach((x)=>{if(x.user_id===user.id)x.is_default=false;});
      s.addresses.push(address);
    }
    if(!address) fail('Choose a valid saved address.');
    const subtotal=Number(cartResult(s).subtotal), fee=subtotal<999?79:0, id=s.nextId++, method=['COD','UPI','CARD'].includes(body.payment_method)?body.payment_method:'COD';
    const items=s.cart.map((i)=>({...i,subtotal:(Number(i.unit_price)*i.quantity).toFixed(2)}));
    items.forEach((i)=>{const current=s.products.find((p)=>p.id===i.product.id);if(current)current.stock=Math.max(0,current.stock-i.quantity);i.product.stock=Math.max(0,i.product.stock-i.quantity);});
    const order={id,user_id:user.id,date:new Date().toISOString(),status:method==='COD'?'Confirmed':'Pending',payment_status:'Pending',total:(subtotal+fee).toFixed(2),address:`${address.house}, ${address.street}, ${address.city}, ${address.state} ${address.pincode}`,items,payment:{method,status:'Pending'},delivery:{tracking_number:`DEMO-CZ-${id}`,status:method==='COD'?'Confirmed':'Pending',partner:'CARTZEN Delivery',events:[]}};
    s.orders.unshift(order); s.cart=[]; saveState(s);
    return {order,payment_url:method==='COD'?null:`/orders/${id}/payment/`,redirect:method==='COD'?'/orders/':`/orders/${id}/payment/`};
  }
  if(path==='/orders'&&method==='GET') { const user=requireUser(s); return {items:s.orders.filter((o)=>o.user_id===user.id).map(enrichOrder)}; }
  const cancelMatch=path.match(/^\/orders\/(\d+)\/cancel$/);
  if(cancelMatch&&method==='POST') {
    const o=orderForUser(cancelMatch[1]); if(!o) fail('Order not found.',404);
    if(!['Pending','Confirmed','Processing'].includes(o.status)) fail('This order can no longer be cancelled online.',409);
    o.items.forEach((item)=>{const p=s.products.find((entry)=>entry.id===item.product.id);if(p)p.stock+=item.quantity;});
    o.status='Cancelled';o.payment.status=o.payment.method==='COD'?'Pending':'Cancelled';o.delivery.status='Cancelled';
    o.delivery.events.push({status:'Cancelled',note:'Cancelled in local seed mode.'});saveState(s);return enrichOrder(o);
  }
  if(path==='/dashboard'&&method==='GET') {
    const user=requireUser(s),orders=s.orders.filter((o)=>o.user_id===user.id),spend=orders.filter((o)=>o.status!=='Cancelled').reduce((n,o)=>n+Number(o.total),0);
    return {user,orders:orders.slice(0,5).map(enrichOrder),total_orders:orders.length,pending_orders:orders.filter((o)=>['Pending','Confirmed','Processing'].includes(o.status)).length,delivered_orders:orders.filter((o)=>o.status==='Delivered').length,wishlist_count:s.wishlistIds.length,spending:spend.toFixed(2)};
  }
  if(path==='/help'&&method==='GET') return {title:'How can we help?',sections:[
    {title:'Orders & delivery',body:'Find your recent orders and delivery status in My Orders. Delivery dates and tracking details appear as your order progresses.'},
    {title:'Returns & cancellations',body:'Eligible orders can be cancelled from My Orders before dispatch. For help with a return or refund, contact hello@CARTZEN.example.'},
    {title:'Payments',body:'Cash on Delivery is available. UPI and card flows in this demo are simulated; no real money is charged.'},
    {title:'Account & wishlist',body:'Sign in to manage saved addresses, wishlist items, reviews and order history.'},
  ]};
  const createReviewMatch=path.match(/^\/products\/(\d+)\/reviews$/);
  if(createReviewMatch&&method==='POST') {
    const user=requireUser(s),p=product(createReviewMatch[1]);if(!p)fail('Product not found.',404);
    if(user.id!=='demo-customer'||!s.orders.some((o)=>o.user_id===user.id&&o.status==='Delivered'&&o.items.some((i)=>i.product.id===p.id)))fail('A delivered order is required to leave a verified purchase review.',403);
    if(!body.title||!body.body)fail('Please complete the review fields.');
    let review=s.reviews.find((r)=>r.user_id===user.id&&r.product_id===p.id);
    if(review)Object.assign(review,body);else {review={...body,id:s.nextId++,user_id:user.id,product_id:p.id,customer:user.name,date:new Date().toISOString()};s.reviews.push(review);}
    saveState(s);return {id:review.id,message:'Thank you for sharing your review.'};
  }
  const reviewMatch=path.match(/^\/reviews\/(\d+)$/);
  if(reviewMatch&&(method==='GET'||method==='PUT'||method==='DELETE')) {
    const user=requireUser(s),review=s.reviews.find((r)=>String(r.id)===reviewMatch[1]&&r.user_id===user.id);if(!review)fail('Review not found.',404);
    if(method==='GET')return review;
    if(method==='DELETE')s.reviews=s.reviews.filter((r)=>r.id!==review.id);else Object.assign(review,body);
    saveState(s);return {ok:true};
  }
  const paymentMatch=path.match(/^\/orders\/(\d+)\/payment$/);
  if(paymentMatch&&method==='POST') {
    const o=orderForUser(paymentMatch[1]);if(!o)fail('Order not found.',404);
    if(o.payment.method==='COD')fail('This order uses Cash on Delivery.',409);
    if(o.payment.status!=='Pending')fail('This demo payment has already been processed.',409);
    if(!['success','failure'].includes(body.outcome))fail('Choose a payment outcome.');
    if(o.payment.method==='UPI'&&!body.upi_reference)fail('Enter the demo UPI reference.');
    o.payment.status=body.outcome==='success'?'Paid (demo)':'Failed (demo)';o.payment_status=o.payment.status;
    o.status=body.outcome==='success'?'Confirmed':'Cancelled';o.delivery.status=o.status;
    if(body.outcome==='failure')o.items.forEach((item)=>{const p=s.products.find((entry)=>entry.id===item.product.id);if(p)p.stock+=item.quantity;});
    saveState(s);return {order:enrichOrder(o),message:`Demo payment ${body.outcome==='success'?'succeeded':'failed'}. No money was charged.`};
  }
  if(path==='/staff/dashboard'&&method==='GET') {
    requireStaff(s);return {products_count:s.products.length,categories_count:s.categories.length,customers_count:1,orders_count:s.orders.length,revenue:s.orders.filter((o)=>o.status!=='Cancelled').reduce((a,o)=>a+Number(o.total),0).toFixed(2),pending:s.orders.filter((o)=>['Pending','Confirmed'].includes(o.status)).length};
  }
  if(path==='/staff/products'&&(method==='GET'||method==='POST')) {
    requireStaff(s);
    if(method==='GET')return {items:s.products,categories:s.categories};
    const category=s.categories.find((c)=>String(c.id)===String(body.category));if(!category)fail('Choose a category.');
    const p=makeProduct(s,body,category);s.products.unshift(p);saveState(s);return p;
  }
  const staffProductMatch=path.match(/^\/staff\/products\/(\d+)$/);
  if(staffProductMatch&&(method==='PUT'||method==='DELETE')) {
    requireStaff(s);const p=s.products.find((x)=>String(x.id)===staffProductMatch[1]);if(!p)fail('Product not found.',404);
    if(method==='DELETE'){p.is_active=false;saveState(s);return {ok:true};}
    const category=s.categories.find((c)=>String(c.id)===String(body.category))||p.category;Object.assign(p,makeProduct(s,{...p,...body},category,p.id));saveState(s);return p;
  }
  if(path==='/staff/orders'&&method==='GET') {
    requireStaff(s);return {items:s.orders.map((o)=>({...enrichOrder(o),customer:{id:o.user_id,username:o.user_id==='demo-staff'?'staff':'demo',name:'Demo customer',is_staff:false},partner:o.delivery.partner,payment_method:o.payment.method}))};
  }
  const staffOrderMatch=path.match(/^\/staff\/orders\/(\d+)$/);
  if(staffOrderMatch&&method==='PATCH') {
    requireStaff(s);const o=s.orders.find((x)=>String(x.id)===staffOrderMatch[1]);if(!o)fail('Order not found.',404);
    if(body.status&&body.status!==o.status){const transitions={Pending:['Confirmed','Cancelled'],Confirmed:['Processing','Cancelled'],Processing:['Shipped','Cancelled'],Shipped:['Out for Delivery','Delivered'],'Out for Delivery':['Delivered'],Delivered:[],Cancelled:[]};if(!transitions[o.status]?.includes(body.status))fail('That order status transition is not allowed.',409);if(body.status==='Cancelled')o.items.forEach((item)=>{const p=s.products.find((entry)=>entry.id===item.product.id);if(p)p.stock+=item.quantity;});o.status=body.status;}
    if(body.payment_status&&o.payment.method!=='COD'){o.payment.status=body.payment_status;o.payment_status=body.payment_status;}if(body.partner)o.delivery.partner=body.partner;
    o.delivery.status=o.status;saveState(s);return enrichOrder(o);
  }
  if(path==='/staff/categories'&&(method==='GET'||method==='POST')) {
    requireStaff(s);if(method==='GET')return {items:s.categories};
    const id=body.id,category=id?s.categories.find((c)=>String(c.id)===String(id)):{id:s.nextId++};if(!category)fail('Category not found.',404);
    if(!body.name||!body.code)fail('Category name and code are required.');Object.assign(category,body,{is_active:body.is_active!==false&&body.is_active!=='false'});
    if(!id)s.categories.push(category);saveState(s);return category;
  }
  fail(`No seed-mode handler is configured for ${method} ${path}.`,404);
}

function makeProduct(state,body,category,id=state.nextId++) {
  const price=Number(body.price||body.original_price||0),discount=Number(body.discount_percent||0);
  const upload=typeof File!=='undefined'&&body.image instanceof File&&body.image.size?URL.createObjectURL(body.image):'';
  const image=body.image_url||(typeof body.image==='string'?body.image:'')||upload||'/product-placeholder.svg';
  return {id:Number(id),name:String(body.name||'New product'),brand:String(body.brand||'CARTZEN'),description:String(body.description||''),category,
    price:price.toFixed(2),selling_price:(price*(100-discount)/100).toFixed(2),discount_percent:discount,stock:Number(body.stock||0),
    image,image_url:image,rating:Number(body.rating||4.2),review_count:0,popularity:0,is_featured:body.is_featured===true||body.is_featured==='on',
    is_active:body.is_active===undefined?true:(body.is_active===true||body.is_active==='on'||body.is_active==='true'),created_at:new Date().toISOString()};
}
