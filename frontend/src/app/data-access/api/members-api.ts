import { Injectable, inject } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import type { Member, MemberProfile, MemberStatus } from '../models/identity';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type MembersQuery = SearchQuery<NameSort | '-createdAt'> & { readonly status?: MemberStatus };

@Injectable({ providedIn: 'root' })
export class MembersApi {
  private readonly api = inject(ApiClient);

  getOwnProfile() {
    return this.api.get<MemberProfile>(['member', 'profile']);
  }

  listForAdmin(query?: MembersQuery) {
    return this.api.getPage<Member>(['admin', 'members'], query);
  }

  getForAdmin(memberId: EntityId) {
    return this.api.get<Member>(['admin', 'members', memberId]);
  }
}
