import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const storageKey = 'sportclubx-member-demo';

@Injectable({ providedIn: 'root' })
export class DemoSession {
  private readonly document = inject(DOCUMENT);
  private readonly enabled = signal(this.read());
  readonly active = this.enabled.asReadonly();

  start(): void {
    this.enabled.set(true);
    try {
      this.document.defaultView?.sessionStorage.setItem(storageKey, 'active');
    } catch {
      // The current page can still run the demo when storage is blocked.
    }
  }

  exit(): void {
    this.enabled.set(false);
    try {
      this.document.defaultView?.sessionStorage.removeItem(storageKey);
    } catch {
      // The in-memory session has already ended.
    }
  }

  private read(): boolean {
    try {
      return this.document.defaultView?.sessionStorage.getItem(storageKey) === 'active';
    } catch {
      return false;
    }
  }
}
