# Permissions

The development shells display only headings and context. The backend exposes one intentionally public endpoint and retains CSRF middleware. DRF defaults to authenticated access on future views until they declare an explicit policy.

| Proposed actor | Candidate scope |
| --- | --- |
| Visitor | Public club and catalogue information |
| Member | Their own profile, memberships, reservations, training and balances |
| Admin | Authorized club operations, potentially including sales and reception |
| Super admin | Approved permissions, audit review and executive access |

Verify permissions and object ownership on the server. Angular guards may improve navigation after authentication is approved. Client role values carry no authorization authority. Keep passwords and credentials out of LocalStorage, Angular configuration and Git. Use synthetic test data and keep private member information out of the repository. Use deployment secrets and an explicit same-origin or allowlisted cross-origin policy after the session and hosting designs are approved.

Open decisions include role grants and revocation, staff boundaries, session and CSRF design, multifactor authentication, audit visibility and retention.
