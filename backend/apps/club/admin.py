from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin, UserAdmin
from django.contrib.auth.models import Group

from .api_common import ADMIN_GROUP
from .models import AdminAuthority, Booking, Coach, Enrollment, Event, Facility, Invoice, Member, Membership, Payment, Plan, Program, Slot, Sport, User


def is_primary_admin(user_id):
    return AdminAuthority.objects.filter(primary_id=user_id).exists()


@admin.register(User)
class ClubUserAdmin(UserAdmin):
    ordering = ("email",)
    list_display = ("email", "is_active", "is_staff")
    search_fields = ("email",)
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Access", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "password1", "password2")}),)

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and (obj is None or not is_primary_admin(obj.pk))

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (obj is None or not is_primary_admin(obj.pk))


admin.site.unregister(Group)


@admin.register(Group)
class ClubGroupAdmin(GroupAdmin):
    def protects_primary_role(self, obj):
        return obj is not None and obj.name.casefold() == ADMIN_GROUP.casefold() and AdminAuthority.objects.exists()

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and not self.protects_primary_role(obj)

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and not self.protects_primary_role(obj)


@admin.register(Member)
class ClubMemberAdmin(admin.ModelAdmin):
    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and (obj is None or not is_primary_admin(obj.user_id))

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (obj is None or not is_primary_admin(obj.user_id))

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        field = super().formfield_for_foreignkey(db_field, request, **kwargs)
        if field is not None and db_field.name == "user":
            field.queryset = field.queryset.exclude(pk__in=AdminAuthority.objects.values("primary_id"))
        return field


class HistoryAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


admin.site.register([Sport, Program, Enrollment, Coach, Event])
admin.site.register([Facility, Plan], HistoryAdmin)
admin.site.register([Slot, Booking, Membership, Invoice, Payment], HistoryAdmin)
