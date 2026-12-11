# 0001 Local runtime and API

**Status** Accepted for Phase 01.

The project uses independent Angular and Django applications. The machine’s Node.js 25 line is outside Angular’s supported ranges. Use Node.js 24 LTS locally and lock frontend dependencies with npm. Use the existing Python environment and pin Django 5.2 LTS and DRF. The dev server proxies the liveness endpoint over loopback. Use environment-specific Django settings and keep application data out of the API liveness check.

[Angular version compatibility](https://angular.dev/reference/versions) · [Django 5.2 release notes](https://docs.djangoproject.com/en/5.2/releases/5.2/) · [DRF requirements](https://www.django-rest-framework.org/#requirements)
