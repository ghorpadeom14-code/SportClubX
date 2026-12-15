from django.conf import settings
from django.db import transaction
from django.views.decorators.debug import sensitive_variables
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken


REFRESH_COOKIE = "sportclubx_refresh"
REFRESH_COOKIE_PATH = "/api/v1/auth/"


@sensitive_variables()
def set_refresh_cookie(response, value, *, max_age=None):
    response.set_cookie(
        REFRESH_COOKIE, value, path=REFRESH_COOKIE_PATH, httponly=True, samesite="Lax",
        secure=settings.SESSION_COOKIE_SECURE,
        max_age=int(api_settings.REFRESH_TOKEN_LIFETIME.total_seconds()) if max_age is None else max_age,
    )


@sensitive_variables()
def lock_refresh(value):
    token = RefreshToken(value)
    try:
        OutstandingToken.objects.select_for_update().only("id").get(jti=token[api_settings.JTI_CLAIM])
    except OutstandingToken.DoesNotExist:
        raise TokenError("Unknown refresh token.") from None
    # A competing transaction may have rotated or revoked it while we waited.
    token.check_blacklist()
    return token


@sensitive_variables()
def rotate(request):
    value = request.COOKIES.get(REFRESH_COOKIE)
    if not value:
        raise AuthenticationFailed("A refresh cookie is required.")
    try:
        with transaction.atomic():
            token = lock_refresh(value)
            JWTAuthentication().get_user(token)
            serializer = TokenRefreshSerializer(data={"refresh": value})
            serializer.is_valid(raise_exception=True)
            return serializer.validated_data
    except TokenError:
        raise AuthenticationFailed("The refresh token is invalid or expired.") from None


@sensitive_variables()
def revoke(request):
    value = request.COOKIES.get(REFRESH_COOKIE)
    if not value:
        return
    try:
        with transaction.atomic():
            lock_refresh(value).blacklist()
    except TokenError:
        # Missing, expired and previously revoked credentials cannot be used again.
        return


@transaction.atomic
def issue(request, user):
    revoke(request)
    return RefreshToken.for_user(user)
