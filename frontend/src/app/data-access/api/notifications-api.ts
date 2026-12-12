import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { CursorQuery } from '../contracts/pagination';
import type { Notification } from '../models/notifications';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type NotificationsQuery = CursorQuery & {
  readonly unread?: boolean;
  readonly kind?: string;
};

@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly api = inject(ApiClient);

  listOwn(query?: NotificationsQuery) {
    return this.api.getPage<Notification>(['account', 'notifications'], query);
  }

  markOwnRead(notificationId: EntityId) {
    return this.api.put<null, null>(['account', 'notifications', notificationId, 'read'], null).pipe(map(() => undefined));
  }
}
