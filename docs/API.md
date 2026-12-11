# API

The implemented endpoint is `GET /api/v1/health/`. A successful request returns HTTP 200 with the following JSON.

```json
{"application":"SportClubX","status":"ok","check":"liveness"}
```

This confirms that Django and DRF can serve a request. Database readiness, external services and business dependencies are outside its scope. The endpoint is public, rejects writes and sends `Cache-Control: no-store`. Other DRF views default to requiring authentication. Phase 01 has no authentication mechanism.

Angular registers HttpClient. Use relative API URLs. During development the Angular server proxies only `/api/v1/health/` to Django at `http://127.0.0.1:8000`, so the browser can use the frontend origin without a CORS policy. Future API paths, error formats, pagination and authentication contracts require approval.
