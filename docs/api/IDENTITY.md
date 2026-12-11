# Identity and access API

These contracts define browser authentication, ownership and controlled staff provisioning.

Use the [shared API conventions](../API.md). Paths below are relative to `/api/v1`. The authorization expression uses the [permission catalogue](../PERMISSIONS.md). All rows are planned contracts.

## Representations

- **Accepted** `{message}`, a generic response for public asynchronous email requests. **OAuthStart** `{authorizationUrl}`, points to the approved Google authorization endpoint.
- **Session** `{userId, email, memberId?, staffId?, portals: string[], capabilities: string[], expiresAt}`; frontend navigation hints. Staff MFA challenge completion belongs to the selected factor implementation and must be contracted before enabling staff login. Pre-authentication state stays in a short-lived server session.
- **BrowserSession** `{id, createdAt, lastSeenAt, expiresAt, current}`. **Profile** `{id, memberNo, displayName, phone?, emergencyName?, emergencyPhone?, onboardingAt?, status}`. **MemberSummary** `{id, memberNo, displayName, phone?, status}`. **EmergencyContact** `{name?, phone?}`.
- **Staff** `{id, userId, staffNo, displayName, status, roleTemplateIds: string[]}`. **RoleTemplate** `{id, name, portals: string[], capabilities: string[]}`. **AccountState** `{id, status, sessionsRevoked}`.


## Endpoints (29)

| Method and path | Access | Request | Success | Validation and additional errors | Model |
| --- | --- | --- | --- | --- | --- |
| `GET /auth/csrf/` | P | — | 204 + CSRF cookie | Issue or refresh the cookie for a same-origin browser. | — |
| `POST /auth/register/` | P | email, password, displayName | 202 Accepted | Validate format and password policy; generic result for a duplicate. Unverified member account only. | users, members, auth_action_tokens |
| `POST /auth/email/verify/` | P | token | 204 | Consume matching verification token; 400 invalid_token. Member signs in separately. | users, members, auth_action_tokens |
| `POST /auth/email/resend/` | P | email | 202 Accepted | Generic result; rate-limit and supersede active verification token when eligible. | auth_action_tokens, outbox_events |
| `POST /auth/login/` | P | email, password | 200 Session | Generic 401 invalid_credentials. A staff flow can return 403 step_up_required with a short-lived server challenge. | users, login_sessions |
| `POST /auth/logout/` | U | — | 204 | Revoke current session, clear cookies; client can treat 401 as already logged out. | login_sessions |
| `POST /auth/password/forgot/` | P | email | 202 Accepted | Generic response including unknown and unavailable identities. | auth_action_tokens, outbox_events |
| `POST /auth/password/reset/` | P | token, newPassword | 204 | 400 invalid_token; invalidate sessions. Staff recovery follows the approved staff policy. | users, auth_action_tokens, login_sessions |
| `POST /auth/google/start/` | P | intent (SIGN_IN or SIGN_UP), returnTo? | 200 OAuthStart | Allowlisted relative return path, browser-bound state. Provider configuration required. | external_identities |
| `GET /auth/google/callback/` | P | code and state, or provider error and state | 303 Location | Consume valid state, check claims and explicit linking rules. Redirect to a safe local error route on invalid callbacks. | external_identities, users, login_sessions |
| `POST /account/google/link/` | U | returnTo? | 200 OAuthStart | Require recent independent reauthentication. Same callback, with link intent bound to the signed-in user. | external_identities |
| `DELETE /account/google/link/` | U | — | 204 | Require recent reauthentication and an alternative credential; 409 last_sign_in_method. | external_identities |
| `GET /auth/session/` | U | — | 200 Session | Return current server capabilities; no raw session key. | users, login_sessions |
| `GET /account/sessions/` | U | page | 200 Page<BrowserSession> | Own sessions only, return bounded metadata. | login_sessions |
| `DELETE /account/sessions/{id}/` | U | — | 204 | Own session only. Also support current-session revocation. | login_sessions |
| `GET /member/profile/` | M | — | 200 Profile | Own profile only. Hide staff-only fields. | members |
| `PATCH /member/profile/` | M | displayName?, phone?, emergencyName?, emergencyPhone? | 200 Profile | Validate optional contact pair. Owner controls own data. Archived profiles are inaccessible. | members |
| `POST /member/onboarding/` | M | displayName, phone? | 200 Profile | Pending-only; I; complete required profile fields, 409 onboarding_already_complete. | members, idempotency_keys |
| `GET /admin/members/` | A + members.read | page, q?, status?, sort? | 200 Page<MemberSummary> | No emergency or credential fields in list. | members |
| `GET /admin/members/{id}/` | A + members.read | — | 200 MemberSummary | Object scope. Emergency data uses separate access. | members |
| `PATCH /admin/members/{id}/` | A + members.read + members.write | displayName?, phone?, status?, reason? | 200 MemberSummary | Reason required for status change; audit; 409 invalid_transition for incompatible history. | members, audit_events |
| `GET /admin/members/{id}/emergency-contact/` | A + members.emergency | purposeCode | 200 EmergencyContact | Approved purpose code and audited scoped access; no bulk access. | members, audit_events |
| `GET /super-admin/staff/` | S + staff.provision | page, status?, sort? | 200 Page<Staff> | Restricted staff projection. | staff_profiles, users |
| `POST /super-admin/staff/invitations/` | S + staff.provision | email, displayName, roleTemplateIds, reason | 201 Staff | I; allowlisted Admin-level grants only for invite. Current staff step-up; 409 identity_review_required for existing identity. Notify via outbox. | users, staff_profiles, auth_action_tokens |
| `POST /auth/invites/accept/` | P | token, password | 204 | 400 invalid_token; validate pending identity, revalidate invitation grants, activate staff record; MFA gate before staff access. | users, staff_profiles, auth_action_tokens |
| `GET /super-admin/role-templates/` | S + roles.manage | — | 200 RoleTemplate[] | Return current delegation allowlist and approved capability bundles. | users |
| `PUT /super-admin/staff/{id}/roles/` | S + roles.manage | roleTemplateIds, reason | 200 Staff | I, step-up, protected template guard, 409 last_access_admin or invalid_transition; revoke sessions. | staff_profiles, users, audit_events |
| `POST /super-admin/staff/{id}/deactivation/` | S + staff.provision + security.manage | reason | 200 Staff | I, step-up; clear staff grants, disable staff profile and revoke sessions; 409 last_access_admin or invalid_transition. | staff_profiles, users, login_sessions, audit_events |
| `POST /super-admin/accounts/{id}/security-actions/` | S + security.manage | action (SUSPEND, RESTORE, REVOKE_SESSIONS), reason | 200 AccountState | I, step-up, no self-targeting, serialize last-admin checks; 409 last_access_admin or invalid_transition. | users, login_sessions, audit_events |

## List queries

- Browser sessions default to `-createdAt` and are scoped to the active user.
- Members support `q` on member number and display-name prefix, `status`, and `sort=name|-name|-createdAt` (default `name`).
- Staff supports `status`, and `sort=name|-createdAt` (default `name`). Role templates are a bounded registry, with no arbitrary permission mutation.
