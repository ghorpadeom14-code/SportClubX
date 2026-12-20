import logging

from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.hashers import check_password
from django.contrib.auth.models import Group
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.views.decorators.debug import sensitive_variables
from rest_framework import serializers
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from .admin_authority import AdminLevel
from .api_common import ADMIN_GROUP, BrowserSessionAuthentication, Conflict, is_club_admin
from .models import AdminAuthority, Member, User


logger = logging.getLogger(__name__)
CHALLENGE_SECONDS = 120


def authority_for(actor, *, lock=False):
    authority = (AdminAuthority.objects.select_for_update() if lock else AdminAuthority.objects).filter(pk=1).first()
    if not authority or not is_club_admin(actor):
        raise PermissionDenied()
    if authority.primary_id != actor.pk and not authority.managers.filter(pk=actor.pk).exists():
        raise PermissionDenied()
    return authority


def target_level(authority, target):
    if authority.primary_id == target.pk:
        return AdminLevel.PRIMARY
    if authority.managers.filter(pk=target.pk).exists():
        return AdminLevel.MANAGER
    return AdminLevel.ADMIN if target.groups.filter(name=ADMIN_GROUP).exists() else AdminLevel.NONE


def may_manage(authority, actor, target, current, desired):
    if target.pk in (actor.pk, authority.primary_id) or target.is_staff or target.is_superuser:
        return False
    return authority.primary_id == actor.pk or AdminLevel.MANAGER not in (current, desired)


def eligible_admin_members(members):
    return members.filter(
        status=Member.Status.ACTIVE, user__is_active=True, user__is_staff=False,
        user__is_superuser=False, user__external_identities__provider="google",
    )


def validate_change(authority, actor, target, current, desired):
    if not may_manage(authority, actor, target, current, desired):
        raise PermissionDenied("This Admin access change is not allowed.")
    if desired == AdminLevel.MANAGER and not target.has_usable_password():
        raise Conflict("The target account needs a usable password before it can become an Admin Manager.",
                       code="manager_password_required")
    granting = (current == AdminLevel.NONE and desired != AdminLevel.NONE) or (
        current != AdminLevel.MANAGER and desired == AdminLevel.MANAGER
    )
    if granting and not eligible_admin_members(Member.objects.filter(user=target)).exists():
        raise Conflict("Granting access requires an active Member with a verified Google identity.")


class AccessChange(serializers.Serializer):
    level = serializers.ChoiceField(choices=[AdminLevel.NONE, AdminLevel.ADMIN, AdminLevel.MANAGER])


class ConfirmedAccessChange(AccessChange):
    challengeId = serializers.RegexField(r"\A[a-z0-9]{32}\Z", write_only=True, trim_whitespace=False)
    password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)

    def validate(self, attrs):
        if "credential" in self.initial_data:
            raise serializers.ValidationError("Admin access changes only accept the current password.")
        return attrs


class AccessThrottle(SimpleRateThrottle):
    rate = "8/min"
    scope = "admin_access_step_up"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class AdminAccessView(APIView):
    authentication_classes = [BrowserSessionAuthentication]
    permission_classes = [IsAuthenticated]


class AdminAccessList(AdminAccessView):
    def get(self, request):
        authority = authority_for(request.user)
        admins = User.objects.filter(groups__name=ADMIN_GROUP).annotate(
            is_eligible=Exists(eligible_admin_members(Member.objects.filter(user_id=OuterRef("pk")))),
        ).order_by("email")
        rows = []
        for target in admins:
            level = target_level(authority, target)
            rows.append({
                "id": str(target.pk), "name": target.get_full_name(), "email": target.email,
                "level": level, "isActive": target.is_active,
                "canChange": may_manage(authority, request.user, target, level, AdminLevel.ADMIN),
                "canPromote": level == AdminLevel.ADMIN and target.is_eligible and target.has_usable_password()
                and may_manage(authority, request.user, target, level, AdminLevel.MANAGER),
            })
        return Response(rows)


def session_binding(request):
    return salted_hmac("sportclubx.admin-access.session", request.session.session_key).hexdigest()


def require_usable_password(user):
    if not user.has_usable_password():
        raise PermissionDenied(
            "This account has no usable password. Admin access changes require a password. "
            "Contact an authorized recovery operator."
        )


class AdminAccessChallenge(AdminAccessView):
    throttle_classes = [AccessThrottle]

    def post(self, request, pk):
        authority = authority_for(request.user)
        require_usable_password(request.user)
        body = AccessChange(data=request.data)
        body.is_valid(raise_exception=True)
        desired = body.validated_data["level"]
        target = get_object_or_404(User, pk=pk)
        current = target_level(authority, target)
        validate_change(authority, request.user, target, current, desired)
        challenge = SessionStore()
        challenge.update({
            "adminAccess": True, "actor": request.user.pk, "target": pk, "level": desired,
            "previous": current, "session": session_binding(request),
        })
        challenge.set_expiry(CHALLENGE_SECONDS)
        challenge.create()
        return Response({"challengeId": challenge.session_key})


@transaction.atomic
def consume_challenge(request, pk, fields):
    row = Session.objects.select_for_update().filter(
        session_key=fields["challengeId"], expire_date__gt=timezone.now(),
    ).first()
    data = row.get_decoded() if row else {}
    if not (
        data.get("adminAccess") is True and data.get("actor") == request.user.pk
        and data.get("target") == pk and data.get("level") == fields["level"]
        and data.get("session") == session_binding(request)
    ):
        raise PermissionDenied("Verification expired or is invalid. Start again.")
    row.delete()
    return data | {"expires_at": row.expire_date}


class AdminAccessChange(AdminAccessView):
    throttle_classes = [AccessThrottle]

    @sensitive_variables()
    def put(self, request, pk):
        try:
            authority_for(request.user)
            require_usable_password(request.user)
            body = ConfirmedAccessChange(data=request.data)
            body.is_valid(raise_exception=True)
            fields = body.validated_data
            challenge = consume_challenge(request, pk, fields)
            password_hash = request.user.password
            if not check_password(fields["password"], password_hash):
                raise PermissionDenied("Verification failed. Start again.")
            return self.apply_change(request.user, pk, fields["level"], challenge, password_hash)
        except (APIException, Http404) as exc:
            logger.warning("Admin access attempt rejected actor=%s target=%s outcome=%s", request.user.pk, pk,
                           getattr(exc, "status_code", 404))
            raise

    @transaction.atomic
    def apply_change(self, actor, pk, desired, challenge, password_hash):
        authority = authority_for(actor, lock=True)
        users = {user.pk: user for user in User.objects.select_for_update().filter(pk__in=(actor.pk, pk)).order_by("pk")}
        actor = users.get(actor.pk)
        target = users.get(pk)
        if not actor or not is_club_admin(actor) or (
            authority.primary_id != actor.pk and not authority.managers.filter(pk=actor.pk).exists()
        ):
            raise PermissionDenied()
        if not target:
            raise Http404
        if challenge["expires_at"] <= timezone.now():
            raise PermissionDenied("Verification expired. Start again.")
        if actor.password != password_hash:
            raise PermissionDenied("Verification failed. Start again.")

        current = target_level(authority, target)
        validate_change(authority, actor, target, current, desired)
        if current != challenge["previous"] and current != desired:
            raise Conflict("Admin access changed. Reload and verify the new state.")
        if current != desired:
            if desired == AdminLevel.NONE:
                target.groups.remove(Group.objects.get(name=ADMIN_GROUP))
            else:
                target.groups.add(Group.objects.get(name=ADMIN_GROUP))
            if desired == AdminLevel.MANAGER:
                authority.managers.add(target)
            else:
                authority.managers.remove(target)
        outcome = "unchanged" if current == desired else "applied"
        LogEntry.objects.create(
            user=actor, content_type=ContentType.objects.get_for_model(User), object_id=str(target.pk),
            object_repr=f"User {target.pk}", action_flag=CHANGE,
            change_message=f"Club Admin access {current} to {desired}: {outcome}",
        )
        return Response({"level": desired})
