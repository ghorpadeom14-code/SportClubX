# Deployment architecture

Phase 01 runs on loopback. Vercel is a candidate static Angular host. The proposed deployment serves Angular and an explicitly forwarded `/api/v1/` under one browser origin. Route API paths before SPA fallbacks. Configure the forwarding path to preserve cookie, status and origin integrity and bypass shared caching for private responses. Use a separate Django service and a new managed or privately hosted MySQL 8.4 database. Confirm CI runners, host network and backend operational ownership before selection.

| Area | Planned production requirements |
| --- | --- |
| Angular | Immutable build assets, SPA fallback for approved routes, safe CSP, cache only public assets and reviewed catalogue projections. Approved asset delivery/CDN policy. |
| Django | Production WSGI/ASGI server, debug off, exact hosts and trusted HTTPS proxy configuration. Host-only session cookies, CSRF, CORS closed by default, request size limits and reviewed rate limits. Verify how HSTS covers the final domain/subdomains before preload. |
| MySQL | Private networking and TLS, app user with required runtime privileges and separate controlled migration identity, reviewed constraints/collation/timezone, encrypted backups and restore rehearsal. |
| Delivery worker | Run a scheduled command or small worker that claims outbox rows using leases, performs delivery with deduplication and reports backlog/dead-letter counts. Reuse the Django deployment and store. |
| Provider setup | Mail provider and DNS/verification review. Google OIDC requires approved project, consent screen, credentials and exact callback. Future payment gateway requires independent integration, reconciliation and approvals. |
| Observability | Distinguish process liveness from future restricted readiness. Track latency, throttling, auth failures, booking conflicts, deadlocks, outbox age and alertable application failures. Redact PII and secrets. |

Keep `.env.example` as a reference. Existing production settings read variables such as `SPORTCLUBX_SECRET_KEY` and `SPORTCLUBX_ALLOWED_HOSTS`; the Phase 02 design adds no configuration values. Use secret storage and test rotation. Preview builds must never receive production credentials or data. Publish migrations only after an isolated rehearsal and compatible rollout plan. Keep rollback and forward-fix steps for app/schema combinations, and define restore time and restore point targets with the club. Deployment is scheduled for a separately approved phase.

## Vercel frontend preview

Use `frontend` as the Vercel Root Directory. The checked-in build command runs `npm run build:preview`. The public catalogue and both demo portals use sample data without a Django origin. To test the Google popup, set the public `GOOGLE_CLIENT_ID` in Vercel and authorize the exact deployed site origin in Google Cloud. Visit `/auth/sign-in` and choose **Sign in with Google**. The page confirms when the browser receives a credential, then discards it. Account verification and session creation require Django. Local `npm start` still uses the existing Django proxy and real authentication when the backend is running.
