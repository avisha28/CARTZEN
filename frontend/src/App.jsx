import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useStore } from './store.jsx';
import { API, seedDataEnabled } from './config/api.js';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const productUrl = (p) => `/product/${p.id}/`;
const toFormData = (form) => Object.fromEntries(new FormData(form).entries());
const fallbackImage = (event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/product-placeholder.svg'; };
const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (window.cartzenGoogleIdentityPromise) return window.cartzenGoogleIdentityPromise;
  window.cartzenGoogleIdentityPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-cartzen-google-identity]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.cartzenGoogleIdentity = 'true';
      document.head.appendChild(script);
    }
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not load. Check your connection and try again.')), { once: true });
  });
  return window.cartzenGoogleIdentityPromise;
}

function PageTitle({ eyebrow, title, children }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{children && <p>{children}</p>}</div>;
}
function Loading() { return <div className="empty-state" role="status" aria-live="polite"><i className="bi bi-arrow-repeat"></i><p>Loading CARTZEN…</p></div>; }
function ErrorPanel({ error }) { return error ? <div className="alert alert-danger" role="alert">{error}</div> : null; }
function useLoad(url) {
  const { api } = useStore();
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const reload = async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try { setState({ data: await api(url), loading: false, error: '' }); }
    catch (e) { setState({ data: null, loading: false, error: e.message }); }
  };
  useEffect(() => { let alive = true; api(url).then((data) => alive && setState({ data, loading: false, error: '' })).catch((e) => alive && setState({ data: null, loading: false, error: e.message })); return () => { alive = false; }; }, [api, url]);
  return { ...state, reload };
}

function Header() {
  const { session, signOut, notify } = useStore();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState(new URLSearchParams(useLocation().search).get('q') || '');
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setDark(next === 'dark');
    try { localStorage.setItem('cartzenTheme', next); } catch (_) {}
  };
  const submitSearch = (event) => { event.preventDefault(); navigate(`/products/${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`); setMenuOpen(false); };
  const logout = async () => {
    try { await signOut(); notify('You are signed out.'); navigate('/'); }
    catch (e) { notify(e.message); }
  };
  return <>
    <div className="topline">Free delivery on orders over ₹999 <span> · </span> Easy 7-day returns</div>
    <header className="site-header">
      <div className="header-main container-fluid">
        <Link className="brand" to="/"><span className="brand-mark"><i className="bi bi-bag-heart-fill"></i></span> CARTZEN<span className="brand-dot">.</span></Link>
        <form className="search" onSubmit={submitSearch}><i className="bi bi-search"></i><input aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products, brands and more"/><button>Search</button></form>
        <div className="header-actions">
          <Link to={session.user ? '/dashboard/' : '/login/'}><i className="bi bi-person"></i><span>{session.user?.name || 'Account'}</span></Link>
          <Link to="/wishlist/"><i className="bi bi-heart"></i><span>Wishlist</span></Link>
          <Link className="cart-link" to="/cart/"><i className="bi bi-bag"></i><span>Cart</span><b>{session.cartCount || 0}</b></Link>
          <button className="theme-toggle" type="button" aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`} aria-pressed={dark} onClick={toggleTheme}><i className={`bi ${dark ? 'bi-sun' : 'bi-moon-stars'}`}></i><span>{dark ? 'Light mode' : 'Dark mode'}</span></button>
          {session.user && <button className="signout-link" type="button" onClick={logout} title="Sign out"><i className="bi bi-box-arrow-right"></i><span>Sign out</span></button>}
          <button className="mobile-menu-toggle" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}><i className={`bi ${menuOpen ? 'bi-x-lg' : 'bi-list'}`}></i></button>
        </div>
      </div>
      <nav className={`nav-strip ${menuOpen ? 'menu-open' : ''}`}><div className="container-fluid nav-inner">
        <Link to="/products/" onClick={() => setMenuOpen(false)}>Shop all</Link><Link to="/products/?sort=popular" onClick={() => setMenuOpen(false)}>Bestsellers</Link><Link to="/products/?sort=newest" onClick={() => setMenuOpen(false)}>New arrivals</Link><Link to="/products/?sort=price_low" onClick={() => setMenuOpen(false)}>Under ₹2,000</Link><Link to="/orders/" onClick={() => setMenuOpen(false)}>My orders</Link>
        <div className="nav-categories">{session.categories.map((c) => <Link key={c.id} to={`/category/${c.code}/`} onClick={() => setMenuOpen(false)}>{c.name}</Link>)}</div>
      </div></nav>
    </header>
  </>;
}

function Footer() {
  const [joined,setJoined]=useState(false);
  return <footer><div className="container footer-grid"><div><Link className="brand footer-brand" to="/">CARTZEN<span className="brand-dot">.</span></Link><p>Good finds for everyday life. Curated with care, delivered with a smile.</p></div><div><b>Explore</b><Link to="/products/">All products</Link><Link to="/wishlist/">Your wishlist</Link><Link to="/orders/">Track an order</Link><Link to="/help/">Cancellations, refunds &amp; FAQs</Link></div><div><b>Help</b><span>hello@CARTZEN.example</span><span>Mon–Sat · 9am–6pm</span><span>Made for everyday India</span></div><div><b>Get the good stuff</b><p>New finds, lovely deals, once in a while.</p>{joined?<p role="status">Thanks! Newsletter signup is not connected in this demo.</p>:<form className="newsletter" onSubmit={(e) => { e.preventDefault(); setJoined(true); }}><label className="visually-hidden" htmlFor="newsletter-email">Your email address</label><input id="newsletter-email" type="email" required placeholder="Your email address"/><button>Join</button></form>}</div></div><div className="copyright">© 2026 CARTZEN · A demo shopping experience</div></footer>;
}

function ProductCard({ product }) {
  const { api, session, setSession, notify } = useStore();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const wished = session.wishlistIds?.includes(product.id);
  const toggleWish = async () => {
    if (!session.user) { notify('Sign in to save items to your wishlist.'); navigate('/login/'); return; }
    try {
      const data = await api(API.wishlistToggle(product.id), { method: 'POST' });
      setSession((old) => ({ ...old, wishlistIds: data.wishlistIds }));
      notify(data.message);
    } catch (e) { notify(e.message); }
  };
  const addToCart = async () => {
    if (!session.user) { notify('Sign in to add items to your cart.'); navigate('/login/'); return; }
    setBusy(true);
    try {
      const data = await api(API.cartAdd(product.id), { method: 'POST', body: { quantity: 1 } });
      notify(data.message || 'Added to your cart!');
    } catch (e) { notify(e.message); }
    finally { setBusy(false); }
  };
  return <article className="product-card">
    <Link className="product-image" to={productUrl(product)}><img loading="lazy" src={product.image} alt={product.name} onError={fallbackImage}/>{product.discount_percent > 0 && <span className="discount-pill">{product.discount_percent}% off</span>}</Link>
    <form className="heart-form" onSubmit={(e) => { e.preventDefault(); toggleWish(); }}><button type="submit" className={wished ? 'is-wishlisted' : ''} aria-label={`${wished ? 'Remove' : 'Add'} ${product.name} ${wished ? 'from' : 'to'} wishlist`} aria-pressed={!!wished}><svg className="wishlist-heart" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={wished ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" /></svg></button></form>
    <div className="product-info"><small>{product.brand} · {product.category?.name}</small><Link className="product-name" to={productUrl(product)}>{product.name}</Link>
      <span className="rating"><i className="bi bi-star-fill"></i> {Number(product.rating || 0).toFixed(1)} <small>({product.review_count || 0} reviews)</small></span>
      <div className="price-line"><b>{money(product.selling_price)}</b>{product.discount_percent > 0 && <del>{money(product.price)}</del>}</div>
      <form className="cart-add-form" onSubmit={(e) => { e.preventDefault(); addToCart(); }}><button className={`add-button ${busy ? 'is-adding' : ''}`} type="submit" disabled={!product.stock || busy} aria-busy={busy}><i className={`bi ${busy ? 'bi-arrow-repeat' : product.stock ? 'bi-bag-plus' : 'bi-x-circle'}`}></i> {busy ? 'Adding…' : product.stock ? 'Add to Cart' : 'Sold out'}</button></form>
    </div>
  </article>;
}

function ProductGrid({ items }) {
  return <div className="product-grid">{items?.length ? items.map((p) => <ProductCard key={p.id} product={p}/>) : <div className="empty-state"><i className="bi bi-search"></i><h3>No finds just yet</h3><p>Try another search or browse all products.</p></div>}</div>;
}

function HomePage() {
  const { data, loading, error } = useLoad(API.home);
  const promoRef = useRef(null);
  const [promoIndex, setPromoIndex] = useState(0);
  const [promoPaused, setPromoPaused] = useState(false);
  const [promoVisible, setPromoVisible] = useState(false);
  const categories = data?.categories?.slice(0, 5) || [];
  const products = [...(data?.featured || []), ...(data?.popular || []), ...(data?.newest || [])]
    .filter((product, index, all) => all.findIndex((item) => item.id === product.id) === index)
    .slice(0, 7);
  const promoSlides = [];
  for (let i = 0; i < Math.max(categories.length, products.length); i += 1) {
    const category = categories[i];
    const product = products[i];
    if (category) promoSlides.push({ key: `category-${category.id}`, kind: 'category', title: category.name, detail: category.description || 'Explore the collection', image: category.image_url || '/product-placeholder.svg', href: `/category/${category.code}/` });
    if (product) promoSlides.push({ key: `product-${product.id}`, kind: 'product', title: product.name, detail: `${product.brand} · ${money(product.selling_price)}`, image: product.image, href: productUrl(product) });
  }
  const movePromo = (direction) => setPromoIndex((index) => (index + direction + promoSlides.length) % promoSlides.length);
  useEffect(() => {
    if (loading || !promoRef.current) return undefined;
    if (!('IntersectionObserver' in window)) { setPromoVisible(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => setPromoVisible(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(promoRef.current);
    return () => observer.disconnect();
  }, [loading]);
  useEffect(() => {
    if (loading || promoPaused || !promoVisible || promoSlides.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => setPromoIndex((index) => (index + 1) % promoSlides.length), 4200);
    return () => window.clearInterval(timer);
  }, [loading, promoPaused, promoVisible, promoSlides.length]);
  if (loading) return <Loading/>;
  const activePromo = promoSlides.length ? promoSlides[promoIndex % promoSlides.length] : null;
  return <>
    <ErrorPanel error={error}/>
    <section className={`hero ${data?.sale_discount ? 'hero-with-sale' : ''}`}>
      <div className="hero-copy"><span className="eyebrow">THE EVERYDAY EDIT</span><h1>Good finds for<br/><em>your everyday.</em></h1><p>Discover thoughtful picks, everyday essentials and little things that make life better.</p>
        <div className="hero-actions"><Link className="btn-primary" to="/products/">Shop now <i className="bi bi-arrow-right"></i></Link><Link className="btn-secondary" to="/products/">Explore products</Link></div>
        <div className="hero-proof"><span><i className="bi bi-truck"></i> Free delivery ₹999+</span><span><i className="bi bi-arrow-repeat"></i> Easy returns</span><span><i className="bi bi-shield-check"></i> Secure checkout</span></div>
      </div>
      {data?.sale_discount ? <SaleVisual discount={data.sale_discount}/> : <div className="hero-art"><div className="hero-photo"><img src="https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=1100&q=85" alt="Colourful shopping bags and packages" onError={fallbackImage}/></div></div>}
    </section>
    {!!data?.featured?.length && <section className="section-pad home-products"><SectionHeading eyebrow="A FEW GOOD FINDS" title={<>Featured <em>for you.</em></>} note="Thoughtful picks from across the shop." link="/products/?sort=popular"/><ProductGrid items={data.featured}/></section>}
    <section className="category-section section-pad"><SectionHeading eyebrow="A LITTLE BIT OF EVERYTHING" title={<>Find your kind of <em>good.</em></>} note="Explore collections made for all the little moments." link="/products/"/><div className="category-grid">{data?.categories?.map((c, i) => <Link className="category-tile" key={c.id} to={`/category/${c.code}/`}>{c.image_url ? <img className="category-image" src={c.image_url} alt={c.name} loading="lazy" onError={fallbackImage}/> : <img className="category-image" src="/product-placeholder.svg" alt={c.name}/>}<span className="category-overlay"><span className="category-icon"><i className="bi bi-arrow-up-right"></i></span><b>{c.name}</b><small>Explore collection <i className="bi bi-arrow-up-right"></i></small></span></Link>)}</div></section>
    <section className="promo-band" ref={promoRef} onMouseEnter={() => setPromoPaused(true)} onMouseLeave={() => setPromoPaused(false)} onFocusCapture={() => setPromoPaused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPromoPaused(false); }}>
      <div className="promo-copy"><span className="eyebrow">YOUR EVERYDAY SHOPPING DESTINATION</span><h2>Discover something<br/>new today.</h2><Link to="/products/?sort=popular" className="btn-light">Explore products <i className="bi bi-arrow-right"></i></Link></div>
      <div className="promo-showcase" aria-roledescription="carousel" aria-label="Explore categories and products">
        {activePromo && <Link key={activePromo.key} to={activePromo.href} className={`promo-slide promo-slide-${activePromo.kind}`} aria-label={`${activePromo.kind === 'category' ? 'Browse category' : 'View product'}: ${activePromo.title}`}>
          <img src={activePromo.image} alt="" onError={fallbackImage}/><span className="promo-slide-shade" aria-hidden="true"></span><span className="promo-slide-caption"><small>{activePromo.kind === 'category' ? 'EXPLORE CATEGORY' : 'FEATURED FIND'}</small><b>{activePromo.title}</b><span>{activePromo.detail}</span></span>
        </Link>}
        {promoSlides.length > 1 && <div className="promo-controls"><span aria-live="off">{String((promoIndex % promoSlides.length) + 1).padStart(2, '0')} / {String(promoSlides.length).padStart(2, '0')}</span><button type="button" aria-label="Previous category or product" onClick={() => movePromo(-1)}><i className="bi bi-arrow-left"></i></button><button type="button" aria-label="Next category or product" onClick={() => movePromo(1)}><i className="bi bi-arrow-right"></i></button></div>}
      </div>
      <div className="promo-stamp">MADE FOR<br/><b>YOUR EVERYDAY</b><br/>♡</div>
    </section>
    {!!data?.popular?.length && <section className="section-pad home-products"><SectionHeading eyebrow="THE CROWD FAVOURITES" title={<>Bestselling <em>finds.</em></>} note="Popular picks customers keep coming back to." link="/products/?sort=popular"/><ProductGrid items={data.popular}/></section>}
    <section className="feature-row"><div><i className="bi bi-box-seam"></i><b>Thoughtfully picked</b><span>Everyday favourites from brands you’ll love.</span></div><div><i className="bi bi-heart"></i><b>A little more personal</b><span>Build your wishlist and come back anytime.</span></div><div><i className="bi bi-arrow-repeat"></i><b>Easy does it</b><span>Simple checkout and easy returns.</span></div></section>
    {!!data?.newest?.length && <section className="section-pad home-products"><SectionHeading eyebrow="JUST LANDED" title={<>Fresh to the <em>shelves.</em></>} note="Take a look at the latest additions." link="/products/?sort=newest"/><ProductGrid items={data.newest}/></section>}
  </>;
}

function SaleVisual({ discount }) {
  return <div className="hero-art hero-sale-scene" aria-label={`CARTZEN discounts up to ${discount} percent on selected products`}><div className="sale-showcase">
    <div className="sale-light" aria-hidden="true"></div><span className="sale-string sale-string-one" aria-hidden="true"><b>SALE</b></span><span className="sale-string sale-string-two" aria-hidden="true"><b>SALE</b></span>
    <span className="sale-sparkle sparkle-one" aria-hidden="true">✦</span><span className="sale-sparkle sparkle-two" aria-hidden="true">✧</span><span className="sale-sparkle sparkle-three" aria-hidden="true">✦</span>
    <span className="sale-float sale-float-one" aria-hidden="true">GOOD FINDS <i className="bi bi-stars"></i></span><span className="sale-float sale-float-two" aria-hidden="true"><i className="bi bi-check-circle-fill"></i> Selected items</span>
    <div className="sale-copy"><span className="sale-kicker">CARTZEN · THE SALE EDIT</span><div className="sale-number"><strong>{discount}<small>%</small></strong><b>OFF</b></div><p>On selected finds</p><Link className="sale-cta" to="/products/?sale=1">Explore Sale <i className="bi bi-arrow-right"></i></Link></div>
    <div className="gift-scene" aria-hidden="true"><span className="gift-shadow"></span><div className="gift-bow"><i></i><i></i></div><div className="gift-box"><span className="gift-ribbon gift-ribbon-v"></span><span className="gift-ribbon gift-ribbon-h"></span></div></div>
  </div></div>;
}

function SectionHeading({ eyebrow, title, note, link }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{note && <p>{note}</p>}</div>{link && <Link className="text-link" to={link}>Explore products <i className="bi bi-arrow-right"></i></Link>}</div>;
}

function ProductsPage() {
  const location = useLocation();
  const { code } = useParams();
  const params = new URLSearchParams(location.search);
  if (code && !params.has('category')) params.set('category', code);
  const apiSearch = params.toString() ? `?${params}` : '';
  const [form, setForm] = useState({ ...Object.fromEntries(params.entries()), ...(code ? { category:code } : {}) });
  const { data, loading, error } = useLoad(`${API.products}${apiSearch}`);
  const navigate = useNavigate();
  useEffect(() => setForm({ ...Object.fromEntries(new URLSearchParams(location.search).entries()), ...(code ? { category:code } : {}) }), [location.search, code]);
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const submit = (e) => { e.preventDefault(); const q = new URLSearchParams(); Object.entries(form).forEach(([k, v]) => { if (v && !(k === 'available' && v === 'false')) q.set(k, v); }); navigate(`/products/${q.toString() ? `?${q}` : ''}`); };
  if (loading) return <Loading/>;
  return <div className="page-wrap products-page"><PageTitle eyebrow={data?.filters?.sale ? 'THE CARTZEN SALE' : 'THE SHOP'} title={data?.filters?.sale ? <>Good finds, <em>better prices.</em></> : <>Find something <em>lovely.</em></>}>
    {data?.filters?.sale ? `${data.count} in-stock products with current configured discounts.` : `${data?.count || 0} thoughtfully picked finds, just for you.`}</PageTitle><ErrorPanel error={error}/>
    <form className="filter-bar product-filter-bar" onSubmit={submit} aria-label="Filter products">
      <div className="filter-search"><i className="bi bi-search" aria-hidden="true"></i><input value={form.q || ''} onChange={(e) => set('q', e.target.value)} placeholder="Search products or brands" aria-label="Search products or brands"/></div>
      <select className="filter-category" value={form.category || ''} onChange={(e) => set('category', e.target.value)} aria-label="Category"><option value="">All categories</option>{data?.categories?.map((c) => <option value={c.code} key={c.id}>{c.name}</option>)}</select>
      <input className="filter-brand" value={form.brand || ''} onChange={(e) => set('brand', e.target.value)} placeholder="Brand" aria-label="Brand"/><input className="filter-price" type="number" value={form.min || ''} onChange={(e) => set('min', e.target.value)} placeholder="Min ₹" aria-label="Minimum price"/><input className="filter-price" type="number" value={form.max || ''} onChange={(e) => set('max', e.target.value)} placeholder="Max ₹" aria-label="Maximum price"/>
      <select className="filter-sort" value={form.sort || 'newest'} onChange={(e) => set('sort', e.target.value)} aria-label="Sort products"><option value="newest">Newest</option><option value="popular">Popular</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="rating">Top rated</option></select>
      <label className="filter-stock"><input type="checkbox" checked={form.available === '1'} onChange={(e) => set('available', e.target.checked ? '1' : '')}/> <span>In stock</span></label><button className="btn-primary">Apply filters</button><Link className="text-link" to="/products/">Clear</Link>
    </form>
    <p className="result-note">Showing {data?.items?.length || 0} of {data?.count || 0} finds</p><ProductGrid items={data?.items}/>
    {(data?.pages || 0) > 1 && <nav className="pagination-row"><button disabled={data.page <= 1} onClick={() => { const p = new URLSearchParams(location.search); p.set('page', data.page - 1); navigate(`/products/?${p}`); }}>← Previous</button><span>Page {data.page} of {data.pages}</span><button disabled={data.page >= data.pages} onClick={() => { const p = new URLSearchParams(location.search); p.set('page', data.page + 1); navigate(`/products/?${p}`); }}>Next →</button></nav>}
  </div>;
}

function ProductPage() {
  const { id } = useParams();
  const { data, loading, error } = useLoad(API.product(id));
  const { api, notify } = useStore();
  const [busy, setBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const navigate = useNavigate();
  if (loading) return <Loading/>;
  if (error) return <div className="page-wrap detail-page"><ErrorPanel error={error}/></div>;
  const add = async () => { setBusy(true); try { const result = await api(API.cartAdd(data.id), { method: 'POST', body: { quantity: Number(document.querySelector('#detail-quantity')?.value || 1) } }); notify(result.message); } catch (e) { notify(e.message); if (e.status === 401) navigate('/login/'); } finally { setBusy(false); } };
  const submitReview = async (e) => { e.preventDefault(); setReviewError(''); try { const body = toFormData(e.currentTarget); await api(API.productReviews(data.id), { method: 'POST', body }); notify('Thank you for sharing your review.'); navigate(0); } catch (err) { setReviewError(err.message); } };
  return <><div className="page-wrap detail-page detail-layout"><div className="detail-image"><img src={data.image} alt={data.name} onError={fallbackImage}/></div><div className="detail-copy"><span className="eyebrow">{data.category.name} · {data.brand}</span><h1>{data.name}</h1><div className="rating"><i className="bi bi-star-fill"></i> {data.rating.toFixed(1)} <small>{data.review_count} reviews</small></div><div className="detail-price"><b>{money(data.selling_price)}</b>{data.discount_percent > 0 && <del>{money(data.price)}</del>}{data.discount_percent > 0 && <span className="discount-pill">{data.discount_percent}% off</span>}</div><p>{data.description}</p><p className="stock-note">{data.stock ? <><i className="bi bi-check-circle-fill"></i> In stock · {data.stock} available</> : 'Currently unavailable'}</p><div className="detail-actions"><input id="detail-quantity" aria-label="Quantity" type="number" min="1" max={data.stock} defaultValue="1"/><button type="button" className="btn-primary" disabled={!data.stock || busy} onClick={add}>{busy ? 'Adding…' : <><i className="bi bi-bag-plus"></i> Add to Cart</>}</button></div><div className="delivery-note"><i className="bi bi-truck"></i><span><b>Good things, delivered.</b><br/>Free delivery on orders over ₹999. Easy 7-day returns.</span></div></div></div>
    <section className="page-wrap reviews-section"><SectionHeading eyebrow="REAL CARTZEN STORIES" title={<>What people <em>think.</em></>} note={`★ ${data.rating.toFixed(1)} · ${data.review_count} reviews`}/>
      {data.own_review ? <div className="review-own-note">You’ve reviewed this item. <Link to={`/reviews/${data.own_review.id}/edit/`}>Edit your review</Link></div> : data.can_review && <form className="review-form" onSubmit={submitReview}><h3>Write a review</h3><ErrorPanel error={reviewError}/><label>Rating<select name="rating" required defaultValue="5">{[5,4,3,2,1].map((n)=><option value={n} key={n}>{n} stars</option>)}</select></label><label>Title<input name="title" maxLength="120" required/></label><label>Your review<textarea name="body" maxLength="1000" required/></label><button className="btn-primary">Submit review</button></form>}
      <div className="review-list">{data.reviews.map((review)=><article className="review-card" key={review.id}><b>{'★'.repeat(review.rating)} {review.title}</b><p>{review.body}</p><small>{review.customer} · {new Date(review.date).toLocaleDateString()}</small></article>)}</div>
    </section>{data.related.length > 0 && <section className="section-pad home-products"><SectionHeading eyebrow="YOU MAY ALSO LIKE" title={<>More from this <em>collection.</em></>}/><ProductGrid items={data.related}/></section>}</>;
}

function CartPage() {
  const { data, loading, error, reload } = useLoad(API.cart);
  const { api, notify } = useStore();
  const [quantities,setQuantities]=useState({});
  const update = async (item, quantity) => { try { await api(API.cartItem(item.id), { method: 'PATCH', body: { quantity } }); await reload(); } catch (e) { notify(e.message); } };
  const remove = async (item) => { try { await api(API.cartItem(item.id), { method: 'DELETE' }); notify('Item removed from your cart.'); await reload(); } catch (e) { notify(e.message); } };
  if (loading) return <Loading/>;
  return <div className="page-wrap cart-page"><PageTitle eyebrow="YOUR CART" title={<>Your good finds, <em>together.</em></>} children={`${data?.count || 0} items in your cart`}/><ErrorPanel error={error}/>
    {!data?.items?.length ? <div className="empty-state"><i className="bi bi-bag"></i><h2>Your cart is waiting</h2><p>Find something lovely to add.</p><Link className="btn-primary" to="/products/">Continue shopping</Link></div> : <div className="cart-layout"><div className="cart-items">{data.items.map((item)=><article className="cart-item" key={item.id}><img src={item.product.image} alt={item.product.name} onError={fallbackImage}/><div className="cart-item-info"><small>{item.product.brand} · {item.product.category.name}</small><h3><Link to={productUrl(item.product)}>{item.product.name}</Link></h3><b>{money(item.unit_price)}</b><div className="qty-form"><label>Qty <input type="number" min="1" max={item.product.stock} value={quantities[item.id] ?? item.quantity} onChange={(e)=>setQuantities((old)=>({...old,[item.id]:e.target.value}))} onBlur={(e)=>{const qty=Number(e.target.value);if(qty>0&&qty<=item.product.stock&&qty!==item.quantity)update(item,qty);else if(qty<1||qty>item.product.stock)setQuantities((old)=>({...old,[item.id]:item.quantity}));}}/></label><button type="button" className="remove-button" onClick={() => remove(item)}>Remove</button></div></div><div className="cart-subtotal">{money(item.subtotal)}</div></article>)}</div><aside className="summary-card"><h3>Order summary</h3><div><span>Subtotal</span><b>{money(data.subtotal)}</b></div><div><span>Delivery</span><b>{Number(data.subtotal) >= 999 ? 'Free' : money(79)}</b></div><div className="summary-total"><span>Total</span><b>{money(Number(data.subtotal) + (Number(data.subtotal) < 999 ? 79 : 0))}</b></div><Link className="btn-primary" to="/checkout/">Proceed to checkout</Link><p>Secure checkout · Easy 7-day returns</p></aside></div>}
  </div>;
}

function WishlistPage() {
  const { data, loading, error } = useLoad(API.wishlist);
  if (!loading && error) return <div className="page-wrap wishlist-page"><PageTitle eyebrow="YOUR WISHLIST" title={<>Saved for <em>later.</em></>}/><ErrorPanel error={error}/><Link to="/login/" className="btn-primary">Sign in</Link></div>;
  if (loading) return <Loading/>;
  return <div className="page-wrap wishlist-page"><PageTitle eyebrow="YOUR WISHLIST" title={<>Saved for <em>later.</em></>} children={`${data.items.length} items saved`}/><ProductGrid items={data.items}/></div>;
}

function AuthPage({ register = false }) {
  const { api, updateSession, notify } = useStore();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleButton = useRef(null);
  const finishGoogleSignIn = async (response) => {
    if (!response?.credential) { setError('Google did not return a sign-in token. Please try again.'); return; }
    setError(''); setGoogleLoading(true);
    try {
      const data = await api(API.google, { method: 'POST', body: { credential: response.credential } });
      updateSession({ user: data.user, csrfToken: data.csrfToken, cartCount: data.cartCount, wishlistIds: data.wishlistIds });
      notify(register ? 'Your Google account is ready.' : 'Welcome back.');
      navigate('/');
    } catch (err) { setError(err.message); }
    finally { setGoogleLoading(false); }
  };
  useEffect(() => {
    if (!googleClientId || seedDataEnabled || !googleButton.current) return undefined;
    let active = true;
    loadGoogleIdentityScript().then(() => {
      if (!active || !googleButton.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: googleClientId, callback: finishGoogleSignIn });
      window.google.accounts.id.renderButton(googleButton.current, { type: 'standard', theme: 'outline', size: 'large', text: register ? 'signup_with' : 'signin_with', shape: 'rectangular', logo_alignment: 'left', width: Math.min(400, googleButton.current.clientWidth || 400) });
    }).catch((err) => { if (active) setError(err.message); });
    return () => { active = false; if (googleButton.current) googleButton.current.innerHTML = ''; };
  }, [api, navigate, notify, register, updateSession]);
  const submit = async (e) => { e.preventDefault(); setError(''); try { const data = await api(register ? API.register : API.login, { method: 'POST', body: toFormData(e.currentTarget) }); updateSession({ user: data.user, csrfToken: data.csrfToken, cartCount:data.cartCount, wishlistIds:data.wishlistIds, categories:data.categories }); notify(register ? 'Welcome! Your account is ready.' : 'Welcome back.'); navigate('/'); } catch (err) { setError(err.message); } };
  return <div className="auth-wrap"><section className="auth-card"><span className="eyebrow">{register ? 'JOIN CARTZEN' : 'WELCOME BACK'}</span><h1>{register ? <>Find your <em>everyday.</em></> : <>Come on <em>in.</em></>}</h1><p>{register ? 'Create an account to save finds and follow orders.' : 'Good to see you again.'}</p><ErrorPanel error={error}/><form onSubmit={submit}>
    {register && <><label>First name<input name="first_name" required autoComplete="given-name"/></label><label>Email<input name="email" type="email" required autoComplete="email"/></label><label>Phone (optional)<input name="phone" autoComplete="tel"/></label></>}
    <label>Username<input name="username" required autoComplete="username"/></label><label>Password<input name={register ? 'password1' : 'password'} type="password" required autoComplete={register ? 'new-password' : 'current-password'}/></label>{register && <label>Confirm password<input name="password2" type="password" required autoComplete="new-password"/></label>}
    {!register && seedDataEnabled && <small className="seed-login-hint">Local demo sign-in: <b>demo</b> / <b>cartzen-demo</b> · Staff: <b>staff</b> / <b>cartzen-demo</b></small>}
    <button className="btn-primary">{register ? 'Create account' : 'Sign in'} <i className="bi bi-arrow-right"></i></button>
  </form><div className="auth-divider"><span>or continue with</span></div>{googleClientId && !seedDataEnabled ? <div className={`google-signin-slot${googleLoading ? ' is-loading' : ''}`} ref={googleButton} aria-label={register ? 'Sign up with Google' : 'Sign in with Google'} /> : <><button type="button" className="google-config-button" disabled aria-describedby="google-setup-hint"><span className="google-letter" aria-hidden="true">G</span>{register ? 'Sign up with Google' : 'Continue with Google'}</button><small className="google-setup-hint" id="google-setup-hint">{seedDataEnabled ? 'Switch off demo mode and connect the Django backend to use Google sign-in.' : 'Add the same Google Web Client ID as GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID to enable this option.'}</small></>}<p className="auth-bottom">{register ? <>Already have an account? <Link to="/login/">Sign in</Link></> : <>New around here? <Link to="/register/">Create an account</Link></>}</p></section></div>;
}

function CheckoutPage() {
  const { data, loading, error } = useLoad(API.checkout);
  const { api, notify } = useStore();
  const navigate = useNavigate();
  const [addressId, setAddressId] = useState('');
  const [payment, setPayment] = useState('COD');
  const [formError, setFormError] = useState('');
  if (loading) return <Loading/>;
  if (error) return <div className="page-wrap"><ErrorPanel error={error}/><Link to="/cart/">Return to cart</Link></div>;
  const submit = async (e) => { e.preventDefault(); setFormError(''); const form = e.currentTarget; const body = { payment_method: payment, address_id: addressId || undefined }; if (!addressId) body.address = toFormData(form); try { const result = await api(API.checkout, { method: 'POST', body }); notify('Order placed.'); navigate(result.redirect); } catch (err) { setFormError(err.message); } };
  return <div className="page-wrap"><PageTitle eyebrow="SECURE CHECKOUT" title={<>Almost <em>yours.</em></>}/><ErrorPanel error={formError}/><form className="checkout-layout" onSubmit={submit}><div className="checkout-main">
    <section className="checkout-card"><h2><span>1</span> Delivery address</h2>{data.addresses.length > 0 && <label>Saved address<select value={addressId} onChange={(e) => setAddressId(e.target.value)}><option value="">Add a new address</option>{data.addresses.map((a)=><option key={a.id} value={a.id}>{a.full_name} · {a.city}{a.is_default ? ' (Default)' : ''}</option>)}</select></label>}
      {!addressId && <div className="form-grid">{[['full_name','Full name'],['phone','Phone'],['house','House / building'],['street','Street'],['landmark','Landmark'],['city','City'],['state','State'],['pincode','PIN code']].map(([name,label])=><label key={name}>{label}<input name={name} required maxLength={name==='phone'?20:undefined}/></label>)}<label>Address type<select name="address_type"><option>Home</option><option>Work</option><option>Other</option></select></label><label className="check-label"><input type="checkbox" name="is_default"/> Save as default</label></div>}
    </section><section className="checkout-card"><h2><span>2</span> Payment</h2>{[['COD','Cash on Delivery'],['UPI','UPI (simulated)'],['CARD','Card (simulated)']].map(([value,label])=><label className={`payment-option ${payment===value?'selected':''}`} key={value}><input type="radio" name="payment_method" value={value} checked={payment===value} onChange={() => setPayment(value)}/><span>{label}<small>{value==='COD'?'Pay when your order arrives':'Demo only — no money will be charged'}</small></span></label>)}</section>
  </div><aside className="summary-card"><h3>Your order</h3>{data.items.map((i)=><div key={i.id}><span>{i.product.name} × {i.quantity}</span><b>{money(i.subtotal)}</b></div>)}<div><span>Subtotal</span><b>{money(data.subtotal)}</b></div><div><span>Delivery</span><b>{Number(data.delivery_fee) ? money(data.delivery_fee) : 'Free'}</b></div><div className="summary-total"><span>Total</span><b>{money(data.total)}</b></div><button className="btn-primary">Place order</button><p>Secure checkout · Demo payments only</p></aside></form></div>;
}

function OrdersPage() {
  const { data, loading, error, reload } = useLoad(API.orders);
  const { api, notify } = useStore();
  const cancel = async (order) => { if (!window.confirm(`Cancel order #${order.id}?`)) return; try { await api(API.cancelOrder(order.id), { method: 'POST' }); notify('Order cancelled.'); reload(); } catch (e) { notify(e.message); } };
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><PageTitle eyebrow="YOUR ORDERS" title={<>Good things, <em>on the way.</em></>}/><ErrorPanel error={error||'Orders could not be loaded.'}/><Link to="/">Return home</Link></div>;
  return <div className="page-wrap"><PageTitle eyebrow="YOUR ORDERS" title={<>Good things, <em>on the way.</em></>} children={`${data.items.length} orders`}/><ErrorPanel error={error}/>{data.items.length ? data.items.map((o)=><article className="order-card" key={o.id}><header><div><small>Order #{o.id} · {new Date(o.date).toLocaleDateString()}</small><h3>{o.status}</h3></div><b>{money(o.total)}</b></header><div className="order-products">{o.items.map((i)=><span key={i.id}>{i.product.name} × {i.quantity}</span>)}</div><footer><span>{o.delivery?.tracking_number} · {o.delivery?.partner}</span><span>Payment: {o.payment?.status}</span></footer>{o.delivery?.events?.length > 0 && <div className="delivery-timeline">{o.delivery.events.map((ev,i)=><p key={`${ev.status}-${i}`}><i className="bi bi-check-circle-fill"></i> <b>{ev.status}</b> · {ev.note}</p>)}</div>}{['Pending','Confirmed','Processing'].includes(o.status) && <div className="cancel-order-form"><button className="cancel-order-button" onClick={()=>cancel(o)}>Cancel order</button></div>}{o.payment && ['UPI','CARD'].includes(o.payment.method) && o.payment.status==='Pending' && <Link className="btn-primary payment-link" to={`/orders/${o.id}/payment/`}>Complete demo payment</Link>}</article>) : <div className="empty-state"><i className="bi bi-box-seam"></i><h2>No orders yet</h2><Link className="btn-primary" to="/products/">Explore products</Link></div>}</div>;
}

function DashboardPage() {
  const { data, loading, error } = useLoad(API.dashboard);
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><PageTitle eyebrow="YOUR CARTZEN" title={<>Your <em>dashboard.</em></>}/><ErrorPanel error={error||'Your dashboard could not be loaded.'}/><Link to="/login/">Sign in</Link></div>;
  return <div className="page-wrap"><PageTitle eyebrow="YOUR CARTZEN" title={<>Hello, <em>{data.user.name}.</em></>} children="Your orders, saved finds and account details in one place."/><ErrorPanel error={error}/><div className="stats-grid">{[['ORDERS',data.total_orders],['IN PROGRESS',data.pending_orders],['DELIVERED',data.delivered_orders],['WISHLIST',data.wishlist_count],['SPENDING',money(data.spending)]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b></div>)}</div><nav className="dashboard-links"><Link to="/orders/">My orders</Link><Link to="/addresses/">Saved addresses</Link><Link to="/wishlist/">Wishlist</Link><Link to="/help/">Help center</Link></nav><h2 className="dashboard-section-title">Recent orders</h2>{data.orders.map((o)=><article className="order-card" key={o.id}><header><div><small>Order #{o.id} · {new Date(o.date).toLocaleDateString()}</small><h3>{o.status}</h3></div><b>{money(o.total)}</b></header><div className="order-products">{o.items.map((i)=><span key={i.id}>{i.product.name} × {i.quantity}</span>)}</div></article>)}</div>;
}

function AddressesPage() {
  const { data, loading, error, reload } = useLoad(API.addresses);
  const { api, notify } = useStore();
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><PageTitle eyebrow="YOUR ACCOUNT" title={<>Saved <em>addresses.</em></>}/><ErrorPanel error={error||'Addresses could not be loaded.'}/><Link to="/login/">Sign in</Link></div>;
  const save = async (e) => { e.preventDefault(); setFormError(''); const body = toFormData(e.currentTarget); body.is_default = e.currentTarget.elements.is_default.checked; try { await api(editing ? API.address(editing.id) : API.addresses, { method: editing ? 'PUT' : 'POST', body }); setEditing(null); notify('Address saved.'); reload(); } catch (err) { setFormError(err.message); } };
  const remove = async (a) => { try { await api(API.address(a.id), { method: 'DELETE' }); notify('Address deleted.'); reload(); } catch (e) { notify(e.message); } };
  const makeDefault = async (a) => { try { await api(API.addressDefault(a.id), { method: 'POST' }); reload(); } catch (e) { notify(e.message); } };
  return <div className="page-wrap"><PageTitle eyebrow="YOUR ACCOUNT" title={<>Saved <em>addresses.</em></>}/><ErrorPanel error={error}/><div className="address-grid">{data.items.map((a)=><article className="address-card" key={a.id}><span className="eyebrow">{a.address_type}{a.is_default ? ' · DEFAULT' : ''}</span><h3>{a.full_name}</h3><p>{a.house}, {a.street}{a.landmark ? `, ${a.landmark}` : ''}<br/>{a.city}, {a.state} {a.pincode}<br/>{a.phone}</p><div className="address-actions"><button onClick={()=>{setEditing(a);setFormError('');}}>Edit</button>{!a.is_default && <button onClick={()=>makeDefault(a)}>Make default</button>}<button onClick={()=>remove(a)}>Delete</button></div></article>)}</div>
    <section className="checkout-card address-editor"><h2>{editing ? 'Edit address' : 'Add an address'}</h2><ErrorPanel error={formError}/><form onSubmit={save} className="form-grid">{[['full_name','Full name'],['phone','Phone'],['house','House / building'],['street','Street'],['landmark','Landmark'],['city','City'],['state','State'],['pincode','PIN code']].map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={editing?.[key] || ''} required={key!=='landmark'}/></label>)}<label>Address type<select name="address_type" defaultValue={editing?.address_type || 'Home'}><option>Home</option><option>Work</option><option>Other</option></select></label><label className="check-label"><input name="is_default" type="checkbox" defaultChecked={editing?.is_default}/> Make default</label><div className="full-width"><button className="btn-primary">{editing ? 'Save address' : 'Add address'}</button>{editing && <button type="button" onClick={()=>setEditing(null)} className="text-button">Cancel</button>}</div></form></section>
  </div>;
}

function HelpPage() {
  const { data, loading } = useLoad(API.help);
  if (loading) return <Loading/>;
  if (!data) return <div className="page-wrap"><PageTitle eyebrow="CARTZEN CARE" title={<>Help is <em>on its way.</em></>}/><ErrorPanel error="Help information could not be loaded. Please try again."/><Link to="/">Return home</Link></div>;
  return <div className="page-wrap help-center"><section className="help-hero"><span className="eyebrow">CARTZEN CARE</span><h1>{data.title}</h1><p>Helpful details for your shopping journey.</p></section><div className="help-grid">{data.sections.map((s,i)=><article className="help-card" key={s.title}><span className="help-icon"><i className={`bi ${['bi-box-seam','bi-arrow-repeat','bi-credit-card','bi-person-heart'][i]}`}></i></span><h2>{s.title}</h2><p>{s.body}</p></article>)}</div></div>;
}

function PaymentPage() {
  const { id } = useParams();
  const { data, loading, error } = useLoad(API.orders);
  const { api, notify } = useStore();
  const navigate = useNavigate();
  const [outcome, setOutcome] = useState('success');
  const [formError, setFormError] = useState('');
  if (loading) return <Loading/>;
  const order = data?.items?.find((o) => String(o.id) === id);
  if (!order || error) return <div className="page-wrap"><ErrorPanel error={error || 'Order not found.'}/><Link to="/orders/">My orders</Link></div>;
  const submit = async (e) => { e.preventDefault(); setFormError(''); const body = { outcome }; if (order.payment.method === 'UPI') body.upi_reference = e.currentTarget.elements.upi_reference.value; try { const result = await api(API.payment(id), { method: 'POST', body }); notify(result.message); navigate('/orders/'); } catch (err) { setFormError(err.message); } };
  return <div className="page-wrap payment-wrap"><PageTitle eyebrow="DEMO PAYMENT" title={<>Complete your <em>payment.</em></>} children="NO REAL MONEY WILL BE CHARGED"/><ErrorPanel error={formError}/><div className="checkout-layout"><section className="checkout-card"><h2>{order.payment.method} · {money(order.total)}</h2><p>This is a local demo. Choose an outcome to finish the order.</p><form onSubmit={submit}><label className="payment-option"><input type="radio" checked={outcome==='success'} onChange={()=>setOutcome('success')}/> Simulate success</label><label className="payment-option"><input type="radio" checked={outcome==='failure'} onChange={()=>setOutcome('failure')}/> Simulate failure</label>{order.payment.method==='UPI' && <label>Demo UPI reference<input name="upi_reference" required placeholder="demo@upi"/></label>}<button className="btn-primary">Submit demo payment</button></form></section><aside className="summary-card"><h3>Order #{order.id}</h3><div><span>Status</span><b>{order.status}</b></div><div className="summary-total"><span>Total</span><b>{money(order.total)}</b></div></aside></div></div>;
}

function ReviewEditPage() {
  const { id } = useParams();
  const { api, notify } = useStore();
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(API.review(id)).then(setReview).catch((e) => setError(e.message)); }, [api, id]);
  const save = async (e) => { e.preventDefault(); try { await api(API.review(id), { method: 'PUT', body: toFormData(e.currentTarget) }); notify('Your review has been updated.'); navigate(-1); } catch (e2) { setError(e2.message); } };
  const remove = async () => { try { await api(API.review(id), { method: 'DELETE' }); notify('Your review was removed.'); navigate('/products/'); } catch (e) { setError(e.message); } };
  if (!review && !error) return <Loading/>;
  return <div className="page-wrap"><PageTitle eyebrow="YOUR REVIEW" title={<>Edit your <em>review.</em></>}/><ErrorPanel error={error}/>{review && <form className="review-form" onSubmit={save}><label>Rating<select name="rating" defaultValue={review.rating}>{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label><label>Title<input name="title" defaultValue={review.title}/></label><label>Review<textarea name="body" defaultValue={review.body}/></label><button className="btn-primary">Save review</button><button type="button" onClick={remove} className="text-button">Delete review</button></form>}</div>;
}

function StaffGate({ children }) {
  const { session } = useStore();
  if (session.loading) return <Loading/>;
  if (!session.user?.is_staff) return <div className="page-wrap"><PageTitle eyebrow="STAFF WORKROOM" title={<>Staff <em>sign in required.</em></>}/><p>Please sign in with a staff account to continue.</p><Link className="btn-primary" to="/login/">Sign in</Link></div>;
  return children;
}

function StaffDashboard() {
  const { data, loading, error } = useLoad(API.staffDashboard);
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><ErrorPanel error={error||'Staff dashboard could not be loaded.'}/><Link to="/">Return home</Link></div>;
  return <div className="page-wrap"><PageTitle eyebrow="CARTZEN STAFF" title={<>Workroom <em>overview.</em></>}/><ErrorPanel error={error}/><div className="stats-grid">{[['PRODUCTS',data.products_count],['CATEGORIES',data.categories_count],['CUSTOMERS',data.customers_count],['ORDERS',data.orders_count],['PENDING',data.pending],['REVENUE',money(data.revenue)]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div><nav className="dashboard-links"><Link to="/admin-panel/products/">Manage products</Link><Link to="/admin-panel/orders/">Manage orders</Link><Link to="/admin-panel/categories/">Manage categories</Link>{!seedDataEnabled&&<a href="/admin/">Django admin</a>}</nav>{seedDataEnabled&&<p className="admin-note">Django admin is available only when a Django backend is connected.</p>}</div>;
}

function StaffProducts() {
  const { data, loading, error, reload } = useLoad(API.staffProducts);
  const { api, notify } = useStore();
  const navigate = useNavigate();
  const [formError, setFormError] = useState('');
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><ErrorPanel error={error||'Products could not be loaded.'}/><Link to="/admin-panel/">Return to staff workroom</Link></div>;
  const deactivate = async (p) => { if (!window.confirm(`Deactivate ${p.name}?`)) return; try { await api(API.staffProduct(p.id), { method: 'DELETE' }); notify('Product deactivated.'); reload(); } catch (e) { notify(e.message); } };
  const create = async (e) => { e.preventDefault(); setFormError(''); const fd = new FormData(e.currentTarget); try { await api(API.staffProducts, { method: 'POST', body: fd }); notify('Product saved.'); reload(); e.currentTarget.reset(); } catch (err) { setFormError(err.message); } };
  return <div className="page-wrap"><PageTitle eyebrow="STAFF WORKROOM" title={<>Manage <em>products.</em></>} children={`${data.items.length} catalog items`}/><ErrorPanel error={error}/><section className="admin-form"><h2>Add a product</h2><ErrorPanel error={formError}/><ProductEditorForm categories={data.categories} onSubmit={create}/></section><div className="admin-list">{data.items.map((p)=><div key={p.id}><img className="staff-thumb" src={p.image} alt="" onError={fallbackImage}/><b>{p.name}</b><span>{p.category.name} · {money(p.selling_price)} · Stock {p.stock}</span><Link to={`/admin-panel/products/${p.id}/edit/`}>Edit</Link><button onClick={()=>deactivate(p)} disabled={!p.is_active}>Deactivate</button></div>)}</div></div>;
}

function ProductEditorForm({ categories, initial = {}, onSubmit }) {
  return <form className="staff-product-form" onSubmit={onSubmit} encType="multipart/form-data">
    <label>Product name<input name="name" defaultValue={initial.name || ''} required maxLength="180"/></label><label>Brand<input name="brand" defaultValue={initial.brand || ''} required/></label><label>Category<select name="category" defaultValue={initial.category?.id || categories[0]?.id || ''} required>{categories.map((c)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Price (₹)<input name="price" type="number" min="0" step="0.01" defaultValue={initial.price || ''} required/></label><label>Discount %<input name="discount_percent" type="number" min="0" max="90" defaultValue={initial.discount_percent ?? 0}/></label><label>Stock<input name="stock" type="number" min="0" defaultValue={initial.stock ?? 0}/></label><label>Rating<input name="rating" type="number" min="0" max="5" step="0.1" defaultValue={initial.rating ?? 4.2}/></label><label>Image URL<input name="image_url" type="url" defaultValue={initial.image_url || ''}/></label><label>Upload image<input name="image" type="file" accept="image/*"/></label><label className="full-width">Description<textarea name="description" defaultValue={initial.description || ''} required/></label><label><input name="is_active" type="checkbox" defaultChecked={initial.is_active ?? true}/> Active</label><label><input name="is_featured" type="checkbox" defaultChecked={initial.is_featured}/> Featured</label><button className="btn-primary full-width">Save product</button>
  </form>;
}

function StaffProductEdit() {
  const { id } = useParams();
  const { api, notify } = useStore();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(API.staffProducts).then((d) => setData({ product: d.items.find((p) => String(p.id) === id), categories: d.categories })).catch((e) => setError(e.message)); }, [api,id]);
  if (!data && !error) return <Loading/>;
  const save = async (e) => { e.preventDefault(); try { await api(API.staffProduct(id), { method: 'PUT', body: new FormData(e.currentTarget) }); notify('Product updated.'); navigate('/admin-panel/products/'); } catch (e2) { setError(e2.message); } };
  return <div className="page-wrap"><PageTitle eyebrow="STAFF WORKROOM" title={<>Edit <em>product.</em></>}/><ErrorPanel error={error}/>{data?.product && <ProductEditorForm categories={data.categories} initial={data.product} onSubmit={save}/>}</div>;
}

function StaffOrders() {
  const { data, loading, error, reload } = useLoad(API.staffOrders);
  const { api, notify } = useStore();
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><ErrorPanel error={error||'Orders could not be loaded.'}/><Link to="/admin-panel/">Return to staff workroom</Link></div>;
  const update = async (order, form) => { const body=toFormData(form); try { await api(API.staffOrder(order.id), { method:'PATCH', body }); notify('Order updated.'); reload(); } catch(e) { notify(e.message); } };
  return <div className="page-wrap"><PageTitle eyebrow="STAFF WORKROOM" title={<>Manage <em>orders.</em></>}/><ErrorPanel error={error}/><div className="staff-order-list">{data.items.map((o)=><article className="order-card" key={o.id}><header><div><small>Order #{o.id} · {o.customer?.username} · {new Date(o.date).toLocaleDateString()}</small><h3>{o.status}</h3></div><b>{money(o.total)}</b></header><div className="order-products">{o.items.map((i)=><span key={i.id}>{i.product.name} × {i.quantity}</span>)}</div><form className="staff-order-controls" onSubmit={(e)=>{e.preventDefault();update(o,e.currentTarget);}}><label>Status<select name="status" defaultValue={o.status}>{o.statuses.map((s)=><option key={s}>{s}</option>)}</select></label>{o.payment_method!=='COD' && <label>Payment<select name="payment_status" defaultValue={o.payment?.status}><option>Pending</option><option>Paid (demo)</option><option>Failed (demo)</option><option>Refunded (demo)</option></select></label>}<label>Delivery partner<input name="partner" defaultValue={o.partner}/></label><button className="btn-primary">Save update</button></form></article>)}</div></div>;
}

function StaffCategories() {
  const { data, loading, error, reload } = useLoad(API.staffCategories);
  const { api, notify } = useStore();
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  if (loading) return <Loading/>;
  if (error||!data) return <div className="page-wrap"><ErrorPanel error={error||'Categories could not be loaded.'}/><Link to="/admin-panel/">Return to staff workroom</Link></div>;
  const save = async (e) => { e.preventDefault(); setFormError(''); const body=toFormData(e.currentTarget); body.is_active=e.currentTarget.elements.is_active.checked; if(editing) body.id=editing.id; try { await api(API.staffCategories,{method:'POST',body}); notify('Category saved.');setEditing(null);reload(); } catch(err){setFormError(err.message);} };
  return <div className="page-wrap"><PageTitle eyebrow="STAFF WORKROOM" title={<>Manage <em>categories.</em></>}/><ErrorPanel error={error}/><section className="admin-form"><h2>{editing?'Edit category':'Add a category'}</h2><ErrorPanel error={formError}/><form className="staff-product-form" onSubmit={save}><label>Name<input name="name" defaultValue={editing?.name||''} required/></label><label>Code<input name="code" defaultValue={editing?.code||''} required/></label><label>Image URL<input name="image_url" type="url" defaultValue={editing?.image_url||''}/></label><label>Description<textarea name="description" defaultValue={editing?.description||''}/></label><label><input name="is_active" type="checkbox" defaultChecked={editing?.is_active??true}/> Active</label><button className="btn-primary">Save category</button>{editing&&<button type="button" className="text-button" onClick={()=>setEditing(null)}>Cancel</button>}</form></section><div className="admin-list">{data.items.map((c)=><div key={c.id}><b>{c.name}</b><span>{c.code}</span><button onClick={()=>setEditing(c)}>Edit</button></div>)}</div></div>;
}

function NotFoundPage() {
  const navigate=useNavigate();
  return <section className="page-wrap not-found" aria-labelledby="not-found-title"><span className="eyebrow">THAT PAGE ISN’T HERE</span><p className="not-found-code">404</p><h1 id="not-found-title">We couldn’t find that page.</h1><p>It may have moved, or the link may be out of date. Let’s get you back to the good finds.</p><div><Link className="btn-primary" to="/">Back to homepage</Link><button className="btn-secondary" type="button" onClick={()=>navigate(-1)}>Go back</button></div></section>;
}

function App() {
  const { toast } = useStore();
  const location = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [location.pathname]);
  return <div className="site-shell">{seedDataEnabled&&<div className="demo-mode-banner" role="status">Local demo mode · changes stay in this browser</div>}<Header/><main key={location.pathname}>
    <Routes>
      <Route path="/" element={<HomePage/>}/><Route path="/products/" element={<ProductsPage/>}/><Route path="/category/:code/" element={<ProductsPage/>}/><Route path="/product/:id/" element={<ProductPage/>}/>
      <Route path="/login/" element={<AuthPage/>}/><Route path="/register/" element={<AuthPage register/>}/><Route path="/cart/" element={<CartPage/>}/><Route path="/wishlist/" element={<WishlistPage/>}/><Route path="/checkout/" element={<CheckoutPage/>}/><Route path="/orders/" element={<OrdersPage/>}/><Route path="/orders/:id/payment/" element={<PaymentPage/>}/><Route path="/dashboard/" element={<DashboardPage/>}/><Route path="/addresses/" element={<AddressesPage/>}/><Route path="/addresses/:id/edit/" element={<AddressesPage/>}/><Route path="/help/" element={<HelpPage/>}/><Route path="/reviews/:id/edit/" element={<ReviewEditPage/>}/>
      <Route path="/admin-panel/" element={<StaffGate><StaffDashboard/></StaffGate>}/><Route path="/admin-panel/products/" element={<StaffGate><StaffProducts/></StaffGate>}/><Route path="/admin-panel/products/:id/edit/" element={<StaffGate><StaffProductEdit/></StaffGate>}/><Route path="/admin-panel/orders/" element={<StaffGate><StaffOrders/></StaffGate>}/><Route path="/admin-panel/orders/:id/" element={<StaffGate><StaffOrders/></StaffGate>}/><Route path="/admin-panel/categories/" element={<StaffGate><StaffCategories/></StaffGate>}/>
      <Route path="/admin/*" element={<div className="page-wrap"><PageTitle eyebrow="DJANGO ADMIN" title={<>Staff <em>administration.</em></>}/><p>{seedDataEnabled?'Django admin is not part of this static demo deployment.':'The Django admin remains available for backend maintenance.'}</p>{seedDataEnabled?<Link className="btn-primary" to="/admin-panel/">Return to the staff workroom</Link>:<a className="btn-primary" href="/admin/">Open Django admin</a>}</div>}/>
      <Route path="*" element={<NotFoundPage/>}/>
    </Routes>
  </main><Footer/>{toast && <div id="toast" className="toast-note show" role="status" aria-live="polite">{toast}</div>}</div>;
}

export default App;
