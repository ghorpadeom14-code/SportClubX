import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';
const storageKey = 'sportclubx-theme';

@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly value = signal<ThemeMode>(this.read());
  readonly mode = this.value.asReadonly();

  constructor() {
    effect(() => this.document.documentElement.setAttribute('data-theme', this.mode()));
  }

  set(value: string): void {
    if (value !== 'light' && value !== 'dark' && value !== 'system') return;

    this.value.set(value);
    try {
      this.document.defaultView?.localStorage.setItem(storageKey, value);
    } catch {
      // Theme changes remain available when storage is disabled.
    }
  }

  private read(): ThemeMode {
    try {
      const value = this.document.defaultView?.localStorage.getItem(storageKey);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch {
      return 'system';
    }
  }
}
