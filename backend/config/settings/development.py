
import os
import secrets

from dotenv import load_dotenv

from .database import mysql_database

# Load backend/.env before importing base settings.
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(ENV_FILE, override=False)

from .base import *


DEBUG = True
SECRET_KEY = os.environ.get("SPORTCLUBX_SECRET_KEY") or secrets.token_urlsafe(64)
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

DATABASES = (
    {"default": mysql_database()}
    if os.environ.get("SPORTCLUBX_DB_NAME")
    else {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
)
