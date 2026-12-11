from django.test import SimpleTestCase
from django.urls import reverse


class HealthEndpointTests(SimpleTestCase):
    def test_get_reports_liveness_without_querying_a_database(self):
        response = self.client.get(reverse("api-health"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertEqual(
            response.json(),
            {"application": "SportClubX", "status": "ok", "check": "liveness"},
        )

    def test_endpoint_rejects_writes(self):
        response = self.client.post(reverse("api-health"))

        self.assertEqual(response.status_code, 405)
