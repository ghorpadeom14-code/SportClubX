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
    return this.bootstrapCsrf().pipe(switchMap(() => this.api.post<AccountSession, LoginRequest>(['auth', 'login'], request)));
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

  getSession() {
    return this.api.get<AccountSession>(['auth', 'session']);
  }

  listStaffForSuperAdmin(query?: StaffQuery) {
    return this.api.getPage<Staff>(['super-admin', 'staff'], query);
  }

  listRoleTemplatesForSuperAdmin() {
    return this.api.get<readonly RoleTemplate[]>(['super-admin', 'role-templates']);
  }
}
