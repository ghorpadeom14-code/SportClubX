# Permissions and portal boundaries

| Entry | Actor and conditions | Data boundary |
| --- | --- | --- |
| Public site and auth | Visitor or signed-in user using public routes | Published projections, contact submission and explicitly public authentication actions. |
| Member portal | Verified active identity and Member group with a member profile that is pending, active or suspended | Own profile and records. Pending profiles may onboard. New transactions need an active member profile. Each operation specifies when a paid term is required. Suspended profiles retain read and approved cancellation/help access. |
| Admin portal | Verified active identity, active staff profile and Admin entry group | Assigned operations capabilities. Sales and Reception use this portal with restricted navigation and API rights. |
| Super Admin portal | Verified active identity, active staff profile and Super Admin entry group | System capabilities assigned explicitly. Operational editing also requires Admin entry and the relevant operations capability. |

Django groups provide portal markers and reviewable permission bundles. Granular aliases below map to registered Django permissions through a central policy registry. Explicitly scope queryset, object ownership, referenced IDs and response fields at service boundaries. Check staff active status on every privileged operation. Group changes and account restrictions revoke sessions, and dangerous commands recheck grants after obtaining locks. Use additive capability evaluation inside the relevant portal. Reject unauthorized filter, sort and field expansion. Cross-member private objects resolve to `404`; unsupported capabilities after authentication resolve to `403`.

A single role field simplifies the first portal check but prevents clean combinations. Django groups combine job bundles with audit and assignment controls. Direct grants create exceptions that are hard to review, so product workflows use approved groups only. Do not equate product Super Admin with Django `is_superuser`. Product namespaces enforce their own entry and capabilities even for a Django infrastructure operator. Dual operational and system duties require explicit separate grants. Self-approval, self-elevation, removing the last active access administrator and changing protected role bundles outside the delegation allowlist are forbidden. Serialize role provisioning and last-admin checks using the singleton settings row before individual accounts. Provision the first Super Admin through a reviewed offline bootstrap and audit.

## Capability catalogue

The API lists an exact entry marker and one or more capability codes. `P` is public, `U` is a verified signed-in user, `M` is the Member entry, `A` is Admin entry and `S` is Super Admin entry. `A + x + y` requires the portal and both capabilities.

| Capability | Scope and controls |
| --- | --- |
| `members.read` | Operational member directory and standard profile fields. |
| `members.write` | Member operational status, permitted contact changes and enrollment support. Account privilege, email identity and password changes are outside this grant. |
| `members.emergency` | Need-to-know emergency-contact access with read audit; never selectable on directory lists. |
| `sports.manage` | Sports catalogue and sport participation policy. |
| `coaches.manage` | Coach directory, qualification verification and sport assignments. |
| `facilities.manage` | Facility detail, supported sports and facility operating hours. |
| `schedule.manage` | Program sessions, coach hours, allocations and closures. |
| `bookings.read` | Operational reservation, roster and availability views. |
| `bookings.manage` | Staff bookings, eligible cancellations and no-show outcomes. |
| `bookings.override` | Approve a recorded policy exception to cancellation cutoff or member quota. Requires booking management. Never bypass occupancy, capacity or safety rules. |
| `attendance.manage` | Attendance recording and corrections for confirmed rosters. |
| `events.manage` | Event status, registrations and results. Facility schedule changes also require `schedule.manage`. |
| `membership.manage` | Membership approval, suspension, resumption and historical terms. |
| `finance.read` | Scoped member invoices, recorded receipts, balances and reversal detail. |
| `finance.record` | Issues approved draft invoices, records manual receipts and requests reversals or adjustments. Requires finance read in the API. |
| `finance.approve` | Approves or rejects eligible adjustments and reversals with recent step-up and separation of duties. |
| `finance.settle` | Records verified refund disbursement, posts corrections and reconciles receipts with evidence. Requires finance read and recent step-up. |
| `equipment.manage` | Inventory, issues and returns. |
| `maintenance.manage` | Maintenance cases. Facility closures also require `schedule.manage`. |
| `messaging.manage` | Staff and member announcements. |
| `contacts.manage` | Restricted inbound enquiries and closure, with audited contact detail. |
| `reports.operations` | Scoped operational aggregates. |
| `staff.provision` | Invite and inactivate staff accounts within a protected role template catalog. |
| `roles.manage` | Replace allowed product role assignments for another staff account. High-risk approvals and recent step-up required. |
| `security.manage` | Suspend, restore or revoke sessions for an account with reason and recent step-up. |
| `system.configure` | Club configuration and controlled master data such as sport categories and award definitions. |
| `plans.configure` | Create and publish commercial plan versions. |
| `finance.oversight` | System-wide finance report aggregates and approved drill-down policy. |
| `reports.executive` | Executive aggregates. Amounts additionally require finance oversight. |
| `audit.read` | Paged and redacted review of immutable audit records. |

## Initial staff bundles

- **Reception** gets Admin entry, `members.read`, `bookings.read`, `bookings.manage` and `contacts.manage`. Announcement publishing stays with the separate messaging bundle. Staff-assisted changes must identify both actor and member.
- **Sales cashier** gets Admin entry, `members.read`, `membership.manage`, `finance.read` and `finance.record` only when trained to record actual receipts. No finance approval, settlement or finance oversight from this bundle.
- **Club operations** combines task-specific sports, coaches, facilities, scheduling, booking, attendance, events, equipment, maintenance and reporting capabilities. Booking override is a supervisor add-on.
- **Finance approver and settlement operator** get distinct reviewed finance capabilities. The approval service blocks self-approval even when an authorized staff member holds both bundles. Settlement requires external disbursement evidence when relevant.
- **Super Admin** uses system duties spanning provisioning, permission governance, configuration, plan publishing, oversight, security and audit. Use separate assignment bundles for access administration and audit review where staff size permits.

Sales and Reception capabilities can power a dedicated route group with its own layout later. Reuse the same account, session, grant and object policies. Phase 02 defines three authenticated portals.

## Sensitivity and escalation rules

Member context excludes internal audit notes, provider references and staff-only risk data. Financial amounts, emergency contacts, contact messages, session inventory and authentication events have separate serializers and audit levels. Owners read published results for their own entries. Admin reports exclude other scopes unless their capability allows it. Grant assignment is server-side, deny-by-default and audited. Public registration never accepts groups, permissions, staff fields or portal selection. Privileged endpoints check current capability explicitly, and checked changes preserve a route for reviewed recovery.
