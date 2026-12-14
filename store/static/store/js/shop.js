document.addEventListener('DOMContentLoaded', () => {
  const themeToggle = document.querySelector('.theme-toggle');
  const applyTheme = theme => {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    if (!themeToggle) return;
    themeToggle.setAttribute('aria-pressed', String(dark));
    themeToggle.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
    themeToggle.title = `Switch to ${dark ? 'light' : 'dark'} mode`;
    themeToggle.querySelector('i')?.classList.toggle('bi-moon-stars', !dark);
    themeToggle.querySelector('i')?.classList.toggle('bi-sun', dark);
    const label = themeToggle.querySelector('span');
    if (label) label.textContent = dark ? 'Light mode' : 'Dark mode';
  };
  applyTheme(document.documentElement.dataset.theme || 'light');
  themeToggle?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('cartzenTheme', next); } catch (_) {}
  });

  const header = document.querySelector('.site-header');
  const updateHeader = () => header?.classList.toggle('scrolled', window.scrollY > 12);
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  const intro = document.querySelector('#brand-intro');
  if (intro && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let alreadySeen = false;
    try { alreadySeen = sessionStorage.getItem('cartzenIntroSeen') === '1'; } catch (_) {}
    if (!alreadySeen) {
      document.body.classList.add('intro-active');
      intro.setAttribute('aria-hidden', 'false');
      const finish = () => {
        intro.classList.add('intro-finished');
        document.body.classList.remove('intro-active');
        intro.setAttribute('aria-hidden', 'true');
        try { sessionStorage.setItem('cartzenIntroSeen', '1'); } catch (_) {}
        window.setTimeout(() => intro.remove(), 650);
      };
      const timer = window.setTimeout(finish, 2350);
      intro.querySelector('.intro-skip')?.addEventListener('click', () => {
        window.clearTimeout(timer);
        finish();
      }, { once: true });
    } else intro.remove();
  } else intro?.remove();

  document.body.classList.add('motion-ready');
  const revealNodes = document.querySelectorAll('.reveal, .section-heading, .promo-band, .feature-row, footer');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.08 });
    revealNodes.forEach(node => observer.observe(node));
  } else revealNodes.forEach(node => node.classList.add('visible'));

  document.querySelectorAll('.mobile-menu-toggle').forEach(button => button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    button.querySelector('i')?.classList.toggle('bi-list', !open);
    button.querySelector('i')?.classList.toggle('bi-x-lg', open);
    document.querySelector('.nav-strip')?.classList.toggle('menu-open', open);
  }));

  document.querySelectorAll('.heart-form button').forEach(button => button.addEventListener('click', () => {
    button.classList.add('heart-active');
    window.setTimeout(() => button.classList.remove('heart-active'), 500);
  }));
  const toast = document.querySelector('#toast');
  if (toast) { toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite'); }
  const showToast = (message, error = false) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('toast-error', error);
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 3200);
  };
  document.addEventListener('submit', async event => {
    const form = event.target.closest('.cart-add-form');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button[type="submit"],button:not([type])');
    if (!button || button.disabled || form.dataset.pending === 'true') return;
    form.dataset.pending = 'true';
    const initial = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-adding');
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = '<i class="bi bi-arrow-repeat"></i> Adding…';
    try {
      const response = await fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' } });
      if (response.redirected) { window.location.assign(response.url); return; }
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Please sign in to add items to your cart.');
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not add this item. Please try again.');
      const count = document.querySelector('.cart-link b');
      if (count) { count.textContent = result.count; count.classList.remove('counter-updated'); void count.offsetWidth; count.classList.add('counter-updated'); }
      const cartLink = document.querySelector('.cart-link');
      if (cartLink) { cartLink.classList.remove('cart-added'); void cartLink.offsetWidth; cartLink.classList.add('cart-added'); }
      if (!window.matchMedia('(max-width: 620px), (prefers-reduced-motion: reduce)').matches) {
        const source = form.closest('.product-card')?.querySelector('.product-image img') || document.querySelector('.detail-image img');
        const target = document.querySelector('.cart-link');
        if (source && target) {
          const from = source.getBoundingClientRect(), to = target.getBoundingClientRect();
          const flyer = source.cloneNode();
          Object.assign(flyer.style, { position: 'fixed', zIndex: 1001, left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, objectFit: 'cover', borderRadius: '12px', pointerEvents: 'none', transition: 'transform .72s cubic-bezier(.2,.75,.25,1), opacity .72s ease', transform: 'translate(0,0) scale(1)', opacity: '1' });
          document.body.append(flyer);
          requestAnimationFrame(() => requestAnimationFrame(() => { flyer.style.transform = `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(.12)`; flyer.style.opacity = '0.15'; }));
          window.setTimeout(() => flyer.remove(), 760);
        }
      }
      button.classList.add('is-added');
      button.innerHTML = '<i class="bi bi-check-lg"></i> Added to Cart';
      showToast(`${result.product} added to your cart!`);
      window.setTimeout(() => { button.innerHTML = initial; button.classList.remove('is-added'); button.disabled = false; button.removeAttribute('aria-busy'); form.dataset.pending = 'false'; }, 1600);
    } catch (error) {
      button.classList.remove('is-adding');
      button.innerHTML = '<i class="bi bi-exclamation-circle"></i> Try Again';
      button.disabled = false;
      button.removeAttribute('aria-busy');
      form.dataset.pending = 'false';
      showToast(error.message || 'Could not add this item. Please try again.', true);
      window.setTimeout(() => { if (!form.dataset.pending || form.dataset.pending === 'false') button.innerHTML = initial; }, 1800);
    }
  });
  document.querySelectorAll('.remove-button').forEach(button => button.addEventListener('click', event => {
    event.preventDefault();
    const form = button.closest('form');
    button.closest('.cart-item')?.classList.add('removing');
    window.setTimeout(() => form?.requestSubmit(), 240);
  }));

  const flash = document.querySelector('.message-area .alert');
  if (toast && flash) {
    toast.textContent = flash.textContent.trim().replace('×', '').trim();
    toast.classList.add('show');
    const cartLink = document.querySelector('.cart-link');
    if (/added to your cart/i.test(toast.textContent)) cartLink?.classList.add('cart-added');
    window.setTimeout(() => toast.classList.remove('show'), 3000);
  }

  const savedAddress = document.querySelector('select[name="address_id"]');
  if (savedAddress) {
    const fields = document.querySelectorAll('.checkout-main .form-grid input,.checkout-main .form-grid select,.checkout-main .form-grid textarea');
    const toggleFields = () => fields.forEach(field => { field.disabled = Boolean(savedAddress.value); });
    savedAddress.addEventListener('change', toggleFields);
    toggleFields();
  }
  document.querySelectorAll('.payment-option input').forEach(input => {
    const update = () => input.closest('.payment-option')?.classList.toggle('selected', input.checked);
    input.addEventListener('change', update);
    update();
  });
});

document.addEventListener('error', event => {
  const image = event.target;
  if (image instanceof HTMLImageElement && !image.dataset.fallback) {
    image.dataset.fallback = 'true';
    image.src = '/static/store/images/product-placeholder.svg';
  }
}, true);
