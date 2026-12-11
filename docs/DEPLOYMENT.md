# Deployment

Phase 01 runs on loopback. Vercel is the proposed Angular frontend host. Decide the deployed API origin or reverse proxy, direct route fallback, HTTPS and CSRF behavior before deployment. Production builds emit static browser output under `frontend/dist/`.

Django management defaults to development settings. WSGI and ASGI entry points default to production settings. The production module requires `SPORTCLUBX_SECRET_KEY` and a comma-separated `SPORTCLUBX_ALLOWED_HOSTS` list of explicit hostnames. Provide values through the deployment environment or secret manager. The `.env.example` templates document inputs. Django reads process environment values. Generate a fresh secret for each production environment.

Production disables debug and requires HTTPS. HSTS applies to the configured host. Review subdomain coverage and preload after domain ownership and HTTPS coverage are confirmed. Review proxy header trust, HTTPS termination, database configuration and readiness checks when selecting a backend host. Phase 01 created no remote resources.
