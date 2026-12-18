"""Start Gunicorn on Render, optionally checking verified MySQL first."""

import os
import subprocess
import sys


def main():
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.production"

    if os.environ.get("SPORTCLUBX_VERIFY_DB_ON_STARTUP") == "1":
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

    port = os.environ.get("PORT", "10000")
    os.execv(
        sys.executable,
        [sys.executable, "-m", "gunicorn", "config.wsgi:application", "--bind", f"0.0.0.0:{port}"],
    )


if __name__ == "__main__":
    sys.exit(main())
