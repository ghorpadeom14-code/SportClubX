import os

from django.core.exceptions import ImproperlyConfigured

from .base import *
from .database import cloud_mysql_database

if GOOGLE_AUTH_ENABLED and not GOOGLE_CLIENT_ID:
    raise ImproperlyConfigured("Set GOOGLE_CLIENT_ID before enabling Google authentication.")

DATABASES = {"default": cloud_mysql_database()}


SECRET_KEY = os.environ.get("SPORTCLUBX_SECRET_KEY", "").strip()
if len(SECRET_KEY) < 50 or len(set(SECRET_KEY)) < 5 or SECRET_KEY.startswith("django-insecure-"):
    raise ImproperlyConfigured("Set SPORTCLUBX_SECRET_KEY to a unique, generated secret.")
if len(JWT_SIGNING_KEY) < 50 or len(set(JWT_SIGNING_KEY)) < 5 or JWT_SIGNING_KEY == SECRET_KEY:
    raise ImproperlyConfigured("Set SPORTCLUBX_JWT_SIGNING_KEY to a separate, randomly generated secret.")

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("SPORTCLUBX_ALLOWED_HOSTS", "").split(",")
    if host.strip()
]
if not ALLOWED_HOSTS or any(host.startswith(".") or "*" in host for host in ALLOWED_HOSTS):
    raise ImproperlyConfigured("Set SPORTCLUBX_ALLOWED_HOSTS to explicit deployment hosts.")

SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = 31_536_000
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
CSRF_TRUSTED_ORIGINS = [origin.strip() for origin in os.environ.get("SPORTCLUBX_CSRF_TRUSTED_ORIGINS", "").split(",") if origin.strip()]
if any(not origin.startswith("https://") or "*" in origin for origin in CSRF_TRUSTED_ORIGINS):
    raise ImproperlyConfigured("CSRF trusted origins must be explicit HTTPS origins.")
