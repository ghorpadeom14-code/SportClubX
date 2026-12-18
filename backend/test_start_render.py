import io
import os
import subprocess
import sys
from contextlib import redirect_stderr, redirect_stdout
from unittest import TestCase
from unittest.mock import Mock, call, patch

import start_render


class RenderStartupTests(TestCase):
    def setUp(self):
        self.environment = self.enterContext(patch.dict(os.environ, {}, clear=True))
        self.processes = Mock()
        self.enterContext(patch("start_render.subprocess.run", self.processes.run))
        self.enterContext(patch("start_render.os.execv", self.processes.execv))
        self.stdout = self.enterContext(redirect_stdout(io.StringIO()))
        self.stderr = self.enterContext(redirect_stderr(io.StringIO()))

    def gunicorn_call(self, port):
        return call.execv(
            sys.executable,
            [sys.executable, "-m", "gunicorn", "config.wsgi:application", "--bind", f"0.0.0.0:{port}"],
        )

    def test_default_starts_gunicorn_without_verification(self):
        start_render.main()

        self.assertEqual(self.processes.mock_calls, [self.gunicorn_call("10000")])
        self.assertEqual(self.stdout.getvalue(), "")
        self.assertEqual(self.stderr.getvalue(), "")

    def test_opt_in_checks_production_database_once_before_gunicorn(self):
        self.environment.update(SPORTCLUBX_VERIFY_DB_ON_STARTUP="1", PORT="11000")
        self.processes.run.side_effect = lambda *args, **kwargs: self.assertEqual(
            os.environ["DJANGO_SETTINGS_MODULE"], "config.settings.production"
        )

        start_render.main()

        self.assertEqual(
            self.processes.mock_calls,
            [
                call.run(
                    [sys.executable, "manage.py", "verify_database_connection", "--skip-checks"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=30,
                    check=True,
                ),
                self.gunicorn_call("11000"),
            ],
        )
        self.assertEqual(self.stdout.getvalue(), "Enzonic MySQL startup verification passed.\n")
        self.assertEqual(self.stderr.getvalue(), "")

    def test_failed_verification_stops_startup_and_redacts_child_error(self):
        self.environment["SPORTCLUBX_VERIFY_DB_ON_STARTUP"] = "1"
        self.processes.run.side_effect = subprocess.CalledProcessError(2, "manage.py", stderr="fixture-secret")

        self.assertEqual(start_render.main(), 1)

        self.processes.execv.assert_not_called()
        self.assertEqual(self.stdout.getvalue(), "")
        self.assertEqual(self.stderr.getvalue(), "Enzonic MySQL startup verification failed.\n")

    def test_verification_timeout_stops_startup(self):
        self.environment["SPORTCLUBX_VERIFY_DB_ON_STARTUP"] = "1"
        self.processes.run.side_effect = subprocess.TimeoutExpired("manage.py", 30)

        self.assertEqual(start_render.main(), 1)

        self.processes.execv.assert_not_called()
        self.assertEqual(self.stderr.getvalue(), "Enzonic MySQL startup verification failed.\n")
