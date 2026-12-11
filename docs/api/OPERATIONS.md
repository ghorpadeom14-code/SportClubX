# Operations and governance API

Operational workflows use restricted Admin functions. System configuration, executive reports and auditing use the Super Admin boundary.

Use the [shared API conventions](../API.md). Paths below are relative to `/api/v1`. The authorization expression uses the [permission catalogue](../PERMISSIONS.md). All rows are planned contracts.

## Representations

- **Equipment** `{id, facilityId?, assetTag, name, condition, status}`. **Loan** `{id, itemId, memberId, issuedAt, dueAt, returnedAt?, conditionOut, conditionIn?}`.
- **Maintenance** `{id, facilityId?, itemId?, closureId?, staffId?, summary, status, openedAt, closedAt?}`. **Notification** `{id, kind, title, link?, createdAt, readAt?}`. **Preferences** `{announcementsInApp, marketingEmail}`.
- **Announcement** `{id, title, body, audience, status, publishedAt?, expiresAt?}`. **ContactMessage** `{id, topic, senderName, status, createdAt}`. **ContactDetail** adds `{email, body, closedAt?}`.
- **AchievementDefinition** `{id, code, name, criterion, threshold, status}`. **Achievement** `{id, code, name, awardedAt}`. **Activity** `{kind, occurredAt, subjectId, statusLabel}` with typed source kind.
- **Configuration** `{timezone, currency, slotMinutes, cancelNoticeMinutes, registrationCutoffMinutes, maxBookingMinutes, sportCategories: [{code, label}], memberBookingRuleVersion, updatedAt}`.
- **Report** `{asOf, timezone, from, to, groupBy, series: [{metric, bucketStart, bucketEnd, value, currency?}]}`. Count and usage values are numeric, money values fixed-scale strings, suppressed/unavailable values null. Initial keys include activeMemberCount, activeTermCount, reservationsByStatus (status suffix), utilizationRatio, attendanceByStatus, charges, receipts, reversals, refundsDisbursed, corrections and outstandingAsOf. Use authorized report-specific keys and documented definitions in [Domain ownership](../DOMAIN_MODEL.md).
- **AuditEvent** `{id, actorId?, action, subjectType, subjectId, requestId, createdAt, reason?, safeDetail?}`.

## Endpoints (31)

| Method and path | Access | Request | Success | Validation and additional errors | Model |
| --- | --- | --- | --- | --- | --- |
| `GET /admin/equipment/` | A + equipment.manage | page, q?, facilityId?, status?, sort? | 200 Page<Equipment> | Authorized inventory, bounded prefix search. | equipment_items |
| `POST /admin/equipment/` | A + equipment.manage | assetTag, name, facilityId?, condition (GOOD, FAIR, DAMAGED) | 201 Equipment | I; 409 asset_tag_taken; damaged equipment begins in maintenance. | equipment_items |
| `PATCH /admin/equipment/{id}/` | A + equipment.manage | name?, facilityId?, condition?, status?, reason? | 200 Equipment | I; lock item; status ISSUED reserved for loan workflow; 409 invalid_transition or equipment_on_loan. | equipment_items, equipment_loans |
| `GET /admin/equipment-loans/` | A + equipment.manage | page, memberId?, itemId?, open? | 200 Page<Loan> | Operational identity scope. | equipment_loans |
| `POST /admin/equipment-loans/` | A + equipment.manage | itemId, memberId, dueAt | 201 Loan | I; require eligible member and available safe item; 409 equipment_unavailable. | equipment_loans, equipment_items |
| `POST /admin/equipment-loans/{id}/return/` | A + equipment.manage | conditionIn (GOOD, FAIR, DAMAGED), reason? | 200 Loan | I; close once under item lock; 409 invalid_transition. Damaged returns update maintenance status. | equipment_loans, equipment_items |
| `GET /admin/maintenance/` | A + maintenance.manage | page, status?, facilityId?, itemId? | 200 Page<Maintenance> | Restrict to authorized cases. | maintenance_requests |
| `POST /admin/maintenance/` | A + maintenance.manage | facilityId?, itemId?, summary, staffId? | 201 Maintenance | I; exactly one target and scoped staff assignee. | maintenance_requests |
| `POST /admin/maintenance/{id}/actions/` | A + maintenance.manage | action (SCHEDULE, START, RESOLVE, CANCEL), reason, closureStartsAt?, closureEndsAt? | 200 Maintenance | I; facility closure create/release also needs schedule.manage. Validate transitions. 409 booking_conflict or invalid_transition. | maintenance_requests, schedule_blocks, equipment_items |
| `GET /account/notifications/` | U | page, unread?, kind? | 200 Page<Notification> | Owner inbox. Allowlisted safe links only. | notifications |
| `PUT /account/notifications/{id}/read/` | U | — | 204 | Owner only; set once and safely repeat. | notifications |
| `GET /account/notification-preferences/` | U | — | 200 Preferences | Own settings; default optional email off. | notification_preferences |
| `PATCH /account/notification-preferences/` | U | announcementsInApp?, marketingEmail? | 200 Preferences | Marketing email requires enabled channel and reviewed consent process; 409 channel_unavailable. | notification_preferences |
| `GET /account/announcements/` | U | page | 200 Page<Announcement> | Active audience plus eligible preference. Only published, unexpired copy. | announcements, notification_preferences |
| `GET /admin/announcements/` | A + messaging.manage | page, status?, audience? | 200 Page<Announcement> | Editorial scope includes drafts. | announcements |
| `POST /admin/announcements/` | A + messaging.manage | title, body, audience, expiresAt? | 201 Announcement | I; draft, bounded plain text and declared audience. | announcements |
| `POST /admin/announcements/{id}/actions/` | A + messaging.manage | action (PUBLISH, RETRACT), reason | 200 Announcement | I; 409 invalid_transition. Publish only with active expiry window. | announcements, outbox_events |
| `GET /admin/contact-messages/` | A + contacts.manage | page, status?, topic? | 200 Page<ContactMessage> | PII-safe list excludes message body and email. | contact_messages |
| `GET /admin/contact-messages/{id}/` | A + contacts.manage | — | 200 ContactDetail | Restricted detail, audit contact access. | contact_messages, audit_events |
| `POST /admin/contact-messages/{id}/closure/` | A + contacts.manage | reason | 200 ContactMessage | I; closed status and timestamps; 409 invalid_transition. | contact_messages, audit_events |
| `GET /member/achievements/` | M | page | 200 Page<Achievement> | Own active awards derived from real activity. | member_achievements, achievement_definitions |
| `GET /member/activity/` | M | page, kind?, from?, to? | 200 Page<Activity> | Owner-only union, stable timeline cursor. No personal data about other participants. | reservations, attendance_records, event_results, member_achievements |
| `GET /super-admin/achievement-definitions/` | S + system.configure | page, status? | 200 Page<AchievementDefinition> | Governed master data. | achievement_definitions |
| `POST /super-admin/achievement-definitions/` | S + system.configure | code, name, criterion, threshold | 201 AchievementDefinition | I; approved criterion and positive threshold, 409 duplicate_code. | achievement_definitions |
| `POST /super-admin/achievement-definitions/{id}/retirement/` | S + system.configure | reason | 200 AchievementDefinition | I; preserve earned history; 409 invalid_transition. | achievement_definitions |
| `GET /super-admin/configuration/` | S + system.configure | — | 200 Configuration | Allowlisted business settings only; no secrets. | club_settings |
| `PATCH /super-admin/configuration/` | S + system.configure | timezone?, currency?, slotMinutes?, cancelNoticeMinutes?, registrationCutoffMinutes?, maxBookingMinutes?, sportCategories?, reason | 200 Configuration | I, recent step-up. Mandatory reason for this PATCH. 409 historical_configuration_locked or category_in_use. | club_settings, sports, audit_events |
| `GET /admin/reports/operations/` | A + reports.operations | from, to, groupBy, sportId?, facilityId? | 200 Report | Whitelisted operational metrics and IDs, 366-day range cap; scoped aggregates. | members, reservations, facilities, schedule_blocks, attendance_records |
| `GET /super-admin/reports/executive/` | S + reports.executive | from, to, groupBy | 200 Report | Club aggregates only, no member drill-down; separate finance report. | members, memberships, reservations, attendance_records |
| `GET /super-admin/reports/finance/` | S + finance.oversight | from, to, groupBy | 200 Report | Oversight aggregates and approved monetary measures; no detailed receipts. | invoices, payments, invoice_adjustments, payment_reversals |
| `GET /super-admin/audit/` | S + audit.read | page, actorId?, subjectType?, action?, from?, to? | 200 Page<AuditEvent> | Allowlisted actions and subject types, bounded 90-day range per query, redact payload. | audit_events |

## List queries

- Inventory `q` matches asset tag or name prefix, with `name`, `-name` or `-createdAt` (default `name`). Loans default to `-issuedAt`; maintenance to `-openedAt`; notifications, contact enquiries and audit to `-createdAt`; announcements to `-publishedAt`; awards to `-awardedAt`. Definitions default to name. Activity has a stable descending timestamp, source-kind and source-ID union cursor and a maximum 366-day query window.
- Reports use `groupBy=DAY|WEEK|MONTH`, extract fixed metrics only and cap buckets. `from` and `to` are ISO club-local dates delimiting an inclusive/exclusive window. Financial cash events use receipt/post timestamps, invoice totals use issue dates, and as-of balance is a point-in-time value instead of a sum of time buckets. Do not expose small sensitive cohorts until the reporting policy approves a suppression threshold.
