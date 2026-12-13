import { inject } from '@angular/core';
import { CanActivateFn, PRIMARY_OUTLET, Router, UrlSegmentGroup } from '@angular/router';
import { map } from 'rxjs';
import type { AccountSession } from '../../data-access/models/identity';
import { AuthSession } from './auth-session';
import { DemoSession } from './demo-session';

export type Portal = 'member' | 'admin';

export function portalForUrl(router: Router, url: string | null): Portal | undefined {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return undefined;
  try {
    const root = router.parseUrl(url).root;
    const containsOnlyPrimary = (group: UrlSegmentGroup): boolean =>
      Object.entries(group.children).every(([name, child]) => name === PRIMARY_OUTLET && containsOnlyPrimary(child));
    if (!containsOnlyPrimary(root)) return undefined;
    const path = root.children[PRIMARY_OUTLET]?.segments[0]?.path;
    if (path === 'admin' || path === 'member') return path;
  } catch {
    return undefined;
  }
  return undefined;
}

export function portalDestination(router: Router, user: AccountSession, intended: string | null) {
  const portal = portalForUrl(router, intended);
  if (intended && portal && user.portals.includes(portal)) return router.parseUrl(intended);
  return router.parseUrl(user.portals.includes('admin') ? '/admin' : user.portals.includes('member') ? '/member' : '/');
}

export function requirePortal(portal: Portal): CanActivateFn {
  return (_, state) => {
    const router = inject(Router);
    const demoRole = inject(DemoSession).role();
    if (demoRole) {
      const root = router.parseUrl(state.url).root;
      const primary = root.children[PRIMARY_OUTLET];
      const demoPage = portal === demoRole && Object.keys(root.children).length === 1 &&
        primary?.segments.length === 1 && primary.segments[0].path === demoRole && !primary.hasChildren();
      return demoPage || router.parseUrl('/' + demoRole);
    }
    const session = inject(AuthSession);
    return session.restore().pipe(map(() => {
      const user = session.user();
      if (user) return user.portals.includes(portal) || portalDestination(router, user, null);
      return router.createUrlTree(['/auth/sign-in'], {
        queryParams: { returnTo: state.url, session: session.unavailable() ? 'unavailable' : undefined },
      });
    }));
  };
}
