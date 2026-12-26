import { ChangeDetectionStrategy, Component, effect, inject, input, model, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiClient } from '../../data-access/api/api-client';
import type { ManagedCatalogue } from '../../data-access/api/catalogue-admin-api';
import { CoachPhoto } from '../public/coach-photo';

@Component({
  selector: 'scx-catalogue-photo-editor',
  imports: [CoachPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset>
      <legend>Photograph</legend>
      <scx-coach-photo [src]="preview()" [name]="name()" />
      <label>
        Upload or replace photo
        <input #file type="file" class="control" accept="image/jpeg,image/png,image/webp"
          [disabled]="busy()" (change)="choose(file)" aria-describedby="catalogue-photo-hint">
      </label>
      <p id="catalogue-photo-hint" class="muted">JPEG, PNG or WebP. Maximum 4 MB and 12 megapixels.</p>
      @if (error()) {
        <p role="alert">{{ error() }} @if (photo(); as selected) { Still selected: {{ selected.name }} }</p>
      }
      @if (existing.error() && photo() === undefined) {
        <button type="button" class="button button--outline" (click)="existing.reload()">Retry photo preview</button>
      }
      @if (photo() !== null && (existingId() || photo())) {
        <button type="button" class="button button--outline" [disabled]="busy()" (click)="remove(file)">Remove photo</button>
      }
    </fieldset>
  `,
  styles: `
    :host { display: block; grid-column: 1 / -1; min-inline-size: 0; }
    fieldset { display: grid; gap: .5rem; min-inline-size: 0; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: .65rem; }
    scx-coach-photo { max-inline-size: 15rem; }
    label { display: grid; gap: .35rem; }
    input { inline-size: 100%; min-inline-size: 0; }
    button { justify-self: start; }
  `,
})
export class CataloguePhotoEditor {
  private readonly api = inject(ApiClient);
  readonly kind = input.required<ManagedCatalogue | 'coaches'>();
  readonly name = input('');
  readonly existingId = input<string>();
  readonly busy = input(false);
  readonly photo = model<File | null | undefined>(undefined);
  protected readonly error = signal('');
  protected readonly preview = signal('');
  protected readonly existing = rxResource({
    params: () => this.existingId() && this.photo() === undefined ? { kind: this.kind(), id: this.existingId()! } : undefined,
    stream: ({ params }) => this.api.getBlob(['admin', params.kind, params.id, 'photo']),
  });

  constructor() {
    effect(onCleanup => {
      const picked = this.photo();
      const image = picked === undefined && this.existing.hasValue() ? this.existing.value() : picked;
      const url = image ? URL.createObjectURL(image) : '';
      this.preview.set(url);
      if (url) onCleanup(() => URL.revokeObjectURL(url));
    });
  }

  protected choose(input: HTMLInputElement): void {
    const photo = input.files?.[0];
    if (!photo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 4 * 1024 * 1024) {
      input.value = '';
      this.error.set('Choose a JPEG, PNG or WebP photo no larger than 4 MB.');
      return;
    }
    this.error.set('');
    this.photo.set(photo);
  }

  protected remove(input: HTMLInputElement): void {
    input.value = '';
    this.photo.set(null);
    this.error.set('');
  }
}
