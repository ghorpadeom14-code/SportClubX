from collections.abc import Mapping
import os
import ssl
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured


def mysql_database():
    values = {key: os.environ.get(f"SPORTCLUBX_DB_{key}", "") for key in ("NAME", "USER", "PASSWORD")}
    if not all(values.values()):
        raise ImproperlyConfigured("Set SPORTCLUBX_DB_NAME, SPORTCLUBX_DB_USER and SPORTCLUBX_DB_PASSWORD.")
    return {
        "ENGINE": "django.db.backends.mysql",
        **values,
        "HOST": os.environ.get("SPORTCLUBX_DB_HOST", "127.0.0.1"),
        "PORT": os.environ.get("SPORTCLUBX_DB_PORT", "3306"),
        "OPTIONS": {
            "charset": "utf8mb4",
            "isolation_level": "read committed",
            "init_command": "SET sql_mode='STRICT_TRANS_TABLES', default_storage_engine=InnoDB",
        },
    }


def cloud_mysql_database(environ: Mapping[str, str] | None = None):
    environment = os.environ if environ is None else environ
    names = ("DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD")
    values = {name: environment.get(name, "") for name in names}
    missing = [name for name, value in values.items() if not value.strip()]
    if missing:
        raise ImproperlyConfigured(
            "Set DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD for cloud MySQL."
        )

    try:
        port = int(values["DB_PORT"])
    except ValueError:
        raise ImproperlyConfigured("DB_PORT must be an integer from 1 to 65535.") from None
    if not 1 <= port <= 65535:
        raise ImproperlyConfigured("DB_PORT must be an integer from 1 to 65535.")

    ca_path = environment.get("DB_SSL_CA", "")
    try:
        if not ca_path.strip():
            from certifi import where

            ca_path = where()
        ca_file = Path(ca_path)
        if not ca_file.is_file():
            raise OSError
        with ca_file.open("rb") as certificate:
            if not certificate.read(1):
                raise OSError
        ssl.create_default_context(cafile=str(ca_file))
    except (OSError, ValueError):
        raise ImproperlyConfigured(
            "Cloud MySQL requires a readable PEM CA certificate bundle from DB_SSL_CA or certifi."
        ) from None

    from MySQLdb import get_client_info

    # Connector/C 3.4.9 can proceed with authentication after a hostname mismatch.
    if get_client_info() == "3.4.9":
        raise ImproperlyConfigured(
            "Cloud MySQL refuses MariaDB Connector/C 3.4.9 (CONC-846). "
            "Use a mysqlclient build linked against Connector/C 3.4.10 or newer."
        )

    return {
        "ENGINE": "django.db.backends.mysql",
        "NAME": values["DB_NAME"],
        "USER": values["DB_USER"],
        "PASSWORD": values["DB_PASSWORD"],
        "HOST": values["DB_HOST"],
        "PORT": port,
        "OPTIONS": {
            "charset": "utf8mb4",
            "isolation_level": "read committed",
            "init_command": "SET sql_mode='STRICT_TRANS_TABLES', default_storage_engine=InnoDB",
            "ssl": {"ca": str(ca_file)},
            "ssl_mode": "VERIFY_IDENTITY",
        },
    }
