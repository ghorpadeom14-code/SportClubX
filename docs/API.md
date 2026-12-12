# API v1

Phase 13A implements the initial catalogue, session, member and admin APIs described below. The linked Phase 02 contracts also cover planned work. `GET /api/v1/health/` remains available. It is public, returns 200 with `{"application":"SportClubX","status":"ok","check":"liveness"}`, sends `Cache-Control: no-store`, and rejects writes with 405. It measures application process liveness. The Angular development proxy forwards the API v1 namespace to loopback Django.

| Contract | Coverage |
| --- | --- |
| [Identity and access](api/IDENTITY.md) | Browser authentication, profiles, sessions, staff invitation, role assignment and account status |
| [Public and catalogue](api/CATALOGUE.md) | Published sports, coaches, facilities, programs, plans, events, contact and staff catalogue writes |
| [Participation and scheduling](api/PARTICIPATION.md) | Sports and program enrollments, availability, sessions, closures, reservations, attendance, events and results |
| [Membership and finance](api/FINANCE.md) | Terms, passes, invoices, receipts, corrections, approvals and reversals |
| [Operations and governance](api/OPERATIONS.md) | Equipment, maintenance, notifications, announcements, achievements, configuration, analytics and audit |

The five contract sections define 153 planned method/path operations. The live health endpoint is counted separately.

## Angular client

The public catalogue, cursor envelope, session, profile, membership history, reservation and receipt projections retain the existing Angular read contracts. Phase 13A keeps one published plan per tier and represents it as version `1`. Staff catalogue writes use `published`, booking availability is member-only, and staff slot writes use `/admin/slots/`. The membership API requires explicit term bounds and exposes `APPROVE` and `CANCEL`. Member reservation creation requires `Idempotency-Key`. Manual receipts require a unique `sourceReference`. Invoice aging and due-date sorting, training session and attendance APIs, advanced reports, notices, and Super Admin endpoints remain pending.

Angular requests same-origin `/api/v1/` URLs through the configurable `API_CONFIG` provider. Development uses the Angular proxy, and deployment forwards the same namespace to Django before its SPA fallback. The `sportclubx-data-mode` meta tag in `frontend/src/index.html` defaults to `preview`. Set it to `live` at deployment only when the public sports, facilities, coaches, plans and events endpoints are available. Live failures stay visible and can be retried. Portal dashboards remain unavailable until their protected integrations are ready, and their sample data displays only in preview mode.

New clients use `limit` and `cursor` for collections. Endpoint-specific query types list the supported search, filters and sort tokens. The reservation projection omits the optional cancellation reason until its JSON field is named. Analytics metric keys stay open until the reporting serializers confirm the status suffixes.

## HTTP and representation

- Base prefix `/api/v1`. All listed routes have a trailing slash. Use JSON bodies and relative URLs from Angular. Use decimal-string identifiers, fixed two-decimal money strings with currency, RFC 3339 timestamps with offsets and ISO calendar dates. Response timestamps normalize to UTC. Human-facing date filters specify the club timezone and translate to UTC bounds.
- A resource response is the object itself. A collection is `{items: T[], nextCursor: string | null}`. A 204 response has no body. All response fields listed by a named projection are returned unless marked optional. Null denotes a known empty optional relationship. Suffix `?` denotes an optional request value or a nullable/conditional response field. `—` indicates no extra body or query fields.
- A row lists fields accepted by that method. In a PATCH row, every listed field is optional and at least one must be provided; omitted values are left alone. Unknown keys, unsafe status transitions and invalid reference combinations fail validation. Never infer ownership from a member ID supplied by a Member route. Use separate field projections for public, owner and staff views.
- Auth and protected business data send `Cache-Control: no-store`. Public anonymous catalogue data may have bounded shared caching after cache key review. Authentication uses a server session cookie and CSRF header for unsafe requests. Every cookie-authenticating origin policy is in [Authentication](AUTHENTICATION.md).
- Permission expressions follow [the capability catalogue](PERMISSIONS.md). Apply parent/object/serializer scope on reads and command scope under the relevant locks on writes. A role grant does not imply field visibility. Record a request ID in logs and return it in error responses.

## Combined search, sorting, filters and pagination

Every endpoint marked `Page<T>` accepts `limit` (default 25, range 1–100) and an opaque, expiring `cursor` issued by this endpoint. Each contract declares additional allowed parameters. Apply authorized row scope, AND-combine independent filters, perform normalized search on allowlisted fields, then sort and paginate. A comma-separated status filter or repeated values is accepted only where stated. Search `q` trims whitespace and permits up to 100 characters. Map short sort tokens to fixed expressions and always append the primary key in the same direction as a deterministic tie-breaker. A leading `-` means descending, and `id` is never a client-selected ORM column. Use indexed keyset predicates and sign cursors with endpoint, sort, filter hash, expiry and applicable actor/scope. Invalid or mismatched cursors return 422. Changing any filter, search or sort resets cursor state in Angular. Omit counts by default; reports specify their own caps and date definitions.

## Error and retry contract

```json
{
  "code": "booking_conflict",
  "message": "This time is no longer available.",
  "requestId": "opaque-request-id",
  "fields": {"startsAt": ["Choose another available time."]}
}
```

`fields` is optional and gives safe field errors only. `code` is stable for UI behavior, and messages can be localized. Slots and finance errors never disclose another member’s information.

| HTTP | Common applicability |
| --- | --- |
| 400 | `invalid_request` for malformed JSON/parameters and `invalid_token` for an invalid, consumed or expired one-time credential where applicable |
| 401 | `authentication_required` for absent/invalid sessions on protected paths, or `invalid_credentials` for a generic login failure |
| 403 | `permission_denied`, `csrf_failed` or `step_up_required` |
| 404 | `not_found` for missing or out-of-scope records, including unpublished public records |
| 405 / 415 | `method_not_allowed` / `unsupported_media_type` |
| 409 | Explicit state, uniqueness, capacity, concurrency or idempotency conflict codes from the endpoint table |
| 422 | `validation_error` for field, parameter, range or domain validation |
| 429 / 503 | `rate_limited` / `temporarily_unavailable`; include Retry-After when meaningful |

Rows list domain-specific errors in addition to this table. Authenticate and authorize before revealing conflict details. A `409` booking or financial conflict is a prompt to reload current state, independent of temporary database retry handling.

## Idempotent commands

`I` on a row requires an `Idempotency-Key` header (opaque random string, 16–80 characters) and a stable actor/action/object scope. Validate the key, hash a canonical input including target, and reserve it in the same transaction as the command. Same key and input replay the original status and receipt/resource reference, subject to current authorization. The resource body follows the current allowed projection; the affected record or immutable receipt data is stable. Replays set `Idempotency-Replayed: true`. Different input returns `409 idempotency_key_reused`. Domain uniqueness, one-time transitions and provider receipts independently guard duplicates after replay records expire. The UI holds the key through ambiguous failures and creates a new key for a new intended operation.
