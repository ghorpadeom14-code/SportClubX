from functools import wraps

from django import forms
from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin, UserAdmin
from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models import Q

from .api_common import ADMIN_GROUP
from .models import AdminAuthority, Booking, Coach, Enrollment, Event, Facility, Invoice, Member, Membership, Payment, Plan, Program, Slot, Sport, User


def protected_admins():
    return User.objects.filter(
        Q(pk__in=AdminAuthority.objects.values("primary_id"))
        | Q(pk__in=AdminAuthority.managers.through.objects.values("user_id"))
    )


def lock_authority_on_write(view):
    @wraps(view)
    def guarded(self, request, *args, **kwargs):
        if request.method == "GET" or request.method == "HEAD":
            return view(self, request, *args, **kwargs)
        with transaction.atomic():
            # Use the same lock as promotion so an in-flight native edit cannot cross it.
            AdminAuthority.objects.select_for_update().filter(pk=1).first()
            return view(self, request, *args, **kwargs)
    return guarded


class ProtectedAdminWrites:
    changeform_view = lock_authority_on_write(admin.ModelAdmin.changeform_view)
    delete_view = lock_authority_on_write(admin.ModelAdmin.delete_view)
    changelist_view = lock_authority_on_write(admin.ModelAdmin.changelist_view)


@admin.register(User)
class ClubUserAdmin(ProtectedAdminWrites, UserAdmin):
    ordering = ("email",)
    list_display = ("email", "is_active", "is_staff")
    search_fields = ("email",)
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Access", {"fields": ("is_active",)}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "password1", "password2")}),)
    user_change_password = lock_authority_on_write(UserAdmin.user_change_password)

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and (obj is None or not protected_admins().filter(pk=obj.pk).exists())

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (obj is None or not protected_admins().filter(pk=obj.pk).exists())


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
class ClubMemberAdmin(ProtectedAdminWrites, admin.ModelAdmin):
    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and (obj is None or not protected_admins().filter(pk=obj.user_id).exists())

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and (obj is None or not protected_admins().filter(pk=obj.user_id).exists())

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        field = super().formfield_for_foreignkey(db_field, request, **kwargs)
        if field is not None and db_field.name == "user":
            field.queryset = field.queryset.exclude(pk__in=protected_admins().values("pk"))
        return field


class HistoryAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class ProgramAdminForm(forms.ModelForm):
    def clean(self):
        values = super().clean()
        if self.instance.pk:
            enrollments = self.instance.enrollment_set.all()
            limit = values.get("enrollment_limit")
            if limit is not None and enrollments.filter(active=True).count() > limit:
                self.add_error("enrollment_limit", "The limit is below current active enrollment.")
            sport = values.get("sport")
            if sport and sport.pk != self.instance.sport_id and enrollments.exists():
                self.add_error("sport", "A program with enrollment history cannot change sports.")
        return values


@admin.register(Program)
class ProgramAdmin(admin.ModelAdmin):
    form = ProgramAdminForm

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        if getattr(request, "_lock_program_for_change", False):
            return queryset.select_for_update()
        return queryset

    @transaction.atomic
    def changeform_view(self, request, object_id=None, form_url="", extra_context=None):
        # Lock the row selected by Django's own lookup before the form reads capacity.
        request._lock_program_for_change = request.method == "POST" and object_id is not None
        try:
            return super().changeform_view(request, object_id, form_url, extra_context)
        finally:
            del request._lock_program_for_change


admin.site.register([Sport, Coach, Event])
admin.site.register([Facility, Plan], HistoryAdmin)
admin.site.register([Slot, Booking, Membership, Invoice, Payment, Enrollment], HistoryAdmin)
