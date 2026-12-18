from contextlib import closing

from django.conf import settings
from django.db import DatabaseError, InterfaceError, connection
from django.http import Http404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.club.api_common import ClubAdmin


class HealthView(APIView):
    """Report API process liveness."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {"application": "SportClubX", "status": "ok", "check": "liveness"},
            headers={"Cache-Control": "no-store"},
        )


class DatabaseHealthView(APIView):
    """Temporary production database probe for Club Admins."""

    permission_classes = [ClubAdmin]

    def initial(self, request, *args, **kwargs):
        if settings.SETTINGS_MODULE != "config.settings.production":
            raise Http404
        super().initial(request, *args, **kwargs)

    def get(self, request):
        # Keep the short socket timeouts scoped to this connection to the same database.
        with closing(connection.copy()) as probe:
            probe.settings_dict["OPTIONS"].update(connect_timeout=3, read_timeout=3, write_timeout=3)
            with probe.cursor() as cursor:
                cursor.execute("SELECT 1")
                ok = cursor.fetchone() == (1,)
        return self.result(ok)

    def handle_exception(self, exc):
        if isinstance(exc, (DatabaseError, InterfaceError, TimeoutError)):
            return self.result(False)
        return super().handle_exception(exc)

    @staticmethod
    def result(ok):
        return Response(
            {"ok": ok},
            status=status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE,
            headers={"Cache-Control": "no-store"},
        )
