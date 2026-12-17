import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NotificationsApi, type NotificationsQuery } from '../../data-access/api/notifications-api';
import type { Notification } from '../../data-access/models/notifications';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { memberAction, memberList } from './live-member-data';

@Component({
  selector: 'scx-live-member-inbox',
  imports: [DatePipe, LiveCataloguePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './live-member.scss',
  template: `
    <div class="member-live">
      @if (count.hasValue()) { <p role="status">{{ count.value().unreadCount }} unread</p> }
      @if (count.error()) {
        <p role="status">Unread count unavailable.</p>
        <button type="button" class="button button--outline button--small" (click)="count.reload()">Retry unread count</button>
      }
      <label><input #unread type="checkbox" (change)="list.setCriteria({ unread: unread.checked || undefined })"> Unread only</label>
      @if (action.error()) { <p class="member-error" role="alert">{{ action.error() }}</p> }
      <scx-live-catalogue-panel [catalogue]="list" itemsLabel="notifications" emptyDescription="No notifications match this view.">
        @for (item of list.rows(); track item.id) {
          <article class="panel member-card">
            <h3>{{ item.title }}</h3><p>{{ item.createdAt | date:'medium' }}</p>
            @if (!item.readAt) {
              <div class="actions"><button type="button" class="button button--outline" [disabled]="action.busy()" (click)="read(item.id)">Mark as read</button></div>
            }
          </article>
        }
      </scx-live-catalogue-panel>
    </div>
  `,
})
export class LiveMemberInbox {
  readonly marked = output<void>();
  private readonly api = inject(NotificationsApi);
  private readonly countRevision = signal(0);
  protected readonly list = memberList<Notification, Omit<NotificationsQuery, 'cursor'>>(query => this.api.listOwn(query));
  protected readonly count = rxResource({ params: this.countRevision, stream: () => this.api.unreadCount() });
  protected readonly action = memberAction();

  protected read(id: string): void {
    this.action.run(this.api.markOwnRead(id), 'Notification marked as read.', () => {
      this.list.refresh();
      this.countRevision.update(value => value + 1);
      this.marked.emit();
    });
  }
}
