# CARTZEN project audit

Audit date: 12 December 2026

## Detected architecture

- **Frontend:** React 19.3.1, React DOM 19.3.1, Vite 6.4.6, React Router DOM 7.18.7, and `@vitejs/plugin-react` 4.7.0.
- **Backend:** Django 6.1.4 in the audited environment, with the supported dependency range `Django>=5.2,<7.0`.
- **Languages:** JavaScript/JSX, Python, HTML, and CSS. No TypeScript compiler is configured.
- **Runtime/package manager:** Node 26.15.0, npm 11.21.3, lockfile v3; Python 3.14.3 for local Django checks.
- **Styles:** Project-owned CSS from `shop.css`, `motion.css`, `midnight-theme.css`, and React-specific `app.css`; Google Fonts is an optional remote font source.
- **Routing:** React Router client-side routes for the storefront and custom staff screens. Django serves the same app shell for legacy browser paths. Vercel rewrites deep links to the SPA entry.
- **API:** Django JSON endpoints under `/api/`. API paths and backend base URL are centralized in `frontend/src/config/api.js`; `apiClient.js` handles requests and errors.
- **Authentication:** Django session + CSRF in backend mode; the API client also supports an in-memory bearer token from an API response. Seed mode has clearly labeled local demo accounts.
- **Database:** SQLite (`db.sqlite3`) for the Django demo; its file is not a suitable serverless production database.
- **Third parties:** Remote Unsplash image URLs and Google Fonts. No payment processor or newsletter service is connected.
- **Deployment configuration:** `vercel.json` builds static Vite output to `frontend/dist`; `build:django` creates Django-served assets separately.

## Findings and changes made

1. The old Vite build used Django's static directory and `/static/store/react/` as its base path. That is unsuitable for Vercel's static output. Vite now has independent Vercel and Django build targets.
2. Django API routes were called directly from page components. Their paths now come from a central API map; the base URL, timeout, credential policy, error translation, and token support live in the API service.
3. Vercel does not run this existing Django/SQLite project as part of a static Vite build. A mock API adapter and seed dataset now allow complete frontend demos without a backend. It uses the same JSON-shaped responses and keeps local mutations in browser storage, with a visible local-demo banner.
4. Seed mode can be disabled. In backend mode no mock records are substituted if requests fail; errors remain visible.
5. React Router 6.30.1 had npm advisories at audit time. It was upgraded to React Router DOM 7.18.7. `npm audit` then reported zero known vulnerabilities.
6. Added Vercel configuration, an SPA 404 page with home/back actions, a React error boundary, accessible loading and error surfaces, image fallback handling, keyboard focus styles, and responsive missing-page layouts.
7. Cart quantity editing no longer submits each keystroke. Seed accounts store a salted PBKDF2 verifier in browser storage rather than a plaintext password.
8. `.gitignore` excludes `.env`, local databases, media, dependency folders, caches, and build output while retaining `.env.example`.
9. `deployment.md` documents local use, both build targets, API/seed modes, Vercel, GitHub, operations, rollback, and the future backend connection.

## Dependency and compatibility notes

- `package-lock.json` is the npm source of truth; use `npm ci` for repeatable installs.
- React Router is pinned through a compatible semver range at the patched 7.18.7 baseline; rerun `npm audit` before deployment.
- React 19 and Vite 6 build successfully with the installed Node 26 runtime.
- `VITE_*` values are public build-time variables. They must never contain private API keys, Django secrets, or database credentials.
- Django and SQLite are not bundled into the static Vercel deployment. Use a separate Python host and persistent database for live backend mode.
- Cross-origin Django session cookies require matching CORS, CSRF trusted origins, credential, and HTTPS settings on the API host.

## Quality checks completed

- `npm test`: five seed API tests pass (catalog/search, authentication gate, cart, checkout, registration, and staff CRUD coverage).
- `npm audit`: zero reported vulnerabilities after the router update.
- `npm run build`: production Vercel build succeeds.
- `npm run build:django`: Django asset build succeeds when run; its output uses Django's static URL prefix.
- `python manage.py check`: passes.
- `python manage.py test`: all 17 Django business-flow tests pass.
- HTTP smoke checks returned the React shell for root and nested routes and JSON from the Django home endpoint. A prior headless Chrome process stalled in this Windows environment; that is not counted as visual browser verification.

## Readiness decision

**READY WITH MINOR WARNINGS** for a Vercel-hosted frontend in seed mode, once the production build and test commands in `deployment.md` pass on the deployment checkout and `VITE_ENABLE_SEED_DATA=true` is set in Vercel. Backend mode is not production-ready until Django is separately hosted with a persistent database/media service and the documented CORS/CSRF configuration. This repo has no GitHub remote or Vercel authorization configured; no external deployment was performed.
