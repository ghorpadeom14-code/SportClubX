# Participation and scheduling API

These commands coordinate member eligibility, real-time capacity, schedule locks and delegated staff operations.

Use the [shared API conventions](../API.md). Paths below are relative to `/api/v1`. The authorization expression uses the [permission catalogue](../PERMISSIONS.md). All rows are planned contracts.

## Representations

- **SportEnrollment** `{id, sportId, status, joinedAt, changedAt}`. **ProgramEnrollment** substitutes `programId`. **SessionEnrollment** `{id, sessionId, status, joinedAt, canceledAt?, memberId?, memberName?}`, with member fields only in staff rosters.
- **Session** `{id, programId, facilityId, coachId, startsAt, endsAt, registrationClosesAt, capacity, status, placesRemaining}`. **Reservation** `{id, facilityId, sportId, memberId, startsAt, endsAt, partySize, status, canceledAt?, outcomeAt?}` and optional permitted member-facing cancellation reason.
- **Availability** `{facilityId, timezone, evaluatedAt, slots: [{startsAt, endsAt}]}`. **Hour** `{weekday, startMin, endMin}`. **WeeklyHours** `{resourceId, windows: Hour[]}`. **Block** `{id, resourceType, resourceId, ownerType?, ownerId?, startsAt, endsAt, kind, state, reason?}`.
- **Attendance** `{id, sessionEnrollmentId, status, recordedAt}`; staff response adds permitted note. **EventRegistration** `{id, eventId, status, joinedAt, changedAt, result?, memberId?, memberName?}` with member fields only on staff views.
- **EventResult** `{id, registrationId, rank?, scoreLabel?, status, updatedAt}`. **EventAdmin** adds `{visibility, facilityIds: ID[]}` to the [PublicEvent](CATALOGUE.md) shape.

## Endpoints (42)

| Method and path | Access | Request | Success | Validation and additional errors | Model |
| --- | --- | --- | --- | --- | --- |
| `GET /member/sport-enrollments/` | M | page, status? | 200 Page<SportEnrollment> | Own joins only. | sport_enrollments |
| `POST /member/sport-enrollments/` | M | sportId | 201 SportEnrollment | I; active profile, participation policy and capacity under locks; 409 capacity_reached or already_enrolled. Withdrawn row may rejoin. | sport_enrollments |
| `POST /member/sport-enrollments/{id}/withdrawal/` | M | — | 200 SportEnrollment | I; 409 dependent_enrollments_active when future activities rely on that sport. Own row. | sport_enrollments, program_enrollments, reservations |
| `GET /member/program-enrollments/` | M | page, status? | 200 Page<ProgramEnrollment> | Own program enrollments. | program_enrollments |
| `POST /member/program-enrollments/` | M | programId | 201 ProgramEnrollment | I; validate sport and membership eligibility and cap; 409 capacity_reached or already_enrolled. | program_enrollments |
| `POST /member/program-enrollments/{id}/withdrawal/` | M | — | 200 ProgramEnrollment | I; cancel eligible future places first; 409 dependent_enrollments_active. | program_enrollments, session_enrollments |
| `GET /member/sessions/` | M | page, programId?, from?, to?, sort? | 200 Page<Session> | Published scheduled occurrences only; safe remaining capacity estimate. | sessions, schedule_blocks, session_enrollments |
| `GET /member/session-enrollments/` | M | page, sessionId?, status? | 200 Page<SessionEnrollment> | Own roster places, including historical ones. | session_enrollments |
| `POST /member/session-enrollments/` | M | sessionId | 201 SessionEnrollment | I; require active program enrollment and check current cutoff, capacity and personal time collision; 409 capacity_reached, schedule_conflict or already_enrolled. | session_enrollments, sessions |
| `POST /member/session-enrollments/{id}/cancellation/` | M | reason? | 200 SessionEnrollment | I; before enrollment cutoff and attendance; 409 cancellation_closed or invalid_transition. | session_enrollments, attendance_records |
| `GET /member/facilities/{id}/availability/` | M | sportId, from, to, durationMinutes, partySize | 200 Availability | Allowlisted bounded range up to seven days within horizon; unsupported sport/size returns 422. No member details. | facilities, facility_hours, schedule_blocks |
| `GET /member/reservations/` | M | page, facilityId?, status?, from?, to?, sort? | 200 Page<Reservation> | Owner scope and full history, bounded interval filters. | reservations, schedule_blocks |
| `GET /member/reservations/{id}/` | M | — | 200 Reservation | Owner scope; no override or audit detail. | reservations, schedule_blocks |
| `POST /member/reservations/` | M | facilityId, sportId, startsAt, endsAt, partySize | 201 Reservation | I; revalidate entitlement, availability, quota, cutoff and capacity; 409 booking_conflict, schedule_conflict, quota_exceeded or eligibility_changed. | reservations, schedule_blocks |
| `POST /member/reservations/{id}/cancellation/` | M | reason? | 200 Reservation | I; cutoff and owner checks under locks; 409 cancellation_closed or invalid_transition. | reservations, schedule_blocks |
| `GET /admin/reservations/` | A + bookings.read | page, q?, facilityId?, memberId?, status?, from?, to?, sort? | 200 Page<Reservation> | Scope staff view; use indexed member reference or booking ID search. | reservations, schedule_blocks |
| `POST /admin/reservations/` | A + bookings.manage | memberId, facilityId, sportId, startsAt, endsAt, partySize, reason, override? | 201 Reservation | I; delegated member eligibility plus hard checks; explicit override also needs bookings.override and audit; 409 booking_conflict, schedule_conflict, quota_exceeded or eligibility_changed. | reservations, schedule_blocks, audit_events |
| `POST /admin/reservations/{id}/actions/` | A + bookings.manage | action (CANCEL, COMPLETE, MARK_NO_SHOW), reason, override? | 200 Reservation | I; lifecycle/timing, 409 invalid_transition or cancellation_closed. Override requires bookings.override. | reservations, schedule_blocks, audit_events |
| `GET /admin/schedule/blocks/` | A + schedule.manage | page, resourceType, resourceId, from, to, state? | 200 Page<Block> | From/to required maximum 31 days. Operational projection only. | schedule_blocks |
| `GET /admin/facilities/{id}/hours/` | A + facilities.manage | — | 200 WeeklyHours | Bounded fixed-size calendar list. | facility_hours |
| `PUT /admin/facilities/{id}/hours/` | A + facilities.manage + schedule.manage | windows: Hour[], reason | 200 WeeklyHours | I; normalize overnight rows; 409 incompatible_active_usage; lock resource. | facility_hours, schedule_blocks |
| `GET /admin/coaches/{id}/hours/` | A + schedule.manage | — | 200 WeeklyHours | Bounded fixed-size calendar list. | coach_hours |
| `PUT /admin/coaches/{id}/hours/` | A + schedule.manage | windows: Hour[], reason | 200 WeeklyHours | I; validate disjoint weekday windows and future occupancy; 409 incompatible_active_usage. | coach_hours, schedule_blocks |
| `POST /admin/schedule/blackouts/` | A + schedule.manage | resourceType (FACILITY, COACH), resourceId, startsAt, endsAt, reason | 201 Block | I; enforce resource lock and no active overlap; 409 booking_conflict. | schedule_blocks |
| `POST /admin/schedule/blackouts/{id}/release/` | A + schedule.manage | reason | 200 Block | I; closures only, preserve occupancy history; 409 invalid_transition. A maintenance-linked case must close or release through its maintenance command. | schedule_blocks, maintenance_requests |
| `GET /admin/sessions/` | A + schedule.manage | page, programId?, status?, from?, to?, sort? | 200 Page<Session> | Operational schedule with completed and canceled history. | sessions, schedule_blocks |
| `POST /admin/sessions/` | A + schedule.manage | programId, facilityId, coachId, startsAt, endsAt, capacity, registrationClosesAt | 201 Session | I; creates scheduled occurrence. Verify coach assignment and current qualifications if required, facility capacity and both calendars; 409 booking_conflict. | sessions, schedule_blocks, coach_sports |
| `PATCH /admin/sessions/{id}/` | A + schedule.manage | facilityId?, coachId?, startsAt?, endsAt?, capacity?, registrationClosesAt?, reason? | 200 Session | I; check resulting range and resource allocations under locks; 409 booking_conflict, incompatible_active_usage or invalid_transition. | sessions, schedule_blocks |
| `POST /admin/sessions/{id}/actions/` | A + schedule.manage | action (CANCEL, COMPLETE), reason | 200 Session | I; audit; cancellation updates roster and allocations; 409 invalid_transition. | sessions, session_enrollments, schedule_blocks |
| `GET /admin/sessions/{id}/roster/` | A + attendance.manage | page, status? | 200 Page<SessionEnrollment> | Roster projected with member display name only for authorized staff. | session_enrollments, members |
| `PUT /admin/sessions/{id}/attendance/{enrollmentId}/` | A + attendance.manage | status (PRESENT, LATE, ABSENT, EXCUSED), note?, correctionReason? | 200 Attendance | I; enrollment belongs to session, confirmed, time reached; correction reason required after original record. 409 invalid_transition. | attendance_records, session_enrollments, audit_events |
| `GET /member/attendance/` | M | page, from?, to?, status? | 200 Page<Attendance> | Own outcome and recorded time. Exclude staff notes. | attendance_records |
| `GET /member/event-registrations/` | M | page, status?, eventId? | 200 Page<EventRegistration> | Own entries and published result, if any. | event_registrations, event_results |
| `POST /member/event-registrations/` | M | eventId | 201 EventRegistration | I; open before cutoff, eligible and capacity available; 409 capacity_reached, schedule_conflict or already_registered. | event_registrations, events |
| `POST /member/event-registrations/{id}/withdrawal/` | M | reason? | 200 EventRegistration | I; before registration cutoff unless separate authorized case management; 409 cancellation_closed. | event_registrations |
| `GET /admin/events/` | A + events.manage | page, q?, sportId?, kind?, status?, from?, to?, sort? | 200 Page<EventAdmin> | Authorized management catalogue. | events, schedule_blocks |
| `POST /admin/events/` | A + events.manage | slug, sportId?, title, kind, startsAt, endsAt, registrationClosesAt, capacity, requiresMembership | 201 EventAdmin | I; draft; tournaments need sport. 409 slug_taken. | events |
| `PATCH /admin/events/{id}/` | A + events.manage | title?, sportId?, startsAt?, endsAt?, registrationClosesAt?, capacity?, requiresMembership?, visibility?, reason? | 200 EventAdmin | I; scheduled time changes with facility allocation also need schedule.manage; 409 booking_conflict or incompatible_active_usage. | events, schedule_blocks |
| `PUT /admin/events/{id}/facilities/` | A + events.manage + schedule.manage | facilityIds, reason | 200 EventAdmin | I; distinct eligible facilities for entire event window; 409 booking_conflict or incompatible_active_usage. | events, schedule_blocks |
| `POST /admin/events/{id}/actions/` | A + events.manage | action (OPEN, CLOSE, COMPLETE, CANCEL), reason | 200 EventAdmin | I; canceling allocated event also needs schedule.manage; cutoff and lifecycle checks, 409 invalid_transition. | events, event_registrations, schedule_blocks |
| `GET /admin/events/{id}/registrations/` | A + events.manage | page, status? | 200 Page<EventRegistration> | Restricted roster projection with member ID and display name. | event_registrations, members |
| `PUT /admin/events/{id}/results/{registrationId}/` | A + events.manage | rank?, scoreLabel?, status (DRAFT, PUBLISHED), reason? | 200 EventResult | I; correct event/registration, actual participant and completed event for publication; 409 invalid_transition. | event_results, event_registrations |

## List queries

- Reservation and session queries filter by the IDs and state in their rows, plus `from` inclusive and `to` exclusive on start. Cap ranges at 366 days. Sort tokens are `-startsAt` (default), `startsAt` and `-createdAt` where creation time is relevant. Admin reservation `q` matches exact reservation ID or normalized member number prefix.
- Sports, program and event enrollment histories default to `-joinedAt`; member attendance defaults to `-recordedAt`. Roster pages default to enrollment ID ascending. Admin event `q` searches title prefix. Event sort uses `startsAt` (default), `-startsAt` or `title`, with the same date range cap.
- Schedule blocks default to `startsAt` with stable ties. Return blocks overlapping the requested time window, including those that start before it. Resource IDs must match resource type. Weekly hour writes are bounded to 28 windows.
