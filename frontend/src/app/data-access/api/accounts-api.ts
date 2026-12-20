import { Injectable, inject } from '@angular/core';
import { map, switchMap } from 'rxjs';
import type { CursorQuery } from '../contracts/pagination';
import type { AccountSession, RoleTemplate, Staff, StaffStatus } from '../models/identity';
import { ApiClient } from './api-client';

export interface LoginRequest {
  readonly email: string;
  readonly password: string;
}

export interface RegistrationRequest extends LoginRequest {
  readonly displayName: string;
}
export interface SessionLogin extends AccountSession { readonly access?: string }
export interface RefreshedAccess { readonly access: string }
export interface PasswordSetupChallenge {
  readonly challengeId: string;
  readonly expiresIn: number;
  readonly resendAfter: number;
}
export interface PasswordSetupProof {
  readonly challengeId: string;
  readonly code: string;
  readonly password: string;
  readonly confirmation: string;
}

export type StaffQuery = CursorQuery & {
  readonly status?: StaffStatus;
  readonly sort?: 'name' | '-createdAt';
};

@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly api = inject(ApiClient);

  bootstrapCsrf() {
    return this.api.get<null>(['auth', 'csrf']).pipe(map(() => undefined));
  }

  login(request: LoginRequest) {
    return this.bootstrapCsrf().pipe(switchMap(() => this.api.post<SessionLogin, LoginRequest>(['auth', 'login'], request)));
  }

  loginWithGoogle(credential: string) {
    return this.bootstrapCsrf().pipe(
      switchMap(() => this.api.post<SessionLogin, { credential: string }>(['auth', 'google'], { credential })),
    );
  }

  refresh() {
    return this.bootstrapCsrf().pipe(
      switchMap(() => this.api.post<RefreshedAccess, null>(['auth', 'refresh'], null)),
    );
  }

  beginPasswordSetup() {
    return this.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<PasswordSetupChallenge, null>(['account', 'password', 'setup'], null)));
  }

  completePasswordSetup(proof: PasswordSetupProof) {
    return this.api.put<SessionLogin, PasswordSetupProof>(['account', 'password', 'setup'], proof);
  }

  register(request: RegistrationRequest) {
    return this.bootstrapCsrf().pipe(switchMap(() => this.api.post<{ message: string }, RegistrationRequest>(['auth', 'register'], request)));
  }

  logout() {
    return this.bootstrapCsrf().pipe(
      switchMap(() => this.api.post<null, null>(['auth', 'logout'], null)),
      map(() => undefined),
    );
  }

  getSession(access?: string) {
    return this.api.get<AccountSession>(['auth', 'session'], undefined, access ? { Authorization: 'Bearer ' + access } : undefined);
  }

  listStaffForSuperAdmin(query?: StaffQuery) {
    return this.api.getPage<Staff>(['super-admin', 'staff'], query);
  }

  listRoleTemplatesForSuperAdmin() {
    return this.api.get<readonly RoleTemplate[]>(['super-admin', 'role-templates']);
  }
}
