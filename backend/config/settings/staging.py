"""Isolated settings for the Admin Access staging rehearsal."""

import os
import re

from django.core.exceptions import ImproperlyConfigured

from .base import *
from .database import cloud_mysql_database


def staging_database(environment):
    host = environment.get("STAGING_DB_HOST", "").strip().lower()
    production_host = environment.get("SPORTCLUBX_PRODUCTION_DB_HOST", "").strip().lower()
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.db\.enzonic\.com", production_host):
        raise ImproperlyConfigured("Set the canonical production Enzonic hostname as the staging exclusion.")
    match = re.fullmatch(r"(sportclubx-staging(?:-[a-z0-9-]+)?)\.db\.enzonic\.com", host)
    if not match or len(match[1]) > 63 or match[1].endswith("-") or host == production_host:
        raise ImproperlyConfigured("Staging requires a separate Enzonic endpoint named sportclubx-staging.")

    # Enzonic can route non-SNI clients using the hostname suffix in the username.
    user = environment.get("STAGING_DB_USER", "").strip()
    account, _, route = user.rpartition(".")
    password = environment.get("STAGING_DB_PASSWORD", "")
    if not account or route != match[1] or not password.strip():
        raise ImproperlyConfigured("Set STAGING_DB_USER routed to the staging endpoint and STAGING_DB_PASSWORD.")

    return cloud_mysql_database({
        "DB_HOST": host,
        "DB_PORT": "3306",
        "DB_NAME": "main",
        "DB_USER": user,
        "DB_PASSWORD": password,
        "DB_SSL_CA": environment.get("STAGING_DB_SSL_CA", ""),
    })


DATABASES = {"default": staging_database(os.environ)}

SECRET_KEY = os.environ.get("STAGING_SECRET_KEY", "").strip()
JWT_SIGNING_KEY = os.environ.get("STAGING_JWT_SIGNING_KEY", "").strip()
if any(len(key) < 50 or len(set(key)) < 5 or key.startswith("django-insecure-")
       for key in (SECRET_KEY, JWT_SIGNING_KEY)) or JWT_SIGNING_KEY == SECRET_KEY:
    raise ImproperlyConfigured("Set two independently generated staging signing keys.")
SIMPLE_JWT = {**SIMPLE_JWT, "SIGNING_KEY": JWT_SIGNING_KEY}

GOOGLE_CLIENT_ID = os.environ.get("STAGING_GOOGLE_CLIENT_ID", "").strip()
if not re.fullmatch(r"[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", GOOGLE_CLIENT_ID):
    raise ImproperlyConfigured("Set STAGING_GOOGLE_CLIENT_ID to the staging Google web client ID.")
GOOGLE_AUTH_ENABLED = True

ALLOWED_HOSTS = ["sportclubx-staging-api.onrender.com"]
CSRF_TRUSTED_ORIGINS = ["https://sportclubx-access-staging.vercel.app"]
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = 31_536_000
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
