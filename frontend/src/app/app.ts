import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthSession } from './core/auth/auth-session';
import { Theme } from './core/theme/theme';
import { ToastRegion } from './shared/ui/toast';

@Component({
  selector: 'scx-root',
  imports: [RouterOutlet, ToastRegion],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private lastPath = '';

  constructor() {
    inject(Theme);
    inject(AuthSession).restore().pipe(takeUntilDestroyed()).subscribe();
    const router = inject(Router);
    const doc = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);

    router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(event => {
        const path = event.urlAfterRedirects.split('#')[0];
        const hasFragment = event.urlAfterRedirects.includes('#');
        const changedRoute = this.lastPath !== '' && this.lastPath !== path;
        this.lastPath = path;

        if (changedRoute && !hasFragment) {
          queueMicrotask(() => {
            doc.getElementById('main-content')?.focus({ preventScroll: true });
          });
        }
      });
  }
}
