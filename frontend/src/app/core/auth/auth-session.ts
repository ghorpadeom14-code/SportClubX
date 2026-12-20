import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, inject, signal } from '@angular/core';
import { Observable, catchError, defer, finalize, firstValueFrom, from, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { AccountsApi, type LoginRequest, type PasswordSetupProof, type RegistrationRequest, type SessionLogin } from '../../data-access/api/accounts-api';
import { ApiError } from '../../data-access/api/api-error';
import { FRONTEND_ONLY } from '../../data-access/api/api-config';
import type { AccountSession } from '../../data-access/models/identity';
import { DemoSession } from './demo-session';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly injector = inject(Injector);
  private readonly demo = inject(DemoSession);
  private readonly frontendOnly = inject(FRONTEND_ONLY);
  private readonly document = inject(DOCUMENT);
  private readonly identity = signal<AccountSession | null>(null);
  private readonly lookupFailed = signal(false);
  private checked = false;
  private revision = 0;
  private access: string | null = null;
  private pending?: Observable<AccountSession | null>;
  private renewal?: Observable<string | null>;
  private transitioning = false;
  readonly user = this.identity.asReadonly();
  readonly unavailable = this.lookupFailed.asReadonly();

  credentials() { return { access: this.access, revision: this.revision }; }

  restore(): Observable<AccountSession | null> {
    if (this.frontendOnly || this.demo.active()) return of(null);
    if (this.pending) return this.pending;
    const current = this.user();
    if (this.checked && (!current || Date.parse(current.expiresAt) > Date.now())) return of(current);
    if (current && this.access) {
      const revision = this.revision;
      return this.renew(this.access, revision).pipe(
        switchMap(() => of(this.user())),
        catchError(error => {
          if (this.isUnauthorized(error)) this.expire(revision);
          else this.lookupFailed.set(true);
          return of(null);
        }),
      );
    }
    if (this.transitioning) return of(null);

    this.pending = this.cookieOperation(() => this.accounts.refresh().pipe(
      catchError(error => this.isUnauthorized(error) ? of(null) : throwError(() => error)),
      switchMap(result => {
        const access = result ? this.requireAccess(result.access) : undefined;
        return this.accounts.getSession(access).pipe(tap(user => this.setUser(user, access ?? null)));
      }),
    )).pipe(
      catchError(error => {
        this.identity.set(null);
        this.access = null;
        this.checked = this.isUnauthorized(error);
        this.lookupFailed.set(!this.checked);
        return of(null);
      }),
      finalize(() => this.pending = undefined),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.pending;
  }

  renew(rejected: string, revision: number): Observable<string | null> {
    if (this.transitioning || revision !== this.revision || this.demo.active()) return of(null);
    if (this.access !== rejected) return of(this.access);
    if (this.renewal) return this.renewal;

    const userId = this.user()?.userId;
    this.renewal = this.cookieOperation(() => this.accounts.refresh().pipe(
      switchMap(result => {
        const access = this.requireAccess(result.access);
        return this.accounts.getSession(access).pipe(switchMap(user => {
          if (user.userId !== userId) return throwError(() => new ApiError('unauthorized'));
          if (revision !== this.revision || this.transitioning || this.demo.active()) return of(null);
          this.identity.set(user);
          this.access = access;
          return of(access);
        }));
      }),
    )).pipe(
      finalize(() => this.renewal = undefined),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.renewal;
  }

  signIn(request: LoginRequest) {
    return this.authenticate(() => this.accounts.login(request));
  }

  signInWithGoogle(credential: string) {
    return this.authenticate(() => this.accounts.loginWithGoogle(credential));
  }

  setupGooglePassword(proof: PasswordSetupProof) {
    return this.authenticate(() => this.accounts.completePasswordSetup(proof));
  }

  register(request: RegistrationRequest) {
    return this.accounts.register(request);
  }

  signOut() {
    return this.transition(() => this.accounts.logout().pipe(tap(() => this.setUser(null))));
  }

  expire(revision: number): boolean {
    if (this.transitioning || revision !== this.revision || !this.user()) return false;
    this.setUser(null);
    return true;
  }

  private get accounts() { return this.injector.get(AccountsApi); }

  private authenticate(exchange: () => Observable<SessionLogin>) {
    return this.transition(() => exchange().pipe(switchMap(response => {
      const { access, ...user } = response;
      this.demo.exitAll();
      this.setUser(user, access ?? null);
      return of(user);
    })));
  }

  private transition<T>(action: () => Observable<T>): Observable<T> {
    return defer(() => {
      if (this.transitioning) return throwError(() => new ApiError('conflict'));
      this.transitioning = true;
      const previous: Observable<unknown> | undefined = this.pending ?? this.renewal;
      const ready = previous ? previous.pipe(catchError(() => of(null))) : of(null);
      return ready.pipe(
        switchMap(() => this.cookieOperation(action)),
        finalize(() => this.transitioning = false),
      );
    });
  }

  private cookieOperation<T>(action: () => Observable<T>): Observable<T> {
    const locks = this.document.defaultView?.navigator.locks;
    return defer(() => locks
      ? from(locks.request('sportclubx-auth-cookie', () => firstValueFrom(action())))
      : action());
  }

  private isUnauthorized(error: unknown): boolean {
    return error instanceof ApiError && error.kind === 'unauthorized';
  }

  private requireAccess(access: string): string {
    if (typeof access !== 'string' || !access) throw new ApiError('invalid-response');
    return access;
  }

  private setUser(user: AccountSession | null, access: string | null = null): void {
    this.revision++;
    this.access = access;
    this.identity.set(user);
    this.checked = true;
    this.lookupFailed.set(false);
  }
}
