# Identity, members and sports

The account is the authentication principal. Club membership, staff assignment and coach records each have independent lifecycles. Django-owned group and session relations are listed in [Authentication](../AUTHENTICATION.md).

## Entity catalogue

Each entity uses the [database conventions](../DATABASE.md). Fields are required unless marked optional. The primary key is id (BIGINT) except where explicitly stated.

| Entity and purpose | Fields and relationships | Constraints, indexes and validation | Access and retention |
| --- | --- | --- | --- |
| **users** · Accounts and credential state | email:v254, password:v128 (Django encoded or unusable), status:enum(PENDING, ACTIVE, SUSPENDED, CLOSED), email_verified_at:ts?, auth_epoch:uint default 0, is_active:bool, is_staff:bool default false, is_superuser:bool default false, last_login:ts?, date_joined:ts | UQ(email), binary comparison of canonical email, strict canonicalization before insert, IX(status,id). is_active is true exactly for ACTIVE. Staff and superuser flags are reserved for Django infrastructure. Closed identity is pseudonymized under the retention policy. | Self sees minimal account data. Identity administration requires explicit capabilities. R-Identity. |
| **external_identities** · Bound external sign-in subjects | user_id:ref(users), issuer:v255, subject:v255, linked_at:ts | UQ(issuer,subject), UQ(user_id,issuer) for one identity per provider. Binary comparison. Detach by authorized deletion after confirming a usable alternative credential. Binding and unlinking are audited. | Self or approved identity recovery. R-Short for expired support evidence, R-Identity for active links. |
| **auth_action_tokens** · Single-use verify, reset and invitation credentials | user_id:ref(users), issued_by_id:ref(users)?, token_digest:bin32, purpose:enum(VERIFY_EMAIL, RESET_PASSWORD, STAFF_INVITE), expected_email:v254, expires_at:ts, consumed_at:ts?, revoked_at:ts? | UQ(token_digest), IX(user_id,purpose,expires_at), IX(expires_at). Bind redemption to canonical email and purpose, consume under lock, enforce one-time use. For a staff invitation, approved groups already belong to the pre-provisioned pending account and are checked again on redemption. | Server only. R-Short, purge with expiry policy. |
| **login_sessions** · Revocable Django browser-session registry | user_id:ref(users), session_digest:bin32, auth_epoch:uint, created_at:ts, last_seen_at:ts, expires_at:ts, revoked_at:ts? | UQ(session_digest), IX(user_id,revoked_at,expires_at), IX(expires_at). Match digest to the current Django session key, check account epoch and idle/absolute TTLs. Never copy the raw session key. | Self session list and restricted support. R-Short. |
| **members** · Operational member profile | user_id:one(users), member_no:v24, display_name:v120, phone:v32?, emergency_name:v120?, emergency_phone:v32?, onboarding_at:ts?, status:enum(PENDING, ACTIVE, SUSPENDED, ARCHIVED) | UQ(user_id), UQ(member_no), IX(status,id), IX(display_name,id). Emergency fields are an optional pair, encrypted through the approved storage design. A member may have zero active paid terms. | Owner and scoped staff. Emergency fields reserved for need-to-know. R-Identity. |
| **staff_profiles** · Operational staff assignment | user_id:one(users), staff_no:v24, display_name:v120, status:enum(INVITED, ACTIVE, INACTIVE) | UQ(user_id), UQ(staff_no), IX(status,id). Active staff profile is required for either staff portal. Capabilities are resolved from Django groups. | Staff directory and security administration. R-Identity. |
| **sports** · Public sport catalogue and enrollment policy | slug:v80, name:v120, category:v40, description:text, visibility:enum(DRAFT, PUBLIC, ARCHIVED), enrollment_required:bool, enrollment_limit:uint?, requires_current_qualification:bool | UQ(slug), IX(visibility,category,name,id). Category is controlled master data, limit when supplied is positive. Stable accepted slugs are never reassigned. Apply the qualification policy at session time. | Published projection is public, sports editors write. R-Catalogue. |
| **sport_enrollments** · Member participation in a sport | member_id:ref(members), sport_id:ref(sports), status:enum(ACTIVE, WITHDRAWN), joined_at:ts, changed_at:ts | UQ(member_id,sport_id), IX(sport_id,status,id), IX(member_id,status,id). Rejoin updates the row under the appropriate locks. Audit records preserve transitions. Count only active rows toward the sport limit. | Owner and enrollment staff. R-History. |
| **coaches** · Coach directory and scheduling resource | staff_id:one(staff_profiles)?, slug:v80, display_name:v120, biography:text?, status:enum(ACTIVE, INACTIVE), visibility:enum(DRAFT, PUBLIC, ARCHIVED) | UQ(staff_id) when supplied, UQ(slug), IX(visibility,status,display_name,id). External coaches can have a resource record without login. Archive through scheduling impact review. | Published projection is public. Coach editors manage records. R-Catalogue. |
| **coach_qualifications** · Verified coaching credentials | coach_id:ref(coaches), issuer:v120, credential:v120, valid_through:date?, verified_at:ts?, verification_note:v240? | UQ(coach_id,issuer,credential), IX(coach_id,valid_through). Verification notes are staff-only. Publish approved display text only. A credential contributes to eligibility only after verification and through the applicable local expiry date. | Coach editors verify, public sees approved labels. R-Catalogue with restricted supporting data. |
| **coach_sports** · Coach qualifications to teach a sport | coach_id:ref(coaches), sport_id:ref(sports), status:enum(ACTIVE, INACTIVE), assigned_at:ts | UQ(coach_id,sport_id), IX(sport_id,status,coach_id). A coach may be assigned to sessions only in an active coach-sport assignment. | Coach editors write with referral to scheduling. R-Catalogue. |

## Relationships

```mermaid
erDiagram
    users ||..o{ external_identities : user_id
    users ||..o{ auth_action_tokens : user_id
    users |o..o{ auth_action_tokens : issued_by_id
    users ||..o{ login_sessions : user_id
    users ||..o| members : user_id
    users ||..o| staff_profiles : user_id
    members ||..o{ sport_enrollments : member_id
    sports ||..o{ sport_enrollments : sport_id
    staff_profiles |o..o| coaches : staff_id
    coaches ||..o{ coach_qualifications : coach_id
    coaches ||..o{ coach_sports : coach_id
    sports ||..o{ coach_sports : sport_id
```
