from django.contrib import admin
from django.urls import include, path

from apps.club import auth_api, google_auth, password_setup


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include("common.urls")),
    path("api/v1/", include("apps.club.urls")),
    path("api/v1/auth/csrf/", auth_api.CsrfView.as_view()),
    path("api/v1/auth/register/", auth_api.RegisterView.as_view()),
    path("api/v1/auth/login/", auth_api.LoginView.as_view()),
    path("api/v1/auth/google/", google_auth.GoogleLoginView.as_view()),
    path("api/v1/auth/refresh/", auth_api.RefreshView.as_view()),
    path("api/v1/account/google/link/", google_auth.GoogleLinkView.as_view()),
    path("api/v1/account/password/setup/", password_setup.PasswordSetupView.as_view()),
    path("api/v1/auth/logout/", auth_api.LogoutView.as_view()),
    path("api/v1/auth/session/", auth_api.SessionView.as_view()),
    path("api/v1/member/profile/", auth_api.ProfileView.as_view()),
    path("api/v1/admin/profile/", auth_api.AdminSelfProfileView.as_view()),
]
