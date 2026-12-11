# Database

Phase 01 uses an isolated SQLite development setting at `backend/db.sqlite3`. The development server can create the ignored file while checking for pending migrations. Phase 01 applies no migrations, and the liveness view does not query the database. Production settings configure no database. Phase 02 will review MySQL, schema ownership, data retention, transactions and the test database strategy. Existing SportSync databases are outside this project.

## Identity migration gate

Proposed decision for Phase 02 is a minimal custom `accounts.User` based on Django’s `AbstractUser`, with separate member and staff profiles as needed. Decide the login identifier, data constraints and profile ownership before enabling Django authentication apps. Approve `AUTH_USER_MODEL` and create the custom model in the accounts app’s first migration before running any initial authentication migrations. See [the decision record](decisions/0002-custom-user-model.md).

Open questions include time-zone and scheduling granularity, retention requirements, concurrent reservation constraints and payment reconciliation.
