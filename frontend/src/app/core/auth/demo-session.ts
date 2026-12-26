import { DOCUMENT } from '@angular/common';
import { computed, Injectable, inject, signal } from '@angular/core';
import { DEMO_ACCESS_ENABLED } from '../../data-access/api/api-config';

export type DemoRole = 'member' | 'admin';

const keys: Record<DemoRole, string> = {
  member: 'sportclubx-member-demo',
  admin: 'sportclubx-admin-demo',
};

@Injectable({ providedIn: 'root' })
export class DemoSession {
  private readonly document = inject(DOCUMENT);
  private readonly enabled = inject(DEMO_ACCESS_ENABLED);
  private readonly member = signal(this.enabled && this.read('member'));
  private readonly admin = signal(this.enabled && this.read('admin'));
  readonly role = computed<DemoRole | null>(() => this.admin() ? 'admin' : this.member() ? 'member' : null);
  readonly active = computed(() => this.role() !== null);

  start(role: DemoRole = 'member'): void {
    if (!this.enabled) return;
    if (role === 'member') this.set('admin', false);
    this.set(role, true);
  }

  exit(role = this.role()): void {
    if (role) this.set(role, false);
  }

  exitAll(): void {
    this.set('member', false);
    this.set('admin', false);
  }

  private set(role: DemoRole, enabled: boolean): void {
    (role === 'member' ? this.member : this.admin).set(enabled);
    try {
      const storage = this.document.defaultView?.sessionStorage;
      if (enabled) storage?.setItem(keys[role], 'active');
      else storage?.removeItem(keys[role]);
    } catch {
      // Keep the current role in memory when browser storage is blocked.
    }
  }

  private read(role: DemoRole): boolean {
    try {
      return this.document.defaultView?.sessionStorage.getItem(keys[role]) === 'active';
    } catch {
      return false;
    }
  }
}
