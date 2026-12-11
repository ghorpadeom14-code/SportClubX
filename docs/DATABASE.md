# MySQL database design

Phase 02 specifies **47 proposed application tables** for one club. The schema excludes Django-owned authentication, session, content type and migration infrastructure from that count. Use Django 5.2 ORM migrations against a new SportClubX MySQL 8.4 LTS database in a later approved phase. The Phase 01 SQLite development setting and database-free health endpoint continue to serve the foundation.

| Model section | Tables | Main relationships |
| --- | ---: | --- |
| [Identity, members and sports](schema/IDENTITY.md) | 11 | A user may have a member profile and a staff profile; coaches may be staff; members enroll in sports. |
| [Facilities, scheduling and reservations](schema/SCHEDULING.md) | 11 | Facilities and coaches own exclusive occupancy; programs own sessions; members hold reservations and session enrollments. |
| [Membership, billing and finance](schema/FINANCE.md) | 9 | Plan versions govern terms; invoices itemize charges; confirmed receipts, approved adjustments and posted reversals determine balance. |
| [Events, equipment, messaging and governance](schema/OPERATIONS.md) | 16 | Events own registrations and results; equipment owns loans; users receive notices; sensitive commands append audit records. |

Each model section gives physical table names, required fields, keys, indexes, constraints, access and retention. Its Mermaid diagram shows the foreign keys, including those pointing across domains. See [Domain ownership](DOMAIN_MODEL.md) for app boundaries and derived values.

## Physical conventions

- Use InnoDB, strict SQL mode, Django’s MySQL backend and `READ COMMITTED`, with a UTC connection/session timezone. Use `utf8mb4` for text. Apply an approved binary collation for exact comparison of canonical login identifiers, external identity keys, opaque tokens stored as text, normalized slugs and other case-sensitive protocol keys. Keep search/display collation separate. Verify engine, collation and constraints on the exact chosen MySQL version before creating application migrations.
- Use an auto-increment signed `BIGINT` primary key named `id` unless the catalogue specifies otherwise. Foreign keys match target type. API IDs are decimal strings to avoid JavaScript integer precision loss. A nullable FK is marked `?`; `one` denotes a unique FK. Every FK has a leading index unless another declared key covers it.
- `vN` means `VARCHAR(N)`, `char3` means `CHAR(3)`, `text` means `TEXT`, `uint` means nonnegative `INT` with a DB check, `smallint` means `SMALLINT`, `bool` means `BOOLEAN`, `bin32` means 32 bytes of binary data, `ts` means UTC `DATETIME(6)`, `date` means `DATE`, `json` means `JSON` with an allowlisted typed payload, and `money` means `DECIMAL(14,2)`. `enum` means constrained `VARCHAR(32)` with Django choices and a DB check, using longer length only where an explicitly approved code requires it. Django-owned auth field sizes follow Django’s migration contract. Unless stated, maintain required `created_at` and `updated_at` timestamps for mutable rows, and a creation timestamp only for append-only rows; named domain timestamps remain authoritative.
- Every persistent event time uses aware datetimes in Django and UTC internally. The club’s IANA timezone controls opening hours, calendars, weekly quotas and date/time presentation. API writes use RFC 3339 timestamps with offsets. For facility and coach schedule changes, explicitly reject a local time that maps to no instant or an offset that does not agree with the club timezone. Distinguish repeated times by offset.
- Match currencies across an invoice and its entries. Serialize money as fixed-scale decimal strings, and use integer cents or Decimal for comparisons. Proposed initial deployment uses one approved two-decimal currency; currency conversion, taxes and multi-currency are separate decisions.
- `UQ` denotes a unique key and `IX` an index. Use DB uniqueness and same-row checks where possible. MySQL unique keys permit multiple NULL values. Use explicit locks for active-only uniqueness, capacity, cross-table validity, overlapping time ranges and ledger totals. Avoid conditional Django unique constraints that MySQL cannot enforce.
- Enforce shape checks for nullable fields using explicit `IS NULL` / `IS NOT NULL` predicates. MySQL considers an UNKNOWN check expression satisfied. Cross-record rules belong in shared domain commands and transaction tests. Code paths for imports, background jobs and administrative actions use the same commands.

[Django MySQL backend](https://docs.djangoproject.com/en/5.2/ref/databases/#mysql-notes) · [MySQL CHECK constraints](https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html)

## Deletion and data retention

Default FK behavior is restrictive; use Django `PROTECT` for business records and DB referential integrity. Archive master data and retire commercial terms. Issued financial records, audit entries and attendance corrections retain history. Redact personal data where policy permits and preserve a stable pseudonymous ID for referenced records. Disposable session, token and notification rows may be deleted by scheduled maintenance once subject references and applicable holds allow it.

| Retention class | Proposed treatment |
| --- | --- |
| R-Identity | Keep while needed for account and club operations. On closure immediately revoke access, then remove optional PII and pseudonymize after policy and hold review. |
| R-Catalogue | Retain referenced versions and archived records. Review unreferenced drafts for deletion. |
| R-History | Keep attributable operational facts according to approved retention. Pseudonymize when member identity ceases to be required. |
| R-Finance | Preserve immutable invoices, receipts and reversals for the approved statutory period and dispute holds. Limit access and archive encrypted. |
| R-Audit | Preserve append-only attributable change history for the approved investigation and audit period. Keep restricted, redacted exports. |
| R-Short | Purge expired auth and idempotency material, resolved support enquiries, old inbox rows and delivered outbox work on a reviewed schedule. For a starting value use 7 days for completed idempotency keys and 90 days for closed contact enquiries, pending approval. |

## Query strategy

Scope queries by actor and filter before aggregation. Use cursor keys ending in `id` for large operational lists and indexed time ranges for reporting. For occupancy queries, the resource, state and start bound form the leading index; end time remains in the overlap predicate. Measure historic interval scans and use archived retention partitions or a materialized reporting projection only if measured workloads justify them. Use `select_related` and bounded prefetches for lists. Qualify and explain plans against synthetic MySQL data, including large member histories and date-window reports. Favor prefix search on normalized values and review full-text search as a separate enhancement. Financial reads aggregate approved ledger facts and maintain no mutable stored balance.

## Initialization gate

Apply the accepted [custom-user decision](decisions/0002-custom-user-model.md) in `accounts/0001_initial` before auth migrations. Sequence the remaining apps by FK dependency, deferring cross-domain FKs only where a real migration cycle warrants it. Establish one club settings row, bootstrap administration and seed tier codes through separately reviewed steps. Dry-run the migration plan against an isolated disposable MySQL instance after approval, then rehearse backup, restore and forward recovery. Phase 02 contains schema specifications only.
