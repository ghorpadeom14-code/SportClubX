import os

from django.core.exceptions import ImproperlyConfigured

from .base import *


SECRET_KEY = os.environ.get("SPORTCLUBX_SECRET_KEY", "").strip()
if len(SECRET_KEY) < 50 or len(set(SECRET_KEY)) < 5 or SECRET_KEY.startswith("django-insecure-"):
    raise ImproperlyConfigured("Set SPORTCLUBX_SECRET_KEY to a unique, generated secret.")

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("SPORTCLUBX_ALLOWED_HOSTS", "").split(",")
    if host.strip()
]
if not ALLOWED_HOSTS or any(host.startswith(".") or "*" in host for host in ALLOWED_HOSTS):
    raise ImproperlyConfigured("Set SPORTCLUBX_ALLOWED_HOSTS to explicit deployment hosts.")

SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31_536_000
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
