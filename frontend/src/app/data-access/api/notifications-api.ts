import { Injectable, inject } from '@angular/core';
import { map, switchMap } from 'rxjs';
import type { CursorQuery } from '../contracts/pagination';
import type { Notification } from '../models/notifications';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';
import { AccountsApi } from './accounts-api';

export type NotificationsQuery = CursorQuery & {
  readonly unread?: boolean;
  readonly kind?: string;
};

@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);

  listOwn(query?: NotificationsQuery) {
    return this.api.getPage<Notification>(['account', 'notifications'], query);
  }

  unreadCount() {
    return this.api.get<{ unreadCount: number }>(['account', 'notifications', 'unread-count']);
  }

  markOwnRead(notificationId: EntityId) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.put<null, null>(['account', 'notifications', notificationId, 'read'], null)), map(() => undefined));
  }
}
