import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_CONFIG } from '../../data-access/api/api-config';
import { AuthSession } from './auth-session';
import { portalForUrl } from './portal-access';

export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  const base = inject(API_CONFIG).baseUrl.replace(/\/$/, '') + '/';
  if (!['member/', 'admin/', 'account/'].some(path => request.url.startsWith(base + path))) return next(request);
  const session = inject(AuthSession);
  const router = inject(Router);
  const user = session.user();

  return next(request).pipe(catchError((error: unknown) => {
    if (error instanceof HttpErrorResponse && error.status === 401 && user && session.expire(user)) {
      const url = router.url;
      if (portalForUrl(router, url)) {
        void router.navigate(['/auth/sign-in'], { queryParams: { returnTo: url, session: 'expired' } });
      }
    }
    return throwError(() => error);
  }));
};
