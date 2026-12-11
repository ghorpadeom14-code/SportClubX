# Application architecture

SportClubX uses an Angular frontend and a Django REST Framework modular monolith. Angular owns rendering, interaction and client state. Django owns authentication, authorization, validations and transactions. See [Domain ownership](DOMAIN_MODEL.md), [MySQL model](DATABASE.md) and [API v1](API.md). A shared-origin proxy is the launch design.

```mermaid
flowchart LR
    Browser["Angular and browser"] -->|"Relative /api/v1 requests"| Proxy["Same-origin proxy"]
    Proxy --> Django["Django REST Framework"]
    Django --> Commands["Domain queries and commands"]
    Commands --> Store["MySQL + audit + outbox"]
    Store --> Delivery["Scheduled delivery worker"]
```

## Route and feature boundaries

| Angular area | Planned routes and responsibilities | Data contracts |
| --- | --- | --- |
| `features/public` | `/`, `/sports`, `/sports/:slug`, `/facilities`, `/coaches`, `/programs`, `/memberships`, `/events`, `/contact`; public media, discovery and publishing projections | [Public catalogue](api/CATALOGUE.md) |
| `features/authentication` | `/auth/sign-in`, `/auth/register`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/accept-invitation` and internal Google completion; responsive original forms | [Identity](api/IDENTITY.md) |
| `features/member` | `/member`, onboarding, profile, pass, plans, bookings, sports and coaching, activity and attendance, events, invoices and achievements | [Participation](api/PARTICIPATION.md), [membership and finance](api/FINANCE.md), [operations](api/OPERATIONS.md) |
| `features/admin` | `/admin`, members, resources, schedule and reservations, rosters, tournaments, member terms, billing review, equipment, maintenance, communications and operational reporting | [Catalogue](api/CATALOGUE.md), [participation](api/PARTICIPATION.md), [finance](api/FINANCE.md), [operations](api/OPERATIONS.md) |
| `features/super-admin` | `/super-admin`, staff, roles, security actions, configuration, plan publishing, audit and executive/financial analytics | [Identity](api/IDENTITY.md), [finance](api/FINANCE.md), [operations](api/OPERATIONS.md) |
| `features/account`, `features/errors` | Account settings, sessions, notice preferences, Google linking, forbidden, unavailable and `/not-found` | [Identity](api/IDENTITY.md), [operations](api/OPERATIONS.md) |

Use lazy feature routes and responsive layout shells under `layouts/`. Phase 03 preserves the original entry paths and fallback, replaces the public shell with the Forest Volt homepage, and adds account form prototypes and styled portal previews. The planned features above require backend contracts or explicitly gated mock adapters before their routes become functional.

## Angular implementation planning

- **Core.** Keep session state and capabilities in `core/auth/` and signals. Fetch the server session on startup and model loading, anonymous, verified and expired explicitly. Route `canMatch`/activation may guide navigation, while server authorization protects data and actions. Map 401 to reauthentication, 403 to forbidden or step-up, 404 to the allowed missing state, 409 to refresh/recalculate and 429/503 to bounded retries. Store safe return URLs; re-fetch session after role or account changes. Role-aware navigation uses required capability aliases and works on mobile.
- **Data access.** Keep transport DTOs under `data-access/contracts/` with typed nullable fields, opaque cursors and money strings. `data-access/api/` handles relative HttpClient routes, CSRF setup and idempotency metadata. Adapters under `data-access/adapters/` map DTOs to view models. Use RxJS for cancellable searches, request streams and retry coordination, and signals for view state. Abort superseded list queries. Reset cursor on sort or filter changes. Backend validates completeness and decisions.
- **Forms and feedback.** Use typed Reactive Forms with local type/format checks only, then map server field errors to descriptive accessible messages. Preserve non-secret inputs across recoverable failures. Use live regions where useful, focus the first invalid field, provide loading, empty, filtered-empty, permission and service error states, and keep a distinct stale-booking state. Form confirmations display returned states and references.
- **Shared UI.** Reuse accessible navigation, tables, sort/filter controls, pagination, calendars, dialogs, charts and state components. Compose sports, facilities, coaches, memberships, reservations, training, tournaments, activity, finance and notification cards from typed domain projections. Package the layout conventions with design tokens and responsive rules. Use appropriate keyboard navigation and touch targets, text alternatives for meaningful graphics, and rate-limited announcements for status.
- **Theme and motion.** Use CSS semantic variables and light/dark/system preferences. Respect prefers-reduced-motion and user pause; never tie access to animated controls. Keep interactive effects out of the dashboard reading area and form layer. See [Design](DESIGN.md) and [Motion](MOTION.md).
- **Mocks.** Use typed fixtures only through a development adapter under `data-access/mock/` implementing the same read/write interface. Include conflict, empty, slow and forbidden examples. Clearly label prototypes and gate mocks off from production builds. Keep real user data, OAuth claims, tokens and secret configuration out of fixtures. A mock is a design aid and cannot prove a booking, identity or payment integration.

## Django implementation planning

`backend/config/` keeps application wiring and environment settings. Each domain under `backend/apps/` owns models and constraints, service commands, scoped queries, serializers and views. Keep narrow interfaces between domains with deliberate use of transactions, audit and an outbox. `common/` owns the existing liveness API and framework plumbing. No Phase 02 code or configuration is needed to serve the design documents.
