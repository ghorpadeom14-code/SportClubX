from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone

from .models import Booking, Facility, Member, Slot, Sport, User


class ClubModelTests(TestCase):
    @override_settings(DEBUG=True)
    def test_seed_is_idempotent_and_does_not_publish_or_overwrite(self):
        Sport.objects.create(slug="tennis", name="Existing tennis", category="Court")
        for _ in range(2):
            call_command("seed_club", stdout=StringIO())
        self.assertEqual(Sport.objects.count(), 3)
        self.assertEqual(Sport.objects.get(slug="tennis").name, "Existing tennis")
        self.assertFalse(Sport.objects.filter(published=True).exists())

    def test_slot_and_booking_constraints(self):
        facility = Facility.objects.create(slug="court", name="Court", kind="COURT", capacity=4)
        sport = Sport.objects.create(slug="tennis", name="Tennis", category="Court")
        member = Member.objects.create(user=User.objects.create_user(email="member@example.com"), display_name="Member")
        start = timezone.now() + timedelta(days=1)
        slot = Slot.objects.create(facility=facility, starts_at=start, ends_at=start + timedelta(hours=1))
        for fields in ({"party_size": 0, "held_slot": slot}, {"party_size": 1}):
            with self.assertRaises(IntegrityError), transaction.atomic():
                Booking.objects.create(slot=slot, member=member, sport=sport, **fields)
        Booking.objects.create(slot=slot, held_slot=slot, member=member, sport=sport, party_size=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Booking.objects.create(slot=slot, held_slot=slot, member=member, sport=sport, party_size=1)
