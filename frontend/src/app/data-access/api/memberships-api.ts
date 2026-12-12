import { Injectable, inject } from '@angular/core';
import type { CursorQuery } from '../contracts/pagination';
import type { MemberPass, Membership, MembershipStatus, PlanVersion } from '../models/finance';
import { ApiClient } from './api-client';

export type MembershipsQuery = CursorQuery & { readonly status?: MembershipStatus };

@Injectable({ providedIn: 'root' })
export class MembershipsApi {
  private readonly api = inject(ApiClient);

  listPublicPlans(query?: CursorQuery) {
    return this.api.getPage<PlanVersion>(['public', 'plan-versions'], query);
  }

  listOwnTerms(query?: MembershipsQuery) {
    return this.api.getPage<Membership>(['member', 'memberships'], query);
  }

  getOwnPass() {
    return this.api.get<MemberPass>(['member', 'pass']);
  }
}
