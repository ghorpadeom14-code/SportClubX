from django.db.models import TextChoices

from .api_common import is_club_admin
from .models import AdminAuthority


class AdminLevel(TextChoices):
    NONE = "none", "Member"
    ADMIN = "admin", "Club Admin"
    MANAGER = "manager", "Admin Manager"
    PRIMARY = "primary", "Primary Admin"


def admin_management_level(user):
    if not is_club_admin(user):
        return AdminLevel.NONE
    authority = AdminAuthority.objects.filter(pk=1).first()
    if authority and authority.primary_id == user.pk:
        return AdminLevel.PRIMARY
    if authority and authority.managers.filter(pk=user.pk).exists():
        return AdminLevel.MANAGER
    return AdminLevel.ADMIN
