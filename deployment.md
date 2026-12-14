# CARTZEN deployment and maintenance guide

This guide covers the existing React + Vite storefront and its Django API backend. Vercel hosts the static React application. It does **not** host this Django project through the current Vite configuration. Until Django is deployed separately, the Vercel frontend should use the browser-local seed mode.

## 1. Project overview

CARTZEN is an e-commerce demo. The React application owns the public storefront and custom staff pages. Django owns authentication, product and category records, cart, wishlist, addresses, checkout, orders, payments (demo only), reviews, and staff operations. SQLite is the current database. No real card or UPI processor is connected.

## 2. Technology stack and detected versions

- React 19.3.1 and React DOM 19.3.1
- React Router DOM 7.18.7
- Vite 6.4.6 and `@vitejs/plugin-react` 4.7.0
- Django dependency range: `Django>=5.2,<7.0` (the installed environment version depends on `requirements.txt` resolution)
- Node.js 26.15.0 and npm 11.21.3 were used for the local build
- Python 3.14 was used for local Django checks and tests
- npm with `package-lock.json`; pip with `requirements.txt`
- CSS is project-owned; there is no Tailwind or component framework

`npm audit` reported zero vulnerabilities after upgrading React Router to the patched 7.x line. Keep the lockfile committed and rerun `npm audit` when dependencies change.

## 3. System requirements

- Node.js 26.x (Vercel supports Node 26 for builds; local Node 20.19+ also meets the package engine range)
- npm 11 or a compatible npm version that supports lockfile v3
- Python 3.10 or newer for the Django backend
- Git for source control and GitHub deployment
- A Django-capable host and persistent database/media storage when moving beyond seed mode

## 4. Project folder structure

```text
config/                     Django settings and URL configuration
store/                      Django models, views, JSON API, and app static files
templates/                  Legacy Django templates retained for backend compatibility
frontend/index.html         Vite entry HTML
frontend/src/App.jsx        React page and route composition
frontend/src/config/        Central API endpoint and mode configuration
frontend/src/services/      API client and local seed API/data
frontend/src/*.css          React layout and shared shop styles
frontend/public/            Static frontend assets and fallback product image
package.json                npm scripts and dependencies
package-lock.json           Exact npm dependency lock
vite.config.js              Development proxy and Django/Vercel build targets
vercel.json                 Vercel output and SPA route fallback
deployment.md               This guide
project-audit.md            Audit and known deployment constraints
```

## 5. Install the project

From the repository root:

```powershell
npm ci
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

If PowerShell blocks `npm.ps1`, use `npm.cmd ci`, `npm.cmd run build`, and `npm.cmd test` from the project root. Do not run npm from `frontend/`; `package.json` is in the repository root.

## 6. Local development

For the integrated Django + React development setup, create a local `.env` from `.env.example`, apply migrations, and start Django:

```powershell
Copy-Item .env.example .env
python manage.py migrate
python manage.py seed_demo_data
python manage.py runserver
```

In a second terminal, run the Vite development server:

```powershell
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://127.0.0.1:5173/`). Vite proxies `/api`, `/media`, and `/static` to Django on port 8000. Alternatively, build the React assets into Django's static directory and use Django at `http://127.0.0.1:8000/`:

```powershell
npm run build:django
python manage.py runserver
```

## 7. Environment variables

Copy `.env.example` to `.env` for local work. `.env` is ignored by Git. The example file contains placeholders only; never place production secrets in any `VITE_*` variable because Vite embeds those values in public browser code.

| Variable | Used by | Meaning |
| --- | --- | --- |
| `VITE_ENABLE_SEED_DATA` | React build | `true` selects browser-local seed data; `false` sends requests to Django/API. |
| `VITE_API_BASE_URL` | React build | Public API base URL, including `/api`, for example `https://api.example.com/api`. Empty means same-origin `/api`. |
| `VITE_API_TIMEOUT_MS` | React build | Request timeout in milliseconds; defaults to 12000. |
| `VITE_API_CREDENTIALS` | React build | Usually `same-origin`; use `include` for a cookie-auth backend on another origin with correct CORS/CSRF configuration. |
| `DJANGO_SECRET_KEY` | Django only | Private Django signing key. Keep it on the backend host, never in Vite variables. |
| `DJANGO_DEBUG` | Django only | Django debug switch. Use `False` in production. |
| `DJANGO_ALLOWED_HOSTS` | Django only | Comma-separated Django backend host names. |
| `SECURE_SSL_REDIRECT` | Django only | Enable HTTPS redirects for production Django deployments. |

## 8. Enable or disable seed data

Seed data is isolated in `frontend/src/services/seedData.js` and the mock API behavior is in `frontend/src/services/seedApi.js`. The pages call the same endpoint facade in both modes. In seed mode, catalog, login, cart, wishlist, address, checkout, order, review, and staff changes are kept in this browser's local storage. The banner identifies this as local demo data; it is not written to Django or shared across browsers.

Set `VITE_ENABLE_SEED_DATA=true` and rebuild to use seed mode. The sample customer login is `demo` / `cartzen-demo`; the sample staff login is `staff` / `cartzen-demo`. New seed-mode registrations store a salted password verifier in this browser only. This is for demo behavior, not production authentication.

Set `VITE_ENABLE_SEED_DATA=false` to disable sample records. With no reachable API, pages show request errors or empty states; they do not silently fall back to sample records. Rebuild/redeploy after changing a `VITE_*` variable.

## 9. Configure a future API backend

All route paths are declared in `frontend/src/config/api.js`. `frontend/src/services/apiClient.js` handles the base URL, JSON and multipart bodies, bearer token headers, timeout, response errors, and relative media URL resolution. UI components do not assemble backend host URLs.

1. Deploy Django to a Django-capable host with persistent database and media storage.
2. Set `VITE_ENABLE_SEED_DATA=false` in the frontend deployment.
3. Set `VITE_API_BASE_URL=https://your-api-host.example/api` in Vercel and redeploy.
4. For bearer-token auth, have the API return `access_token` or `token`; the client keeps it in memory and sends `Authorization: Bearer …` (it is not written to local storage).
5. For cross-origin Django session auth, set `VITE_API_CREDENTIALS=include`. Configure Django `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, secure cookies, and an exact-origin CORS policy that allows credentials and the `X-CSRFToken` header. Do not use wildcard origins with credentialed requests.
6. Ensure API response image paths are absolute or point to the backend's `/media/` or `/static/` paths. The client resolves those paths against the configured backend origin.

The current React API contract is implemented by `store/api_urls.py` and `store/api.py`. Match those JSON shapes or update only the central service adapter.

## 10. Production build commands

Vercel's static React production build:

```powershell
npm ci
npm test
npm run build
npm run preview
```

The Vercel build writes `frontend/dist/`. For a build served by Django, use `npm run build:django`; that writes `store/static/store/react/`. Do not substitute one target for the other because they use different public asset paths.

## 11. Create a Vercel account

1. Visit [vercel.com](https://vercel.com/) and create or sign in to an account.
2. Connect the Git provider that contains the repository.
3. No Vercel account credentials are stored in this project.

## 12. Create or select a GitHub repository

Create an empty GitHub repository (do not initialize it with a second README if this folder already has one). The current checkout has no configured Git remote; add the remote URL from your GitHub repository page.

## 13. Check Git before the first push

```powershell
git status
git check-ignore .env
```

Confirm `.env` is ignored and `.env.example` is visible to Git. Review `git status` so local database files, media uploads, `.venv`, `node_modules`, and build output are not included.

## 14. Initialize Git if this folder is not already a repository

Check first with `git rev-parse --is-inside-work-tree`. Only if that command says this is not a Git repository, run:

```powershell
git init
git branch -M main
```

## 15. Make the initial commit

After reviewing the files:

```powershell
git add .
git status
git commit -m "Prepare CARTZEN React storefront for deployment"
```

Never stage a production `.env` file or secret.

## 16. Connect GitHub and push

```powershell
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

If `origin` already exists, inspect it with `git remote -v` and use `git remote set-url origin …` only if you intend to change it. Replace the example URL with your real repository URL.

## 17. Import the repository into Vercel

1. In Vercel, choose **Add New → Project**.
2. Import the GitHub repository and grant access if asked.
3. Keep the repository root as the project root. `package.json` and `vercel.json` live there.
4. Use the Node.js 26.x build runtime, which matches the package engine range.

## 18. Vercel build settings

`vercel.json` specifies these values:

- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `frontend/dist`
- SPA rewrite: unknown paths are served by `index.html`, allowing React Router refresh/deep links

Do not set the Vercel root directory to `frontend`; doing so would hide the root package file and Vercel config.

## 19. Production environment variables in Vercel

For a standalone frontend demo, add these under **Project → Settings → Environment Variables** for Production and Preview:

```text
VITE_ENABLE_SEED_DATA=true
VITE_API_BASE_URL=
VITE_API_TIMEOUT_MS=12000
VITE_API_CREDENTIALS=same-origin
```

No Django secret is required by this static deployment. Never add `DJANGO_SECRET_KEY` as a `VITE_*` variable.

## 20. Deploy and check the live app

1. Deploy from the Vercel project screen.
2. Open the generated deployment URL.
3. Refresh `/products/?sale=1`, `/product/1/`, `/login/`, and `/admin-panel/` directly to verify SPA fallback.
4. In seed mode, sign in with `demo` / `cartzen-demo`; add a product, update wishlist, and place a demo COD order. Confirm the local-demo banner is visible.
5. Open an unknown route such as `/this-page-does-not-exist/`; the custom 404 view should show home and back actions.
6. Test phone, tablet, and desktop widths using browser responsive tools. No real payment is made.

## 21. Configure a custom domain

In Vercel, open **Project → Settings → Domains**, add the domain, and follow the DNS records shown by Vercel at your DNS provider. Wait for Vercel's domain and HTTPS checks to pass before sharing the URL.

## 22. Troubleshooting

- **Blank page after deploy:** inspect the browser console and Network tab; confirm `frontend/dist/assets` was emitted and `VITE_ENABLE_SEED_DATA` was set before the build.
- **Deep route returns 404 from Vercel:** confirm `vercel.json` is at repository root and Vercel's project root is the repository root.
- **API calls fail with backend mode:** verify `VITE_API_BASE_URL` ends in `/api`, API CORS/CSRF settings, and that the backend is reachable over HTTPS.
- **Django displays “React assets are not built yet”:** run `npm run build:django` from the repository root.
- **npm scripts are blocked in Windows PowerShell:** use `npm.cmd` as described in section 5.
- **Products show the fallback image:** verify the product image URL is reachable; remote demo images need network access.
- **An `.env` file appears in Git status:** stop before committing, verify `.gitignore`, and remove it from the Git index if previously staged. Rotate any secret that was pushed.
- **SQLite changes disappear on a host:** use a persistent managed database; many serverless/ephemeral filesystems do not preserve local SQLite writes.

## 23. Normal update and redeploy workflow

```powershell
git add .
git status
git commit -m "Describe the storefront update"
git push origin main
```

Vercel automatically builds a production deployment from the connected production branch. Pushes to other branches create Preview deployments. Check Vercel's build log and live URL after each deployment.

## 24. Future backend deployment

Deploy Django separately on a host that supports persistent Python services, database connections, and media storage. Apply migrations and seed only the records you want. Configure the API host and its CORS/CSRF rules, then update the Vercel `VITE_*` variables in section 9 and redeploy. Vercel static output remains the React frontend; it does not make the SQLite database or Django models serverless automatically.

## 25. Roll back and maintain

To roll back a bad frontend deployment, open the Vercel project's **Deployments**, select the last known-good deployment, and promote/rollback to it. Revert the offending Git commit as well so future builds do not reintroduce it.

Before each production change:

```powershell
npm ci
npm test
npm audit
npm run build
python manage.py check
python manage.py test
```

Review dependency advisories, verify environment variables, confirm no secrets entered Git, check page routes at desktop and mobile sizes, and confirm the backend backup/migration plan before changing Django data models.

## GitHub branch workflow

Protect `main` in GitHub if desired. Work on a feature branch, push it, and review the Vercel Preview URL before merging. Merging/pushing to `main` triggers the Production deployment. To update later, make a change, run the checks above, commit it, and `git push` the branch.

## Current deployment limitations

- This repository has no GitHub remote configured and no Vercel account authorization was used; the guide prepares the project but does not publish it.
- The Django backend and SQLite database are not deployed by Vercel's static frontend build.
- Seed-mode data is browser-local and resets if site storage is cleared. It is not shared or production commerce data.
- Product imagery uses remote URLs and falls back to a local placeholder when unavailable.
- Payments and newsletter signup are demo-only.
