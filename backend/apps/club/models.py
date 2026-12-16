from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.db.models import F, Q


class EmailUserManager(UserManager):
    def _create_user_object(self, username=None, email=None, password=None, **extra_fields):
        login = (email or username or "").strip().lower()
        if not login:
            raise ValueError("An email address is required.")
        return super()._create_user_object(login, login, password, **extra_fields)

    def create_user(self, username=None, email=None, password=None, **extra_fields):
        return super().create_user(username, email, password, **extra_fields)

    def create_superuser(self, username=None, email=None, password=None, **extra_fields):
        return super().create_superuser(username, email, password, **extra_fields)


class User(AbstractUser):
    email = models.EmailField(unique=True)
    username = models.CharField(max_length=254, unique=True, editable=False)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = EmailUserManager()

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        self.username = self.email
        if kwargs.get("update_fields") and "email" in kwargs["update_fields"]:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | {"username"}
        super().save(*args, **kwargs)


class ExternalIdentity(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="external_identities")
    provider = models.CharField(max_length=16)
    # Hash the case-sensitive provider subject so MySQL collation cannot fold distinct subjects.
    subject_digest = models.CharField(max_length=64)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "subject_digest"], name="club_external_provider_subject"),
            models.UniqueConstraint(fields=["provider", "user"], name="club_external_provider_user"),
        ]


class Stamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class AdminProfile(Stamped):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="admin_profile")
    display_name = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=32, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=40, blank=True)
    address = models.CharField(max_length=300, blank=True)


class Member(Stamped):
    class Status(models.TextChoices):
        PENDING = "PENDING"
        ACTIVE = "ACTIVE"
        SUSPENDED = "SUSPENDED"
        ARCHIVED = "ARCHIVED"

    user = models.OneToOneField(User, on_delete=models.PROTECT, related_name="member")
    display_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=32, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=40, blank=True)
    address = models.CharField(max_length=300, blank=True)
    google_picture_url = models.URLField(max_length=500, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)

    @property
    def member_no(self):
        return f"M{self.pk:06d}"


class Published(Stamped):
    slug = models.SlugField(max_length=80, unique=True)
    published = models.BooleanField(default=False, db_index=True)

    class Meta:
        abstract = True


class Sport(Published):
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=40)
    description = models.TextField(blank=True)
    enrollment_required = models.BooleanField(default=False)

    def __str__(self):
        return self.name


class Program(Published):
    sport = models.ForeignKey(Sport, on_delete=models.PROTECT)
    title = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    enrollment_limit = models.PositiveIntegerField(null=True, blank=True)
    requires_membership = models.BooleanField(default=False)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(enrollment_limit__isnull=True) | Q(enrollment_limit__gt=0), name="club_program_positive_limit")]


class Enrollment(Stamped):
    member = models.ForeignKey(Member, on_delete=models.PROTECT)
    program = models.ForeignKey(Program, on_delete=models.PROTECT)
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "program"], name="club_member_program_unique")]


class Facility(Published):
    class Status(models.TextChoices):
        OPEN = "OPEN"
        OUT_OF_SERVICE = "OUT_OF_SERVICE"
        ARCHIVED = "ARCHIVED"

    class Kind(models.TextChoices):
        COURT = "COURT"
        GROUND = "GROUND"
        ROOM = "ROOM"
        OTHER = "OTHER"

    name = models.CharField(max_length=120)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    capacity = models.PositiveIntegerField()
    member_bookable = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    sports = models.ManyToManyField(Sport, blank=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(capacity__gt=0), name="club_facility_positive_capacity")]

    def __str__(self):
        return self.name


class Coach(Published):
    display_name = models.CharField(max_length=120)
    biography = models.TextField(blank=True)
    sports = models.ManyToManyField(Sport, blank=True)
    qualification_labels = models.JSONField(default=list, blank=True)


class Plan(Stamped):
    class Code(models.TextChoices):
        SILVER = "SILVER"
        GOLD = "GOLD"
        PLATINUM = "PLATINUM"

    plan_code = models.CharField(max_length=10, choices=Code.choices, unique=True)
    plan_name = models.CharField(max_length=80)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)
    term_months = models.PositiveSmallIntegerField()
    active_booking_limit = models.PositiveIntegerField()
    weekly_booking_limit = models.PositiveIntegerField()
    advance_booking_days = models.PositiveIntegerField()
    benefits = models.JSONField(default=dict, blank=True)
    published = models.BooleanField(default=False, db_index=True)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=Q(price__gte=0, term_months__gt=0, active_booking_limit__gt=0, weekly_booking_limit__gt=0, advance_booking_days__gt=0),
            name="club_plan_valid_terms",
        )]


class Membership(Stamped):
    class Status(models.TextChoices):
        PENDING = "PENDING"
        SCHEDULED = "SCHEDULED"
        ACTIVE = "ACTIVE"
        EXPIRED = "EXPIRED"
        CANCELED = "CANCELED"

    member = models.ForeignKey(Member, on_delete=models.PROTECT)
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    # Booking limits are terms of this subscription, even after staff edit the plan.
    active_booking_limit = models.PositiveIntegerField()
    weekly_booking_limit = models.PositiveIntegerField()
    advance_booking_days = models.PositiveIntegerField()

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(ends_at__gt=F("starts_at")), name="club_membership_valid_dates")]
        indexes = [models.Index(fields=["member", "status", "starts_at"])]


class Invoice(Stamped):
    membership = models.OneToOneField(Membership, on_delete=models.PROTECT)
    total = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(total__gte=0), name="club_invoice_nonnegative")]


class Payment(Stamped):
    class Method(models.TextChoices):
        CASH = "CASH"
        TRANSFER = "TRANSFER"
        TERMINAL = "TERMINAL"

    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="receipts")
    recorded_by = models.ForeignKey(User, on_delete=models.PROTECT)
    reference = models.CharField(max_length=64, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    method = models.CharField(max_length=10, choices=Method.choices)
    received_at = models.DateTimeField()

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="club_payment_positive")]
        indexes = [models.Index(fields=["invoice", "received_at"])]


class Slot(Stamped):
    facility = models.ForeignKey(Facility, on_delete=models.PROTECT)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_open = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(ends_at__gt=F("starts_at")), name="club_slot_valid_dates"),
            models.UniqueConstraint(fields=["facility", "starts_at", "ends_at"], name="club_slot_unique_interval"),
        ]
        indexes = [models.Index(fields=["facility", "is_open", "starts_at"])]


class Booking(Stamped):
    class Status(models.TextChoices):
        CONFIRMED = "CONFIRMED"
        CANCELED = "CANCELED"
        COMPLETED = "COMPLETED"
        NO_SHOW = "NO_SHOW"

    slot = models.ForeignKey(Slot, on_delete=models.PROTECT, related_name="bookings")
    held_slot = models.OneToOneField(Slot, null=True, blank=True, on_delete=models.PROTECT, related_name="active_booking")
    member = models.ForeignKey(Member, on_delete=models.PROTECT)
    sport = models.ForeignKey(Sport, on_delete=models.PROTECT)
    party_size = models.PositiveIntegerField()
    request_key = models.CharField(max_length=80, null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED)
    canceled_at = models.DateTimeField(null=True, blank=True)
    outcome_at = models.DateTimeField(null=True, blank=True)
    outcome_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.PROTECT)
    outcome_reason = models.CharField(max_length=240, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["member", "request_key"], name="club_booking_request_unique"),
            models.CheckConstraint(condition=Q(party_size__gt=0), name="club_booking_positive_party"),
            models.CheckConstraint(
                condition=(Q(status="CONFIRMED", held_slot__isnull=False, held_slot=F("slot")) |
                           (~Q(status="CONFIRMED") & Q(held_slot__isnull=True))),
                name="club_booking_hold_matches_state",
            ),
        ]
        indexes = [models.Index(fields=["member", "status"])]


class Event(Published):
    class Kind(models.TextChoices):
        EVENT = "EVENT"
        TOURNAMENT = "TOURNAMENT"

    class Status(models.TextChoices):
        DRAFT = "DRAFT"
        OPEN = "OPEN"
        CLOSED = "CLOSED"
        COMPLETED = "COMPLETED"
        CANCELED = "CANCELED"

    sport = models.ForeignKey(Sport, null=True, blank=True, on_delete=models.PROTECT)
    title = models.CharField(max_length=120)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    registration_closes_at = models.DateTimeField()
    capacity = models.PositiveIntegerField()
    requires_membership = models.BooleanField(default=False)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=Q(ends_at__gt=F("starts_at"), registration_closes_at__lte=F("starts_at"), capacity__gt=0),
            name="club_event_valid_schedule",
        )]
        indexes = [models.Index(fields=["published", "starts_at"])]
