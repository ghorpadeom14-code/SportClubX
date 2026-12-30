import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

export interface DashboardEntry {
  readonly id: string;
  readonly title: string;
  readonly detail?: string;
  readonly timestamp?: string;
  readonly status?: { readonly label: string; readonly tone: 'neutral' | 'success' | 'warning' | 'danger' };
}

export interface DashboardFeedModel {
  readonly title: string;
  readonly icon: IconName;
  readonly empty: string;
  readonly entries?: readonly DashboardEntry[];
}

@Component({
  selector: 'scx-dashboard-feed',
  imports: [DatePipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let item = feed();
    <section class="panel" [attr.aria-label]="item.title">
      <h3><scx-icon [name]="item.icon" /> {{ item.title }}</h3>
      @if (item.entries?.length) {
        <ul>
          @for (entry of item.entries; track entry.id) {
            <li>
              @if (entry.detail) {
                <details>
                  <summary>{{ entry.title }}</summary>
                  <p class="muted">{{ entry.detail }}</p>
                </details>
              } @else {
                <p class="entry">{{ entry.title }}</p>
              }
              <div class="metadata">
                @if (entry.timestamp) {
                  <time [attr.datetime]="entry.timestamp">{{ entry.timestamp | date: 'medium':'+0530' }}</time>
                }
                @if (entry.status; as status) {
                  <span class="status-badge" [class.status-badge--success]="status.tone === 'success'"
                    [class.status-badge--warning]="status.tone === 'warning'"
                    [class.status-badge--danger]="status.tone === 'danger'">{{ status.label }}</span>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="muted empty">{{ item.empty }}</p>
      }
    </section>
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    section { height: 100%; padding: var(--feed-padding, 1rem); overflow-wrap: anywhere; }
    h3 { display: flex; align-items: start; gap: .5rem; font-size: .98rem; }
    scx-icon { flex: none; color: var(--accent-ink); }
    ul { list-style: none; padding: 0; margin-top: .6rem; }
    li + li { border-block-start: 1px solid var(--border); padding-block-start: .5rem; margin-block-start: .5rem; }
    summary, .entry { font-size: .86rem; font-weight: 750; }
    summary { min-block-size: 44px; padding-block: .55rem; cursor: pointer; }
    .empty, details p { font-size: .82rem; }
    .empty { margin-top: .55rem; max-inline-size: 52ch; }
    .metadata { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .6rem; }
    time { color: var(--ink-muted); font-size: .75rem; }
  `],
})
export class DashboardFeed {
  readonly feed = input.required<DashboardFeedModel>();
}
