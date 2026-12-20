from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from hashlib import sha256
from io import StringIO
from unittest.mock import patch

from django.contrib.admin.models import LogEntry
from django.contrib.auth.models import Group, Permission
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.db import IntegrityError, close_old_connections
from django.db.models.deletion import ProtectedError
from django.test import Client, TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.urls import reverse
from django.utils import timezone

from .api_common import ADMIN_GROUP
from .google_auth import exchange_identity
from .models import AdminAuthority, ExternalIdentity, Member, User


PASSWORD = "Fixture-only-password-42!"
ACCESS_URL = "/api/v1/admin/access/"


class AccessRequests:
    def browser(self, user):
        client = Client(enforce_csrf_checks=True)
        client.force_login(user)
        client.get("/api/v1/auth/csrf/")
        return client

    def write(self, client, method, path, payload):
        return getattr(client, method)(path, payload, content_type="application/json",
                                       HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)

    def challenge(self, client, target, level):
        return self.write(client, "post", f"{ACCESS_URL}{target.pk}/challenge/", {"level": level})

    def apply(self, client, target, level, challenge, **proof):
        return self.write(client, "put", f"{ACCESS_URL}{target.pk}/", {
            "level": level, "challengeId": challenge, **proof,
        })

    def change(self, client, target, level):
        challenge = self.challenge(client, target, level)
        self.assertEqual(challenge.status_code, 200, challenge.content)
        return self.apply(client, target, level, challenge.json()["challengeId"], password=PASSWORD)

    def account(self, label, *, admin=False, verified=False, password=PASSWORD):
        user = User.objects.create_user(email=f"{label}@example.invalid", password=password)
        if admin:
            user.groups.add(self.group)
        if verified:
            Member.objects.create(user=user, display_name=label)
            ExternalIdentity.objects.create(user=user, provider="google", subject_digest=sha256(label.encode()).hexdigest())
        return user

    def initialize_access(self):
        cache.clear()
        self.group = Group.objects.create(name=ADMIN_GROUP)
        self.owner = self.account("owner", admin=True)
        self.authority = AdminAuthority.objects.create(primary=self.owner)
        self.manager = self.account("manager", admin=True, verified=True)
        self.authority.managers.add(self.manager)
        self.target = self.account("target", verified=True)


class AdminAccessTests(AccessRequests, TestCase):
    def setUp(self):
        self.initialize_access()

    def test_member_and_ordinary_admin_cannot_manage_roles(self):
        for user in (self.target, self.account("ordinary", admin=True)):
            client = self.browser(user)
            self.assertEqual(client.get(ACCESS_URL).status_code, 403)
            self.assertEqual(self.challenge(client, self.target, "admin").status_code, 403)
            self.assertEqual(self.apply(client, self.target, "admin", "x" * 32, password=PASSWORD).status_code, 403)
            capabilities = client.get("/api/v1/auth/session/").json()["capabilities"]
            self.assertNotIn("admin.manage_access", capabilities)

    def test_manager_can_grant_revoke_and_repeat_ordinary_access(self):
        client = self.browser(self.manager)
        self.assertEqual({row["level"] for row in client.get(ACCESS_URL).json()}, {"primary", "manager"})
        self.assertEqual(self.change(client, self.target, "admin").status_code, 200)
        self.assertEqual(self.change(client, self.target, "admin").status_code, 200)
        self.assertEqual(self.target.groups.filter(pk=self.group.pk).count(), 1)
        target_browser = self.browser(self.target)
        self.assertEqual(target_browser.get("/api/v1/admin/dashboard/").status_code, 200)
        self.assertEqual(self.change(client, self.target, "none").status_code, 200)
        self.assertEqual(target_browser.get("/api/v1/admin/dashboard/").status_code, 403)
        self.assertTrue(Member.objects.filter(user=self.target).exists())
        entries = LogEntry.objects.filter(object_id=str(self.target.pk), user=self.manager).order_by("pk")
        self.assertEqual(entries.count(), 3)
        self.assertIn("unchanged", entries[1].change_message)

    def test_owners_alone_delegate_and_remove_manager_authority(self):
        manager = self.browser(self.manager)
        owner = self.browser(self.owner)
        self.assertEqual(self.challenge(manager, self.target, "manager").status_code, 403)
        self.assertEqual(self.change(owner, self.target, "manager").status_code, 200)
        self.assertEqual(self.challenge(manager, self.target, "none").status_code, 403)
        self.assertEqual(self.change(owner, self.target, "admin").status_code, 200)
        self.assertFalse(self.authority.managers.filter(pk=self.target.pk).exists())
        self.assertTrue(self.target.groups.filter(pk=self.group.pk).exists())

    def test_primary_can_promote_an_ordinary_admin_and_revoke_all_manager_access(self):
        owner = self.browser(self.owner)
        manager = self.browser(self.manager)
        self.assertEqual(self.change(owner, self.target, "admin").status_code, 200)
        row = next(row for row in owner.get(ACCESS_URL).json() if row["id"] == str(self.target.pk))
        self.assertTrue(row["isActive"] and row["canChange"] and row["canPromote"])
        self.assertEqual(self.change(owner, self.target, "manager").status_code, 200)
        self.assertTrue(self.authority.managers.filter(pk=self.target.pk).exists())
        self.assertEqual(self.change(owner, self.manager, "none").status_code, 200)
        self.assertFalse(self.authority.managers.filter(pk=self.manager.pk).exists())
        self.assertFalse(self.manager.groups.filter(pk=self.group.pk).exists())
        self.assertEqual(manager.get(ACCESS_URL).status_code, 403)
        self.assertEqual(manager.get("/api/v1/admin/dashboard/").status_code, 403)
        self.assertTrue(Member.objects.filter(user=self.manager).exists())
        self.assertIn("manager to none", LogEntry.objects.get(object_id=str(self.manager.pk), user=self.owner).change_message)

    def test_manager_cannot_change_another_manager_or_the_primary(self):
        manager = self.browser(self.manager)
        other = self.account("other-manager", admin=True, verified=True)
        self.authority.managers.add(other)
        for target in (self.owner, other):
            for level in ("admin", "manager", "none"):
                self.assertEqual(self.challenge(manager, target, level).status_code, 403)
        self.assertEqual(self.challenge(manager, self.manager, "none").status_code, 403)
        self.assertEqual(self.challenge(self.browser(self.owner), self.owner, "admin").status_code, 403)

    def test_eligible_member_search_matches_grant_rules_and_requires_authority(self):
        path = "/api/v1/admin/members/?adminAccessEligible=true"
        pending = self.account("target-pending", verified=True)
        Member.objects.filter(user=pending).update(status=Member.Status.PENDING)
        self.account("target-unverified")
        technical = self.account("target-staff", verified=True)
        User.objects.filter(pk=technical.pk).update(is_staff=True)
        ordinary = self.account("target-admin", admin=True, verified=True)
        self.assertEqual(self.browser(ordinary).get(path).status_code, 403)
        self.assertEqual(self.browser(ordinary).get("/api/v1/admin/members/").status_code, 200)
        owner = self.browser(self.owner)
        results = owner.get(path + "&q=target")
        self.assertEqual(results.status_code, 200)
        self.assertEqual([item["userId"] for item in results.json()["items"]], [str(self.target.pk)])
        self.assertEqual(self.challenge(owner, pending, "admin").status_code, 409)

    def test_protected_primary_self_and_unverified_targets(self):
        owner = self.browser(self.owner)
        manager = self.browser(self.manager)
        self.assertEqual(self.challenge(manager, self.owner, "none").status_code, 403)
        self.assertEqual(self.challenge(owner, self.owner, "none").status_code, 403)
        self.assertEqual(self.challenge(manager, self.manager, "admin").status_code, 403)
        unverified = self.account("unverified")
        Member.objects.create(user=unverified, display_name="Unverified")
        self.assertEqual(self.challenge(owner, unverified, "admin").status_code, 409)
        with self.assertRaises(ProtectedError):
            self.owner.delete()
        with self.assertRaisesMessage(CommandError, "already established"):
            call_command("create_club_admin", primary=True)

    def test_bootstrap_creates_first_owner_without_superuser_or_member(self):
        self.authority.delete()
        with patch("builtins.input", return_value="bootstrap@example.invalid"), patch(
            "apps.club.management.commands.create_club_admin.getpass", side_effect=[PASSWORD, PASSWORD],
        ):
            call_command("create_club_admin", primary=True, stdout=StringIO())
        owner = AdminAuthority.objects.get(pk=1).primary
        self.assertTrue(owner.check_password(PASSWORD))
        self.assertFalse(owner.is_superuser or owner.is_staff or hasattr(owner, "member"))
        self.assertTrue(owner.groups.filter(pk=self.group.pk).exists())

    def test_challenge_is_csrf_protected_session_bound_expiring_and_single_use(self):
        client = self.browser(self.owner)
        self.assertEqual(client.post(f"{ACCESS_URL}{self.target.pk}/challenge/", {"level": "admin"}).status_code, 403)
        self.assertEqual(self.apply(client, self.target, "admin", "x" * 32, password=PASSWORD).status_code, 403)
        challenge = self.challenge(client, self.target, "admin").json()["challengeId"]
        self.assertEqual(client.put(f"{ACCESS_URL}{self.target.pk}/", {}, content_type="application/json").status_code, 403)
        self.assertEqual(self.apply(self.browser(self.owner), self.target, "admin", challenge, password=PASSWORD).status_code, 403)
        self.assertEqual(self.apply(self.browser(self.manager), self.target, "admin", challenge, password=PASSWORD).status_code, 403)
        with self.assertLogs("apps.club.admin_access_api", level="WARNING") as log:
            self.assertEqual(self.apply(client, self.target, "admin", challenge, password="wrong-secret").status_code, 403)
        self.assertNotIn("wrong-secret", " ".join(log.output))
        self.assertEqual(self.apply(client, self.target, "admin", challenge, password=PASSWORD).status_code, 403)
        expired = self.challenge(client, self.target, "admin").json()["challengeId"]
        Session.objects.filter(session_key=expired).update(expire_date=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.apply(client, self.target, "admin", expired, password=PASSWORD).status_code, 403)
        self.assertFalse(self.target.groups.exists())

    def test_correct_password_applies_a_challenge_only_once(self):
        client = self.browser(self.owner)
        challenge = self.challenge(client, self.target, "admin").json()
        self.assertEqual(set(challenge), {"challengeId"})
        self.assertEqual(self.apply(client, self.target, "admin", challenge["challengeId"], password=PASSWORD).status_code, 200)
        self.assertEqual(self.apply(client, self.target, "admin", challenge["challengeId"], password=PASSWORD).status_code, 403)
        self.assertEqual(LogEntry.objects.filter(object_id=str(self.target.pk), user=self.owner).count(), 1)

    def test_permission_change_rolls_back_if_audit_record_fails(self):
        client = self.browser(self.owner)
        challenge = self.challenge(client, self.target, "manager").json()["challengeId"]
        with patch("apps.club.admin_access_api.LogEntry.objects.create", side_effect=IntegrityError("Fixture failure")):
            with self.assertRaises(IntegrityError):
                self.apply(client, self.target, "manager", challenge, password=PASSWORD)
        self.assertFalse(self.target.groups.filter(pk=self.group.pk).exists())
        self.assertFalse(self.authority.managers.filter(pk=self.target.pk).exists())
        self.assertEqual(self.apply(client, self.target, "manager", challenge, password=PASSWORD).status_code, 403)

    def test_proof_must_still_be_recent_when_the_role_write_executes(self):
        client = self.browser(self.owner)
        challenge = self.challenge(client, self.target, "admin").json()["challengeId"]
        now = timezone.now()

        with patch("apps.club.admin_access_api.timezone.now", return_value=now) as clock:
            def verify_and_advance(*args):
                clock.return_value = now + timedelta(minutes=3)
                return True

            with patch("apps.club.admin_access_api.check_password", side_effect=verify_and_advance):
                result = self.apply(client, self.target, "admin", challenge, password=PASSWORD)
        self.assertEqual(result.status_code, 403)
        self.assertFalse(self.target.groups.exists())

    @override_settings(GOOGLE_AUTH_ENABLED=True, GOOGLE_CLIENT_ID="fixture.apps.googleusercontent.com")
    def test_google_credentials_never_authorize_a_role_change(self):
        self.assertTrue(self.manager.external_identities.filter(provider="google").exists())
        browser = self.browser(self.manager)
        challenge = self.challenge(browser, self.target, "admin").json()["challengeId"]
        credential = "fixture-credential"
        with patch("apps.club.google_auth.id_token.verify_oauth2_token") as verify:
            for fields in ({"credential": credential}, {"credential": credential, "password": PASSWORD}):
                with self.assertLogs("apps.club.admin_access_api", level="WARNING") as logs:
                    response = self.apply(browser, self.target, "admin", challenge, **fields)
                self.assertEqual(response.status_code, 422)
                self.assertNotContains(response, credential, status_code=422)
                self.assertNotIn(credential, " ".join(logs.output))
            verify.assert_not_called()
        self.assertFalse(self.target.groups.exists())

    @override_settings(GOOGLE_AUTH_ENABLED=True, GOOGLE_CLIENT_ID="fixture.apps.googleusercontent.com")
    def test_passwordless_manager_cannot_start_or_complete_a_challenge(self):
        challenge = self.challenge(self.browser(self.manager), self.target, "admin").json()["challengeId"]
        self.manager.set_unusable_password()
        self.manager.save(update_fields=["password"])
        browser = self.browser(self.manager)
        for response in (
            self.challenge(browser, self.target, "admin"),
            self.apply(browser, self.target, "admin", challenge, credential="fixture-credential"),
            self.apply(browser, self.target, "admin", challenge, password=PASSWORD),
        ):
            self.assertContains(response, "This account has no usable password.", status_code=403)
        self.assertFalse(self.target.groups.exists())

    def test_google_created_passwordless_account_can_become_club_admin_only(self):
        target = exchange_identity(
            {"provider": "google", "subject_digest": sha256(b"google-only-fixture").hexdigest()},
            "google-only@example.invalid", "Google Member",
        )
        self.assertFalse(target.has_usable_password())
        owner = self.browser(self.owner)
        direct = self.challenge(owner, target, "manager")
        self.assertEqual(direct.status_code, 409)
        self.assertEqual(direct.json()["code"], "manager_password_required")
        self.assertEqual(self.change(owner, target, "admin").status_code, 200)
        row = next(row for row in owner.get(ACCESS_URL).json() if row["id"] == str(target.pk))
        self.assertTrue(row["canChange"])
        self.assertFalse(row["canPromote"])
        promotion = self.challenge(owner, target, "manager")
        self.assertEqual(promotion.status_code, 409)
        self.assertEqual(promotion.json()["code"], "manager_password_required")
        self.assertFalse(self.authority.managers.filter(pk=target.pk).exists())

    def test_manager_grant_rechecks_target_password_after_challenge_creation(self):
        owner = self.browser(self.owner)
        challenge = self.challenge(owner, self.target, "manager").json()["challengeId"]
        self.target.set_unusable_password()
        self.target.save(update_fields=["password"])
        result = self.apply(owner, self.target, "manager", challenge, password=PASSWORD)
        self.assertEqual(result.status_code, 409)
        self.assertEqual(result.json()["code"], "manager_password_required")
        self.assertFalse(self.target.groups.exists())
        self.assertFalse(self.authority.managers.filter(pk=self.target.pk).exists())

    def test_revoked_manager_and_stale_challenge_are_rechecked_at_execution(self):
        manager = self.browser(self.manager)
        owner = self.browser(self.owner)
        challenge = self.challenge(manager, self.target, "admin").json()["challengeId"]
        self.assertEqual(self.change(owner, self.manager, "admin").status_code, 200)
        self.assertEqual(self.apply(manager, self.target, "admin", challenge, password=PASSWORD).status_code, 403)
        challenge = self.challenge(owner, self.target, "manager").json()["challengeId"]
        self.assertEqual(self.change(owner, self.target, "admin").status_code, 200)
        self.assertEqual(self.apply(owner, self.target, "manager", challenge, password=PASSWORD).status_code, 409)


class NativeAdminProtectionTests(AccessRequests, TestCase):
    def setUp(self):
        self.initialize_access()
        self.staff = User.objects.create_user(email="staff@example.invalid", password=PASSWORD, is_staff=True)
        self.staff.user_permissions.set(Permission.objects.filter(codename__in=[
            "change_user", "delete_user", "change_group", "delete_group", "add_member", "change_member", "delete_member",
        ]))
        self.client.force_login(self.staff)

    def test_primary_user_cannot_be_edited_reset_or_deleted_by_native_staff(self):
        user_change = reverse("admin:club_user_change", args=[self.owner.pk])
        password_change = reverse("admin:auth_user_password_change", args=[self.owner.pk])
        user_delete = reverse("admin:club_user_delete", args=[self.owner.pk])
        self.assertEqual(self.client.get(user_change).status_code, 200)
        self.assertEqual(self.client.post(user_change, {
            "email": "attempt@example.invalid", "is_superuser": "on", "is_staff": "on",
        }).status_code, 403)
        self.assertEqual(self.client.get(password_change).status_code, 403)
        self.assertEqual(self.client.post(password_change, {
            "password1": "Unused-fixture-password-92!", "password2": "Unused-fixture-password-92!",
            "usable_password": "true",
        }).status_code, 403)
        self.assertEqual(self.client.post(user_delete, {"post": "yes"}).status_code, 403)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.email, "owner@example.invalid")
        self.assertTrue(self.owner.check_password(PASSWORD))
        self.assertTrue(self.owner.is_active and self.owner.groups.filter(pk=self.group.pk).exists())
        self.assertFalse(self.owner.is_staff or self.owner.is_superuser)
        self.assertEqual(AdminAuthority.objects.get(pk=1).primary_id, self.owner.pk)

    def test_native_staff_cannot_modify_the_primary_role_or_link_a_member_record(self):
        group_change = reverse("admin:auth_group_change", args=[self.group.pk])
        group_delete = reverse("admin:auth_group_delete", args=[self.group.pk])
        self.assertEqual(self.client.post(group_change, {"name": "Renamed"}).status_code, 403)
        self.assertEqual(self.client.post(group_delete, {"post": "yes"}).status_code, 403)
        result = self.client.post(reverse("admin:club_member_add"), {
            "user": self.owner.pk, "display_name": "Primary", "status": Member.Status.ACTIVE,
        })
        self.assertIn("user", result.context["adminform"].form.errors)
        self.assertFalse(Member.objects.filter(user=self.owner).exists())

        member = Member.objects.create(user=self.owner, display_name="Primary")
        change = reverse("admin:club_member_change", args=[member.pk])
        delete = reverse("admin:club_member_delete", args=[member.pk])
        self.assertEqual(self.client.post(change, {"status": Member.Status.ARCHIVED}).status_code, 403)
        self.assertEqual(self.client.post(delete, {"post": "yes"}).status_code, 403)
        member.refresh_from_db()
        self.assertEqual(member.status, Member.Status.ACTIVE)

    def test_other_users_can_still_be_edited_and_reset(self):
        user_change = reverse("admin:club_user_change", args=[self.target.pk])
        password_change = reverse("admin:auth_user_password_change", args=[self.target.pk])
        self.assertEqual(self.client.post(user_change, {
            "email": "changed@example.invalid", "is_active": "on",
            "is_staff": "on", "is_superuser": "on", "groups": str(self.group.pk),
            "user_permissions": str(Permission.objects.get(codename="change_user").pk),
        }).status_code, 302)
        new_password = "Different-fixture-password-92!"
        self.assertEqual(self.client.post(password_change, {
            "password1": new_password, "password2": new_password, "usable_password": "true",
        }).status_code, 302)
        self.target.refresh_from_db()
        self.assertEqual(self.target.email, "changed@example.invalid")
        self.assertTrue(self.target.check_password(new_password))
        self.assertFalse(self.target.is_staff or self.target.is_superuser)
        self.assertFalse(self.target.groups.exists())
        self.assertFalse(self.target.user_permissions.exists())

    def test_native_superuser_is_also_blocked_from_resetting_primary_password(self):
        technical_admin = User.objects.create_superuser(email="technical@example.invalid", password=PASSWORD)
        self.client.force_login(technical_admin)
        password_change = reverse("admin:auth_user_password_change", args=[self.owner.pk])
        self.assertEqual(self.client.get(password_change).status_code, 403)

    def test_staff_cannot_reset_or_edit_manager_with_direct_admin_urls(self):
        password_change = reverse("admin:auth_user_password_change", args=[self.manager.pk])
        self.assertEqual(self.client.get(password_change).status_code, 403)
        self.assertEqual(self.client.post(password_change, {
            "password1": "Unused-fixture-password-92!", "password2": "Unused-fixture-password-92!",
            "usable_password": "true",
        }).status_code, 403)
        user_change = reverse("admin:club_user_change", args=[self.manager.pk])
        self.assertEqual(self.client.post(user_change, {"email": "replacement@example.invalid"}).status_code, 403)
        user_delete = reverse("admin:club_user_delete", args=[self.manager.pk])
        self.assertEqual(self.client.post(user_delete, {"post": "yes"}).status_code, 403)
        member_change = reverse("admin:club_member_change", args=[self.manager.member.pk])
        self.assertEqual(self.client.post(member_change, {"user": self.target.pk}).status_code, 403)
        self.manager.refresh_from_db()
        self.assertEqual(self.manager.email, "manager@example.invalid")
        self.assertTrue(self.manager.is_active and self.manager.check_password(PASSWORD))
        self.assertTrue(self.authority.managers.filter(pk=self.manager.pk).exists())

    def test_staff_cannot_delete_manager_in_bulk(self):
        # Exercise the admin permission check without Member's PROTECT constraint.
        self.manager.member.delete()
        result = self.client.post(reverse("admin:club_user_changelist"), {
            "action": "delete_selected", "post": "yes", "_selected_action": [self.manager.pk],
        })
        self.assertEqual(result.status_code, 403)
        self.assertTrue(self.authority.managers.filter(pk=self.manager.pk).exists())


class AdminAccessConcurrencyTests(AccessRequests, TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_parallel_grants_are_serialized_by_the_authority_row(self):
        self.initialize_access()
        owner, manager = self.browser(self.owner), self.browser(self.manager)
        first = self.challenge(owner, self.target, "manager").json()["challengeId"]
        second = self.challenge(manager, self.target, "admin").json()["challengeId"]

        def apply_change(client, level, challenge):
            close_old_connections()
            try:
                return self.apply(client, self.target, level, challenge, password=PASSWORD).status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(apply_change, owner, "manager", first),
                    pool.submit(apply_change, manager, "admin", second)]
            responses = sorted(job.result(timeout=10) for job in jobs)
        self.assertIn(responses, ([200, 403], [200, 409]))
        self.assertEqual(self.target.groups.filter(pk=self.group.pk).count(), 1)
        self.assertEqual(LogEntry.objects.filter(object_id=str(self.target.pk)).count(), 1)
