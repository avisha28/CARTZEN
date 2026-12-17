# CARTZEN Authentication and Credential Setup

This guide describes CARTZEN's current authentication, including Google sign-in setup, and explains which parts of the larger authentication request are not in this codebase.

> **Current implementation status:** Google Identity Services sign-in is implemented using Google's popup JavaScript button. The browser sends the Google ID token to `POST /api/auth/google/`; Django verifies it against `GOOGLE_CLIENT_ID`, creates or finds a local account, and starts the existing Django session. Configure the matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` before using it. This project still does not issue JWTs, use Django REST Framework, or connect to MySQL; it uses Django sessions and SQLite.

## 1. What the application uses today

- The backend is Django. The API exposes `GET /api/session/`, `POST /api/auth/login/`, `POST /api/auth/register/`, `POST /api/auth/google/`, and `POST /api/auth/logout/`.
- Password login and Google login both establish a Django session cookie. Unsafe requests use Django CSRF protection. This is not JWT authentication.
- Google accounts are associated using the verified Google `sub` value, stored in the `GoogleIdentity` table with a unique constraint. The application does not accept a browser-supplied email as proof of identity. Existing password accounts are not automatically linked by email; account linking is not currently available.
- The configured database is SQLite at the project-root `db.sqlite3`. `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` are not read by the current settings.
- The React sign-in and registration pages show Google's official button after `VITE_GOOGLE_CLIENT_ID` is configured. Without it, they show a setup prompt. The backend also requires `GOOGLE_CLIENT_ID`; both values must belong to the same Google Web application client.
- `AUTHENTICATION_SETUP.md` points to this guide so there is one canonical setup document and no conflicting duplicate instructions.

The endpoint and settings names above were checked against `config/settings.py`, `store/api_urls.py`, and `store/api.py`.

## 2. Credentials and whether CARTZEN uses them

| Variable / credential | Purpose | Current status in this project | Where it comes from |
| --- | --- | --- | --- |
| `DJANGO_SECRET_KEY` | Signs Django sessions and other security-sensitive values | Used by Django; set a private value in production. The development fallback in settings is not safe for deployment. | Generate a random Django key with the command in section 5. |
| `GOOGLE_CLIENT_ID` | Identifies the Google web client and is the expected audience for a verified ID token | Required by the Django Google login endpoint. | Google Cloud Console → Google Auth Platform → Clients → your Web application client. |
| `VITE_GOOGLE_CLIENT_ID` | Allows the frontend to render the official Google sign-in button | Required at frontend build/start time; set it to the same value as `GOOGLE_CLIENT_ID`. It is a public client identifier, not a secret. | Copy the same Web client ID from Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | Used by some server-side OAuth authorization-code exchanges | Not used or needed by CARTZEN's Google Identity Services ID-token flow. Never put a secret in frontend code. | Not needed for this implementation. |
| `DB_NAME` | MySQL database/schema name | Not read by current settings; current database is SQLite. | MySQL hosting provider or the database you create yourself. |
| `DB_USER` | MySQL database account name | Not read by current settings. | MySQL hosting provider or the account you create. |
| `DB_PASSWORD` | Password for the MySQL account | Not read by current settings. | Set through the MySQL hosting provider or create a strong password yourself. |
| `DB_HOST` | MySQL server hostname | Not read by current settings. | MySQL hosting provider; local MySQL is commonly `localhost`. |
| `DB_PORT` | MySQL server port | Not read by current settings. | MySQL hosting provider; the common default is `3306`. |
| `DB_ENGINE` | Django database backend selector (for MySQL, normally `django.db.backends.mysql`) | Not read by current settings. | Django's database backend name; configure only as part of a deliberate MySQL migration. |

The variables in this table are not interchangeable: creating them in `.env` has no effect unless Django settings and the required packages are changed to read and use them. Do not switch a live database or run migrations against MySQL until the schema and migration plan have been reviewed.

## 3. Google Cloud Console setup

These steps create the Google **Web application OAuth client** used by the existing Google Identity Services login. Google changes Console labels occasionally, so if a menu name differs, use the official [Google Identity Services client ID setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

1. Open [Google Cloud Console](https://console.cloud.google.com/) and sign in with the Google account that should own or manage the project.
2. Use the project selector at the top to select an existing project, or choose **New project**, enter a project name, and create it. Keep development and production projects separate if you want separate credentials and test settings.
3. Open **Google Auth Platform**. If prompted, begin its setup for the selected project.
4. On **Branding**, enter an application name, user-support email, and the requested contact details. For a real public deployment, provide a real home page and privacy policy on a domain you control. Add/verify the authorized domain when Google requires it.
5. On **Audience**, choose the audience that matches the users allowed to sign in. For a personal/demo app, this is commonly **External**. During testing, keep the app in **Testing** and add each Google account that needs access under **Test users**. A testing app may reject accounts that are not on that list. Do not publish an app merely to get around a missing test-user entry.
6. On **Data Access**, request only what the login needs. For basic identity, use the standard `openid`, `email`, and `profile` identity information; do not request unrelated Google API scopes.
7. Open **Clients** and choose **Create client**.
8. Select **Web application** as the application type and give the client a recognizable name, such as `CARTZEN development`.
9. Under **Authorized JavaScript origins**, add the origin where the browser actually loads the sign-in page. An origin contains the scheme, hostname, and port, with no path. For the example Vite development frontend, that is `http://localhost:5173`. Add `http://localhost:8000` only if the sign-in page itself is served from Django on port 8000.
10. Leave **Authorized redirect URIs** empty for the current implementation. CARTZEN uses Google's popup JavaScript callback and then posts the ID token to its own API; it does not use a Google redirect callback. If the code is deliberately changed to GIS redirect UX later, register the exact implemented Django login endpoint here.
11. Save/create the client. Copy the Web client ID to your local `.env` as both `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. These must match exactly. This ID is public and is embedded in the frontend build; the client secret is neither used nor needed for this flow.

For CARTZEN's Google Identity Services **popup + JavaScript callback** flow, the browser receives Google's signed ID token and sends it to `POST /api/auth/google/` over HTTPS. Register the frontend page's JavaScript origin. The backend API origin is the destination of the application's HTTPS request; it is not automatically a JavaScript origin or an OAuth redirect URI. The backend verifies the token and creates a Django session. JWTs are not issued.

## 4. Origins, callbacks, and environment examples

The examples below are illustrative only. Replace them with the exact URLs where the application runs.

| Environment | Frontend origin (browser page) | Backend/API origin |
| --- | --- | --- |
| Development | `http://localhost:5173` | `http://localhost:8000` |
| Production | `https://your-domain.com` | `https://api.your-domain.com` |

An **authorized JavaScript origin** tells Google which browser origin is allowed to use that web client. It has no path; `http://localhost:5173/login` is not an origin entry. Scheme, host, and port must match what is in the browser. `localhost` and `127.0.0.1` are different hosts, and port `5173` and port `8000` are different origins.

An **authorized redirect URI** is a full endpoint to which Google returns/posts the result in redirect UX. It includes the path, for example `https://api.your-domain.com/api/auth/google/callback/`. That is only an example, not a CARTZEN route. CARTZEN currently uses popup UX, so no Google redirect URI is required. Do not register the example unless the code is changed to use that exact callback.

For local development, Google permits localhost HTTP origins/redirects. Use the actual port from your dev server. In production, use HTTPS and domains you own/control. If the frontend and backend are separate, register the frontend as a JavaScript origin; register a backend callback only if the selected redirect flow sends Google directly to it. Configure the frontend's API base URL and Django host/CORS/CSRF settings separately.

### Common origin/redirect mismatch fixes

- **`origin_mismatch`:** Check the address bar and compare its scheme, hostname, and port with **Authorized JavaScript origins** for the same client ID. Add the frontend origin, not a URL path. Check that the frontend is using the client ID you edited.
- **`redirect_uri_mismatch`:** This applies only when a redirect URI is used. Compare the URI sent by the app with the Console entry character for character, including `http`/`https`, hostname, port, path, and trailing slash. Update either the implementation or the Console entry so they match exactly. Do not invent a callback endpoint.
- Changes to client settings may take a short time to become available. Confirm the selected Cloud project and Web client before retrying.

Google's [GIS setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) explains origins and optional redirect URIs, and its [integration guide](https://developers.google.com/identity/gsi/web/guides/integrate) explains popup callbacks versus redirect UX.

## 5. `.env` configuration

The project-root `.env.example` is the template. Copy it to a file named `.env` in the project root (beside `manage.py`) and replace the development secret with your own value. A real `.env` is ignored by `.gitignore`; keep it out of GitHub and never send it in a screenshot or support request. `.env.example` is intentionally safe to commit and contains placeholders, not working credentials.

The current `.env.example` contents are:

```dotenv
DJANGO_SECRET_KEY=replace-with-a-long-random-secret
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost
SECURE_SSL_REDIRECT=True
GOOGLE_CLIENT_ID=replace-with-your-web-client-id.apps.googleusercontent.com

# React/Vite settings. Set seed data to true for a standalone Vercel demo.
# Keep it false when connecting to Django. The API base must end in /api.
VITE_ENABLE_SEED_DATA=false
VITE_API_BASE_URL=
VITE_API_TIMEOUT_MS=12000
VITE_API_CREDENTIALS=same-origin
VITE_GOOGLE_CLIENT_ID=replace-with-your-web-client-id.apps.googleusercontent.com
```

`GOOGLE_CLIENT_ID` is read by Django to validate the ID-token audience. `VITE_GOOGLE_CLIENT_ID` is embedded in the frontend at build/start time so Google can render its official button; it is public and must match the Django value. MySQL variables remain absent because the application still uses SQLite. JWT-related variables are also absent because this app uses Django sessions.

Generate a Django secret locally with:

```powershell
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Paste the output only into your private `.env` as `DJANGO_SECRET_KEY=...`. Do not use the example placeholder as a production key. Keep `DJANGO_DEBUG=True` only for local development. Production must set `DJANGO_DEBUG=False`, a private secret, the real hostnames in `DJANGO_ALLOWED_HOSTS`, HTTPS, and the deployment's secure-cookie settings.

Formatting tips:

- Use one `NAME=value` per line. Do not add spaces around `=`.
- Do not wrap values in quotes unless a value intentionally contains special characters and the environment loader expects them. The examples above need no quotes.
- Comma-separated hosts use no spaces, for example `localhost,127.0.0.1`.
- Do not put comments after a value on the same line.
- Use different Google Cloud projects/clients for development and production if desired. Keep each environment's client ID and allowed origins separate; use the matching ID in both frontend and Django configuration.
- After editing Django settings in `.env`, stop and restart `python manage.py runserver`. Restart/rebuild the frontend for changed `VITE_*` values because they are read during frontend startup/build.

### MySQL environment entries

The Google client ID variables shown above are active. MySQL variables are not read by this project; leave these commented unless the backend is explicitly migrated to MySQL:

```dotenv
# Future MySQL configuration; current settings still use SQLite.
# DB_ENGINE=django.db.backends.mysql
# DB_NAME=replace-with-database-name
# DB_USER=replace-with-database-user
# DB_PASSWORD=replace-with-database-password
# DB_HOST=replace-with-database-host
# DB_PORT=3306
```

## 6. Google Login activation checklist

Use this checklist to configure and verify Google login. The Google UI appears only when the frontend client ID is set; real login also requires matching backend configuration and a successful database migration.

- [ ] Google Cloud project created.
- [ ] Google Auth Platform configured.
- [ ] OAuth branding/consent settings completed.
- [ ] Test users added if the app is External and in Testing.
- [ ] Web OAuth Client ID generated.
- [ ] Authorized JavaScript origins match the actual sign-in page.
- [ ] Redirect URI added only if the implemented GIS redirect flow requires it.
- [ ] Matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` added to `.env`.
- [ ] Google identity migration applied (`python manage.py migrate`).
- [ ] `GOOGLE_CLIENT_SECRET` left unset for the current GIS popup/ID-token flow.
- [ ] MySQL credentials configured only if Django is deliberately migrated from SQLite to MySQL.
- [ ] Django database connectivity verified against the configured database.
- [ ] Google Login tested on localhost using an authorized test account.
- [ ] Google Login tested on the production HTTPS domain.
- [ ] Django session authentication verified after Google sign-in (JWT verification is not applicable; JWT is not implemented).

## 7. Troubleshooting

- **Error 400: `redirect_uri_mismatch`:** The request is using a redirect UX and its `redirect_uri` does not exactly match an Authorized redirect URI. Compare the complete URL and path. If using popup/callback UX, remove an accidental redirect setting instead of registering a made-up URL.
- **Error 403: `access_denied`:** The user declined access, is not permitted by the audience/domain policy, or is not an authorized test user. Check Audience and the active Google account.
- **Invalid Google Client ID / no Google button:** Confirm `VITE_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_ID` are both present, identical, and from the Web application client you configured. Restart Vite or rebuild the frontend after changing the `VITE_` value. A placeholder value does not work.
- **OAuth consent screen not configured:** Complete Branding, Audience, and Data Access in Google Auth Platform, save the settings, and check that the OAuth client belongs to that project.
- **App is in Testing mode:** Only listed test users can authorize an External app in Testing. Add the exact Google account under Audience → Test users. Publishing and any verification requirements should be reviewed before public launch.
- **User is not a test user:** Sign into the Google account that is listed, or add the intended account. Being the app developer in a different Google account does not make the current account a tester.
- **Invalid/expired Google ID token:** The backend verifies the signature, issuer, expiry, audience (`GOOGLE_CLIENT_ID`), and `email_verified`. Check system time and that both client IDs match. Never accept frontend-supplied profile data as proof.
- **Google popup is blank at `accounts.google.com/gsi/transform`:** Restart Django after the project sets `SECURE_CROSS_ORIGIN_OPENER_POLICY = 'same-origin-allow-popups'`. Google documents that opener policy can break popup communication when FedCM is disabled. Also check browser popup/privacy extensions if it remains blank.
- **CORS errors:** Vite's local dev server proxies `/api` to Django, and the Django-hosted React build is same-origin. A separately hosted frontend needs an exact-origin CORS and cookie/CSRF configuration, which this project does not currently provide. Do not use wildcard `*` origins with credentials. CORS is not authentication.
- **Django database connection errors:** Current CARTZEN uses SQLite and needs no MySQL credentials. If MySQL is introduced, confirm the server is reachable, database and user exist, grants/password are correct, host/port are right, the MySQL driver is installed, and Django settings actually select the MySQL backend. Check logs without printing passwords.
- **JWT authentication failures:** The backend currently issues no JWTs and has no JWT refresh, verify, or blacklist endpoint. The frontend's generic bearer-token support does not mean the server validates JWTs. If JWT is added later, check token signature, expiry, issuer/audience if configured, Authorization header format (`Bearer <access token>`), refresh-token policy, and user permissions.
- **Local environment change appears ignored:** Make sure `.env` is in the project root, the variable name is exact, and the relevant process was restarted. Frontend `VITE_*` values generally require a frontend restart/rebuild.

Official troubleshooting references: [Google Identity Services setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [GIS integration modes](https://developers.google.com/identity/gsi/web/guides/integrate), [Google OAuth error definitions](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow), and [Google app audience/testing mode](https://support.google.com/cloud/answer/15549945?hl=en).

## 8. Credentials I Need to Configure Manually

For the application **as it currently exists**, configure:

| Variable | What to do | Mandatory? |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Generate a private value with the command in section 5 and set it in the project-root `.env`. | Yes in production; strongly recommended locally. |
| `DJANGO_ALLOWED_HOSTS` | Set the actual hostnames that serve Django. Do not include URL paths or schemes. | Yes for deployment; current local defaults cover localhost. |
| `GOOGLE_CLIENT_ID` | Obtain from Google Cloud → Google Auth Platform → Clients; set the same value in the root `.env` for Django. | Required for Google sign-in. |
| `VITE_GOOGLE_CLIENT_ID` | Use the same Web client ID; this public value lets Vite render Google's button. | Required to display the configured Google button. |
| `GOOGLE_CLIENT_SECRET` | Do not configure for this GIS ID-token flow. | Not required. |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_ENGINE` | Obtain from your MySQL provider or create the database/user; then deliberately configure Django's backend and driver. | Not required today; current backend uses SQLite. Required only if you choose to move to MySQL. |

No real credentials belong in `AUTH.md`, `.env.example`, source control, or frontend bundles. Do not share secrets with anyone helping you configure the project.

### Useful official references

- [Google Cloud Console](https://console.cloud.google.com/)
- [Get a Google Identity Services client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
- [Google Identity Services integration options](https://developers.google.com/identity/gsi/web/guides/integrate)
- [Verify Google ID tokens on a backend](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- [Google Auth Platform audience and test users](https://support.google.com/cloud/answer/15549945?hl=en)
- [Django secret key documentation](https://docs.djangoproject.com/en/stable/ref/settings/#secret-key)
- [Django MySQL database configuration](https://docs.djangoproject.com/en/stable/ref/databases/#mysql-notes)
