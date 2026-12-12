# Roadmap and approval checkpoints

| Stage | Outcome |
| --- | --- |
| Phase 01 · completed | Independent workspace, Angular shells, Django liveness, local runtime and versioned dependencies. |
| Phase 02 · design checkpoint | Domain boundaries, MySQL blueprint, identity decision, permission matrix, workflows, API contracts and verification plan. |
| Phase 03 · visual checkpoint | Forest Volt identity, typography, reusable components, public homepage, account prototypes, portal layouts and initial media/motion components. |
| Later approved foundation | Prepare isolated MySQL and migration tests. Apply the custom-user migration first. Implement identity, sessions, authorization, provider approval gates and audit/outbox. |
| Later approved product increments | Implement public read catalogue and member onboarding, then versioned plans and manual billing, shared scheduling/reservations, participation and operational tooling. Follow with equipment, communications, achievement projections and role-scoped reporting. |
| Launch preparation | Verify production identity and data security, load and concurrency, restore/rollback, staff training, business policies and deployment architecture. |

## Deferred after Phase 07B

The next approval checkpoint is Phase 13A — Django/MySQL Backend. The following work is postponed for later checkpoints.

- Super Admin and standalone Sales/Reception portals.
- Online payment gateway and automated billing.
- Advanced analytics/reporting, custom roles and audit dashboards.
- QR and automated attendance, complex recurring scheduling, and real-time notifications.
- Additional animations and premium polish.
- Public enquiry submission and event registration.
- Google OAuth signup and sign-in.

## Decisions for the club

| Decision | Default and impact |
| --- | --- |
| Club location, time and currency | Select an IANA timezone and one two-decimal currency before schema/config. Changing them later affects reports, hours and invoice interpretation. Confirm tax treatment, receipt policy and retention with the responsible owner. |
| Membership and entitlements | Approve price, plan duration, tier limits, paid activation, changes at next term and overdue booking restriction. Confirm suspension and early termination policy. |
| Scheduling | Confirm booking window, duration, quotas, cutoff, no-show outcomes, staff override guardrails, program enrollment criteria and event withdrawal. Decide whether group bookings require named guests in a later model. |
| Finance governance | Confirm source evidence rules, manual adjustment/refund approval boundaries, high-value escalation and separated settlement duties. Confirm currency scale, taxes and reconciliation audit requirements. Gateway remains a later integration. |
| Identity governance | Approve staff MFA factor, recovery/review policy, onboarding disclosures and signed-in email change roadmap. Obtain Google credentials and consent approval before provider launch. |
| Staff templates and reporting | Approve granular staff bundles and review powers, access to emergency contacts, finance scope, executive metrics, small cohorts and retention. Keep Sales and Reception in Admin. |
| Hosting and operations | Choose frontend/backend origin and service hosts, backups/restore objectives, email delivery and retention. Confirm production access and isolation before touching a database. |
| Experience | Approve Phase 03 mark, visual roles, accessibility acceptance criteria, assets/rights, video performance budget and motion interactions. |

Pause at the Phase 03 checkpoint for approval. Phase 04 preparation includes approved sports footage, branded poster crops, motion performance budgets and accessibility acceptance criteria.
