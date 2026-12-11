# Events, equipment, messaging and governance

Operational data stays in the owning domain. Reporting reads authorized facts and aggregates. The outbox makes notifications retryable after transactions commit.

## Entity catalogue

Each entity uses the [database conventions](../DATABASE.md). Fields are required unless marked optional. The primary key is id (BIGINT) except where explicitly stated.

| Entity and purpose | Fields and relationships | Constraints, indexes and validation | Access and retention |
| --- | --- | --- | --- |
| **events** · Public events and tournament schedules | sport_id:ref(sports)?, slug:v80, title:v120, kind:enum(EVENT, TOURNAMENT), visibility:enum(DRAFT, PUBLIC, ARCHIVED), status:enum(DRAFT, OPEN, CLOSED, COMPLETED, CANCELED), starts_at:ts, ends_at:ts, registration_closes_at:ts, capacity:uint, requires_membership:bool | UQ(slug), IX(visibility,status,starts_at,id), IX(sport_id,starts_at,id). Positive capacity, valid ranges and cutoff ≤ start. Publish tournament with sport. Facility allocations use schedule_blocks. | Public projection plus restricted administration. R-History. |
| **event_registrations** · Member entry in an event | event_id:ref(events), member_id:ref(members), status:enum(CONFIRMED, WITHDRAWN, CANCELED), joined_at:ts, changed_at:ts | UQ(event_id,member_id), IX(event_id,status,id), IX(member_id,status,id). Capacity under event lock. Rejoin if event open, capacity remains and eligibility holds. Event-wide cancellation releases as part of the same operation. | Owner and event staff. R-History. |
| **event_results** · Recorded outcome for a tournament entry | registration_id:one(event_registrations), recorded_by_id:ref(users), rank:uint?, score_label:v80?, status:enum(DRAFT, PUBLISHED), updated_at:ts | UQ(registration_id), IX(status,id). Positive rank if set, ties permitted. Publish after event completion. Audit corrections and keep public projections consent-aware. | Event staff write. Member sees own results. Public results need approved display consent. R-History. |
| **equipment_items** · Serialized equipment inventory | facility_id:ref(facilities)?, asset_tag:v48, name:v120, condition:enum(GOOD, FAIR, DAMAGED), status:enum(AVAILABLE, ISSUED, MAINTENANCE, RETIRED) | UQ(asset_tag), IX(facility_id,status,id), IX(status,name,id). ISSUED tracks one open loan, update inventory and loan together under item lock. | Equipment staff, no public inventory details. R-Catalogue. |
| **equipment_loans** · Issue and return history | item_id:ref(equipment_items), member_id:ref(members), issued_by_id:ref(users), returned_by_id:ref(users)?, issued_at:ts, due_at:ts, returned_at:ts?, condition_out:enum(GOOD, FAIR), condition_in:enum(GOOD, FAIR, DAMAGED)? | IX(item_id,returned_at,id), IX(member_id,issued_at,id). At most one open loan per item under lock, due ≥ issue, close requires return timestamp, actor and condition. | Equipment staff and owner history when surfaced. R-History. |
| **maintenance_requests** · Facility or equipment maintenance case | facility_id:ref(facilities)?, item_id:ref(equipment_items)?, closure_id:one(schedule_blocks)?, opened_by_id:ref(users), assigned_staff_id:ref(staff_profiles)?, summary:v160, status:enum(OPEN, SCHEDULED, IN_PROGRESS, RESOLVED, CANCELED), opened_at:ts, closed_at:ts? | Exactly one of facility or item. IX(status,opened_at,id), IX(facility_id,status,id), IX(item_id,status,id). Optional closure must be a facility blackout for the same facility. Progress history in audit. | Maintenance staff. R-History. |
| **notification_preferences** · Opt-in flags for optional messaging | user_id:one(users), announcements_in_app:bool, marketing_email:bool default false, updated_at:ts | UQ(user_id). Security and transactional notices follow service policy independently. Marketing requires confirmed consent if enabled in a later phase. | Self only, messaging service reads consent. R-Identity. |
| **announcements** · Published club communications | created_by_id:ref(users), title:v140, body:text, audience:enum(MEMBERS, STAFF), status:enum(DRAFT, PUBLISHED, RETRACTED), published_at:ts?, expires_at:ts? | IX(audience,status,published_at,id). Project only eligible published content to recipients who have opted in. Announcement read tracking by user is a future extension. | Messaging staff publish, recipients see audience-matched feed. R-Catalogue. |
| **notifications** · Recipient-specific in-app inbox | user_id:ref(users), event_key:v120, kind:v40, title:v140, payload:json, created_at:ts, read_at:ts? | UQ(user_id,event_key), IX(user_id,read_at,created_at,id), IX(user_id,created_at,id). Payload has allowlisted link and opaque refs, no sensitive message body. | Owner-only inbox. R-Short. |
| **contact_messages** · Minimal inbound public enquiry | sender_name:v120, email:v254, topic:enum(GENERAL, FACILITIES, MEMBERSHIP), body:text, status:enum(NEW, CLOSED), created_at:ts, closed_at:ts? | IX(status,created_at,id). Bound text size, plain-text rendering and rate limits. Never accept files. Retain only for approved support period. | Anonymous submission, reception inbox access. R-Short and personal data. |
| **achievement_definitions** · Curated activity milestones | code:v48, name:v100, criterion:enum(ATTENDANCE_COUNT, TOURNAMENT_PARTICIPATION), threshold:uint, status:enum(ACTIVE, RETIRED) | UQ(code), threshold > 0, freeze criterion after awards or create a new code. No arbitrary rules expressions. | Master-data editors write. R-Catalogue. |
| **member_achievements** · Derived awards granted from verified activity | member_id:ref(members), achievement_id:ref(achievement_definitions), awarded_at:ts, revoked_at:ts? | UQ(member_id,achievement_id), IX(member_id,awarded_at,id). Recompute from confirmed attendance or completed registrations. Restore or revoke with audited source change. | Owner reads, trusted worker writes. R-History. |
| **audit_events** · Append-only accountability records | actor_id:ref(users)?, action:v80, subject_type:v60, subject_id:v64, reason:v240?, detail:json, request_id:v64, created_at:ts | IX(created_at,id), IX(actor_id,created_at,id), IX(subject_type,subject_id,created_at,id). Subject is an immutable logical reference. Append in the same transaction for critical writes. Scrub secrets and PII from detail. | Audit reviewers read with redaction; application paths append only. R-Audit. |
| **club_settings** · One business configuration row | id:smallint primary key fixed at 1, timezone:v64, sport_categories:json, currency:char3, slot_minutes:uint, cancel_notice_minutes:uint, registration_cutoff_minutes:uint, max_booking_minutes:uint, member_booking_rule_version:uint, updated_by_id:ref(users), updated_at:ts | PK(id) and CHECK(id=1). Validate IANA zone, approved currency and bounded policy values. Time-zone or currency change with historic records requires separately approved conversion policy. Validate category codes and reject removal of referenced values. | Configuration capability only. R-Catalogue plus audit. |
| **outbox_events** · Committed domain event delivery queue | dedupe_key:v140, event_type:v80, payload:json, state:enum(PENDING, LEASED, SENT, DEAD), attempts:uint, available_at:ts, lease_until:ts?, created_at:ts | UQ(dedupe_key), IX(state,available_at,id), IX(state,lease_until,id). Retry with exponential backoff, leases expire, consumers deduplicate. Payload references domain records. For short-lived email delivery material use an encrypted restricted payload or generate the token in the worker under a dedicated transaction. | Worker only. R-Short. |
| **idempotency_keys** · Repeat-safe authenticated commands | user_id:ref(users), action:v80, key:v80, input_digest:bin32, resource_ref:v80?, response_status:smallint?, created_at:ts, expires_at:ts | UQ(user_id,action,key), IX(expires_at,id). Reserve and complete in the write transaction. Store only bounded resource references and replay metadata. Durable business identifiers remain after key expiry. | Internal, scoped to writer and action. R-Short. |

## Relationships

```mermaid
erDiagram
    sports |o..o{ events : sport_id
    events ||..o{ event_registrations : event_id
    members ||..o{ event_registrations : member_id
    event_registrations ||..o| event_results : registration_id
    users ||..o{ event_results : recorded_by_id
    facilities |o..o{ equipment_items : facility_id
    equipment_items ||..o{ equipment_loans : item_id
    members ||..o{ equipment_loans : member_id
    users ||..o{ equipment_loans : issued_by_id
    users |o..o{ equipment_loans : returned_by_id
    facilities |o..o{ maintenance_requests : facility_id
    equipment_items |o..o{ maintenance_requests : item_id
    schedule_blocks |o..o| maintenance_requests : closure_id
    users ||..o{ maintenance_requests : opened_by_id
    staff_profiles |o..o{ maintenance_requests : assigned_staff_id
    users ||..o| notification_preferences : user_id
    users ||..o{ announcements : created_by_id
    users ||..o{ notifications : user_id
    members ||..o{ member_achievements : member_id
    achievement_definitions ||..o{ member_achievements : achievement_id
    users |o..o{ audit_events : actor_id
    users ||..o{ club_settings : updated_by_id
    users ||..o{ idempotency_keys : user_id
    contact_messages
    outbox_events
```
