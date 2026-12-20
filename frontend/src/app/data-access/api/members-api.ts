import { Injectable, inject } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import type { MemberProfile, MemberProfileChanges, MemberStatus } from '../models/identity';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';
import { AccountsApi } from './accounts-api';
import { switchMap } from 'rxjs';

export type MembersQuery = SearchQuery<NameSort | '-createdAt'> & {
  readonly status?: MemberStatus; readonly membership?: string; readonly adminAccessEligible?: boolean;
};
export interface ManagedMember extends MemberProfile {
  readonly registeredAt: string;
  readonly latestMembership: {
    readonly planName: string; readonly effectiveStatus: string; readonly startsAt: string; readonly endsAt: string;
  } | null;
}
export type ManagedMemberChanges = MemberProfileChanges & { readonly isActive?: boolean };

@Injectable({ providedIn: 'root' })
export class MembersApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);

  getOwnProfile() {
    return this.api.get<MemberProfile>(['member', 'profile']);
  }

  updateOwnProfile(changes: MemberProfileChanges) {
    return this.api.patch<MemberProfile, MemberProfileChanges>(['member', 'profile'], changes);
  }

  listForAdmin(query?: MembersQuery) {
    return this.api.getPage<ManagedMember>(['admin', 'members'], query);
  }

  getForAdmin(memberId: EntityId) {
    return this.api.get<ManagedMember>(['admin', 'members', memberId]);
  }

  updateForAdmin(memberId: EntityId, changes: ManagedMemberChanges) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.patch<ManagedMember, ManagedMemberChanges>(['admin', 'members', memberId], changes)));
  }
}
