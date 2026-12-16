# Coach publication and catalogue synchronization

The public directory projects only the fields in the shared Coach model. Demo mode uses the same tab-scoped record store as Admin Demo. Member enrolments and bookings keep their own session history and resolve sport, facility and coach names against the shared catalogue. The public and member catalogues use stable resource IDs for relationships and slugs for details. Resetting Admin Demo restores its seed and clears Admin changes in the current tab. Existing Member Demo history is retained. When old snapshots lack a publication flag, the original sample coaches retain their seeded visibility and custom profiles are restored as drafts.

## Existing Django contract used by Angular

All paths below are relative to `/api/v1/`.

| Method and path | Contract |
| --- | --- |
| GET `public/coaches/` | `{ items: Coach[], nextCursor: string \| null }`. Accepts `q` (name prefix), `sportId`, `sort=name\|-name`, `limit`, and `cursor`. |
| GET `public/coaches/{slug}/` | Same public Coach projection. Unpublished or missing slugs return 404. |
| GET `admin/coaches/` | Same pagination, plus `visibility=PUBLIC\|DRAFT` and `published: boolean` on each item. |
| POST `admin/coaches/`, PATCH `admin/coaches/{id}/` | Authenticated with CSRF. Accepts `slug`, `displayName`, `biography`, `sportIds`, `qualificationLabels`, `published`. Returns the saved Admin projection with stable server ID. The editor keeps the slug fixed after creation. |
| DELETE `admin/coaches/{id}/` | Authenticated with CSRF. Return 204 after deletion and 409 when referenced history prevents deletion. |

Coach fields are `id`, `slug`, `displayName`, nullable `biography`, `sportIds` and `qualificationLabels`. Public responses should exclude private contact information, unpublished sport references and internal fields. Admin endpoints enforce club permission server-side. The frontend preserves API errors (401, 403, 404, validation and conflict) and refreshes coach lists and detail reads after successful mutations. It never substitutes fictional rows for live failures.

## Remaining server work

- Add server-owned `active: boolean` independently of `published: boolean`. Expose it on Admin list and detail responses, accept it in POST/PATCH, and allow `active=true\|false` filtering on Admin lists. Require both flags on public list, detail and sport-filtered coach reads. Match permitted transitions to scheduling constraints, returning a structured validation error or 409 for blocked mutations.
- Add nullable `specialization: string` to Admin reads/writes and the public projection when a profile is visible. Apply length validation and retain existing bio/qualification fields. The current Angular live form sends only fields supported by Django today.
- Keep IDs immutable and enforce stable, unique slugs. Prevent assigning a missing sport and preserve dated session/booking history on coach removal. Use the existing versioned error envelope for validation and conflicts. If session records need coach publication or activity enforcement, return the authoritative coach ID on session reads and validate it server-side when accepting new participation.

## Other datasets

Sports and facilities are now projected from the Admin Demo records, including active status and facility capacity. Public programs and Member training sessions represent different domain objects. Demo sessions and bookings use shared catalogue references, while sample operational feeds keep their own scenario records. Public events and membership plan previews already use typed REST reads in live mode. The homepage facility feature remains an editorial overview, while the facility directory and Member booking choices read the shared records. Phase 10A has no Admin program, plan or event editors. Member plan selection, personal enrollments, transactions and bookings remain separate from Admin sample rosters. Cross-account synchronization needs authenticated endpoints and server-authoritative state. It should reuse the existing versioned catalogue and participation contracts.
