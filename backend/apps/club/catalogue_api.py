from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .api_common import ClubAdmin, Conflict
from .catalogue_photos import CataloguePhotoField, CataloguePhotoWrites, photo_response, photo_url
from .event_services import effective_event_status, published_events
from .models import Booking, Coach, Event, EventRegistration, Facility, Plan, Program, Sport
from .notifications import notify_event_canceled


def camel_case(name):
    first, *rest = name.split("_")
    return first + "".join(part.title() for part in rest)


class ModelProjection(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    def get_fields(self):
        fields = {}
        for name, field in super().get_fields().items():
            public_name = camel_case(name)
            if public_name != name and field.source is None:
                field.source = name
            fields[public_name] = field
        return fields


def related(queryset, **kwargs):
    return serializers.PrimaryKeyRelatedField(queryset=queryset, pk_field=serializers.CharField(), **kwargs)


class PhotoProjection(ModelProjection):
    photo_url = serializers.SerializerMethodField()

    def get_photoUrl(self, record):
        return photo_url(record)


class SportSerializer(PhotoProjection):
    class Meta:
        model = Sport
        fields = ("id", "slug", "name", "category", "description", "enrollment_required", "photo_url")


class PublicSportReferences:
    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not getattr(self, "include_unpublished", False):
            data["sportIds"] = [str(sport.pk) for sport in instance.sports.all() if sport.published]
        return data


class FacilitySerializer(PublicSportReferences, PhotoProjection):
    sport_ids = related(Sport.objects.all(), source="sports", many=True, required=False)
    capacity = serializers.IntegerField(min_value=1, max_value=2147483647)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not getattr(self, "include_unpublished", False):
            data["memberBookable"] = instance.member_bookable and instance.status == Facility.Status.OPEN
        return data

    class Meta:
        model = Facility
        fields = ("id", "slug", "name", "kind", "capacity", "member_bookable", "sport_ids", "photo_url")


class CoachSerializer(PublicSportReferences, PhotoProjection):
    sport_ids = related(Sport.objects.all(), source="sports", many=True, required=False)
    qualification_labels = serializers.ListField(child=serializers.CharField(max_length=160), max_length=30, required=False)

    class Meta:
        model = Coach
        fields = ("id", "slug", "display_name", "biography", "sport_ids", "qualification_labels",
                  "specialization", "experience", "photo_url")


class CataloguePhotoView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    queryset = None

    def get(self, request, pk):
        return photo_response(get_object_or_404(public_catalogue(self.queryset), pk=pk))


class AdminCataloguePhotoView(APIView):
    permission_classes = [ClubAdmin]
    queryset = None

    def get(self, request, pk):
        return photo_response(get_object_or_404(self.queryset.all(), pk=pk))


class ProgramSerializer(PhotoProjection):
    sport_id = related(Sport.objects.all(), source="sport")
    visibility = serializers.SerializerMethodField()
    enrollment_limit = serializers.IntegerField(min_value=1, max_value=2147483647, allow_null=True, required=False)

    def get_visibility(self, program):
        return "PUBLIC" if program.published else "DRAFT"

    class Meta:
        model = Program
        fields = ("id", "sport_id", "slug", "title", "description", "enrollment_limit", "requires_membership", "visibility", "photo_url")


class PlanSerializer(ModelProjection):
    def validate_planCode(self, value):
        if self.instance and value != self.instance.plan_code:
            raise serializers.ValidationError("The plan code is immutable.")
        return value

    version = serializers.IntegerField(default=1, read_only=True)
    price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    currency = serializers.RegexField(r"^[A-Z]{3}$")
    term_months = serializers.IntegerField(min_value=1, max_value=120)
    active_booking_limit = serializers.IntegerField(min_value=1)
    weekly_booking_limit = serializers.IntegerField(min_value=1)
    advance_booking_days = serializers.IntegerField(min_value=1, max_value=366)

    def validate_benefits(self, value):
        parser = serializers.DictField(child=serializers.ListField(child=serializers.CharField(max_length=240), max_length=30))
        value = parser.run_validation(value)
        if set(value) - {"includedBenefits"}:
            raise serializers.ValidationError("Only includedBenefits is supported.")
        return value

    class Meta:
        model = Plan
        fields = ("id", "plan_code", "plan_name", "version", "price", "currency", "term_months",
                  "active_booking_limit", "weekly_booking_limit", "advance_booking_days", "benefits")


class EventSerializer(ModelProjection):
    sport_id = related(Sport.objects.all(), source="sport", required=False, allow_null=True)
    capacity = serializers.IntegerField(min_value=1, max_value=2147483647)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not getattr(self, "include_unpublished", False):
            now = timezone.now()
            data["status"] = effective_event_status(instance, now)
            confirmed = getattr(instance, "confirmed_count", None)
            if confirmed is None:
                confirmed = instance.registrations.filter(status=EventRegistration.Status.CONFIRMED).count()
            data["remainingCapacity"] = max(0, instance.capacity - confirmed)
            data["registrationAvailable"] = (data["status"] == Event.Status.OPEN and instance.starts_at > now
                                             and data["remainingCapacity"] > 0)
        return data

    def validate(self, values):
        def read(field):
            return values.get(field, getattr(self.instance, field, None))

        if read("ends_at") <= read("starts_at"):
            raise serializers.ValidationError({"endsAt": "End must follow the start."})
        if read("registration_closes_at") > read("starts_at"):
            raise serializers.ValidationError({"registrationClosesAt": "Registration must close by the start."})
        if read("kind") == Event.Kind.TOURNAMENT and not read("sport"):
            raise serializers.ValidationError({"sportId": "A tournament requires a sport."})
        return values

    class Meta:
        model = Event
        fields = ("id", "slug", "sport_id", "title", "kind", "status", "starts_at", "ends_at",
                  "registration_closes_at", "capacity", "requires_membership")


def paginate(request, query, serializer, sorts, default):
    params = request.query_params
    limit = serializers.IntegerField(min_value=1, max_value=100).run_validation(params.get("limit", 25))
    token = params.get("sort", default)
    if token not in sorts:
        raise serializers.ValidationError({"sort": "Unsupported sort order."})
    order = sorts[token]
    field = order.lstrip("-")
    descending = order.startswith("-")
    seek = "lt" if descending else "gt"
    scope = [request.path, sorted((key, params.getlist(key)) for key in params if key != "cursor"), str(request.user.pk)]
    cursor = params.get("cursor")
    if cursor is not None:
        try:
            payload = signing.loads(cursor, salt="club-cursor", max_age=1800)
            if payload["scope"] != [scope[0], [[key, values] for key, values in scope[1]], scope[2]]:
                raise ValueError
            position, pk = payload["position"], payload["id"]
        except (signing.BadSignature, KeyError, TypeError, ValueError) as exc:
            raise serializers.ValidationError({"cursor": "Cursor is invalid or expired."}) from exc
        query = query.filter(Q(**{f"{field}__{seek}": position}) |
                             Q(**{field: position, f"pk__{seek}": pk}))
    rows = list(query.order_by(order, "-pk" if descending else "pk")[:limit + 1])
    items = rows[:limit]
    next_cursor = None
    if len(rows) > limit:
        tail = items[-1]
        next_cursor = signing.dumps({"scope": scope, "position": str(getattr(tail, field)), "id": tail.pk}, salt="club-cursor")
    return Response({"items": serializer(items, many=True).data, "nextCursor": next_cursor})


def query_id(value):
    return serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(value)


def date_filters(request, qs, field, date_only=False):
    for parameter, operator in (("from", "gte"), ("to", "lt")):
        if parameter in request.query_params:
            validator = serializers.DateField() if date_only else serializers.DateTimeField()
            value = validator.run_validation(request.query_params[parameter])
            qs = qs.filter(**{f"{field}__{operator}": value})
    return qs


class CatalogueMixin:
    search_field = ""
    filters = {}
    sorts = {}
    default_sort = "name"

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        search = serializers.CharField(max_length=100, allow_blank=True).run_validation(request.query_params.get("q", ""))
        if search and qs.model is Coach:
            qs = qs.filter(Q(display_name__icontains=search) | Q(specialization__icontains=search))
        elif search and self.search_field:
            qs = qs.filter(**{self.search_field + "__istartswith": search})
        for parameter, field in self.filters.items():
            if parameter in request.query_params:
                value = request.query_params[parameter]
                if parameter == "sportId" and not getattr(self, "include_unpublished", False):
                    qs = qs.filter(**{field: Sport.objects.filter(pk=query_id(value), published=True).values("pk")[:1]})
                else:
                    qs = qs.filter(**{field: query_id(value) if parameter == "sportId" else value})
        if getattr(self, "include_unpublished", False):
            if "visibility" in request.query_params:
                visibility = serializers.ChoiceField(choices=["DRAFT", "PUBLIC"]).run_validation(request.query_params["visibility"])
                qs = qs.filter(published=visibility == "PUBLIC")
            if qs.model in (Facility, Event) and "status" in request.query_params:
                state = serializers.ChoiceField(choices=qs.model.Status.choices).run_validation(request.query_params["status"])
                qs = qs.filter(status=state)
        if qs.model is Event:
            qs = date_filters(request, qs, "starts_at")
        return paginate(request, qs.distinct(), self.get_serializer_class(), self.sorts, self.default_sort)


def public_catalogue(queryset):
    qs = queryset.filter(published=True)
    if qs.model is Program:
        qs = qs.filter(sport__published=True)
    if qs.model is Event:
        return published_events(qs).annotate(
            confirmed_count=Count("registrations", filter=Q(registrations__status=EventRegistration.Status.CONFIRMED)),
        )
    if qs.model is Facility:
        qs = qs.exclude(status=Facility.Status.ARCHIVED)
    return qs


class PublicList(CatalogueMixin, generics.ListAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get_queryset(self):
        queryset = public_catalogue(self.queryset)
        if queryset.model in (Facility, Coach):
            return queryset.prefetch_related("sports")
        return queryset


class PublicDetail(PublicList, generics.RetrieveAPIView):
    def get(self, request, *args, **kwargs):
        return self.retrieve(request, *args, **kwargs)

    lookup_field = "slug"


class StaffList(CatalogueMixin, generics.ListCreateAPIView):
    include_unpublished = True
    permission_classes = [ClubAdmin]

    def get_queryset(self):
        queryset = super().get_queryset()
        if queryset.model is Program:
            return queryset.annotate(active_enrollment_count=Count("enrollment", filter=Q(enrollment__active=True), distinct=True))
        if queryset.model in (Facility, Coach):
            return queryset.prefetch_related("sports")
        return queryset

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError as exc:
            raise Conflict("The record conflicts with existing club data.", code="record_conflict") from exc


class StaffDetail(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [ClubAdmin]

    def update(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                return super().update(request, *args, **kwargs)
        except IntegrityError as exc:
            raise Conflict("The record conflicts with existing club data.", code="record_conflict") from exc

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.method in ("PUT", "PATCH", "DELETE"):
            return qs.select_for_update()
        return qs

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if isinstance(instance, (Sport, Facility, Coach, Program, Plan, Event)):
            serializer = self.get_serializer(instance, data={"published": False}, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(status=204)
        return super().destroy(request, *args, **kwargs)

    def perform_destroy(self, instance):
        try:
            with transaction.atomic():
                instance.delete()
        except IntegrityError as exc:
            raise Conflict("This record has linked history.", code="record_in_use") from exc


def staff_serializer(public, model):
    class StaffSerializer(public):
        include_unpublished = True

        class Meta(public.Meta):
            fields = (*public.Meta.fields, "published")

    if issubclass(public, PhotoProjection):
        class StaffPhotoSerializer(CataloguePhotoWrites, StaffSerializer):
            photo = CataloguePhotoField(write_only=True, required=False, allow_null=True)

            class Meta(StaffSerializer.Meta):
                fields = (*StaffSerializer.Meta.fields, "photo")

            def validate_slug(self, value):
                if model is not Coach and self.instance and value != self.instance.slug:
                    raise serializers.ValidationError("Existing public URL slugs cannot be changed.")
                return value

        StaffSerializer = StaffPhotoSerializer

    if model is Facility:
        class StaffFacilitySerializer(StaffSerializer):
            updated_at = serializers.DateTimeField(read_only=True)
            visibility = serializers.SerializerMethodField()

            class Meta(StaffSerializer.Meta):
                fields = (*StaffSerializer.Meta.fields, "updated_at", "visibility", "status")

            def validate(self, values):
                if not self.instance:
                    return values
                future = Booking.objects.filter(
                    slot__facility=self.instance, held_slot__isnull=False, slot__ends_at__gt=timezone.now(),
                )
                if "capacity" in values and future.filter(party_size__gt=values["capacity"]).exists():
                    raise serializers.ValidationError({"capacity": "Capacity would undercut a confirmed booking."})
                if "sports" in values and future.exclude(sport__in=values["sports"]).exists():
                    raise serializers.ValidationError({"sportIds": "A confirmed booking still uses a removed sport."})
                if (values.get("status", Facility.Status.OPEN) != Facility.Status.OPEN or
                        values.get("published") is False or values.get("member_bookable") is False) and future.exists():
                    raise serializers.ValidationError({"status": "Cancel affected bookings before closing this facility."})
                return values

            def get_visibility(self, facility):
                return "PUBLIC" if facility.published else "DRAFT"


        return StaffFacilitySerializer
    if model is Program:
        class StaffProgramSerializer(StaffSerializer):
            def to_representation(self, instance):
                count = getattr(instance, "active_enrollment_count", None)
                if count is None:
                    count = instance.enrollment_set.filter(active=True).count()
                return super().to_representation(instance) | {
                    "activeEnrollmentCount": count,
                    "remainingSeats": None if instance.enrollment_limit is None else max(0, instance.enrollment_limit - count),
                }

            def validate(self, values):
                if self.instance is not None:
                    enrollments = self.instance.enrollment_set.all()
                    if "sport" in values and values["sport"].pk != self.instance.sport_id and enrollments.exists():
                        raise serializers.ValidationError({"sportId": "A program with enrollment history cannot change sports."})
                    limit = values.get("enrollment_limit")
                    if limit is not None and enrollments.filter(active=True).count() > limit:
                        raise serializers.ValidationError({"enrollmentLimit": "The limit is below current active enrollment."})
                return values

        return StaffProgramSerializer
    if model is Event:
        class StaffEventSerializer(StaffSerializer):
            def validate(self, values):
                values = super().validate(values)
                event = self.instance
                status = Event.Status
                now = timezone.now()
                if event is None:
                    if values.get("status", status.DRAFT) not in (status.DRAFT, status.OPEN):
                        raise serializers.ValidationError({"status": "Create an event as draft or open."})
                    if values["starts_at"] <= now:
                        raise serializers.ValidationError({"startsAt": "Choose a future start time."})
                else:
                    previous = event.status
                    desired = values.get("status", previous)
                    transitions = {
                        status.DRAFT: (status.OPEN, status.CANCELED),
                        status.OPEN: (status.CLOSED, status.CANCELED, status.COMPLETED),
                        status.CLOSED: (status.OPEN, status.CANCELED, status.COMPLETED),
                    }
                    if desired != previous and desired not in transitions.get(previous, ()):
                        raise serializers.ValidationError({"status": "This event status transition is unavailable."})
                    if desired != previous and desired == status.CANCELED and event.starts_at <= now:
                        raise serializers.ValidationError({"status": "Only events that have not started can be canceled."})
                    if desired != previous and desired == status.COMPLETED and event.ends_at > now:
                        raise serializers.ValidationError({"status": "Complete the event after it ends."})
                    confirmed = event.registrations.filter(status=EventRegistration.Status.CONFIRMED)
                    changes_schedule = any(key in values and values[key] != getattr(event, key) for key in
                                           ("starts_at", "ends_at", "sport", "kind", "requires_membership", "slug"))
                    if changes_schedule and (previous in (status.COMPLETED, status.CANCELED) or event.registrations.exists()):
                        raise serializers.ValidationError({"startsAt": "Events with registration history cannot change schedule, sport, eligibility or URL."})
                    if changes_schedule and "starts_at" in values and values["starts_at"] <= now:
                        raise serializers.ValidationError({"startsAt": "Choose a future start time."})
                    if desired != status.CANCELED and event.published and values.get("published") is False and confirmed.exists():
                        raise serializers.ValidationError({"published": "Cancel the event before unpublishing it with confirmed registrations."})
                    if "capacity" in values and values["capacity"] < confirmed.count():
                        raise serializers.ValidationError({"capacity": "Capacity cannot be lower than confirmed registrations."})
                current = getattr(event, "status", status.DRAFT)
                if values.get("status") == status.OPEN and (event is None or current != status.OPEN or
                        "registration_closes_at" in values and values["registration_closes_at"] != event.registration_closes_at):
                    closes_at = values.get("registration_closes_at", getattr(event, "registration_closes_at", None))
                    if closes_at <= now:
                        raise serializers.ValidationError({"registrationClosesAt": "Choose a future registration deadline to open registration."})
                return values

            def update(self, instance, validated_data):
                canceling = instance.status != Event.Status.CANCELED and validated_data.get("status") == Event.Status.CANCELED
                event = super().update(instance, validated_data)
                if canceling:
                    confirmed = event.registrations.filter(status=EventRegistration.Status.CONFIRMED)
                    recipients = list(confirmed.values_list("pk", "member_id"))
                    confirmed.update(status=EventRegistration.Status.CANCELED, updated_at=timezone.now())
                    notify_event_canceled(recipients)
                return event

        return StaffEventSerializer
    return StaffSerializer


resources = {
    "sports": (SportSerializer, "name", {"category": "category"}, {"name": "name", "-name": "-name"}, "name"),
    "facilities": (FacilitySerializer, "name", {"sportId": "sports__id", "kind": "kind"},
                   {"name": "name", "-name": "-name", "capacity": "capacity"}, "name"),
    "coaches": (CoachSerializer, "display_name", {"sportId": "sports__id"}, {"name": "display_name", "-name": "-display_name"}, "name"),
    "programs": (ProgramSerializer, "title", {"sportId": "sport_id"}, {"title": "title", "-title": "-title"}, "title"),
    "plan-versions": (PlanSerializer, "", {}, {"tier": "plan_code"}, "tier"),
    "events": (EventSerializer, "title", {"sportId": "sport_id", "kind": "kind"},
               {"startsAt": "starts_at", "-startsAt": "-starts_at", "title": "title"}, "startsAt"),
}
