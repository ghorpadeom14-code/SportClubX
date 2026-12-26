from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .api_common import ClubAdmin, Conflict, OwnMember
from .finance import invoice_paid
from .models import Enrollment, Member, Membership, Program, Sport
from .operations_api import list_data


def paid_membership(member):
    now = timezone.now()
    terms = Membership.objects.filter(
        member=member, status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
        starts_at__lte=now, ends_at__gt=now,
    ).select_related("invoice")
    return any(invoice_paid(term.invoice) >= term.invoice.total for term in terms if hasattr(term, "invoice"))


def seats(program, active):
    return None if program.enrollment_limit is None else max(0, program.enrollment_limit - active)


def enrollment_data(row):
    return {
        "id": str(row.pk), "programId": str(row.program_id), "programTitle": row.program.title,
        "sportName": row.program.sport.name, "status": "ACTIVE" if row.active else "WITHDRAWN",
        "joinedAt": row.created_at, "changedAt": row.updated_at, "canWithdraw": row.active, "revision": row.revision,
    }


class MemberTrainingPrograms(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        member = request.user.member
        membership = paid_membership(member)
        own = Enrollment.objects.filter(program_id=OuterRef("pk"), member=member)
        programs = Program.objects.filter(published=True, sport__published=True).select_related("sport").annotate(
            active_count=Count("enrollment", filter=Q(enrollment__active=True)),
            own_active=Exists(own.filter(active=True)),
            own_revision=Subquery(own.values("revision")[:1]),
        )

        def project(program):
            remaining = seats(program, program.active_count)
            blocker = None
            if program.own_active:
                blocker = "already_enrolled"
            elif member.status != Member.Status.ACTIVE:
                blocker = "member_ineligible"
            elif program.requires_membership and not membership:
                blocker = "membership_required"
            elif remaining == 0:
                blocker = "program_full"
            return {
                "id": str(program.pk), "slug": program.slug, "title": program.title, "description": program.description,
                "sportName": program.sport.name, "requiresMembership": program.requires_membership,
                "capacity": program.enrollment_limit, "remainingSeats": remaining, "enrollmentBlocker": blocker,
                "enrollmentRevision": program.own_revision or 0,
            }

        return list_data(request, programs, project, {"title": "title"}, "title")


class EnrollmentRevision(serializers.Serializer):
    expectedRevision = serializers.IntegerField(min_value=0, max_value=2**31 - 1)


class EnrollmentRequest(EnrollmentRevision):
    programId = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


def require_revision(expected, row):
    if expected != (row.revision if row else 0):
        raise Conflict("Your enrollment changed. Review the current status before trying again.",
                       code="stale_enrollment")


def set_enrollment_active(row, active):
    row.active = active
    row.revision += 1
    row.save(update_fields=["active", "revision", "updated_at"])


class OwnTrainingEnrollments(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        rows = Enrollment.objects.filter(member=request.user.member).select_related("program__sport")
        if "status" in request.query_params:
            status = serializers.ChoiceField(choices=["ACTIVE", "WITHDRAWN"]).run_validation(request.query_params["status"])
            rows = rows.filter(active=status == "ACTIVE")
        return list_data(request, rows, enrollment_data, {"-joinedAt": "-created_at"}, "-joinedAt")

    @transaction.atomic
    def post(self, request):
        data = EnrollmentRequest(data=request.data)
        data.is_valid(raise_exception=True)
        member = get_object_or_404(Member.objects.select_for_update(), pk=request.user.member.pk)
        program = get_object_or_404(Program.objects.select_for_update(), pk=data.validated_data["programId"], published=True)
        get_object_or_404(Sport.objects.select_for_update(), pk=program.sport_id, published=True)
        row = Enrollment.objects.filter(program=program, member=member).first()
        require_revision(data.validated_data["expectedRevision"], row)
        if row and row.active:
            return Response(enrollment_data(row))
        if member.status != Member.Status.ACTIVE or not member.user.is_active:
            raise Conflict("An active member account is required.", code="member_ineligible")
        if program.requires_membership and not paid_membership(member):
            raise Conflict("An active paid membership is required.", code="membership_required")
        if seats(program, Enrollment.objects.filter(program=program, active=True).count()) == 0:
            raise Conflict("This program is full.", code="program_full")
        if row:
            set_enrollment_active(row, True)
            return Response(enrollment_data(row))
        row = Enrollment.objects.create(program=program, member=member)
        return Response(enrollment_data(row), status=201)


class TrainingWithdrawal(APIView):
    permission_classes = [OwnMember]

    @transaction.atomic
    def post(self, request, pk):
        member = get_object_or_404(Member.objects.select_for_update(), pk=request.user.member.pk)
        row = get_object_or_404(Enrollment, pk=pk, member=member)
        Program.objects.select_for_update().get(pk=row.program_id)
        data = EnrollmentRevision(data=request.data)
        data.is_valid(raise_exception=True)
        require_revision(data.validated_data["expectedRevision"], row)
        if row.active:
            set_enrollment_active(row, False)
        return Response(enrollment_data(row))


class StaffTrainingEnrollments(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk):
        program = get_object_or_404(Program, pk=pk)
        rows = program.enrollment_set.select_related("member", "program__sport")
        return list_data(request, rows, lambda row: enrollment_data(row) | {
            "memberNo": row.member.member_no, "memberName": row.member.display_name,
        }, {"-joinedAt": "-created_at"}, "-joinedAt")
