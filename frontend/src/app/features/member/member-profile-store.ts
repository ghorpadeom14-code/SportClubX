import { Injectable, InjectionToken, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, tap, type Observable } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiError } from '../../data-access/api/api-error';
import { ApiClient } from '../../data-access/api/api-client';
import { MembersApi } from '../../data-access/api/members-api';
import type { AccountProfile, MemberProfile, MemberProfileChanges } from '../../data-access/models/identity';

export const ADMIN_SELF_PROFILE = new InjectionToken<boolean>('Admin self profile', {
  providedIn: 'root', factory: () => false,
});

@Injectable()
export class MemberProfileStore {
  private readonly session = inject(AuthSession);
  private readonly api = inject(MembersApi);
  readonly admin = inject(ADMIN_SELF_PROFILE);
  private readonly adminApi = this.admin ? inject(ApiClient) : null;
  private readonly userId = computed(() => this.session.user()?.userId);
  private readonly resource = rxResource<AccountProfile, string | undefined>({
    params: this.userId,
    stream: ({ params }) => {
      const request: Observable<AccountProfile> =
        this.adminApi?.get<AccountProfile>(['admin', 'profile']) ?? this.api.getOwnProfile();
      return request.pipe(map(profile => this.forUser(profile, params)));
    },
  });
  readonly memberProfile = computed(() => {
    const profile = this.profile();
    return profile && 'memberNo' in profile ? profile as MemberProfile : undefined;
  });

  readonly profile = computed(() => {
    const profile = this.resource.hasValue() ? this.resource.value() : undefined;
    return profile?.userId === this.userId() ? profile : undefined;
  });
  readonly loading = this.resource.isLoading;
  readonly error = this.resource.error;
  readonly identity = computed(() => {
    const profile = this.profile();
    const email = profile?.email || this.session.user()?.email || '';
    const names = [profile?.firstName, profile?.lastName].filter(Boolean);
    const displayName = profile?.displayName?.trim();
    const name = names.join(' ') || displayName || (this.admin ? 'Admin account' : 'Member account');
    const parts = names.length ? names : displayName?.split(/\s+/).slice(0, 2) ?? [];
    const initials = parts.map(part => Array.from(part ?? '')[0] ?? '').join('').toUpperCase() ||
      (Array.from(email)[0] ?? (this.admin ? 'A' : 'M')).toUpperCase();
    return { name, initials, email, pictureUrl: profile?.pictureUrl ?? null,
      roles: this.admin ? 'Club Admin' : profile?.roles.includes('admin') ? 'Member · Club Admin' : 'Member' };
  });

  reload(): void { this.resource.reload(); }

  save(changes: MemberProfileChanges) {
    const userId = this.userId();
    const request: Observable<AccountProfile> = this.adminApi?.patch<AccountProfile, MemberProfileChanges>(['admin', 'profile'], changes) ??
      this.api.updateOwnProfile(changes);
    return request.pipe(
      map(profile => this.forUser(profile, userId)),
      tap(profile => this.resource.set(profile)),
    );
  }

  private forUser<T extends AccountProfile>(profile: T, userId: string | undefined): T {
    if (userId && userId === this.userId() && profile.userId === userId) return profile;
    throw new ApiError('invalid-response');
  }
}
