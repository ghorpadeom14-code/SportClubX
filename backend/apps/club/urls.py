from django.urls import path

from . import catalogue_api as catalogue
from . import operations_api as ops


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

urlpatterns += [
    path("member/facilities/<int:pk>/availability/", ops.Availability.as_view()),
    path("member/reservations/", ops.MemberBookings.as_view()),
    path("member/reservations/<int:pk>/", ops.MemberBookings.as_view(http_method_names=["get", "head", "options"])),
    path("member/reservations/<int:pk>/cancellation/", ops.MemberCancel.as_view()),
    path("member/memberships/", ops.MembershipList.as_view()),
    path("member/pass/", ops.MemberPass.as_view()),
    path("member/program-enrollments/", ops.OwnEnrollments.as_view()),
    path("member/invoices/", ops.Invoices.as_view()),
    path("member/invoices/<int:pk>/", ops.Invoices.as_view()),
    path("member/payments/", ops.Receipts.as_view()),
    path("admin/dashboard/", ops.StaffDashboard.as_view()),
    path("admin/members/", ops.StaffMembers.as_view()),
    path("admin/members/<int:pk>/", ops.StaffMemberDetail.as_view()),
    path("admin/schedule/blocks/", ops.StaffScheduleBlocks.as_view()),
    path("admin/slots/", ops.StaffSlotList.as_view()),
    path("admin/slots/<int:pk>/", ops.StaffSlotDetail.as_view()),
    path("admin/reservations/", ops.StaffBookings.as_view()),
    path("admin/reservations/<int:pk>/actions/", ops.StaffBookingAction.as_view()),
    path("admin/memberships/", ops.StaffMemberships.as_view()),
    path("admin/memberships/<int:pk>/actions/", ops.StaffMembershipAction.as_view()),
    path("admin/invoices/", ops.StaffInvoices.as_view()),
    path("admin/invoices/<int:pk>/", ops.StaffInvoices.as_view()),
    path("admin/payments/", ops.StaffReceipts.as_view()),
    path("admin/invoices/<int:pk>/payments/", ops.RecordPayment.as_view()),
]
