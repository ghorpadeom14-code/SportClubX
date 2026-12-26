from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from apps.club.models import Event, Facility, Plan, Program, Slot, Sport
from apps.club.scheduling import CLUB_TIME_ZONE, active_blackouts, operating_hours, overlapping, within_operating_hours
from apps.club.services import add_slot


CATALOGUE = (
    ("badminton", "badminton-court-01", "Badminton Court 01", Facility.Kind.COURT, 4,
     "badminton-skills-academy", "Badminton Skills Academy", 12,
     "Practice grip, footwork and shot placement through coached drills.",
     "sportclubx-badminton-open", "SportClubX Badminton Open", 24, 7),
    ("cricket", "cricket-practice-nets", "Cricket Practice Nets", Facility.Kind.GROUND, 8,
     "cricket-performance-training", "Cricket Performance Training", 16,
     "Develop batting and bowling technique through supervised net drills.",
     "sportclubx-cricket-challenge", "SportClubX Cricket Challenge", 32, 14),
)
PLANS = (
    (Plan.Code.SILVER, "Silver", 499, 1, 2, 7),
    (Plan.Code.GOLD, "Gold", 999, 2, 4, 14),
    (Plan.Code.PLATINUM, "Platinum", 1499, 3, 6, 21),
)


class Command(BaseCommand):
    help = "Preview or create the permanent catalogue without updating existing records."

    def add_arguments(self, parser):
        parser.add_argument("--start-date", required=True, type=date.fromisoformat,
                            help="First slot date in the Django club time zone (YYYY-MM-DD).")
        parser.add_argument("--apply", action="store_true", help="Create the reviewed missing records.")
        parser.add_argument("--confirm-target", help="Exact host:port/database printed by the dry run.")

    def handle(self, *, start_date, apply, confirm_target, **options):
        config = connection.settings_dict
        target = f"{config['HOST'] or 'local'}:{config['PORT'] or 'default'}/{config['NAME']}"
        if apply and confirm_target != target:
            raise CommandError("Run the dry run and confirm its exact database target before applying.")
        self.stdout.write(f"Target {target} | {'apply' if apply else 'dry run'} | {timezone.get_current_timezone_name()}")
        try:
            with transaction.atomic():
                results = self.populate(start_date, apply)
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from None
        except IntegrityError:
            raise CommandError("A catalogue constraint or concurrent change blocked the run. Review a new dry run.") from None
        self.stdout.write("\n".join(results))

    def populate(self, start_date, apply):
        results = []

        def record(model, key, fields, *, sport=None):
            lookup = "plan_code" if model is Plan else "slug"
            candidates = model.objects.filter(**{lookup: key})
            row = candidates.select_for_update().first() if apply else candidates.first()
            if model is not Plan:
                label = "name" if model is Facility else "title"
                if model.objects.filter(**{f"{label}__iexact": fields[label]}).exclude(**{lookup: key}).exists():
                    raise CommandError(f"{model.__name__} {key} has a matching name under another slug.")
            if row:
                differences = [field for field, value in (fields | {lookup: key}).items() if getattr(row, field) != value]
                if sport is not None and set(row.sports.values_list("pk", flat=True)) != {sport.pk}:
                    differences.append("sports")
                if differences:
                    raise CommandError(f"{model.__name__} {key} conflicts on {', '.join(differences)}.")
                results.append(f"Keep {model.__name__} {key}")
                return row
            row = model(**{lookup: key}, **fields)
            row.full_clean()
            if model is Event and row.registration_closes_at <= timezone.now():
                raise CommandError(f"{key} requires a future registration deadline.")
            if apply:
                row.save(force_insert=True)
                if sport is not None:
                    row.sports.add(sport)
            results.append(f"{'Created' if apply else 'Would create'} {model.__name__} {key}")
            return row

        sports = {sport.slug: sport for sport in Sport.objects.filter(slug__in=["badminton", "cricket"], published=True)}
        if set(sports) != {"badminton", "cricket"}:
            raise CommandError("Existing published badminton and cricket sport slugs are required.")

        zone = timezone.get_current_timezone()
        for (sport_slug, facility_slug, name, kind, party, program_slug, title, seats, description,
             event_slug, event_title, capacity, offset) in CATALOGUE:
            sport = sports[sport_slug]
            facility = record(Facility, facility_slug, dict(name=name, kind=kind, capacity=party,
                              published=True, member_bookable=True, status=Facility.Status.OPEN), sport=sport)
            record(Program, program_slug, dict(title=title, description=description, sport_id=sport.pk,
                   enrollment_limit=seats, published=True, requires_membership=False))
            starts = datetime.combine(start_date + timedelta(days=offset), time(10), zone)
            record(Event, event_slug, dict(title=event_title, kind=Event.Kind.TOURNAMENT, sport_id=sport.pk,
                   status=Event.Status.OPEN, starts_at=starts, ends_at=starts + timedelta(hours=4),
                   registration_closes_at=starts - timedelta(days=1), capacity=capacity,
                   published=True, requires_membership=False))
            count = self.slots(facility, start_date, CLUB_TIME_ZONE, apply)
            results.append(f"{facility_slug}: {count} new one-hour slots from {start_date} at 08:00 and 17:00")
        for code, label, price, active, weekly, advance in PLANS:
            record(Plan, code, dict(plan_name=label, price=Decimal(price), currency="INR", term_months=1,
                   active_booking_limit=active, weekly_booking_limit=weekly, advance_booking_days=advance,
                   benefits={"includedBenefits": [f"Up to {active} active and {weekly} weekly bookings",
                                                   f"Book up to {advance} days ahead"]}, published=True))
        return results

    def slots(self, facility, start_date, zone, apply):
        count = 0
        for day in range(7):
            for hour in (8, 17):
                start = datetime.combine(start_date + timedelta(days=day), time(hour), zone)
                end = start + timedelta(hours=1)
                if facility.pk:
                    existing = overlapping(Slot.objects.filter(facility=facility), start, end)
                    if existing.filter(starts_at=start, ends_at=end, is_open=True).exists() and existing.count() == 1:
                        continue
                    if existing.exists() or overlapping(active_blackouts(facility), start, end).exists():
                        raise CommandError(f"{facility.slug} has a closed or overlapping interval at {start.isoformat()}.")
                    if not within_operating_hours(operating_hours(facility), start, end):
                        raise CommandError(f"{facility.slug} has operating hours outside {start.isoformat()}.")
                if start <= timezone.now():
                    raise CommandError(f"{facility.slug} requires a future slot at {start.isoformat()}.")
                if apply:
                    add_slot(facility.pk, start, end)
                count += 1
        return count
