# Facilities, scheduling, reservations and attendance

Facilities and coaches are exclusive resources. A session may carry many enrollments against its own capacity. See [Business rules](../BUSINESS_RULES.md) for the lock order and overlap protocol.

## Entity catalogue

Each entity uses the [database conventions](../DATABASE.md). Fields are required unless marked optional. The primary key is id (BIGINT) except where explicitly stated.

| Entity and purpose | Fields and relationships | Constraints, indexes and validation | Access and retention |
| --- | --- | --- | --- |
| **facilities** · Bookable courts, grounds and rooms | slug:v80, name:v120, kind:enum(COURT, GROUND, ROOM, OTHER), status:enum(OPEN, OUT_OF_SERVICE, ARCHIVED), visibility:enum(DRAFT, PUBLIC, ARCHIVED), capacity:uint, member_bookable:bool, min_minutes:uint?, max_minutes:uint? | UQ(slug), IX(visibility,status,kind,name,id). Positive capacity and permitted duration bounds. Each row is a single exclusive physical resource. Model separately reservable courts as separate rows. | Published projection is public. Facility editors write. R-Catalogue. |
| **facility_sports** · Supported sports per facility | facility_id:ref(facilities), sport_id:ref(sports) | UQ(facility_id,sport_id), IX(sport_id,facility_id). Removal requires impact review for future allocations. | Public projection for published rows. R-Catalogue. |
| **facility_hours** · Weekly operating windows | facility_id:ref(facilities), weekday:uint, start_min:uint, end_min:uint | UQ(facility_id,weekday,start_min), weekday 0–6 Monday first, 0 ≤ start_min < end_min ≤ 1440. Disallow overlapping rows for a day under facility lock. Split overnight windows. | Published operating hours may be public. R-Catalogue. Changes audited. |
| **coach_hours** · Weekly coach availability | coach_id:ref(coaches), weekday:uint, start_min:uint, end_min:uint | UQ(coach_id,weekday,start_min), same clock checks and overlap rule as facility_hours. Review future schedules before replacing hours. | Staff schedule access. R-Catalogue. Changes audited. |
| **programs** · Bookable training or coaching offering | sport_id:ref(sports), slug:v80, title:v120, description:text, visibility:enum(DRAFT, PUBLIC, ARCHIVED), enrollment_limit:uint?, requires_membership:bool | UQ(slug), IX(sport_id,visibility,title,id). Positive enrollment limit when supplied. No enrollment fee in initial design. | Published projection is public. R-Catalogue. |
| **program_enrollments** · Standing member enrollment in a program | program_id:ref(programs), member_id:ref(members), status:enum(ACTIVE, WITHDRAWN), joined_at:ts, changed_at:ts | UQ(program_id,member_id), IX(program_id,status,id), IX(member_id,status,id). Active participation counts toward capacity. Re-entry reuses record and audits transition. | Owner and training staff. R-History. |
| **sessions** · One scheduled occurrence of a program | program_id:ref(programs), starts_at:ts, ends_at:ts, capacity:uint, status:enum(SCHEDULED, COMPLETED, CANCELED), registration_closes_at:ts | IX(program_id,starts_at,id), IX(status,starts_at,id). Positive capacity and start before end. Scheduled sessions require one facility and one lead coach via schedule blocks, cap at facility capacity, and close enrollment at or before start. Check active coach sport assignment and applicable qualification at the scheduled dates. | Members see approved occurrences and staff manage schedules. R-History. |
| **session_enrollments** · Place in a session roster | session_id:ref(sessions), member_id:ref(members), status:enum(CONFIRMED, CANCELED), joined_at:ts, canceled_at:ts? | UQ(session_id,member_id), IX(session_id,status,id), IX(member_id,status,id). Require active program enrollment, re-check current entitlement and member conflicts, count CONFIRMED under session lock. Re-entry only before cutoff and before attendance. | Owner and authorized roster staff. R-History. |
| **reservations** · An exclusive member facility booking | member_id:ref(members), sport_id:ref(sports), created_by_id:ref(users), starts_at:ts, ends_at:ts, party_size:uint, status:enum(CONFIRMED, CANCELED, COMPLETED, NO_SHOW), cancel_reason:v240?, canceled_at:ts?, outcome_at:ts? | IX(member_id,status,starts_at,id), IX(status,starts_at,id). Exactly one associated facility block. Party size positive and ≤ capacity, range mirrors block and is immutable after confirmation. Application validates eligibility and reschedules by atomic cancel and replacement if later approved. | Owner and booking staff. R-History. |
| **schedule_blocks** · Canonical facility or coach occupancy and closures | facility_id:ref(facilities)?, coach_id:ref(coaches)?, reservation_id:one(reservations)?, session_id:ref(sessions)?, event_id:ref(events)?, created_by_id:ref(users), starts_at:ts, ends_at:ts, kind:enum(RESERVATION, SESSION, EVENT, FACILITY_BLACKOUT, COACH_UNAVAILABLE), state:enum(ACTIVE, RELEASED), reason:v240?, released_at:ts? | IX(facility_id,state,starts_at,ends_at,id), IX(coach_id,state,starts_at,ends_at,id), IX(session_id,kind), IX(event_id,kind). Exactly one resource. Require exactly the named owner for RESERVATION/SESSION/EVENT and zero for closures. Reservations and events use facilities. Under resource locks enforce at most one active block per session per resource type and prevent overlapping active blocks. Closed-out historical occupancy can remain ACTIVE with past times. | Staff see operational details. Members see availability and approved associations. R-History. |
| **attendance_records** · Audited outcome for a session attendee | session_enrollment_id:one(session_enrollments), recorded_by_id:ref(users), recorded_at:ts, status:enum(PRESENT, LATE, ABSENT, EXCUSED), note:v240? | UQ(session_enrollment_id), IX(status,recorded_at,id). Confirmed roster only. No entry before session start. Corrections retain actor, previous status and rationale in audit. | Owner reads, attendance staff write. R-History. |

## Relationships

```mermaid
erDiagram
    facilities ||..o{ facility_sports : facility_id
    sports ||..o{ facility_sports : sport_id
    facilities ||..o{ facility_hours : facility_id
    coaches ||..o{ coach_hours : coach_id
    sports ||..o{ programs : sport_id
    programs ||..o{ program_enrollments : program_id
    members ||..o{ program_enrollments : member_id
    programs ||..o{ sessions : program_id
    sessions ||..o{ session_enrollments : session_id
    members ||..o{ session_enrollments : member_id
    members ||..o{ reservations : member_id
    sports ||..o{ reservations : sport_id
    users ||..o{ reservations : created_by_id
    facilities |o..o{ schedule_blocks : facility_id
    coaches |o..o{ schedule_blocks : coach_id
    reservations |o..o| schedule_blocks : reservation_id
    sessions |o..o{ schedule_blocks : session_id
    events |o..o{ schedule_blocks : event_id
    users ||..o{ schedule_blocks : created_by_id
    session_enrollments ||..o| attendance_records : session_enrollment_id
    users ||..o{ attendance_records : recorded_by_id
```
