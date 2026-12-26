import base64
import hashlib
import json
import os
import re
import runpy
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import RequestFactory, override_settings


class StagingConfigurationTests(TestCase):
    def setUp(self):
        self.environ = {
            "STAGING_DB_HOST": "sportclubx-staging-fixture.db.enzonic.com",
            "STAGING_DB_USER": "fixture-user.sportclubx-staging-fixture",
            "STAGING_DB_PASSWORD": "fixture-password",
            "SPORTCLUBX_PRODUCTION_DB_HOST": "production-fixture.db.enzonic.com",
            "STAGING_SECRET_KEY": "fixture-only-staging-session-key-with-50-characters-123",
            "STAGING_JWT_SIGNING_KEY": "fixture-only-staging-token-key-with-50-characters-456",
            "STAGING_GOOGLE_CLIENT_ID": "staging-fixture.apps.googleusercontent.com",
        }

    def settings(self, environment):
        with (
            patch.dict(os.environ, environment, clear=True),
            patch("MySQLdb.get_client_info", return_value="3.4.12"),
        ):
            return runpy.run_module("config.settings.staging")

    def production_settings(self, environment):
        with (
            patch.dict(os.environ, environment, clear=True),
            patch("MySQLdb.get_client_info", return_value="3.4.12"),
            patch("config.settings.base.JWT_SIGNING_KEY", environment["SPORTCLUBX_JWT_SIGNING_KEY"]),
        ):
            return runpy.run_module("config.settings.production")

    def test_production_recognizes_render_https_termination(self):
        settings = self.production_settings({
            "SPORTCLUBX_SECRET_KEY": "fixture-only-production-session-key-with-50-characters-123",
            "SPORTCLUBX_JWT_SIGNING_KEY": "fixture-only-production-token-key-with-50-characters-456",
            "SPORTCLUBX_ALLOWED_HOSTS": "api.example.invalid",
            "SPORTCLUBX_CSRF_TRUSTED_ORIGINS": "https://app.example.invalid",
            "DB_HOST": "fixture.db.enzonic.com",
            "DB_PORT": "3306",
            "DB_NAME": "main",
            "DB_USER": "fixture-user",
            "DB_PASSWORD": "fixture-password",
        })
        self.assertEqual(settings["SECURE_PROXY_SSL_HEADER"], ("HTTP_X_FORWARDED_PROTO", "https"))
        with override_settings(SECURE_PROXY_SSL_HEADER=settings["SECURE_PROXY_SSL_HEADER"]):
            self.assertTrue(RequestFactory().get("/", HTTP_X_FORWARDED_PROTO="https").is_secure())
        self.assertTrue(settings["SESSION_COOKIE_SECURE"] and settings["CSRF_COOKIE_SECURE"])

    def test_uses_only_staging_database_and_signing_configuration(self):
        environment = self.environ | {
            "DB_HOST": "production-fixture.db.enzonic.com",
            "DB_PORT": "1234",
            "DB_NAME": "another-database",
            "DB_USER": "production-user",
            "DB_PASSWORD": "production-fixture-password",
            "DB_SSL_CA": "unused-production-path",
            "SPORTCLUBX_JWT_SIGNING_KEY": "production-token-fixture",
            "GOOGLE_CLIENT_ID": "production-fixture.apps.googleusercontent.com",
        }
        settings = self.settings(environment)
        database = settings["DATABASES"]["default"]
        self.assertEqual(database["HOST"], environment["STAGING_DB_HOST"])
        self.assertEqual(database["USER"], environment["STAGING_DB_USER"])
        self.assertEqual(database["PASSWORD"], environment["STAGING_DB_PASSWORD"])
        self.assertEqual((database["NAME"], database["PORT"]), ("main", 3306))
        self.assertEqual(database["OPTIONS"]["ssl_mode"], "VERIFY_IDENTITY")
        self.assertTrue(Path(database["OPTIONS"]["ssl"]["ca"]).is_file())
        self.assertEqual(settings["SECRET_KEY"], environment["STAGING_SECRET_KEY"])
        self.assertEqual(settings["SIMPLE_JWT"]["SIGNING_KEY"], environment["STAGING_JWT_SIGNING_KEY"])
        self.assertEqual(settings["GOOGLE_CLIENT_ID"], environment["STAGING_GOOGLE_CLIENT_ID"])
        self.assertFalse(settings["DEBUG"])
        self.assertEqual(settings["SECURE_PROXY_SSL_HEADER"], ("HTTP_X_FORWARDED_PROTO", "https"))
        self.assertTrue(settings["SESSION_COOKIE_SECURE"] and settings["CSRF_COOKIE_SECURE"])
        self.assertTrue(settings["SESSION_COOKIE_HTTPONLY"] and settings["SECURE_SSL_REDIRECT"])

    def test_refuses_missing_credentials_even_if_production_credentials_are_present(self):
        for key in ("STAGING_DB_HOST", "STAGING_DB_USER", "STAGING_DB_PASSWORD", "SPORTCLUBX_PRODUCTION_DB_HOST"):
            with self.subTest(key=key), patch("config.settings.database.cloud_mysql_database") as builder:
                with self.assertRaises(ImproperlyConfigured):
                    self.settings(self.environ | {key: "", "DB_PASSWORD": "production-fixture-password"})
                builder.assert_not_called()

    def test_refuses_production_endpoint_unrelated_hostname_and_misrouted_username(self):
        production_host = self.environ["SPORTCLUBX_PRODUCTION_DB_HOST"]
        for overrides in (
            {"STAGING_DB_HOST": production_host},
            {"STAGING_DB_HOST": "sportclubx-staging.other.example"},
            {"SPORTCLUBX_PRODUCTION_DB_HOST": self.environ["STAGING_DB_HOST"].upper()},
            {"STAGING_DB_USER": "fixture-user.production-fixture"},
            {"STAGING_DB_USER": "fixture-user"},
        ):
            with self.subTest(overrides=overrides), patch("config.settings.database.cloud_mysql_database") as builder:
                with self.assertRaises(ImproperlyConfigured):
                    self.settings(self.environ | overrides)
                builder.assert_not_called()

    def test_requires_separate_staging_signing_keys_and_google_client(self):
        for overrides in (
            {"STAGING_GOOGLE_CLIENT_ID": ""},
            {"STAGING_JWT_SIGNING_KEY": self.environ["STAGING_SECRET_KEY"]},
            {"STAGING_SECRET_KEY": ""},
        ):
            with self.subTest(overrides=overrides), self.assertRaises(ImproperlyConfigured):
                self.settings(self.environ | overrides)

    def test_vercel_staging_routes_only_to_the_allowed_staging_host(self):
        project = Path(__file__).resolve().parents[1]
        config = json.loads((project / "frontend" / "vercel.staging.json").read_text(encoding="utf-8"))
        settings = self.settings(self.environ)
        self.assertEqual(settings["ALLOWED_HOSTS"], ["sportclubx-staging-api.onrender.com"])
        self.assertEqual(settings["CSRF_TRUSTED_ORIGINS"], ["https://sportclubx-access-staging.vercel.app"])
        self.assertEqual(config["buildCommand"], "SPORTCLUBX_DATA_MODE=live npm run build")
        self.assertEqual(config["rewrites"], [
            {
                "source": "/api/v1/:path(.*)",
                "destination": f"https://{settings['ALLOWED_HOSTS'][0]}/api/v1/:path",
            },
            {"source": "/((?!api(?:/|$)).*)", "destination": "/index.html"},
        ])
        api_headers = next(rule["headers"] for rule in config["headers"] if rule["source"] == "/api/v1/:path(.*)")
        self.assertIn({"key": "Cache-Control", "value": "private, no-store"}, api_headers)
        self.assertIn({"key": "x-vercel-enable-rewrite-caching", "value": "0"}, api_headers)

    def test_production_vercel_config_proxies_live_api_with_google_compatible_csp(self):
        project = Path(__file__).resolve().parents[1]
        config = json.loads((project / "frontend" / "vercel.json").read_text(encoding="utf-8"))
        self.assertEqual(config["buildCommand"], "SPORTCLUBX_DATA_MODE=live npm run build")
        self.assertEqual(config["outputDirectory"], "dist/sportclubx/browser")
        self.assertEqual(config["rewrites"], [
            {
                "source": "/api/v1/:path(.*)",
                "destination": "https://sportclubx-api.onrender.com/api/v1/:path",
            },
            {"source": "/((?!api(?:/|$)).*)", "destination": "/index.html"},
        ])

        api_headers = next(rule["headers"] for rule in config["headers"] if rule["source"] == "/api/v1/:path(.*)")
        self.assertIn({"key": "Cache-Control", "value": "private, no-store"}, api_headers)
        self.assertIn({"key": "x-vercel-enable-rewrite-caching", "value": "0"}, api_headers)

        global_headers = next(rule["headers"] for rule in config["headers"] if rule["source"] == "/(.*)")
        headers = {header["key"]: header["value"] for header in global_headers}
        self.assertEqual(headers["Cross-Origin-Opener-Policy"], "same-origin-allow-popups")
        self.assertEqual(headers["Strict-Transport-Security"], "max-age=31536000")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        self.assertEqual(headers["Referrer-Policy"], "strict-origin-when-cross-origin")
        self.assertIn("identity-credentials-get", headers["Permissions-Policy"])

        csp = headers["Content-Security-Policy"]
        directives = [directive.split() for directive in csp.split(";")]
        self.assertEqual([directive[0] for directive in directives if "blob:" in directive], ["img-src"])
        self.assertIn("https://accounts.google.com/gsi/client", csp)
        self.assertIn("https://accounts.google.com/gsi/", csp)
        self.assertIn("https://lh3.googleusercontent.com", csp)
        self.assertIn("style-src 'self' 'unsafe-inline'", csp)
        html = (project / "frontend" / "src" / "index.production.html").read_text(encoding="utf-8")
        scripts = re.findall(r"<script>(.*?)</script>", html, re.DOTALL)
        self.assertEqual(len(scripts), 1)
        script_hash = base64.b64encode(hashlib.sha256(scripts[0].encode("utf-8")).digest()).decode("ascii")
        self.assertIn(f"'sha256-{script_hash}'", csp)
