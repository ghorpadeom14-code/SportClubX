import warnings
from getpass import GetPassWarning, getpass

from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.views.decorators.debug import sensitive_variables

from ...api_common import ADMIN_GROUP
from ...models import AdminAuthority, User


class Command(BaseCommand):
    help = "Interactively create a new SportClubX Club Admin account."

    def add_arguments(self, parser):
        parser.add_argument("--primary", action="store_true", help="Establish the first protected Primary Admin.")

    @sensitive_variables("password", "confirmation")
    def handle(self, *args, **options):
        primary = options["primary"]
        if primary and AdminAuthority.objects.filter(pk=1).exists():
            raise CommandError("A Primary Admin is already established.")
        try:
            email = input("Admin email: ").strip().lower()
            validate_email(email)
            if len(email) > User._meta.get_field("email").max_length:
                raise CommandError("Email address is too long.")
            if User.objects.filter(email=email).exists():
                raise CommandError("An account already exists for that email.")

            with warnings.catch_warnings():
                warnings.simplefilter("error", GetPassWarning)
                password = getpass("Password: ")
                confirmation = getpass("Confirm password: ")
        except ValidationError as exc:
            raise CommandError("Enter a valid email address.") from exc
        except (EOFError, KeyboardInterrupt, GetPassWarning):
            raise CommandError("An interactive terminal with hidden password input is required.") from None

        if not password or password != confirmation:
            raise CommandError("Enter matching, non-empty passwords.")
        if len(password) > 256:
            raise CommandError("Password must be at most 256 characters.")
        try:
            validate_password(password, User(email=email, username=email))
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc

        try:
            with transaction.atomic():
                user = User.objects.create_user(email=email, password=password)
                user.groups.add(Group.objects.get_or_create(name=ADMIN_GROUP)[0])
                if primary:
                    AdminAuthority.objects.create(primary=user)
        except IntegrityError:
            raise CommandError("The account could not be created. No existing account was changed.") from None

        message = "Primary Admin account created." if primary else "Club Admin account created."
        self.stdout.write(self.style.SUCCESS(message))
