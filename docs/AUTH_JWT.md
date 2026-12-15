# Phase 14B JWT authentication

The versioned API supports both Django sessions and JWT bearer authentication. Password and Google sign-in continue to establish a Django session and return the existing account fields plus an `access` token. Google login and explicit account linking keep the Phase 14A verification and reauthentication rules. Server-side Django permissions continue to read the current user and groups.

| Endpoint | Browser behavior |
| --- | --- |
| `GET /api/v1/auth/csrf/` | Establish the Django CSRF cookie. |
| `POST /api/v1/auth/login/` | Send email and password. Receive the account payload and access token. |
| `POST /api/v1/auth/google/` | Send the GIS ID token as `credential`. Receive the same response as password login. |
| `POST /api/v1/auth/refresh/` | Send the refresh cookie via the browser and the current CSRF header. Receive a new `access` value and replacement refresh cookie. |
| `GET /api/v1/auth/session/` | Read current user and permissions using the bearer access token or the existing session. `expiresAt` describes the authentication credential used for this request. |
| `POST /api/v1/auth/logout/` | Send the refresh cookie and CSRF header. Revoke the presented valid refresh token, expire its cookie, and clear the Django session. A repeated logout returns 204. |

## Phase 14C browser integration

Use the existing same-origin API proxy and send `X-CSRFToken` from the current `csrftoken` cookie on login, refresh, and logout. Django rotates that CSRF cookie at sign-in, so read it again before subsequent mutations. Keep the access token in memory and attach it as `Authorization: Bearer <access>` only to the SportClubX API. On reload, bootstrap CSRF and refresh to restore access. Keep one refresh request in flight and coordinate refresh and logout across tabs sharing the cookie. Retry an eligible API request once after refresh. Clear local authentication if refresh fails with 401. Angular must not read or store the refresh token. Keep the current Django session and password reauthentication flow for account linking.

The 15-minute access token is returned in JSON. The seven-day refresh token belongs to a host-only, HttpOnly, SameSite=Lax cookie scoped to `/api/v1/auth/`. It is Secure in production. The development settings support HTTP on localhost. Rotate the cookie on refresh and reject reuse of the superseded token. The outstanding-token row is locked during refresh and logout on MySQL. Blacklisting acts on the **presented refresh token**, not on an entire token family. A previously issued access token can remain usable until expiry after logout. JWT checks still enforce account activity and password-change revocation. Restrict access to Simple JWT’s standard outstanding-token and blacklist tables. Schedule `flushexpiredtokens` for expired records.

## Manual database rollout

Use the repository root and the existing virtual environment. The backend development settings load `backend/.env`. Confirm that it points to the intended SportClubX database before applying any migrations. Production requires a separate, randomly generated `SPORTCLUBX_JWT_SIGNING_KEY` of at least 50 characters, supplied through the process environment. Local development can fall back to Django’s secret, which must be stable across restarts if tokens need to survive them.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\manage.py migrate --plan --settings=config.settings.development
.\.venv\Scripts\python.exe backend\manage.py migrate token_blacklist --settings=config.settings.development
```

Review the plan before the last command, which applies Simple JWT's migrations. For production, supply the production environment and use `--settings=config.settings.production` for both migration commands.
