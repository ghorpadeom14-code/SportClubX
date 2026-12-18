from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock, patch

import certifi
from django.core.exceptions import ImproperlyConfigured
from django.core.management.base import CommandError

from config.settings.database import cloud_mysql_database
from apps.club.management.commands.verify_database_connection import Command


class CloudDatabaseConfigurationTests(TestCase):
    def setUp(self):
        self.temp_dir = TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.ca_file = Path(self.temp_dir.name) / "ca.pem"
        self.ca_file.write_text("fixture", encoding="ascii")
        self.client_version = self.enterContext(patch("MySQLdb.get_client_info", return_value="3.4.12"))
        self.environment = {
            "DB_HOST": "db.example.invalid",
            "DB_PORT": "3306",
            "DB_NAME": "main",
            "DB_USER": "fixture-user",
            "DB_PASSWORD": "fixture-password",
            "DB_SSL_CA": str(self.ca_file),
        }

    def test_builds_cloud_mysql_settings_with_ca_and_hostname_verification(self):
        with (
            patch("certifi.where") as fallback,
            patch("config.settings.database.ssl.create_default_context") as validate_ca,
        ):
            result = cloud_mysql_database(self.environment)

        fallback.assert_not_called()
        validate_ca.assert_called_once_with(cafile=str(self.ca_file))
        self.assertEqual(result["ENGINE"], "django.db.backends.mysql")
        self.assertEqual((result["HOST"], result["PORT"], result["NAME"]), ("db.example.invalid", 3306, "main"))
        self.assertEqual(result["OPTIONS"]["ssl"], {"ca": str(self.ca_file)})
        self.assertEqual(result["OPTIONS"]["ssl_mode"], "VERIFY_IDENTITY")
        self.assertEqual(result["PASSWORD"], "fixture-password")

    def test_uses_certifi_when_ca_path_is_missing_or_blank(self):
        environment = self.environment.copy()
        del environment["DB_SSL_CA"]
        for configuration in (environment, environment | {"DB_SSL_CA": ""}):
            with self.subTest(explicit_key="DB_SSL_CA" in configuration):
                options = cloud_mysql_database(configuration)["OPTIONS"]

                self.assertEqual(options["ssl"], {"ca": str(Path(certifi.where()))})
                self.assertEqual(options["ssl_mode"], "VERIFY_IDENTITY")

    def test_rejects_missing_required_settings_and_invalid_ports(self):
        with patch("config.settings.database.ssl.create_default_context"):
            for name in ("DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD"):
                with self.subTest(name=name):
                    incomplete = self.environment | {name: ""}
                    with self.assertRaises(ImproperlyConfigured):
                        cloud_mysql_database(incomplete)

            for value in ("0", "65536", "not-a-port"):
                with self.subTest(port=value):
                    invalid_port = self.environment | {"DB_PORT": value}
                    with self.assertRaises(ImproperlyConfigured):
                        cloud_mysql_database(invalid_port)

    def test_rejects_unavailable_or_invalid_ca_bundle(self):
        missing_path = Path(self.temp_dir.name) / "missing.pem"
        with patch("certifi.where") as fallback:
            for path in (missing_path, self.ca_file.parent, self.ca_file):
                with self.subTest(path=path.name):
                    with self.assertRaisesRegex(ImproperlyConfigured, "readable PEM CA certificate bundle"):
                        cloud_mysql_database(self.environment | {"DB_SSL_CA": str(path)})
            fallback.assert_not_called()

    def test_rejects_invalid_certifi_bundle(self):
        with patch("certifi.where", return_value=str(self.ca_file)):
            with self.assertRaisesRegex(ImproperlyConfigured, "readable PEM CA certificate bundle"):
                cloud_mysql_database(self.environment | {"DB_SSL_CA": ""})

    def test_refuses_connector_with_known_hostname_verification_flaw(self):
        self.client_version.return_value = "3.4.9"
        with patch("config.settings.database.ssl.create_default_context"):
            with self.assertRaisesRegex(ImproperlyConfigured, "CONC-846"):
                cloud_mysql_database(self.environment)

    def test_keeps_provider_hostname_and_routed_username(self):
        environment = self.environment | {
            "DB_HOST": "fixture.db.enzonic.com",
            "DB_USER": "fixture-user.fixture",
        }
        with patch("config.settings.database.ssl.create_default_context"):
            result = cloud_mysql_database(environment)

        self.assertEqual(result["HOST"], environment["DB_HOST"])
        self.assertEqual(result["USER"], environment["DB_USER"])
        self.assertEqual(result["OPTIONS"]["ssl_mode"], "VERIFY_IDENTITY")


class VerifyDatabaseConnectionCommandTests(TestCase):
    command_path = "apps.club.management.commands.verify_database_connection"

    def test_refuses_non_production_settings_before_connecting(self):
        configured = SimpleNamespace(SETTINGS_MODULE="config.settings.development")
        connection = MagicMock()
        with (
            patch(f"{self.command_path}.settings", new=configured),
            patch(f"{self.command_path}.connection", new=connection),
        ):
            with self.assertRaises(CommandError):
                Command().handle()
        connection.cursor.assert_not_called()

    def test_reports_database_version_and_tls_without_credentials(self):
        cursor = MagicMock()
        cursor.fetchone.side_effect = [
            ("main", "8.4.0"),
            ("Ssl_cipher", "TLS_AES_256_GCM_SHA384"),
        ]
        cursor_context = MagicMock()
        cursor_context.__enter__.return_value = cursor
        output = MagicMock()
        configured = SimpleNamespace(
            SETTINGS_MODULE="config.settings.production",
            DATABASES={"default": {"NAME": "main", "PASSWORD": "fixture-password"}},
        )
        connection = MagicMock()
        connection.vendor = "mysql"
        connection.settings_dict = {
            "NAME": "main",
            "OPTIONS": {"ssl_mode": "VERIFY_IDENTITY", "ssl": {"ca": "ca.pem"}},
        }
        connection.cursor.return_value = cursor_context

        with (
            patch(f"{self.command_path}.settings", new=configured),
            patch(f"{self.command_path}.connection", new=connection),
        ):
            Command(stdout=output).handle()

        self.assertEqual(
            [call.args[0] for call in cursor.execute.call_args_list],
            ["SELECT DATABASE(), VERSION()", "SHOW SESSION STATUS LIKE 'Ssl_cipher'"],
        )
        report = output.write.call_args.args[0]
        self.assertIn("Database: main", report)
        self.assertIn("Server: 8.4.0", report)
        self.assertIn("TLS: active (TLS_AES_256_GCM_SHA384)", report)
        self.assertNotIn("fixture-password", report)

    def test_refuses_success_when_tls_is_not_active(self):
        cursor = MagicMock()
        cursor.fetchone.side_effect = [("main", "8.4.0"), ("Ssl_cipher", "")]
        cursor_context = MagicMock()
        cursor_context.__enter__.return_value = cursor
        configured = SimpleNamespace(SETTINGS_MODULE="config.settings.production")
        connection = MagicMock()
        connection.vendor = "mysql"
        connection.settings_dict = {
            "NAME": "main",
            "OPTIONS": {"ssl_mode": "VERIFY_IDENTITY", "ssl": {"ca": "ca.pem"}},
        }
        connection.cursor.return_value = cursor_context

        with (
            patch(f"{self.command_path}.settings", new=configured),
            patch(f"{self.command_path}.connection", new=connection),
        ):
            with self.assertRaises(CommandError):
                Command().handle()
