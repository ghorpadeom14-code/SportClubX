from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import DatabaseError, connection


class Command(BaseCommand):
    help = "Read-only verification of the configured Enzonic MySQL connection."

    def handle(self, *args, **options):
        if settings.SETTINGS_MODULE != "config.settings.production":
            raise CommandError("Run with config.settings.production; other database targets are refused.")

        database = connection.settings_dict
        if (
            connection.vendor != "mysql"
            or database["NAME"] != "main"
            or database["OPTIONS"].get("ssl_mode") != "VERIFY_IDENTITY"
            or not database["OPTIONS"].get("ssl", {}).get("ca")
        ):
            raise CommandError("Refusing connection: expected verified-TLS MySQL settings for database 'main'.")

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT DATABASE(), VERSION()")
                database_name, server_version = cursor.fetchone()
                cursor.execute("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
                _, cipher = cursor.fetchone()
        except DatabaseError as exc:
            raise CommandError(
                f"Database verification failed ({type(exc).__name__}); connection details are not displayed."
            ) from None

        if database_name != "main":
            raise CommandError("Connected database does not match the expected database 'main'.")
        if not cipher:
            raise CommandError("TLS is not active; refusing to report a successful connection.")

        self.stdout.write(f"Database: {database_name}\nServer: {server_version}\nTLS: active ({cipher})")
