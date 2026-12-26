import { Injectable, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { AccountsApi } from './accounts-api';
import type { CursorQuery } from '../contracts/pagination';
import type { MemberPass, Membership, MembershipStatus, PlanVersion } from '../models/finance';
import { ApiClient } from './api-client';

export type MembershipsQuery = CursorQuery & { readonly status?: MembershipStatus };

@Injectable({ providedIn: 'root' })
export class MembershipsApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);

  listPublicPlans(query?: CursorQuery) {
    return this.api.getPage<PlanVersion>(['public', 'plan-versions'], query);
  }

  listOwnTerms(query?: MembershipsQuery) {
    return this.api.getPage<Membership>(['member', 'memberships'], query);
  }

  activate(planVersionId: string, key: string) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() => this.api.post<Membership, { planVersionId: string }>(
      ['member', 'memberships', 'activation'], { planVersionId }, { 'Idempotency-Key': key },
    )));
  }

  getOwnPass() {
    return this.api.get<MemberPass>(['member', 'pass']);
  }
}
