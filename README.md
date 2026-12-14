<<<<<<< HEAD
# CARTZEN

A responsive React storefront backed by Django and SQLite. React owns all customer and custom staff pages; Django continues to provide authentication, catalog, cart, checkout, orders, and staff APIs. Django admin remains available at `/admin/`.

## Quick start
```powershell
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
Copy-Item .env.example .env
npm ci
python manage.py migrate
python manage.py seed_demo_data
python manage.py createsuperuser
npm run build:django
python manage.py runserver
```
Open http://127.0.0.1:8000/.

For frontend development, keep Django running in one terminal and run `npm run dev` in another. Vite serves the React UI and proxies `/api`, `/media`, and `/static` requests to Django. `npm run build` creates the standalone Vercel build in `frontend/dist/`; `npm run build:django` builds into `store/static/store/react/` for Django. See [deployment.md](deployment.md) for seed mode, API settings, deployment, and backend configuration.

## Included
- 9 categories and 48 demo products
- Registration, login, product search/filtering, wishlist and cart
- Saved addresses and verified purchase reviews
- Checkout, orders and delivery timeline
- Simulated UPI/card payment (no real money charged) and COD
- Staff dashboard and Django admin

Run checks and tests using `python manage.py check` and `python manage.py test`. See [deployment.md](deployment.md) for configuration, workflows, and limitations.
=======
# CARTZEN
>>>>>>> 77985980cd90c08408cb2df28794699f9f35cdab
