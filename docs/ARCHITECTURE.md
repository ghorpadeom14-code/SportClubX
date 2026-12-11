# Architecture

The Angular frontend owns presentation, navigation and client state. The Django modular monolith owns business rules, access enforcement and persistence. Browser requests use versioned JSON REST contracts. The local dev server forwards only the Phase 01 health endpoint to Django on loopback.

## Angular

| Area | Responsibility |
| --- | --- |
| `core/` | Application-wide `auth/`, `guards/`, `interceptors/`, `config/`, `services/` and signals-based `state/` when needed |
| `shared/` | Branding, reusable components, directives, pipes and utilities |
| `motion/` | Reusable `backgrounds/`, `transitions/`, `directives/` and `services/` |
| `layouts/` | `public-layout/`, `auth-layout/`, `member-layout/`, `admin-layout/` and `super-admin-layout/` as their chrome diverges |
| `features/` | Lazy route entry points for public, authentication, member, admin, super-admin and errors. `account/` is a future feature. |
| `domains/` | Domain types and pure client logic owned by each domain |
| `data-access/` | Typed `contracts/`, `mock/` data, `api/` clients and `adapters/` |

The application shell provides shared navigation. Each development route lazily loads its feature routes and renders a shared Angular component. Route data reaches signal inputs through Angular Router. HttpClient is registered. Reactive Forms is available for approved forms. Use RxJS for async streams and cancellation, and signals for synchronous view state. Planned folders are tracked in this document until they have a real owner or implementation.

| Implemented URL | Feature | Proposed future routes |
| --- | --- | --- |
| `/` | Public shell | `/sports`, `/facilities`, `/training`, `/memberships` |
| `/auth` | Authentication shell | `/auth/sign-in`, `/auth/reset-password` |
| `/member` | Member shell | `/member/reservations`, `/member/training`, `/member/membership` |
| `/admin` | Admin shell | `/admin/members`, `/admin/schedule`, `/admin/operations` |
| `/super-admin` | Super admin shell | `/super-admin/permissions`, `/super-admin/audit`, `/super-admin/analytics` |
| `/not-found` | Error shell and unknown URL fallback | Shared forbidden and service error states |

Shared account and settings paths are proposed. Navigation to an administrative shell conveys no authority.

### Planned shared components

Use typed inputs and outputs, accessible names and keyboard interaction, responsive layout, theme-compatible tokens and meaningful loading, empty and error states. Keep feature-specific composition with its feature until reuse is clear. Planned folders are `branding/`, `components/{buttons,cards,charts,tables,dialogs,forms,calendars,filters,feedback,navigation}/`, `directives/`, `pipes/` and `utilities/`.

Proposed card families include sports, facilities, coaches, membership passes, reservations, training, tournaments, metrics, activity, financial summaries and notifications. Build cards as Angular components with domain-appropriate actions.

## Django

`config/` owns settings and top-level URLs. `common/` currently owns the liveness API. Create approved domain apps under `backend/apps/` and keep contracts, business rules and persistence close to their domain.

| Proposed modules | Initial ownership proposal |
| --- | --- |
| accounts, members, staff | Identity, member lifecycle and staff assignments |
| sports, facilities, reservations | Catalogue, facility availability and bookings |
| coaches, training, attendance | Coach schedules, enrollment and participation |
| memberships, payments | Membership terms, renewals and balances |
| equipment, tournaments | Equipment circulation and tournament operations |
| notifications, analytics, audit | Communication, reporting and attributable event records |

Cross-domain invariants such as reservation conflicts belong in transactional backend workflows. Phase 02 will decide the module boundaries, data model and invariants.
