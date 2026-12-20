import os
from datetime import timedelta
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[2]

DEBUG = False
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

INSTALLED_APPS = [
    "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes",
    "django.contrib.sessions", "django.contrib.messages", "django.contrib.staticfiles",
    "rest_framework", "rest_framework_simplejwt.token_blacklist", "apps.club",
]
AUTH_USER_MODEL = "club.User"
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_AUTH_ENABLED = os.environ.get("SPORTCLUBX_GOOGLE_AUTH_ENABLED", "0") == "1"
PASSWORD_SETUP_ENABLED = os.environ.get("SPORTCLUBX_PASSWORD_SETUP_ENABLED", "0") == "1"
EMAIL_HOST = os.environ.get("SPORTCLUBX_SMTP_HOST", "").strip()
try:
    EMAIL_PORT = int(os.environ.get("SPORTCLUBX_SMTP_PORT") or "2525")
except ValueError:
    EMAIL_PORT = 0
EMAIL_HOST_USER = os.environ.get("SPORTCLUBX_SMTP_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("SPORTCLUBX_SMTP_PASSWORD", "")
DEFAULT_FROM_EMAIL = os.environ.get("SPORTCLUBX_EMAIL_FROM", "").strip()
EMAIL_USE_TLS = True
EMAIL_TIMEOUT = 10
STATIC_URL = "/static/"
MEDIA_ROOT = Path(os.environ.get("SPORTCLUBX_MEDIA_ROOT") or BASE_DIR / "media")
STORAGES = {
    "default": {"BACKEND": os.environ.get("SPORTCLUBX_MEDIA_STORAGE") or "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"

TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "apps.club.api_common.private_api_cache_control",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = os.environ.get("SPORTCLUBX_TIME_ZONE", "UTC")
USE_I18N = True
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CSRF_FAILURE_VIEW = "apps.club.api_common.csrf_failure"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "apps.club.api_common.BrowserSessionAuthentication",
    ],
    "EXCEPTION_HANDLER": "apps.club.api_common.api_exception_handler",
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "CHECK_REVOKE_TOKEN": True,
    "ISSUER": "sportclubx",
}
JWT_SIGNING_KEY = os.environ.get("SPORTCLUBX_JWT_SIGNING_KEY", "").strip()
if JWT_SIGNING_KEY:
    SIMPLE_JWT["SIGNING_KEY"] = JWT_SIGNING_KEY
