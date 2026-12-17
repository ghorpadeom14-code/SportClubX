from io import BytesIO
from tempfile import TemporaryDirectory

from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP
from .models import Coach, Member, Sport, User


def photo(color="green"):
    result = BytesIO()
    Image.new("RGB", (40, 30), color).save(result, "PNG")
    return SimpleUploadedFile("portrait.png", result.getvalue(), content_type="image/png")


class CoachPhotoTests(TestCase):
    path = "/api/v1/admin/coaches/"
    public = "/api/v1/public/coaches/"

    def setUp(self):
        storage = TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.enterContext(self.settings(MEDIA_ROOT=storage.name))
        self.admin = User.objects.create_user(email="coach-admin@example.invalid")
        self.admin.groups.add(Group.objects.create(name=ADMIN_GROUP))
        self.sport = Sport.objects.create(slug="football", name="Football", category="Field", published=True)
        self.client = APIClient()
        self.data = {"slug": "coach-one", "displayName": "Test Coach", "specialization": "First touch",
                     "experience": "Club sessions", "sportIds": f'["{self.sport.pk}"]',
                     "qualificationLabels": '["Fixture qualification"]'}

    def test_upload_replace_remove_and_keep_unpublished_private(self):
        self.client.force_login(self.admin)
        result = self.client.post(self.path, self.data | {"photo": photo()}, format="multipart")
        self.assertEqual(result.status_code, 201, result.content)
        coach = Coach.objects.get()
        before = coach.photo.name
        detail = self.path + f"{coach.pk}/"
        original_url = result.json()["photoUrl"]
        self.assertEqual(self.client.get(original_url).status_code, 404)
        staff_photo = self.client.get(detail + "photo/")
        self.assertEqual(staff_photo.status_code, 200)
        self.assertTrue(b"".join(staff_photo.streaming_content).startswith(b"\xff\xd8"))
        with self.captureOnCommitCallbacks(execute=True):
            changed = self.client.patch(detail, {"photo": photo("blue"), "published": "true",
                                                 "qualificationLabels": "[]"}, format="multipart")
        self.assertEqual(changed.status_code, 200, changed.content)
        coach.refresh_from_db()
        self.assertFalse(coach.photo.storage.exists(before))
        public = self.client.get(self.public + "coach-one/").json()
        self.assertNotEqual(public["photoUrl"], original_url)
        self.assertEqual((public["experience"], public["specialization"], public["qualificationLabels"]),
                         ("Club sessions", "First touch", []))
        response = APIClient().get(public["photoUrl"])
        self.assertEqual(response["Content-Type"], "image/jpeg")
        self.assertTrue(b"".join(response.streaming_content).startswith(b"\xff\xd8"))
        self.assertEqual(self.client.delete(detail).status_code, 204)
        self.assertTrue(Coach.objects.get(pk=coach.pk).photo)
        self.assertEqual(APIClient().get(public["photoUrl"]).status_code, 404)
        with self.captureOnCommitCallbacks(execute=True):
            removed = self.client.patch(detail, {"photo": None}, format="json")
        self.assertIsNone(removed.json()["photoUrl"])
        self.assertFalse(coach.photo.storage.exists(coach.photo.name))

    def test_member_cannot_upload_or_view_private_photo_and_bad_files_are_rejected(self):
        member = User.objects.create_user(email="member@example.invalid")
        Member.objects.create(user=member, display_name="Member")
        self.client.force_login(member)
        self.assertEqual(self.client.post(self.path, self.data | {"photo": photo()}, format="multipart").status_code, 403)
        self.assertEqual(self.client.get(self.path + "1/photo/").status_code, 403)
        self.client.force_login(self.admin)
        for content in (b"<svg></svg>", b"x" * (4 * 1024 * 1024 + 1)):
            bad = SimpleUploadedFile("invalid.png", content, content_type="image/png")
            result = self.client.post(self.path, self.data | {"photo": bad}, format="multipart")
            self.assertEqual(result.status_code, 422)
        self.assertFalse(Coach.objects.exists())

    def test_related_catalogue_photos_share_validation_and_public_eligibility(self):
        self.client.force_login(self.admin)
        cases = {
            "sports": {"name": "Media sport", "category": "Field"},
            "facilities": {"name": "Media ground", "kind": "GROUND", "capacity": "10",
                           "sportIds": f'["{self.sport.pk}"]'},
            "programs": {"title": "Media program", "sportId": str(self.sport.pk), "enrollmentLimit": ""},
        }
        for kind, fields in cases.items():
            with self.subTest(kind=kind):
                root = f"/api/v1/admin/{kind}/"
                slug = "media-" + kind
                payload = fields | {"slug": slug, "published": "true", "photo": photo()}
                result = self.client.post(root, payload, format="multipart")
                self.assertEqual(result.status_code, 201, result.content)
                item = result.json()
                admin = root + item["id"] + "/"
                public = f"/api/v1/public/{kind}/{slug}/"
                self.assertEqual(APIClient().get(public).json()["photoUrl"], item["photoUrl"])
                served = APIClient().get(item["photoUrl"])
                self.assertEqual(served.status_code, 200)
                self.assertTrue(b"".join(served.streaming_content).startswith(b"\xff\xd8"))
                self.assertEqual(self.client.patch(admin, {"slug": "different"}, format="json").status_code, 422)
                if kind == "programs":
                    self.sport.published = False
                    self.sport.save(update_fields=["published"])
                    self.assertEqual(APIClient().get(item["photoUrl"]).status_code, 404)
                if kind == "facilities":
                    self.assertEqual(self.client.patch(admin, {"status": "ARCHIVED"}, format="json").status_code, 200)
                    self.assertEqual(APIClient().get(item["photoUrl"]).status_code, 404)
                self.assertEqual(self.client.delete(admin).status_code, 204)
                self.assertEqual(APIClient().get(item["photoUrl"]).status_code, 404)
                with self.captureOnCommitCallbacks(execute=True):
                    removed = self.client.patch(admin, {"photo": None}, format="json")
                self.assertEqual(removed.status_code, 200)
                self.assertIsNone(removed.json()["photoUrl"])
