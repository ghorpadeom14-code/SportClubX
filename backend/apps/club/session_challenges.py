from django.contrib.sessions.models import Session
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import PermissionDenied


def session_binding(request):
    return salted_hmac("sportclubx.admin-access.session", request.session.session_key).hexdigest()


@transaction.atomic
def consume_session_challenge(request, challenge_id, **bound_fields):
    row = Session.objects.select_for_update().filter(
        session_key=challenge_id, expire_date__gt=timezone.now(),
    ).first()
    data = row.get_decoded() if row else {}
    expected = {"actor": request.user.pk, "session": session_binding(request), **bound_fields}
    if not row or any(data.get(key) != value for key, value in expected.items()):
        raise PermissionDenied("Verification expired or is invalid. Start again.")
    row.delete()
    return data | {"expires_at": row.expire_date}
