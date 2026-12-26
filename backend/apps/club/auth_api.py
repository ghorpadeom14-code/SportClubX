import re

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.debug import sensitive_variables
from rest_framework import serializers, status
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.utils import datetime_from_epoch

from . import jwt_tokens
from .admin_authority import AdminLevel, admin_management_level
from .api_common import MEMBER_GROUP, BrowserSessionAuthentication, ClubAdmin, OwnMember, is_club_admin
from .models import AdminProfile, Member, Membership, User
from .profile_image import trusted_google_picture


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


def password_setup_delivery_available():
    return 1 <= settings.EMAIL_PORT <= 65535 and all((
        settings.EMAIL_HOST, settings.EMAIL_HOST_USER, settings.EMAIL_HOST_PASSWORD,
        settings.DEFAULT_FROM_EMAIL, settings.EMAIL_USE_TLS,
    ))


def can_setup_password(user):
    return (
        settings.GOOGLE_AUTH_ENABLED and settings.PASSWORD_SETUP_ENABLED and bool(settings.GOOGLE_CLIENT_ID)
        and user.is_active and not user.is_staff and not user.is_superuser and not user.has_usable_password()
        and getattr(getattr(user, "member", None), "status", None) == Member.Status.ACTIVE
        and user.external_identities.filter(provider="google").exists()
    )


def session_data(request):
    user = request.user
    member = getattr(user, "member", None)
    allowed_member = bool(member and member.status != Member.Status.ARCHIVED)
    level = admin_management_level(user)
    admin = level != AdminLevel.NONE
    access_capabilities = (
        ["admin.manage_access", "admin.delegate_access"] if level == AdminLevel.PRIMARY
        else ["admin.manage_access"] if level == AdminLevel.MANAGER else []
    )
    return {
        "userId": str(user.pk), "email": user.email,
        "memberId": str(member.pk) if allowed_member else None, "staffId": None,
        "portals": (["member"] if allowed_member else []) + (["admin"] if admin else []),
        "capabilities": (
            ["members.read", "members.write", "sports.manage", "schedule.manage", "facilities.manage", "coaches.manage",
             "bookings.read", "bookings.manage", "membership.manage", "plans.configure", "finance.read", "finance.record", "events.manage"]
            if admin else []
        ) + access_capabilities + (["account.setup_password"] if can_setup_password(user) else []),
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
def start_session(request, user, *, verified_google=None, **kwargs):
    refresh = jwt_tokens.issue(request, user)
    login(request, user, **kwargs)
    if verified_google is None:
        request.session.pop("password_setup_google", None)
    else:
        request.session["password_setup_google"] = verified_google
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


class SelfProfileSerializer(ProfileSerializer):
    firstName = serializers.CharField(source="user.first_name", required=False, max_length=150)
    lastName = serializers.CharField(source="user.last_name", required=False, max_length=150)
    email = serializers.EmailField(source="user.email", read_only=True)
    userId = serializers.CharField(source="user_id", read_only=True)
    dateJoined = serializers.DateTimeField(source="user.date_joined", read_only=True)
    lastLogin = serializers.DateTimeField(source="user.last_login", read_only=True)
    isActive = serializers.BooleanField(source="user.is_active", read_only=True)
    dateOfBirth = serializers.DateField(
        source="date_of_birth", format="iso-8601", input_formats=["iso-8601"], required=False, allow_null=True,
    )
    roles = serializers.SerializerMethodField()
    googleLinked = serializers.SerializerMethodField()
    pictureUrl = serializers.SerializerMethodField()
    currentMembership = serializers.SerializerMethodField()

    class Meta(ProfileSerializer.Meta):
        fields = ProfileSerializer.Meta.fields + (
            "firstName", "lastName", "email", "userId", "dateJoined", "lastLogin", "isActive",
            "dateOfBirth", "gender", "address", "roles", "googleLinked", "pictureUrl", "currentMembership",
        )

    def validate_dateOfBirth(self, value):
        if value is not None and value > timezone.localdate():
            raise serializers.ValidationError("Date of birth cannot be in the future.")
        return value

    def validate_phone(self, value):
        if value and (not re.fullmatch(r"\+?[0-9 ()-]+", value) or not 7 <= len(re.findall(r"[0-9]", value)) <= 15):
            raise serializers.ValidationError("Enter a phone number containing 7 to 15 digits.")
        return value

    def get_roles(self, member):
        return ["member", "admin"] if is_club_admin(member.user) else ["member"]

    def get_googleLinked(self, member):
        return member.user.external_identities.filter(provider="google").exists()

    def get_pictureUrl(self, member):
        return trusted_google_picture(member.google_picture_url)

    def get_currentMembership(self, member):
        now = timezone.now()
        term = member.membership_set.select_related("plan").filter(
            status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
            starts_at__lte=now, ends_at__gt=now,
        ).order_by("-starts_at", "-pk").first()
        if term is None:
            return None
        plan = term.plan
        benefits = plan.benefits.get("includedBenefits", []) if isinstance(plan.benefits, dict) else []
        return {
            "id": str(term.pk), "planVersionId": str(plan.pk), "planCode": plan.plan_code, "planName": plan.plan_name,
            "effectiveStatus": Membership.Status.ACTIVE, "startsAt": term.starts_at, "endsAt": term.ends_at,
            "activationKind": term.activation_kind,
            "includedBenefits": [label for label in benefits if isinstance(label, str)] if isinstance(benefits, list) else [],
        }

    def update(self, instance, validated_data):
        user_fields = validated_data.pop("user", {})
        if user_fields:
            for field, value in user_fields.items():
                setattr(instance.user, field, value)
            instance.user.save(update_fields=user_fields.keys())
        if validated_data:
            for field, value in validated_data.items():
                setattr(instance, field, value)
            instance.save(update_fields=[*validated_data, "updated_at"] if instance.pk else None)
        return instance


class AdminSelfProfileSerializer(SelfProfileSerializer):
    class Meta:
        model = AdminProfile
        fields = (
            "displayName", "phone", "firstName", "lastName", "email", "userId", "dateJoined", "lastLogin",
            "isActive", "dateOfBirth", "gender", "address", "roles", "googleLinked", "pictureUrl",
        )

    def get_roles(self, profile):
        return ["admin"]

    def get_pictureUrl(self, profile):
        member = getattr(profile.user, "member", None)
        return trusted_google_picture(member.google_picture_url) if member else None


class AdminSelfProfileView(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request):
        profile = getattr(request.user, "admin_profile", None) or AdminProfile(user=request.user)
        return Response(AdminSelfProfileSerializer(profile).data)

    @transaction.atomic
    def patch(self, request):
        user = User.objects.select_for_update().filter(pk=request.user.pk).first()
        if user is None or not is_club_admin(user):
            raise PermissionDenied()
        profile = AdminProfile.objects.select_for_update().filter(user=user).first() or AdminProfile(user=user)
        profile.user = user
        serializer = AdminSelfProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ProfileView(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        return Response(SelfProfileSerializer(request.user.member).data)

    @transaction.atomic
    def patch(self, request):
        user = User.objects.select_for_update().filter(pk=request.user.pk, is_active=True).first()
        member = Member.objects.select_for_update().filter(user_id=request.user.pk).exclude(
            status=Member.Status.ARCHIVED,
        ).first() if user is not None else None
        if member is None:
            raise PermissionDenied()
        member.user = user
        profile = SelfProfileSerializer(member, data=request.data, partial=True)
        profile.is_valid(raise_exception=True)
        profile.save()
        return Response(profile.data)
