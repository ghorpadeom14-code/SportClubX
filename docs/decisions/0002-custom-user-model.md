# 0002 Custom user model

**Status** Accepted design for Phase 02. Implementation requires a later phase approval.

Use `accounts.User(AbstractUser)` with a `BigAutoField` ID, `db_table = "users"`, `USERNAME_FIELD = "email"`, a custom manager and canonical email uniqueness. Remove inherited `username`, `first_name` and `last_name`. Keep display names on member/staff profiles. Update inherited name helpers to use a safe account fallback, and provide email-based manager and admin forms. Retain Django password, group, permission, and framework compatibility fields. Use `is_active` as the Django backend gate synchronized from the identity lifecycle. Reserve `is_staff` and `is_superuser` for controlled Django infrastructure access, outside product roles.

User email uniqueness applies across member, Admin and Super Admin identities. Use normalized case-insensitive account comparison after canonicalization, binary uniqueness of the resulting value, and explicit manager paths for registrations, invites and administration. Google links use validated issuer and subject, with explicit authenticated linking for an email collision. See [Authentication](../AUTHENTICATION.md).

Use Django groups to bundle granular permissions and separate profile lifecycle, portal entry and object policies. A single role field creates mutually exclusive roles and code branching, while direct user permissions complicate review and revocation. Public registration assigns only member access after verification. Staff provisioning is restricted and audited. See [Permissions](../PERMISSIONS.md).

The first approved identity migration must create the swappable user in `accounts/0001_initial` with `AUTH_USER_MODEL = "accounts.User"` configured. Other apps use `settings.AUTH_USER_MODEL` or `get_user_model()`. Move dependent profile models or related fields into later migrations if needed to avoid a dependency cycle. No schema migration is included in Phase 02. [Django custom user migration guidance](https://docs.djangoproject.com/en/5.2/topics/auth/customizing/#changing-to-a-custom-user-model-mid-project)
