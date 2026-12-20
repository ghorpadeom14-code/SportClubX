# Security and data protection

This is the Phase 02 control design. See [Authentication](AUTHENTICATION.md) and [Permissions](PERMISSIONS.md) for enforcement details.

| Boundary or data | Required controls |
| --- | --- |
| Public requests | Validate body sizes and allowlisted values. Rate-limit registration, recovery, contact and email delivery. Avoid account enumeration. Serve only published projections. |
| Browser and origin | TLS, trusted host/proxy configuration, secure cookies, CSRF on unsafe operations, narrow CSP and explicit allowed resource origins. Escape user-provided strings. Keep authenticated responses out of shared caches. |
| Identity and staff provisioning | Django password and session mechanisms, single-use expiring tokens, session rotation/revocation, step-up, verified invitation templates and separation of duties. Require MFA for production staff access under the approved design. |
| Private member data | Minimize name, contact, participation and emergency fields. Restrict emergency access and audit reads, including reason. Encrypt restricted emergency data at rest with managed keys. Keep member identifiers and contact details out of general logs and public media. |
| Payments and invoices | Restrict receipt capture, approval and reconciliation by scope. Store safe external references and no PAN, CVV, bank account credentials or raw provider payloads. Encrypt backups and separate production permissions. |
| Concurrent and repeated commands | Enforce DB uniqueness, row locks, append-only audit and transactional outbox delivery. Keep idempotency keys scoped and hashed inputs free of logged PII. Handle unknown command outcomes safely across retries. |
| Reports and audit | Redact event payloads and evidence, protect exports, and audit access to sensitive reports. Track request IDs, not tokens. Use restricted accounts to read audit, shorter access to operational logs and encrypted retention where approved. |
| Secrets and environments | Use independently scoped credential sets for every environment. Store DB, OAuth, email, encryption and signing material in a secret manager. Do not expose them in Angular bundles, shared notes or logs. Rotate keys with revocation and restore procedures. |

Review object-level authorization on query lists, detail, related IDs, nested actions, filters, bulk commands and export paths. Selected retention windows, staff step-up and recovery procedures, consent policy, privacy ownership and jurisdiction must be approved before accepting real data. Respond to incidents through a documented session-revocation, credential-rotation, access-review and evidence-preservation process. [OWASP Authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) · [Django CSRF protection](https://docs.djangoproject.com/en/5.2/ref/csrf/) · [Angular browser protections](https://angular.dev/best-practices/security)

## Initial password setup for Google accounts

An eligible Google-only member can use **Account Settings → Set up password**. Django sends the code to the registered email that matches the verified address from Google Sign-In for that browser session. Users with an older session may need to sign in again. Google OAuth can stay in Testing mode.

The eight-digit code expires after ten minutes. Django stores its keyed digest, allows five guesses and five sends per hourly window, and enforces a 60-second resend cooldown. Resending invalidates the previous code. Enrollment requires the same Django browser session and CSRF. On success Django invalidates the code, rotates the session, and records an audit event. The Primary Admin can refresh the directory and promote the Club Admin through the existing password-verified workflow.

Before enabling the feature on an approved environment, configure Django's authenticated SMTP relay with `SPORTCLUBX_SMTP_HOST`, `SPORTCLUBX_SMTP_PORT`, `SPORTCLUBX_SMTP_USER`, `SPORTCLUBX_SMTP_PASSWORD`, and `SPORTCLUBX_EMAIL_FROM`. Django requires STARTTLS for this flow. Set `SPORTCLUBX_PASSWORD_SETUP_ENABLED=1` after configuring delivery and testing it on isolated staging. Render Free blocks ports 25, 465, and 587. Confirm that the relay supports STARTTLS on a reachable alternative such as 2525. Keep the feature disabled until a supported relay is available. [Django email settings](https://docs.djangoproject.com/en/5.2/topics/email/#smtp-backend) · [Render Free outbound limitations](https://render.com/docs/free#other-limitations)

## Primary Admin and Admin Manager password recovery

The project owner must explicitly authorize a named recovery operator for each incident. Only that operator may use a trusted Linux terminal with approved, temporary production database access. Django Admin permissions, including superuser status, do not grant this terminal access or unlock native edits for a Primary Admin or Admin Manager.

1. Record the owner’s approval and incident reference in the restricted operations log. Confirm the exact production MySQL host, verified TLS, and the affected administrator’s email and authority using approved read-only access.
2. From the deployed revision’s `backend` directory, run `python manage.py changepassword '<admin-email>' --settings=config.settings.production` in a private interactive terminal. Enter a strong password only at the hidden prompts and use the approved secure handoff to the verified account owner.
3. Verify that the same account can sign in and still holds its assigned authority. Record the outcome without credentials and remove the operator’s temporary database access. If account compromise is suspected, also complete the session and linked-identity security review.
