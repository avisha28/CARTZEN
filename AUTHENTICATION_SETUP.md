# Authentication setup

See [AUTH.md](AUTH.md) for the current sign-in methods and setup steps. Google Identity Services login is implemented with a verified ID-token endpoint and Django sessions. Configure the same Web client ID as `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`, then apply Django migrations. The application uses SQLite and session authentication; JWT, DRF, and MySQL are not configured.
