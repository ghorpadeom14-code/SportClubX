from datetime import timedelta
from secrets import randbelow, token_urlsafe

from django.conf import settings
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.password_validation import validate_password
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.debug import sensitive_variables
from rest_framework import serializers
from rest_framework.exceptions import APIException, PermissionDenied, Throttled
from rest_framework.parsers import JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .api_common import BrowserSessionAuthentication, Conflict
from .auth_api import AnonymousMutation, AuthAddressThrottle, can_setup_password, start_session
from .models import ExternalIdentity, User
from .session_challenges import session_binding

CODE_SECONDS = 600
RESEND_SECONDS = 60
SEND_WINDOW_SECONDS = 3600
MAX_SENDS = 5
MAX_ATTEMPTS = 5


class DeliveryUnavailable(APIException):
    status_code = 503
    default_detail = "Verification email is unavailable. Try again later or contact the club."


class PasswordSetupFields(serializers.Serializer):
    challengeId = serializers.RegexField(r"\A[A-Za-z0-9_-]{32}\Z", write_only=True, trim_whitespace=False)
    code = serializers.RegexField(r"\A[0-9]{8}\Z", write_only=True, trim_whitespace=False)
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
    scope = "email_password_setup"
    rate = "12/min"


class PasswordSetupAddressThrottle(AuthAddressThrottle):
    scope = "email_password_setup_address"


def verified_recipient(request, user):
    if not can_setup_password(user):
        raise PermissionDenied("Password setup is unavailable for this account.")
    proof = request.session.get("password_setup_google", {})
    if (
        not isinstance(proof, dict) or proof.get("email") != user.email
        or not ExternalIdentity.objects.filter(user=user, provider="google", subject_digest=proof.get("subject")).exists()
    ):
        raise Conflict("Sign in again with your linked Google account before setting up a password.",
                       code="password_setup_sign_in_required")
    return user.email


def state_key(user_id):
    # Internal key for one rolling send budget per account, independent of browser sessions.
    return salted_hmac("sportclubx.email-password-setup.state", str(user_id), algorithm="sha256").hexdigest()[:32]


@sensitive_variables()
def code_digest(challenge_id, recipient, code):
    return salted_hmac("sportclubx.email-password-setup.code", f"{challenge_id}:{recipient}:{code}",
                       algorithm="sha256").hexdigest()


def load_state(key):
    row = Session.objects.filter(session_key=key, expire_date__gt=timezone.now()).first()
    return row.get_decoded() if row else {}


def save_state(key, state):
    Session.objects.update_or_create(
        session_key=key,
        defaults={
            "session_data": SessionStore().encode(state),
            # Retain the account send budget after the code expires.
            "expire_date": timezone.now() + timedelta(seconds=SEND_WINDOW_SECONDS),
        },
    )


class PasswordSetupView(AnonymousMutation):
    parser_classes = [JSONParser]
    authentication_classes = [BrowserSessionAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = [PasswordSetupThrottle, PasswordSetupAddressThrottle]

    @sensitive_variables()
    def post(self, request):
        verified_recipient(request, request.user)
        if not 1 <= settings.EMAIL_PORT <= 65535 or not all((
            settings.EMAIL_HOST, settings.EMAIL_HOST_USER, settings.EMAIL_HOST_PASSWORD,
            settings.DEFAULT_FROM_EMAIL, settings.EMAIL_USE_TLS,
        )):
            raise DeliveryUnavailable()
        key = state_key(request.user.pk)
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            recipient = verified_recipient(request, user)
            now = int(timezone.now().timestamp())
            state = load_state(key)
            if state.get("resendAt", 0) > now:
                raise Throttled(wait=state["resendAt"] - now)
            if state.get("windowEnd", 0) <= now:
                state = {"sends": 0, "windowEnd": now + SEND_WINDOW_SECONDS}
            if state["sends"] >= MAX_SENDS:
                raise Throttled(wait=max(1, state["windowEnd"] - now))
            code = f"{randbelow(100_000_000):08d}"
            challenge_id = token_urlsafe(24)
            state.update(id=challenge_id, session=session_binding(request), digest=code_digest(challenge_id, recipient, code),
                         expiresAt=now + CODE_SECONDS, resendAt=now + RESEND_SECONDS, attempts=0, delivered=False,
                         sends=state["sends"] + 1)
            save_state(key, state)
        try:
            delivered = send_mail("SportClubX password setup",
                                  f"Your SportClubX verification code is {code}. It expires in 10 minutes.",
                                  None, [recipient])
        except (OSError, ValueError):
            raise DeliveryUnavailable() from None
        if delivered != 1:
            raise DeliveryUnavailable()
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            state = load_state(key)
            if verified_recipient(request, user) != recipient or state.get("id") != challenge_id:
                raise DeliveryUnavailable()
            state["delivered"] = True
            save_state(key, state)
        sent_at = int(timezone.now().timestamp())
        return Response({"challengeId": challenge_id, "expiresIn": max(0, state["expiresAt"] - sent_at),
                         "resendAfter": max(0, state["resendAt"] - sent_at)})

    @sensitive_variables()
    def put(self, request):
        verified_recipient(request, request.user)
        data = PasswordSetupFields(data=request.data, context={"request": request})
        data.is_valid(raise_exception=True)
        fields = data.validated_data
        key = state_key(request.user.pk)
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            recipient = verified_recipient(request, user)
            state = load_state(key)
            if (
                not state.get("delivered") or state.get("id") != fields["challengeId"]
                or state.get("session") != session_binding(request)
                or state["expiresAt"] <= int(timezone.now().timestamp()) or state["attempts"] >= MAX_ATTEMPTS
            ):
                raise Conflict("This code is no longer valid. Request a new code.", code="password_setup_restart")
            candidate = code_digest(fields["challengeId"], recipient, fields["code"])
            if constant_time_compare(candidate, state["digest"]):
                Session.objects.filter(session_key=key).delete()
                user.set_password(fields["password"])
                user.save(update_fields=["password"])
                LogEntry.objects.create(
                    user=user, content_type=ContentType.objects.get_for_model(User), object_id=str(user.pk),
                    object_repr=f"User {user.pk}", action_flag=CHANGE, change_message="Password set after email verification.",
                )
                return start_session(request, user, backend="django.contrib.auth.backends.ModelBackend")
            state["attempts"] += 1
            save_state(key, state)
        # Persist the failed attempt before raising a response error.
        if state["attempts"] >= MAX_ATTEMPTS:
            raise Conflict("This code is no longer valid. Request a new code.", code="password_setup_restart")
        raise Conflict("The verification code is incorrect.", code="password_setup_incorrect")
