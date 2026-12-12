from uuid import uuid4

from rest_framework import serializers
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.permissions import BasePermission

ADMIN_GROUP = "Club Admin"
MEMBER_GROUP = "Member"


class BrowserSessionAuthentication(SessionAuthentication):
    def authenticate_header(self, request):
        return "Session"

    def enforce_csrf(self, request):
        try:
            super().enforce_csrf(request)
        except PermissionDenied:
            raise PermissionDenied("Refresh your session and try again.", code="csrf_failed") from None


def is_club_admin(user):
    return user.is_authenticated and user.is_active and user.groups.filter(name=ADMIN_GROUP).exists()


class ClubAdmin(BasePermission):
    def has_permission(self, request, view):
        return is_club_admin(request.user)


class OwnMember(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated or not request.user.is_active:
            return False
        member = getattr(request.user, "member", None)
        return member is not None and member.status != "ARCHIVED"


class Conflict(APIException):
    status_code = 409
    default_code = "conflict"


def api_exception_handler(exc, context):
    from rest_framework.views import exception_handler

    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    validation = isinstance(exc, serializers.ValidationError)
    if validation:
        response.status_code = 422
    defaults = {
        400: "invalid_request", 401: "authentication_required", 403: "permission_denied",
        404: "not_found", 405: "method_not_allowed", 415: "unsupported_media_type", 429: "rate_limited",
    }
    detail = data.get("detail") if isinstance(data, dict) else None
    code = getattr(detail, "code", "")
    envelope = {
        "code": "validation_error" if validation else (
            code if code in {"csrf_failed", "invalid_credentials"} or response.status_code == 409
            else defaults.get(response.status_code, "request_failed")
        ),
        "message": str(detail) if detail else "Review the request fields and try again.",
        "requestId": uuid4().hex,
    }
    if validation:
        entries = data if isinstance(data, dict) else {"nonFieldErrors": data}
        envelope["fields"] = {
            name: [str(item) for item in (values if isinstance(values, list) else [values])]
            for name, values in entries.items()
        }
    response.data = envelope
    return response


def private_api_cache_control(get_response):
    def middleware(request):
        response = get_response(request)
        if request.path.startswith("/api/v1/"):
            response["Cache-Control"] = "no-store"
        return response
    return middleware


def csrf_failure(request, reason=""):
    if not request.path.startswith("/api/v1/"):
        from django.views.csrf import csrf_failure as default_failure
        return default_failure(request, reason=reason)
    from django.http import JsonResponse
    return JsonResponse({
        "code": "csrf_failed", "message": "Refresh your session and try again.", "requestId": uuid4().hex,
    }, status=403)
