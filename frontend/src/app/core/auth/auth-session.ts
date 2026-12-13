import { Injectable, Injector, inject, signal } from '@angular/core';
import { Observable, catchError, defer, finalize, of, shareReplay, tap, throwError } from 'rxjs';
import { AccountsApi, type LoginRequest, type RegistrationRequest } from '../../data-access/api/accounts-api';
import { ApiError } from '../../data-access/api/api-error';
import type { AccountSession } from '../../data-access/models/identity';
import { DemoSession } from './demo-session';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly injector = inject(Injector);
  private readonly demo = inject(DemoSession);
  private readonly identity = signal<AccountSession | null>(null);
  private readonly lookupFailed = signal(false);
  private checked = false;
  private revision = 0;
  private pending?: Observable<AccountSession | null>;
  readonly user = this.identity.asReadonly();
  readonly unavailable = this.lookupFailed.asReadonly();

  restore(): Observable<AccountSession | null> {
    if (this.demo.active()) return of(null);
    const current = this.user();
    if (this.checked && (!current || Date.parse(current.expiresAt) > Date.now())) return of(current);
    if (this.pending) return this.pending;

    const revision = this.revision;
    this.pending = defer(() => this.injector.get(AccountsApi).getSession()).pipe(
      catchError((error: unknown) => {
        if (revision === this.revision) {
          this.identity.set(null);
          this.checked = error instanceof ApiError && error.kind === 'unauthorized';
          this.lookupFailed.set(!this.checked);
        }
        return of(null);
      }),
      tap(user => {
        if (user && revision === this.revision) this.setUser(user);
      }),
      finalize(() => this.pending = undefined),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.pending;
  }

  signIn(request: LoginRequest) {
    return this.injector.get(AccountsApi).login(request).pipe(tap(user => {
      this.demo.exitAll();
      this.setUser(user);
    }));
  }

  register(request: RegistrationRequest) {
    return this.injector.get(AccountsApi).register(request);
  }

  signOut() {
    return this.injector.get(AccountsApi).logout().pipe(
      catchError((error: unknown) => error instanceof ApiError && error.kind === 'unauthorized'
        ? of(undefined) : throwError(() => error)),
      tap(() => this.setUser(null)),
    );
  }

  expire(user: AccountSession): boolean {
    if (this.user() !== user) return false;
    this.setUser(null);
    return true;
  }

  private setUser(user: AccountSession | null): void {
    this.revision++;
    this.identity.set(user);
    this.checked = true;
    this.lookupFailed.set(false);
  }
}
