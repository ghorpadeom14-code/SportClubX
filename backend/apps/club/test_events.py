from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

from django.contrib.auth.models import Group
from django.db import close_old_connections, connection, connections
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP, Conflict
from .event_services import register_for_event
from .models import Event, EventAttendance, EventRegistration, Member, User
from .test_operations import make_club


def make_member(label):
    return Member.objects.create(user=User.objects.create_user(email=f"{label}@example.invalid"), display_name=label)


def event_dates(start):
    return {"starts_at": start, "ends_at": start + timedelta(hours=2), "registration_closes_at": start - timedelta(hours=1)}


def open_event(**overrides):
    return Event.objects.create(**({"slug": "club-meet", "title": "Club meet", "kind": Event.Kind.EVENT, "capacity": 1,
                                    "status": Event.Status.OPEN, "published": True} |
                                   event_dates(timezone.now() + timedelta(days=1)) | overrides))


class EventTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user(email="events-admin@example.invalid")
        cls.admin.groups.add(Group.objects.create(name=ADMIN_GROUP))
        cls.member = make_member("first")
        cls.other = make_member("second")

    def setUp(self):
        self.client = APIClient()
        self.regs = "/api/v1/member/event-registrations/"
        self.public = "/api/v1/public/events/"
        self.staff = "/api/v1/admin/events/"

    def register(self, event, member):
        self.client.force_login(member.user)
        return self.client.post(self.regs, {"eventId": str(event.pk)}, format="json")

    def test_admin_event_lifecycle_keeps_registration_history(self):
        now = timezone.now()
        payload = {"slug": "club-meet", "title": "Club meet", "kind": "EVENT", "capacity": 2, "published": True,
                   "status": "OPEN", "startsAt": (now + timedelta(days=2)).isoformat(),
                   "endsAt": (now + timedelta(days=2, hours=1)).isoformat(),
                   "registrationClosesAt": (now + timedelta(days=1)).isoformat()}
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.post(self.staff, payload, format="json").status_code, 403)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.post(self.staff, payload | {"registrationClosesAt": payload["endsAt"]}, format="json").status_code, 422)
        created = self.client.post(self.staff, payload, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        event = Event.objects.get(pk=created.json()["id"])
        url = self.staff + f"{event.pk}/"
        public = self.public + event.slug + "/"
        self.assertEqual(self.register(event, self.member).status_code, 201)
        self.assertEqual(self.register(event, self.other).status_code, 201)
        self.assertEqual(APIClient().get(public).json()["remainingCapacity"], 0)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.patch(url, {"capacity": 1}, format="json").status_code, 422)
        self.assertEqual(self.client.patch(url, {"requiresMembership": True}, format="json").status_code, 422)
        self.assertEqual(self.client.patch(url, {"status": "COMPLETED"}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(url).status_code, 422)
        self.assertEqual(self.client.patch(url, {"status": "CANCELED"}, format="json").status_code, 200)
        self.assertEqual(set(event.registrations.values_list("status", flat=True)), {"CANCELED"})
        self.assertEqual(self.client.get(url + "registrations/").json()["items"][0]["status"], "CANCELED")
        self.assertEqual(APIClient().get(public).json()["status"], "CANCELED")
        self.assertEqual(self.client.patch(url, {"status": "OPEN"}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(event.registrations.count(), 2)
        self.assertEqual(APIClient().get(public).status_code, 404)

    def test_registration_deadline_capacity_ownership_and_withdrawal(self):
        event = open_event()
        self.assertEqual(self.client.post(self.regs, {"eventId": event.pk}, format="json").status_code, 401)
        first = self.register(event, self.member)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(self.register(event, self.member).json()["id"], first.json()["id"])
        self.assertEqual(self.register(event, self.other).json()["code"], "event_full")
        detail = self.regs + first.json()["id"] + "/"
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.assertEqual(self.client.post(detail + "cancellation/").status_code, 404)
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.post(detail + "cancellation/").json()["status"], "WITHDRAWN")
        self.assertEqual(self.client.post(detail + "cancellation/").status_code, 200)
        self.assertEqual(self.register(event, self.member).json()["code"], "invalid_transition")
        self.assertEqual(self.register(event, self.other).status_code, 201)
        Event.objects.filter(pk=event.pk).update(registration_closes_at=timezone.now() - timedelta(minutes=1))
        public = APIClient().get(self.public + event.slug + "/").json()
        self.assertEqual((public["status"], public["registrationAvailable"]), ("CLOSED", False))
        self.assertEqual(self.register(event, make_member("late")).json()["code"], "registration_closed")

    def test_membership_through_event_and_draft_visibility(self):
        event = open_event(requires_membership=True, published=False)
        self.assertEqual(self.register(event, self.member).status_code, 404)
        self.assertEqual(APIClient().get(self.public + event.slug + "/").status_code, 404)
        Event.objects.filter(pk=event.pk).update(published=True)
        self.assertEqual(self.register(event, self.member).json()["code"], "membership_required")
        _, _, _, members, _ = make_club()
        self.assertEqual(self.register(event, Member.objects.get(pk=members[0])).status_code, 201)

    def test_staff_attendance_is_deduplicated_and_member_history_is_private(self):
        event = open_event()
        registration_id = self.register(event, self.member).json()["id"]
        route = self.staff + f"{event.pk}/registrations/{registration_id}/attendance/"
        self.assertEqual(self.client.put(route, {"status": "PRESENT"}, format="json").status_code, 403)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.put(route, {"status": "PRESENT"}, format="json").status_code, 409)
        Event.objects.filter(pk=event.pk).update(**event_dates(timezone.now() - timedelta(hours=1)))
        self.assertEqual(self.client.put(route, {"status": "ABSENT"}, format="json").status_code, 409)
        attendance = self.client.put(route, {"status": "PRESENT"}, format="json")
        self.assertEqual(attendance.status_code, 200, attendance.content)
        self.assertEqual(self.client.put(route, {"status": "PRESENT"}, format="json").json(), attendance.json())
        self.assertEqual(EventAttendance.objects.count(), 1)
        self.assertEqual(EventAttendance.objects.get().marked_by_id, self.admin.pk)
        history = "/api/v1/member/event-attendance/"
        self.client.force_login(self.other.user)
        self.assertEqual(self.client.get(history).json()["items"], [])
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.get(history).json()["items"], [attendance.json()])
        self.assertEqual(self.client.get(self.regs + registration_id + "/").json()["attendance"], attendance.json())


class EventConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_last_seat_and_same_member_retries_on_mysql(self):
        if connection.vendor != "mysql":
            self.skipTest("Requires MySQL row locks.")
        first, second = make_member("one"), make_member("two")
        event = open_event()
        retry_event = open_event(slug="retry-event")

        def compete(event_id, members):
            barrier = Barrier(2)

            def register(member_id):
                close_old_connections()
                try:
                    barrier.wait(timeout=10)
                    _, created = register_for_event(member_id, event_id)
                    return "created" if created else "replayed"
                except Conflict as exc:
                    return exc.get_codes()
                finally:
                    connections.close_all()

            with ThreadPoolExecutor(max_workers=2) as executor:
                return list(executor.map(register, members))

        self.assertCountEqual(compete(event.pk, [first.pk, second.pk]), ["created", "event_full"])
        self.assertCountEqual(compete(retry_event.pk, [first.pk, first.pk]), ["created", "replayed"])
        self.assertEqual(EventRegistration.objects.count(), 2)
