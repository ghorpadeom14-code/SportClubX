import re
from functools import partial
from hashlib import sha256
from secrets import token_urlsafe
from time import time

import requests
from django.conf import settings
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.backends.db import SessionStore
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.views.decorators.debug import sensitive_variables
from google.auth import exceptions as google_errors
from google.auth.transport.requests import Request
from google.oauth2 import id_token
from rest_framework import serializers
from rest_framework.exceptions import APIException, AuthenticationFailed, PermissionDenied
from rest_framework.parsers import JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .api_common import MEMBER_GROUP, BrowserSessionAuthentication, Conflict, is_club_admin
from .auth_api import AnonymousMutation, can_setup_google_password, start_session
from .models import ExternalIdentity, Member, User
from .profile_image import trusted_google_picture
from .session_challenges import consume_session_challenge, session_binding

PASSWORD_SETUP_SECONDS = 300


class GoogleUnavailable(APIException):
    status_code = 503
    default_detail = "Google sign-in is currently unavailable."


class GoogleCredential(serializers.Serializer):
    credential = serializers.CharField(max_length=8192, trim_whitespace=False, write_only=True)


class GoogleLinkFields(GoogleCredential):
    password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)


def invalid_credential():
    return AuthenticationFailed("Google credentials could not be verified.", code="invalid_credentials")


@sensitive_variables()
def verify_credential(credential, *, nonce=None):
    client_id = settings.GOOGLE_CLIENT_ID
    if not settings.GOOGLE_AUTH_ENABLED or not client_id:
        raise GoogleUnavailable()
    try:
        with requests.Session() as session:
            transport = partial(Request(session=session), timeout=5)
            claims = id_token.verify_oauth2_token(credential, transport, audience=client_id)
    except google_errors.TransportError:
        raise GoogleUnavailable() from None
    except (google_errors.GoogleAuthError, ValueError, TypeError, OverflowError):
        raise invalid_credential() from None

    subject = claims.get("sub")
    expiry = claims.get("exp")
    if (
        claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com")
        or claims.get("aud") != client_id
        or type(expiry) is not int or expiry <= time()
        or claims.get("email_verified") is not True
        or claims.get("nonce") != nonce
        or not isinstance(subject, str) or not re.fullmatch(r"[\x21-\x7e]{1,255}", subject)
    ):
        raise invalid_credential()
    if nonce is not None:
        authenticated = claims.get("auth_time")
        now = time()
        if type(authenticated) is not int or not now - PASSWORD_SETUP_SECONDS <= authenticated <= now:
            raise PermissionDenied("Sign in to your Google account again, then restart password setup.")
    try:
        email = serializers.EmailField(max_length=254).run_validation(claims.get("email")).lower()
    except serializers.ValidationError:
        raise invalid_credential() from None

    name = claims.get("name")
    display_name = name.strip()[:120] if isinstance(name, str) else ""
    profile = {
        "first_name": google_name(claims.get("given_name")),
        "last_name": google_name(claims.get("family_name")),
        "picture": trusted_google_picture(claims.get("picture")),
    }
    return {"provider": "google", "subject_digest": sha256(subject.encode("ascii")).hexdigest()}, email, display_name, profile


def google_name(value):
    if isinstance(value, str) and all(char.isprintable() for char in value):
        return value.strip()[:150]
    return ""


@transaction.atomic
def initialize_google_profile(user, profile):
    # Conditional writes preserve names saved by the member, including concurrent edits.
    for field in ("first_name", "last_name"):
        if value := profile[field]:
            User.objects.filter(pk=user.pk, **{field: ""}).update(**{field: value})
    if picture := profile["picture"]:
        Member.objects.filter(user=user, google_picture_url="").update(google_picture_url=picture)


def linked_user(identity):
    link = ExternalIdentity.objects.select_related("user").filter(**identity).first()
    return link.user if link else None


def link_required():
    return Conflict("Sign in to your existing account and link Google using your password.", code="google_link_required")


def exchange_identity(identity, email, display_name):
    user = linked_user(identity)
    if user is not None:
        return user
    if User.objects.filter(email=email).exists():
        # A concurrent exchange may have committed between the two lookups.
        user = linked_user(identity)
        if user is not None:
            return user
        raise link_required()

    try:
        with transaction.atomic():
            user = User.objects.create_user(email=email)
            ExternalIdentity.objects.create(user=user, **identity)
            Member.objects.create(user=user, display_name=display_name or email.split("@")[0][:120])
            user.groups.add(Group.objects.get_or_create(name=MEMBER_GROUP)[0])
            return user
    except IntegrityError:
        # Query after rollback so the newly committed identity is visible.
        user = linked_user(identity)
        if user is not None:
            return user
        if User.objects.filter(email=email).exists():
            raise link_required() from None
        raise


class GoogleLoginView(AnonymousMutation):
    parser_classes = [JSONParser]

    def get_authenticate_header(self, request):
        return "Session"

    @sensitive_variables()
    def post(self, request):
        data = GoogleCredential(data=request.data)
        data.is_valid(raise_exception=True)
        identity, email, display_name, profile = verify_credential(data.validated_data["credential"])
        user = exchange_identity(identity, email, display_name)
        if not user.is_active or not (
            is_club_admin(user) or hasattr(user, "member") and user.member.status != Member.Status.ARCHIVED
        ):
            raise AuthenticationFailed("Google sign-in is unavailable for this account.", code="invalid_credentials")
        initialize_google_profile(user, profile)
        return start_session(request, user, backend="django.contrib.auth.backends.ModelBackend")


class GoogleLinkView(AnonymousMutation):
    parser_classes = [JSONParser]
    authentication_classes = [BrowserSessionAuthentication]
    permission_classes = [IsAuthenticated]

    @sensitive_variables()
    def post(self, request):
        data = GoogleLinkFields(data=request.data)
        data.is_valid(raise_exception=True)
        if not request.user.check_password(data.validated_data["password"]):
            raise PermissionDenied("Reauthenticate using your current password.")

        identity, email, _, _ = verify_credential(data.validated_data["credential"])
        try:
            with transaction.atomic():
                user = User.objects.select_for_update().get(pk=request.user.pk)
                if not user.is_active or user.email != email or user.password != request.user.password:
                    raise PermissionDenied("The Google account could not be linked to this account.")
                ExternalIdentity.objects.create(user=user, **identity)
        except IntegrityError:
            existing = linked_user(identity)
            if existing is None or existing.pk != request.user.pk:
                raise Conflict("A Google identity is already linked.", code="google_identity_conflict") from None
        return Response(status=204)


class PasswordSetupFields(GoogleCredential):
    challengeId = serializers.RegexField(r"\A[a-z0-9]{32}\Z", write_only=True, trim_whitespace=False)
    password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)
    confirmation = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)

    @sensitive_variables()
    def validate(self, attrs):
        if attrs["password"] != attrs["confirmation"]:
            raise serializers.ValidationError({"confirmation": "Enter the same password twice."})
        try:
            validate_password(attrs["password"], self.context["request"].user)
        except ValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from None
        return attrs


class PasswordSetupThrottle(UserRateThrottle):
    scope = "google_password_setup"
    rate = "8/min"


class GooglePasswordSetupView(AnonymousMutation):
    parser_classes = [JSONParser]
    authentication_classes = [BrowserSessionAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = [PasswordSetupThrottle]

    def post(self, request):
        if not can_setup_google_password(request.user):
            raise PermissionDenied("Password setup is unavailable for this account.")
        nonce = token_urlsafe(32)
        challenge = SessionStore()
        challenge.update({
            "passwordSetup": True, "actor": request.user.pk, "session": session_binding(request), "nonce": nonce,
        })
        challenge.set_expiry(PASSWORD_SETUP_SECONDS)
        challenge.create()
        return Response({"challengeId": challenge.session_key, "nonce": nonce})

    @sensitive_variables()
    def put(self, request):
        if not can_setup_google_password(request.user):
            raise PermissionDenied("Password setup is unavailable for this account.")
        data = PasswordSetupFields(data=request.data, context={"request": request})
        data.is_valid(raise_exception=True)
        fields = data.validated_data
        challenge = consume_session_challenge(request, fields["challengeId"], passwordSetup=True)
        try:
            identity, _, _, _ = verify_credential(fields["credential"], nonce=challenge["nonce"])
        except AuthenticationFailed:
            raise PermissionDenied("Google verification failed. Restart password setup.") from None
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            if (
                challenge["expires_at"] <= timezone.now() or not can_setup_google_password(user)
                or not ExternalIdentity.objects.filter(user=user, **identity).exists()
            ):
                raise PermissionDenied("Password setup could not be verified for this account.")
            user.set_password(fields["password"])
            user.save(update_fields=["password"])
            LogEntry.objects.create(
                user=user, content_type=ContentType.objects.get_for_model(User), object_id=str(user.pk),
                object_repr=f"User {user.pk}", action_flag=CHANGE, change_message="Password set after Google verification.",
            )
            return start_session(request, user, backend="django.contrib.auth.backends.ModelBackend")

