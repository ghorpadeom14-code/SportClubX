import os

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
