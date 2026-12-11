# User journeys

These are planned workflows. References use the [API v1 contracts](API.md). Transactional requirements and staff powers are defined in [Business rules](BUSINESS_RULES.md) and [Permissions](PERMISSIONS.md).

## 01 · Visitor browses sports

1. A visitor opens the homepage or sport directory and searches by name or filters by category. The server scopes results to published sports and returns a paginated catalogue.
2. The visitor opens a sport by slug and views related public facilities, programs or coaches. The frontend fetches those collections by sport ID.
3. Success means a readable public detail page with entry points to membership or registration. Browsing changes no business data and sends no notifications. Empty lists provide a filter reset. A withdrawn, draft or missing sport returns 404, including on direct navigation.

## 02 · Member registers by email

1. A visitor requests CSRF bootstrap, opens registration and supplies display name, email and password. The browser submits approved fields only.
2. The server validates password and canonical email, rate-limits and creates a pending account and member profile atomically. It records an email verification request and queues delivery. Public input carries no staff roles.
3. Success is the same generic 202 response for eligible, duplicate and unavailable addresses. Malformed input produces field errors. Concurrent registration with the same canonical address yields one account and a generic response to both callers. Delivery retries do not create duplicate users.

## 03 · User signs in with Google

1. A visitor selects Google sign-in or explicitly consents to Google signup. Django starts the browser-bound authorization attempt and redirects via the provider. Production needs approved client credentials and redirect configuration.
2. The backend consumes state, verifies provider claims and the issuing subject, then either signs in a linked active identity or creates a verified member-only identity for a new email with signup consent. An existing email with a new subject requires the user to sign in independently to that account and link from settings.
3. A verified session and safe local redirect indicate success. A canceled popup/redirect, replayed state, expired session, unverified email, provider outage or suspended user yields a safe failure. Send a security notice for explicit account linking or unusual sign-in under approved policy. Staff require separate step-up.

## 04 · User verifies email

1. A pending member follows a verification link and confirms on the frontend. The browser sends the token by POST with CSRF. An email scanner’s GET changes no state.
2. Django checks purpose, email, status, expiry and one-time digest under lock, confirms verification, grants member access and activates the account. The pending member profile still needs onboarding.
3. Success leads to sign-in. Invalid, expired or reused tokens produce safe errors and link to generic resend. Concurrent redemption applies one state change. Queue a verification confirmation only if the notification policy approves it.

## 05 · User recovers a forgotten password

1. A visitor submits an email. The server responds generically and sends a reset link only to an eligible verified identity.
2. The user submits the unconsumed token and a new password. Django validates current identity, token and password, sets the hash with normal controls, consumes the token and revokes existing sessions.
3. Success requests fresh sign-in and queues a credential-change notice. Invalid token and weak password errors are actionable without leaking account status. Suspended accounts remain suspended, and staff use the staff recovery process.

## 06 · Member completes first-time onboarding

1. A verified signed-in member with a pending profile opens the onboarding route. The frontend collects required display name and optional phone.
2. The backend checks profile ownership and permitted fields, records onboarding time and activates the member profile. The signed-in user may edit the permitted contact fields later.
3. Success enters the Member portal. Invalid contact formatting gives field errors; an already-completed or suspended profile follows current state. The user can retry with the same idempotency key. A welcome notice is optional.

## 07 · Member chooses and purchases a plan

1. An active member compares eligible published tier versions, chooses a plan and, for renewal/change, confirms the prior term.
2. The backend revalidates that version, locks the member and plan, creates a pending term and issues an invoice with the current versioned price. The member sees how to arrange manual payment. Staff record actual funds and a separate staff action approves the settled term.
3. Success initially means the invoice and term exist. The subscription activates or schedules only after settlement and approval. A stale price, duplicate pending term, overdue restriction or ineligible predecessor blocks the request. Partial payment leaves it pending; a zero invoice still follows approval. Queue invoice-issued and term activation/scheduling notices.

## 08 · Member books a facility

1. An eligible member chooses sport, facility, date, duration and party size, then selects a valid slot shown by the availability endpoint.
2. On submit, the backend scopes to the member and locks the member and facility. It rechecks term coverage, overdue state, opening hours, sport eligibility, party size, quotas and facility/member conflicts. It persists the reservation and occupancy block together.
3. Success shows the confirmed booking and sends a confirmation after commit. A competing member may win the slot, and a stale policy or ambiguous local time may require new input. Refresh on 409; keep the original idempotency key for uncertain retries. Overnight hours need uninterrupted coverage.

## 09 · Member enrolls in coaching

1. An active member browses coaching programs, joins a program with available quota and chooses a scheduled session linked to it.
2. Django verifies program eligibility and capacity, then validates current session cutoff, personal overlaps and available places. It records program enrollment and session enrollment as separate commands and enforces roster capacity under locks.
3. Success confirms both the program relationship and the specific seat, with a session notice. A full session leaves the program enrollment in place. Past cutoffs, inactive program memberships or recently filled seats trigger refresh or validation. Withdrawal checks dependent future places.

## 10 · Member registers for a tournament

1. An active member chooses an open published tournament, reviews capacity and eligibility and confirms entry.
2. The server locks the member and event, validates cutoff, sport and required term entitlement, checks conflicts and capacity, and creates a confirmed registration.
3. The member sees their entry and receives confirmation after commit. Duplicate entry, lost capacity and closed registration are rejected; event-wide cancellation updates entries and informs registrants. Published outcomes appear when authorized.

## 11 · Member cancels a reservation

1. The owner opens a confirmed booking, sees the cutoff and submits cancellation with an optional reason.
2. Django locks and checks owner, slot, policy and cutoff. It sets terminal cancellation details and releases the occupancy block in the same transaction.
3. The UI shows canceled with a confirmation notice. Cancellation after cutoff is denied and directs the member to the club; an authorized staff exception requires a recorded reason. Safe retries return the existing cancellation result.

## 12 · Admin adds a sport

1. An active staff member with Admin entry and sports management enters a slug, category, name, description and enrollment rules.
2. The server validates master data and uniqueness and creates a draft. The authorized editor reviews and publishes via the catalogue action, recording audit.
3. Public visitors see it after publication. Duplicate slugs, invalid category and incompatible policy changes return actionable errors. Drafts have no public visibility and send no notices.

## 13 · Admin assigns a coach

1. A coach manager verifies the coach profile and qualifications and sets permitted sports. A schedule manager selects that coach for an occurrence.
2. The backend checks both capability boundaries, approved coach/sport association, operating hours, availability on both resources and facility capacity. It creates or updates a session with facility and coach blocks atomically.
3. The schedule displays the assignment. Expired required credentials, unavailable coach, overlap or incompatible confirmed roster blocks the action. Existing enrolled members receive notices for approved schedule cancellations. Direct coach messaging remains an optional channel.

## 14 · Admin manages facility availability

1. A facility manager with scheduling rights edits weekly hours or a schedule manager proposes a blackout with a reason.
2. The backend validates local windows and facility state under its resource lock and checks existing allocations. If impacted, staff review and resolve each booking or session through authorized operations before applying the change.
3. Updated availability is visible after commit. Concurrent holds and local clock anomalies produce conflict or validation errors. Send affected-member notices when an underlying booking or session is changed; never silently displace confirmed bookings.

## 15 · Admin records attendance

1. An attendance-capable admin loads a session roster after the activity starts and chooses a verified outcome for a confirmed enrollment.
2. The server checks roster association and current staff grant, records the unique attendance outcome, and audits changes. A correction requires a reason and triggers engagement recomputation.
3. The member sees their own outcome. Wrong session, canceled enrollment and early recording are rejected. The retry path keeps one recorded outcome. Notify the member on material corrections if approved.

## 16 · Admin records a payment

1. A trained cashier opens a scoped issued invoice and verifies real funds were received by cash, transfer or terminal, then enters amount, receipt time and a stable source reference from an approved register or transfer/terminal statement.
2. Django locks member and invoice, recalculates outstanding and appends a manual receipt with actor and audit if amount fits. It returns a unique receipt, and queues a safe notice.
3. The receipt shows manual source with the new derived balance. Nonpositive amounts, overpayment, a stale invoice or missing supporting evidence fail. Duplicate submissions replay the original result. A manually observed receipt establishes no gateway confirmation.

## 17 · Admin manages an outstanding membership balance

1. A cashier or finance reviewer filters issued invoices by aging, opens a member term and inspects original charges, receipts and outstanding.
2. An authorized cashier may record a verified partial receipt, or request a credit when supported. A membership manager can approve a pending term only after the updated ledger is settled. Reminder delivery uses deduplicated outbox policy.
3. Success shows open, partial or settled amounts and the correct activation state. Outstanding debt stays visible. Overdue accounts may lose new booking eligibility under configured policy. A disputed or concurrently changed balance is refreshed and never edited directly.

## 18 · Admin processes a refund or adjustment

1. A finance staff member files a compact reasoned request against a receipt or invoice. A separate approver reviews evidence and current totals, then approves or rejects after step-up.
2. For a refund, the settlement operator verifies real disbursement and posts the approved reversal. For a receipt correction, no disbursement occurs. An invoice adjustment takes effect at approval. The backend locks ledger owners, validates remaining amounts and appends audit for each step.
3. Success shows the updated ledger and member-safe notice. Self-approval, excessive reversal, negative charge and repeated posting are rejected. A refund can reopen a receivable. Before a scheduled term starts, an outstanding balance returns that term to pending.

## 19 · Super Admin provisions an Admin account

1. An active Super Admin with staff provisioning and recent step-up enters the staff email, approved Admin template and a reason.
2. The server enforces the delegation allowlist, preserves last-admin recovery, reserves a pending staff record and writes invitation and audit entries. The recipient proves mailbox control, sets a password, completes staff MFA setup and signs in with the approved grant.
3. The invited user sees only the allowed Admin workflows. Existing email conflicts go to reviewed identity support; expired invites, protected templates and self-elevation are rejected. Send invitation and security notification through controlled channels.

## 20 · Super Admin reviews analytics

1. A Super Admin opens the dashboard, chooses a club-local date range and grouping and requests the report. Executive and financial reads require their respective capabilities.
2. The backend filters dates and permitted metrics, aggregates time-bounded source records and returns report metadata and safe buckets. It exposes no unauthorized underlying rows.
3. A successful dashboard distinguishes operational counts, charges, receipts, corrections, refunds and as-of balances. Unsupported dimensions, invalid date ranges and missing capabilities produce safe errors. Empty and suppressed cohorts get distinct states. Sensitive report access is logged; no user-facing notice is needed.
