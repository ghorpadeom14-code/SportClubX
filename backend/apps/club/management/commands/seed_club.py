from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.club.models import Facility, Plan, Sport


class Command(BaseCommand):
    help = "Create unpublished SportClubX examples without changing existing records."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Example seeding requires development settings.")
        for name, category in (("Tennis", "Court sports"), ("Basketball", "Court sports"), ("Football", "Field sports")):
            Sport.objects.get_or_create(slug=name.lower(), defaults={"name": name, "category": category})
        Facility.objects.get_or_create(slug="example-court", defaults={"name": "Example court", "kind": Facility.Kind.COURT, "capacity": 4})
        for code in Plan.Code.values:
            Plan.objects.get_or_create(plan_code=code, defaults={
                "plan_name": code.title(), "price": 0, "currency": "INR", "term_months": 1,
                "active_booking_limit": 1, "weekly_booking_limit": 1, "advance_booking_days": 7,
            })
        self.stdout.write(self.style.SUCCESS("Unpublished examples are available in Django Admin."))
