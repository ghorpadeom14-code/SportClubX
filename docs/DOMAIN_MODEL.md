# Domain ownership

SportClubX is a single-club Django modular monolith. Domain commands own transactions and authorize both the action and every referenced object. A read projection can join across domains. Writes enter the owning app’s command service and share an explicit transaction where invariants cross domains.

| App or module | Entity ownership and interfaces |
| --- | --- |
| `accounts` | Users, external identities, action tokens, browser session registry and Django role grants. The principal is an account, distinct from member or staff data. |
| `members`, `staff` | Member and staff profiles, onboarding, operational status and staff directory. Account suspension affects sign-in; member suspension affects member entitlements; staff inactivation affects staff portals. |
| `sports` | Sports, controlled categories, participation rules and member sport enrollments. |
| `coaches` | Coach resource, qualifications and approved sport assignments. External coaches may have no account. |
| `facilities` | Facility resources, supported sports and access policy. |
| `scheduling` | Weekly facility and coach hours, scheduling rules and all facility/coach occupancy including blackouts. Use common occupancy commands for reservations, sessions, events and maintenance. |
| `training` | Coaching programs, program enrollments, session occurrences and session enrollments. A program enrollment grants eligibility for individual session places. |
| `reservations`, `attendance` | Exclusive facility bookings and session roster outcomes, respectively. |
| `memberships` | Silver, Gold and Platinum, plan versions, term history, suspensions and entitlement resolution. |
| `payments` | Invoices, lines, manual receipts, adjustments, reversals and reconciliation. Later gateway adapters provide independently verified receipts. |
| `events` | Events, tournaments, entry eligibility and results. Tournament bracket structures, team play and public standings UX are later extensions. |
| `equipment` | Serialized inventory, issue/return and facility or equipment maintenance cases. Coordinate closures through scheduling. |
| `notifications`, `communications` | Recipient inbox, preferences, announcements, public contact enquiries and delivery tasks. |
| `engagement` | Curated milestones and awarded achievements based on confirmed activity. |
| `analytics` | Query-only reporting on authorized operational and financial facts. Build read projections only from approved events if demand justifies it. |
| `audit`, `system`, `common` | Append-only audit, singleton club configuration, outbox and session-independent API utilities such as idempotency and liveness. |

The [schema catalogue](DATABASE.md) fixes ownership and constraints at table level. Member activity is a projection across bookings, sessions and results. A digital pass summarizes current entitlement and member number. It carries no standalone authorization and can be recomputed on each view. A verified scanner, if approved, should use a short-lived scoped token plus a server lookup.

## Reporting definitions

- Active member reports distinguish active member profiles from active paid terms. Record report timezone and optional as-of instant.
- Reservation counts key off booking creation or event time as named in the report, and show confirmed, canceled and no-show counts separately.
- Facility utilization uses completed facility reservations and scheduled activities that actually ran over usable operating minutes after closures. Define zero denominator as unavailable. Historical schedule-policy versioning or controlled snapshots may be needed for certified historical comparisons.
- Participation uses confirmed enrollments and counts attendance outcomes separately. Identifiers appear only in authorized detail views.
- Report issued charges, approved adjustments, receipts, reversals, outstanding receivables and cash movements separately. Use separate measures for bookkeeping corrections and cash disbursements. Recognized accounting revenue requires approved accounting rules. Initial reports are operational and use one currency.
- Publish aggregates with `asOf`, `timezone`, and the actual date range. Scope operational vs executive views by capability. Define small-cohort thresholds and drill-down access before launch.
