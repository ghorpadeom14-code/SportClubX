from django.urls import path

from . import catalogue_api as catalogue
from . import dashboard_api as dashboard
from . import event_api
from . import operations_api as ops
from . import training_api as training
from .admin_access_api import AdminAccessChallenge, AdminAccessChange, AdminAccessList


urlpatterns = []
for resource, (serializer, search, filters, sorts, default) in catalogue.resources.items():
    model = serializer.Meta.model
    qs = model.objects.all()
    config = dict(queryset=qs, serializer_class=serializer, search_field=search, filters=filters, sorts=sorts, default_sort=default)
    staff = catalogue.staff_serializer(serializer, model)
    lookup = "<slug:slug>" if resource != "plan-versions" else "<int:pk>"
    urlpatterns += [
        path(f"public/{resource}/", catalogue.PublicList.as_view(**config)),
        path(f"public/{resource}/{lookup}/", catalogue.PublicDetail.as_view(
            **config, lookup_field="slug" if resource != "plan-versions" else "pk",
        )),
        path(f"admin/{resource}/", catalogue.StaffList.as_view(**(config | {"serializer_class": staff}))),
        path(f"admin/{resource}/<int:pk>/", catalogue.StaffDetail.as_view(queryset=qs, serializer_class=staff)),
    ]
    if issubclass(serializer, catalogue.PhotoProjection):
        urlpatterns += [
            path(f"public/{resource}/<int:pk>/photo/", catalogue.CataloguePhotoView.as_view(queryset=qs),
                 name=f"public-{model._meta.model_name}-photo"),
            path(f"admin/{resource}/<int:pk>/photo/", catalogue.AdminCataloguePhotoView.as_view(queryset=qs)),
        ]

urlpatterns += [
    path("account/notifications/", dashboard.MemberNotifications.as_view()),
    path("account/notifications/unread-count/", dashboard.MemberUnreadCount.as_view()),
    path("account/notifications/<int:pk>/read/", dashboard.MemberReadNotification.as_view()),
    path("member/dashboard/", dashboard.MemberDashboard.as_view()),
    path("member/event-registrations/", event_api.MemberEventRegistrations.as_view()),
    path("member/event-registrations/<int:pk>/", event_api.MemberEventRegistrations.as_view(http_method_names=["get", "head", "options"])),
    path("member/event-registrations/<int:pk>/cancellation/", event_api.MemberEventWithdrawal.as_view()),
    path("member/event-attendance/", event_api.MemberEventAttendance.as_view()),
    path("admin/events/<int:pk>/registrations/", event_api.StaffEventRegistrations.as_view()),
    path("admin/events/<int:pk>/registrations/<int:registration_id>/attendance/", event_api.StaffEventAttendance.as_view()),
    path("member/facilities/<int:pk>/availability/", ops.Availability.as_view()),
    path("member/reservations/", ops.MemberBookings.as_view()),
    path("member/reservations/<int:pk>/", ops.MemberBookings.as_view(http_method_names=["get", "head", "options"])),
    path("member/reservations/<int:pk>/cancellation/", ops.MemberCancel.as_view()),
    path("member/reservations/<int:pk>/reschedule/", ops.MemberReschedule.as_view()),
    path("member/memberships/", ops.MembershipList.as_view()),
    path("member/memberships/activation/", ops.MembershipActivation.as_view()),
    path("member/memberships/<int:pk>/", ops.MembershipList.as_view()),
    path("member/pass/", ops.MemberPass.as_view()),
    path("member/training-programs/", training.MemberTrainingPrograms.as_view()),
    path("member/program-enrollments/", training.OwnTrainingEnrollments.as_view()),
    path("member/program-enrollments/<int:pk>/withdrawal/", training.TrainingWithdrawal.as_view()),
    path("admin/programs/<int:pk>/enrollments/", training.StaffTrainingEnrollments.as_view()),
    path("member/invoices/", ops.Invoices.as_view()),
    path("member/invoices/<int:pk>/", ops.Invoices.as_view()),
    path("member/payments/", ops.Receipts.as_view()),
    path("member/payments/<int:pk>/", ops.Receipts.as_view()),
    path("admin/dashboard/", dashboard.StaffDashboard.as_view()),
    path("admin/access/", AdminAccessList.as_view()),
    path("admin/access/<int:pk>/challenge/", AdminAccessChallenge.as_view()),
    path("admin/access/<int:pk>/", AdminAccessChange.as_view()),
    path("admin/members/", ops.StaffMembers.as_view()),
    path("admin/members/<int:pk>/", ops.StaffMemberDetail.as_view()),
    path("admin/schedule/blocks/", ops.StaffScheduleBlocks.as_view()),
    path("admin/facilities/<int:pk>/operating-hours/", ops.StaffOperatingHours.as_view()),
    path("admin/facilities/<int:pk>/blackouts/", ops.StaffBlackouts.as_view()),
    path("admin/facilities/<int:pk>/blackouts/<int:blackout_id>/", ops.StaffBlackoutDetail.as_view()),
    path("admin/slots/", ops.StaffSlotList.as_view()),
    path("admin/slots/<int:pk>/", ops.StaffSlotDetail.as_view()),
    path("admin/reservations/", ops.StaffBookings.as_view()),
    path("admin/reservations/<int:pk>/actions/", ops.StaffBookingAction.as_view()),
    path("admin/reservations/<int:pk>/reschedule/", ops.StaffReschedule.as_view()),
    path("admin/memberships/", ops.StaffMemberships.as_view()),
    path("admin/memberships/<int:pk>/", ops.StaffMemberships.as_view(http_method_names=["get", "head", "options"])),
    path("admin/memberships/<int:pk>/actions/", ops.StaffMembershipAction.as_view()),
    path("admin/invoices/", ops.StaffInvoices.as_view()),
    path("admin/invoices/<int:pk>/", ops.StaffInvoices.as_view()),
    path("admin/payments/", ops.StaffReceipts.as_view()),
    path("admin/payments/<int:pk>/", ops.StaffReceipts.as_view()),
    path("admin/payments/<int:pk>/decision/", ops.StaffPaymentDecision.as_view()),
    path("admin/payments/<int:pk>/reversals/", ops.StaffPaymentReversal.as_view()),
    path("admin/invoices/<int:pk>/payments/", ops.RecordPayment.as_view()),
]
