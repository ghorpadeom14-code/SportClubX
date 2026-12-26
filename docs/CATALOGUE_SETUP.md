# Permanent catalogue setup

The production rollback reference before this phase is 87242dcdfab197266d3613c92fe9069258ff2c08. The command creates only approved catalogue records and slots. Facility slots are scheduled at 08:00–09:00 and 17:00–18:00 Asia/Kolkata time and stored as UTC timestamps; Django's `TIME_ZONE=UTC` and `USE_TZ=True` remain unchanged. Existing drafts, mismatched records or overlapping slots stop the transaction. Matching records are retained. Run from backend using a reviewed Linux environment with Enzonic identity-verified TLS and authorized production credentials only after explicit approval. Keep the Render migration flag disabled.

1. Privately compare the exact Enzonic hostname and schema with the approved production target. Capture and verify a backup. Choose a first slot date in the future (ideally within seven days) using the club time zone. Keep that date for any rerun.
2. Preview and inspect every addition. Resolve conflicts with a separate approval.

   ~~~bash
   python manage.py verify_database_connection --settings=config.settings.production
   python manage.py populate_production_catalogue --start-date YYYY-MM-DD --settings=config.settings.production
   ~~~

3. Apply only the approved plan, substituting the exact target from the dry run.

   ~~~bash
   python manage.py populate_production_catalogue --start-date YYYY-MM-DD --apply --confirm-target 'EXACT_HOST:3306/main' --settings=config.settings.production
   ~~~

4. Rerun the dry run with the same date and expect no new work. Verify the Admin and public lists, the dates and available slots, and the authenticated Member lists. Review future slots and events in Admin as the initial dates pass.

## Refresh expired dates

Keep the original population date as the record of this release. Add fresh non-overlapping intervals through Admin Schedule → Slots. Skip any interval already present. Leave past slots, held bookings and reservations in place. For a repeat tournament, create a new event with a stable edition-specific slug and a future registration deadline, start and end. Check the Admin list for that slug before creating it. Keep the earlier event and its registrations. Close or complete the earlier event using the existing Admin actions when appropriate. Any new edition without an explicit image mapping uses the existing event card fallback.

## Approved Member setup

In Admin, find the approved existing active Member account. Issue a subscription from Memberships using its Member ID, the published plan ID, and a start time at or before the time the Member will book. Settle its invoice with an actual offline payment, record the real reference and amount, and verify the payment through Admin. Approve the subscription once the invoice is fully settled. The term must cover the selected slot and its plan limits. If the existing Sport requires training enrollment, the Member must first enroll in a published program for that sport. Leave that enrollment requirement in place.

## Image provenance

The six WebP files under frontend/public/images/originals were generated for SportClubX with OpenAI ImageGen using fictional scenes and people. They depict an indoor badminton court, outdoor cricket nets, badminton and cricket coaching, a badminton tournament and a cricket competition. No third-party stock photos were used. The images are catalogue illustrations. The original Sports and Coaches PNGs remain byte-identical. Each new file uses its matching public slug as its basename.
