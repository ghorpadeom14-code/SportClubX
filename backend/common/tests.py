from unittest.mock import MagicMock, Mock, patch

from django.db import OperationalError
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.club.api_common import ADMIN_GROUP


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


@override_settings(SETTINGS_MODULE="config.settings.production")
class DatabaseHealthEndpointTests(SimpleTestCase):
    client_class = APIClient

    def setUp(self):
        self.url = reverse("api-database-health")
        self.connection = self.enterContext(patch("common.views.connection"))
        self.user = Mock(is_authenticated=True, is_active=True)
        self.admin_membership = self.user.groups.filter.return_value.exists
        self.admin_membership.return_value = True

    def test_admin_gets_success_from_read_only_probe_with_short_timeouts(self):
        self.client.force_authenticate(user=self.user)
        probe = self.connection.copy.return_value
        tls_options = {"ssl": {"ca": "fixture.pem"}, "ssl_mode": "VERIFY_IDENTITY"}
        probe.settings_dict = {"OPTIONS": tls_options.copy()}
        cursor = MagicMock()
        probe.cursor.return_value.__enter__.return_value = cursor
        cursor.fetchone.return_value = (1,)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"ok": True})
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.user.groups.filter.assert_called_once_with(name=ADMIN_GROUP)
        self.connection.copy.assert_called_once_with()
        self.connection.cursor.assert_not_called()
        self.assertEqual(
            probe.settings_dict["OPTIONS"],
            tls_options | {"connect_timeout": 3, "read_timeout": 3, "write_timeout": 3},
        )
        cursor.execute.assert_called_once_with("SELECT 1")
        probe.close.assert_called_once_with()

    def test_database_failure_is_redacted_and_closes_probe(self):
        self.client.force_authenticate(user=self.user)
        probe = self.connection.copy.return_value
        probe.cursor.side_effect = OperationalError("fixture connection details")

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"ok": False})
        probe.close.assert_called_once_with()

    def test_database_failure_during_authorization_is_redacted(self):
        self.client.force_authenticate(user=self.user)
        self.admin_membership.side_effect = OperationalError("fixture connection details")

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"ok": False})
        self.connection.copy.assert_not_called()

    def test_anonymous_and_member_requests_cannot_probe(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)

        self.admin_membership.return_value = False
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.connection.copy.assert_not_called()

    def test_post_cannot_probe(self):
        self.client.force_authenticate(user=self.user)

        self.assertEqual(self.client.post(self.url).status_code, 405)
        self.connection.copy.assert_not_called()

    @override_settings(SETTINGS_MODULE="config.settings.development")
    def test_probe_is_unavailable_outside_production(self):
        self.client.force_authenticate(user=self.user)

        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.user.groups.filter.assert_not_called()
        self.connection.copy.assert_not_called()
