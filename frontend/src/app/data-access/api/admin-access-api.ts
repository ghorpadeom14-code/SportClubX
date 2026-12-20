import { Injectable, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { AccountsApi } from './accounts-api';
import { ApiClient } from './api-client';

export type MutableAdminLevel = 'none' | 'admin' | 'manager';
export type AdminLevel = Exclude<MutableAdminLevel, 'none'> | 'primary';

export interface AdminAccessRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly level: AdminLevel;
  readonly isActive: boolean;
  readonly canChange: boolean;
  readonly canPromote: boolean;
  readonly promotionBlocker?: 'password_required' | 'password_setup_unavailable' | 'member_ineligible' | null;
}

export interface AdminAccessChallenge {
  readonly challengeId: string;
}

@Injectable({ providedIn: 'root' })
export class AdminAccessApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);

  list() {
    return this.api.get<readonly AdminAccessRow[]>(['admin', 'access']);
  }

  challenge(id: string, level: MutableAdminLevel) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<AdminAccessChallenge, { level: MutableAdminLevel }>(['admin', 'access', id, 'challenge'], { level })));
  }

  change(id: string, level: MutableAdminLevel, challengeId: string, password: string) {
    return this.api.put<{ level: MutableAdminLevel }, { level: MutableAdminLevel; challengeId: string; password: string }>(
      ['admin', 'access', id], { level, challengeId, password });
  }
}
