from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .api_common import ClubAdmin, OwnMember
from .catalogue_api import query_id
from .event_services import mark_event_attendance, register_for_event, withdraw_from_event
from .models import Event, EventAttendance, EventRegistration
from .operations_api import IdentityField, list_data, use_input


class RegistrationInput(serializers.Serializer):
    eventId = IdentityField(source="event_id")


class AttendanceInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=EventAttendance.Status.choices)


def attendance_data(attendance):
    registration = attendance.registration
    return {
        "id": str(attendance.pk), "registrationId": str(attendance.registration_id),
        "eventId": str(registration.event_id), "eventTitle": registration.event.title,
        "status": attendance.status, "markedAt": attendance.updated_at,
    }


def registration_data(registration):
    attendance = getattr(registration, "attendance", None)
    return {
        "id": str(registration.pk), "eventId": str(registration.event_id),
        "eventTitle": registration.event.title, "eventStartsAt": registration.event.starts_at,
        "status": registration.status, "joinedAt": registration.created_at,
        "changedAt": registration.updated_at, "result": None,
        "attendance": attendance_data(attendance) if attendance else None,
    }


def filter_status(request, qs, choices):
    if "status" in request.query_params:
        value = serializers.ChoiceField(choices=choices).run_validation(request.query_params["status"])
        return qs.filter(status=value)
    return qs


def registration_queryset():
    return EventRegistration.objects.select_related("event", "attendance")


class MemberEventRegistrations(APIView):
    permission_classes = [OwnMember]

    def get(self, request, pk=None):
        qs = registration_queryset().filter(member=request.user.member)
        if pk is not None:
            return Response(registration_data(get_object_or_404(qs, pk=pk)))
        if "eventId" in request.query_params:
            qs = qs.filter(event_id=query_id(request.query_params["eventId"]))
        qs = filter_status(request, qs, EventRegistration.Status.choices)
        return list_data(request, qs, registration_data, {"-joinedAt": "-created_at"}, "-joinedAt")

    def post(self, request):
        registration, created = register_for_event(request.user.member.pk, **use_input(RegistrationInput, request.data))
        return Response(registration_data(registration), status=201 if created else 200)


class MemberEventWithdrawal(APIView):
    permission_classes = [OwnMember]

    def post(self, request, pk):
        return Response(registration_data(withdraw_from_event(request.user.member.pk, pk)))


class MemberEventAttendance(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        qs = EventAttendance.objects.filter(registration__member=request.user.member).select_related("registration__event")
        if "eventId" in request.query_params:
            qs = qs.filter(registration__event_id=query_id(request.query_params["eventId"]))
        qs = filter_status(request, qs, EventAttendance.Status.choices)
        return list_data(request, qs, attendance_data, {"-markedAt": "-updated_at"}, "-markedAt")


class StaffEventRegistrations(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk):
        event = get_object_or_404(Event.objects.all(), pk=pk)
        qs = registration_queryset().filter(event=event).select_related("member")
        if "memberId" in request.query_params:
            qs = qs.filter(member_id=query_id(request.query_params["memberId"]))
        qs = filter_status(request, qs, EventRegistration.Status.choices)

        def project(row):
            return registration_data(row) | {"memberId": str(row.member_id), "memberNo": row.member.member_no,
                                            "memberName": row.member.display_name}

        return list_data(request, qs, project, {"-joinedAt": "-created_at"}, "-joinedAt")


class StaffEventAttendance(APIView):
    permission_classes = [ClubAdmin]

    def put(self, request, pk, registration_id):
        attendance = mark_event_attendance(pk, registration_id, actor=request.user, **use_input(AttendanceInput, request.data))
        return Response(attendance_data(attendance))
