# Public and catalogue API

Public serializers expose published club information. Editorial endpoints require task-specific Admin capabilities.

Use the [shared API conventions](../API.md). Paths below are relative to `/api/v1`. The authorization expression uses the [permission catalogue](../PERMISSIONS.md). All rows are planned contracts.

## Representations

- **Sport** `{id, slug, name, category, description, enrollmentRequired}`. **SportAdmin** adds `{visibility, enrollmentLimit?, requiresCurrentQualification, updatedAt}`.
- **Facility** `{id, slug, name, kind, capacity, memberBookable, sportIds: ID[]}`. **FacilityAdmin** adds `{status, visibility, minMinutes?, maxMinutes?, updatedAt}`.
- **Coach** `{id, slug, displayName, biography?, sportIds: ID[], qualificationLabels: string[]}`. **CoachAdmin** adds `{staffId?, status, visibility, updatedAt}`. **Qualification** `{id, issuer, credential, validThrough?, verifiedAt?}`.
- **Program** `{id, sportId, slug, title, description, enrollmentLimit?, requiresMembership, visibility}`. Public responses always have PUBLIC visibility.
- **PlanVersion** `{id, planCode, planName, version, price, currency, termMonths, activeBookingLimit, weeklyBookingLimit, advanceBookingDays, benefits}`. See [finance](FINANCE.md) for publication controls.
- **PublicEvent** `{id, slug, sportId?, title, kind, status, startsAt, endsAt, registrationClosesAt, capacity, requiresMembership}`. **Accepted** `{message}`.

## Endpoints (26)

| Method and path | Access | Request | Success | Validation and additional errors | Model |
| --- | --- | --- | --- | --- | --- |
| `GET /public/sports/` | P | page, q?, category?, sort? | 200 Page<Sport> | Public sports only, bounded search. | sports |
| `GET /public/sports/{slug}/` | P | — | 200 Sport | Published record only; 404 for hidden slug. | sports |
| `GET /public/facilities/` | P | page, q?, sportId?, kind?, sort? | 200 Page<Facility> | Public facilities; no occupancy or internal notes. | facilities, facility_sports |
| `GET /public/facilities/{slug}/` | P | — | 200 Facility | No other member activity or maintenance detail. | facilities, facility_sports |
| `GET /public/coaches/` | P | page, q?, sportId?, sort? | 200 Page<Coach> | Public active coaches and approved qualifications. | coaches, coach_sports, coach_qualifications |
| `GET /public/coaches/{slug}/` | P | — | 200 Coach | Restrict qualification labels to approved public text. | coaches, coach_qualifications |
| `GET /public/programs/` | P | page, q?, sportId?, sort? | 200 Page<Program> | Public program and sport only. | programs |
| `GET /public/programs/{slug}/` | P | — | 200 Program | No private rosters. | programs |
| `GET /public/plan-versions/` | P | page | 200 Page<PlanVersion> | One currently saleable published version per active tier, fixed code order. | membership_plans, membership_plan_versions |
| `GET /public/events/` | P | page, q?, sportId?, kind?, from?, to?, sort? | 200 Page<PublicEvent> | Published events, bounded range; no private registrations. | events |
| `GET /public/events/{slug}/` | P | — | 200 PublicEvent | Publication scope; show capacity policy, no roster. | events |
| `POST /public/contact/` | P | senderName, email, topic, body | 202 Accepted | Plain text, cap body at 2,000 characters, rate-limit. Queue acknowledgement only under approved policy. | contact_messages, outbox_events |
| `GET /admin/sports/` | A + sports.manage | page, q?, category?, visibility?, sort? | 200 Page<SportAdmin> | Editorial access including drafts. | sports |
| `POST /admin/sports/` | A + sports.manage | slug, name, category, description, enrollmentRequired, enrollmentLimit?, requiresCurrentQualification | 201 SportAdmin | I; draft; approved category; 409 slug_taken. | sports |
| `PATCH /admin/sports/{id}/` | A + sports.manage | name?, category?, description?, enrollmentRequired?, enrollmentLimit?, requiresCurrentQualification?, visibility?, reason? | 200 SportAdmin | Publish only valid master data. Audit visibility/policy edits. 409 incompatible_active_usage. | sports, audit_events |
| `GET /admin/facilities/` | A + facilities.manage | page, q?, sportId?, kind?, status?, visibility?, sort? | 200 Page<FacilityAdmin> | Staff filter scope. | facilities, facility_sports |
| `POST /admin/facilities/` | A + facilities.manage | slug, name, kind, capacity, memberBookable, minMinutes?, maxMinutes?, sportIds | 201 FacilityAdmin | I; draft visibility; verify referenced sports and duration limits; 409 slug_taken. | facilities, facility_sports |
| `PATCH /admin/facilities/{id}/` | A + facilities.manage | name?, kind?, capacity?, memberBookable?, minMinutes?, maxMinutes?, sportIds?, status?, visibility?, reason? | 200 FacilityAdmin | Use facility lock, validate impact; 409 incompatible_active_usage. | facilities, facility_sports, schedule_blocks |
| `GET /admin/coaches/` | A + coaches.manage | page, q?, sportId?, status?, visibility?, sort? | 200 Page<CoachAdmin> | Exclude credential documents from lists. | coaches, coach_sports |
| `POST /admin/coaches/` | A + coaches.manage | slug, displayName, biography?, staffId? | 201 CoachAdmin | I; staff link if permitted; 409 slug_taken or coach_link_conflict. | coaches, staff_profiles |
| `PATCH /admin/coaches/{id}/` | A + coaches.manage | displayName?, biography?, status?, visibility?, reason? | 200 CoachAdmin | Publication review, scheduling impact; 409 incompatible_active_usage. | coaches, schedule_blocks |
| `POST /admin/coaches/{id}/qualifications/` | A + coaches.manage | issuer, credential, validThrough?, verified, verificationNote? | 201 Qualification | I; verify credentials before public projection; audit; 409 duplicate_qualification. | coach_qualifications |
| `PUT /admin/coaches/{id}/sports/` | A + coaches.manage | sportIds, reason | 200 CoachAdmin | I; validate approved sport assignment set. Preserve inactive history; 409 incompatible_active_usage. | coach_sports, schedule_blocks |
| `GET /admin/programs/` | A + schedule.manage | page, q?, sportId?, visibility?, sort? | 200 Page<Program> | Operational scope includes draft programs. | programs |
| `POST /admin/programs/` | A + schedule.manage | sportId, slug, title, description, enrollmentLimit?, requiresMembership | 201 Program | I; draft; 409 slug_taken. | programs |
| `PATCH /admin/programs/{id}/` | A + schedule.manage | title?, description?, enrollmentLimit?, requiresMembership?, visibility?, reason? | 200 Program | Program lock; do not undercut active capacity; 409 incompatible_active_usage. | programs, program_enrollments |

## List queries

| Lists | Additional filters and search | Sort tokens, default first |
| --- | --- | --- |
| Sports | `category`; admin also `visibility`; `q` name/slug prefix | `name`, `-name` |
| Facilities | `sportId`, `kind`; admin also `status`, `visibility`; `q` facility name prefix | `name`, `-name`, `capacity` |
| Coaches | `sportId`; admin also `status`, `visibility`; `q` display-name prefix | `name`, `-name` |
| Programs | `sportId`; admin also `visibility`; `q` title prefix | `title`, `-title` |
| Plans | Fixed business order Silver, Gold, Platinum | Fixed |
| Public events | `sportId`, `kind`, `from` inclusive and `to` exclusive on start, max 366 days; `q` title prefix | `startsAt`, `-startsAt`, `title` |
## Member training enrollment

- `GET /api/v1/member/training-programs/` lists published programs with a published sport, available seats, eligibility, and the member’s `enrollmentRevision`. The revision is `0` until the first enrollment.
- `GET /api/v1/member/program-enrollments/` lists the member’s records and their `revision`. Use `status=ACTIVE` or `status=WITHDRAWN` to filter. `POST` on the same path takes `programId` and `expectedRevision` from the training program response.
- `POST /api/v1/member/program-enrollments/{id}/withdrawal/` takes `expectedRevision` from the enrollment response. It releases the seat and keeps the enrollment record, including for unpublished programs.
- Enrollment and withdrawal increment the revision when the state changes. Requests with an older revision return `409 stale_enrollment`. Refresh enrollment and program data before submitting another decision. Migration `club.0015_enrollment_revision` initializes existing enrollments at revision `1`.
- `GET /api/v1/admin/programs/{id}/enrollments/` returns a paginated roster for Club Admins. Admin program responses include active enrollment counts and remaining seats.

Programs currently have no coach assignment or session dates. Enrollment status describes the seat assignment. A program requiring membership checks for a current paid term at enrollment. The workflow uses the existing program and enrollment tables.
