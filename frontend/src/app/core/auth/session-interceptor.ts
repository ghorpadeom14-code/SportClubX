import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { API_CONFIG, FRONTEND_ONLY } from '../../data-access/api/api-config';
import { ApiError } from '../../data-access/api/api-error';
import { AuthSession } from './auth-session';
import { DemoSession } from './demo-session';
import { portalForUrl } from './portal-access';

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  const base = inject(API_CONFIG).baseUrl.replace(/\/$/, '') + '/';
  const origin = inject(DOCUMENT).location?.origin;
  // Credentials are only for the application's relative API routes.
  if (!origin || !base.startsWith('/') || base.startsWith('//') || !request.url.startsWith(base)) return next(request);
  const target = new URL(request.url, origin);
  if (target.origin !== origin || !target.pathname.startsWith(base)) return next(request);
  if (inject(FRONTEND_ONLY)) {
    return throwError(() => new ApiError('forbidden', {}, 'The club API is unavailable in this preview.'));
  }
  const path = target.pathname.slice(base.length);
  if (inject(DemoSession).active()) {
    const realAccountAction = (request.method === 'GET' && path === 'auth/csrf/') ||
      (request.method === 'POST' && ['auth/login/', 'auth/google/', 'auth/register/'].includes(path));
    if (!realAccountAction) {
      return throwError(() => new ApiError('forbidden', {}, 'This action requires a real club account.'));
    }
  }
  // Admin Access uses the Django session cookie. Rotating a JWT cannot restore it.
  if (path === 'admin/access' || path.startsWith('admin/access/') || path === 'account/password/setup/') {
    return next(request.clone({ redirect: 'error' }));
  }
  if (!['member/', 'admin/', 'account/'].some(prefix => path.startsWith(prefix))) return next(request);

  const session = inject(AuthSession);
  const router = inject(Router);
  const { access, revision } = session.credentials();
  const withAccess = (token: string) => request.clone({
    setHeaders: { Authorization: 'Bearer ' + token }, redirect: 'error',
  });
  const unauthorized = (error: unknown) => error instanceof HttpErrorResponse && error.status === 401;
  const expire = (error: unknown) => {
    const url = router.url;
    if (session.expire(revision) && portalForUrl(router, url)) {
      void router.navigate(['/auth/sign-in'], { queryParams: { returnTo: url, session: 'expired' } });
    }
    return throwError(() => error);
  };

  return next(access ? withAccess(access) : request).pipe(catchError(error => {
    if (!unauthorized(error)) return throwError(() => error);
    if (!access) return expire(error);
    return session.renew(access, revision).pipe(
      catchError(failure => failure instanceof ApiError && failure.kind === 'unauthorized' ? of(null) : throwError(() => failure)),
      switchMap(token => {
        if (!token) return expire(error);
        if (request.method !== 'GET' && request.method !== 'HEAD') return throwError(() => error);
        return next(withAccess(token)).pipe(catchError(failure => unauthorized(failure) ? expire(failure) : throwError(() => failure)));
      }),
    );
  }));
};
