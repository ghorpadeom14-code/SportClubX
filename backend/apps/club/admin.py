from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Booking, Coach, Enrollment, Event, Facility, Invoice, Member, Membership, Payment, Plan, Program, Slot, Sport, User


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


class HistoryAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


admin.site.register([Member, Sport, Program, Enrollment, Coach, Event])
admin.site.register([Facility, Plan], HistoryAdmin)
admin.site.register([Slot, Booking, Membership, Invoice, Payment], HistoryAdmin)
