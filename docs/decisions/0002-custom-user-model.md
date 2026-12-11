# 0002 Custom user model

**Status** Proposed for Phase 02.

Start with `accounts.User` derived from `AbstractUser`, with business data in separate member or staff records. Confirm the identifier and lifecycle rules before approving the model. When approved, configure `AUTH_USER_MODEL` and include the model in `accounts/0001_initial` before the first authentication-related migration. Use references to the configured user model from other apps.

Phase 01 defers Django’s authentication apps, database models and migrations.
