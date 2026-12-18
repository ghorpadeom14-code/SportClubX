"""Start Gunicorn on Render, with opt-in MySQL verification and migrations."""

import os
import re
import subprocess
import sys


def main():
    production_settings = "config.settings.production"
    run_migrations = os.environ.get("SPORTCLUBX_RUN_MIGRATIONS") == "1"
    if run_migrations and (
        os.environ.get("DJANGO_SETTINGS_MODULE") != production_settings
        or os.environ.get("DB_NAME") != "main"
        or os.environ.get("DB_PORT", "").strip() != "3306"
        or not re.fullmatch(
            r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.db\.enzonic\.com",
            os.environ.get("DB_HOST", "").lower(),
        )
    ):
        print("Migration refused. Expected production settings and Enzonic MySQL main.", file=sys.stderr, flush=True)
        return 1

    os.environ["DJANGO_SETTINGS_MODULE"] = production_settings

    if run_migrations or os.environ.get("SPORTCLUBX_VERIFY_DB_ON_STARTUP") == "1":
        try:
            subprocess.run(
                [sys.executable, "manage.py", "verify_database_connection", "--skip-checks"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
                check=True,
            )
        except (OSError, subprocess.SubprocessError):
            print("Enzonic MySQL startup verification failed.", file=sys.stderr, flush=True)
            return 1

        print("Enzonic MySQL startup verification passed.", flush=True)

    if run_migrations:
        print("Applying production database migrations.", flush=True)
        try:
            subprocess.run(
                [sys.executable, "manage.py", "migrate", "--noinput"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=True,
            )
        except (OSError, subprocess.SubprocessError):
            print("Production database migrations failed. Gunicorn will not start.", file=sys.stderr, flush=True)
            return 1

        print("Production database migrations completed.", flush=True)

    port = os.environ.get("PORT", "10000")
    os.execv(
        sys.executable,
        [sys.executable, "-m", "gunicorn", "config.wsgi:application", "--bind", f"0.0.0.0:{port}"],
    )


if __name__ == "__main__":
    sys.exit(main())
