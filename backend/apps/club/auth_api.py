from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils.crypto import salted_hmac
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.debug import sensitive_variables
from rest_framework import serializers, status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.utils import datetime_from_epoch

from . import jwt_tokens
from .api_common import MEMBER_GROUP, BrowserSessionAuthentication, OwnMember, is_club_admin
from .models import Member, User


class LoginFields(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)

    def validate_email(self, value):
        return value.lower()


class RegistrationFields(LoginFields):
    displayName = serializers.CharField(max_length=120)

    def validate(self, attrs):
        try:
            validate_password(attrs["password"], User(email=attrs["email"], username=attrs["email"]))
        except ValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return attrs


class AuthAddressThrottle(SimpleRateThrottle):
    scope = "auth_address"
    rate = "20/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": request.META.get("REMOTE_ADDR", "unknown")}


class AuthIdentityThrottle(SimpleRateThrottle):
    scope = "auth_identity"
    rate = "8/min"

    def get_cache_key(self, request, view):
        value = request.data.get("email") if isinstance(request.data, dict) else None
        if not isinstance(value, str):
            return None
        digest = salted_hmac("club-auth-limit", value[:254].strip().lower()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(status=204)


@method_decorator(csrf_protect, name="dispatch")
class AnonymousMutation(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthAddressThrottle, AuthIdentityThrottle]


class RegisterView(AnonymousMutation):
    def post(self, request):
        data = RegistrationFields(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        if not User.objects.filter(email=values["email"]).exists():
            try:
                with transaction.atomic():
                    user = User.objects.create_user(email=values["email"], password=values["password"])
                    Member.objects.create(user=user, display_name=values["displayName"])
                    user.groups.add(Group.objects.get_or_create(name=MEMBER_GROUP)[0])
            except IntegrityError:
                if not User.objects.filter(email=values["email"]).exists():
                    raise
        return Response({"message": "Registration request processed."}, status=status.HTTP_202_ACCEPTED)


def session_data(request):
    user = request.user
    member = getattr(user, "member", None)
    allowed_member = bool(member and member.status != Member.Status.ARCHIVED)
    admin = is_club_admin(user)
    return {
        "userId": str(user.pk), "email": user.email,
        "memberId": str(member.pk) if allowed_member else None, "staffId": None,
        "portals": (["member"] if allowed_member else []) + (["admin"] if admin else []),
        "capabilities": (
            ["members.read", "members.write", "sports.manage", "schedule.manage", "facilities.manage", "coaches.manage",
             "bookings.read", "bookings.manage", "membership.manage", "plans.configure", "finance.read", "finance.record", "events.manage"]
            if admin else []
        ),
        "expiresAt": (
            datetime_from_epoch(request.auth["exp"]) if isinstance(request.auth, AccessToken)
            else request.session.get_expiry_date()
        ),
    }


class LoginView(AnonymousMutation):
    def post(self, request):
        data = LoginFields(data=request.data)
        data.is_valid(raise_exception=True)
        user = authenticate(request, username=data.validated_data["email"], password=data.validated_data["password"])
        if user is None or not (
            is_club_admin(user) or hasattr(user, "member") and user.member.status != Member.Status.ARCHIVED
        ):
            raise AuthenticationFailed("Email or password is incorrect.", code="invalid_credentials")
        return start_session(request, user)

    def get_authenticate_header(self, request):
        return "Session"


@sensitive_variables()
def start_session(request, user, **kwargs):
    refresh = jwt_tokens.issue(request, user)
    login(request, user, **kwargs)
    request.session.set_expiry(8 * 3600 if is_club_admin(user) else 12 * 3600)
    response = Response(session_data(request) | {"access": str(refresh.access_token)})
    jwt_tokens.set_refresh_cookie(response, str(refresh))
    return response


class SessionView(APIView):
    def get(self, request):
        return Response(session_data(request))


class RefreshAddressThrottle(AuthAddressThrottle):
    scope = "auth_refresh_address"
    rate = "60/min"


class RefreshView(AnonymousMutation):
    throttle_classes = [RefreshAddressThrottle]

    def get_authenticate_header(self, request):
        return "Bearer"

    @sensitive_variables()
    def post(self, request):
        tokens = jwt_tokens.rotate(request)
        response = Response({"access": tokens["access"]})
        jwt_tokens.set_refresh_cookie(response, tokens["refresh"])
        return response


class LogoutView(AnonymousMutation):
    authentication_classes = [BrowserSessionAuthentication]
    throttle_classes = []

    def post(self, request):
        jwt_tokens.revoke(request)
        logout(request)
        response = Response(status=204)
        jwt_tokens.set_refresh_cookie(response, "", max_age=0)
        return response


class ProfileSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    memberNo = serializers.CharField(source="member_no", read_only=True)
    displayName = serializers.CharField(source="display_name", max_length=120)

    class Meta:
        model = Member
        fields = ("id", "memberNo", "displayName", "phone", "status")
        read_only_fields = ("status",)


class ProfileView(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        return Response(ProfileSerializer(request.user.member).data)

    def patch(self, request):
        profile = ProfileSerializer(request.user.member, data=request.data, partial=True)
        profile.is_valid(raise_exception=True)
        profile.save()
        return Response(profile.data)
