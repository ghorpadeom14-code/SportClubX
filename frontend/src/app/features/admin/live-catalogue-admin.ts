import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { CatalogueAdminApi, type CatalogueWrite, type ManagedCatalogue, type ManagedCatalogueRow } from '../../data-access/api/catalogue-admin-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import type { ApiQuery } from '../../data-access/api/api-url';
import { createCursorCatalogue } from '../../data-access/state/cursor-catalogue';
import { DataTable, type TableColumn } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { ToastService } from '../../shared/ui/toast';
import { projectCatalogue } from '../public/live-catalogue-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { CataloguePhotoEditor } from './catalogue-photo-editor';
import { BookingsApi, type TrainingEnrollment } from '../../data-access/api/bookings-api';

interface Field {
  readonly key: string;
  readonly label: string;
  readonly type?: 'text' | 'textarea' | 'number' | 'checkbox' | 'select' | 'sport' | 'sports';
  readonly required?: boolean;
  readonly max?: number;
  readonly choices?: readonly string[];
  readonly default?: string | number | boolean;
}

const fields: Record<ManagedCatalogue, readonly Field[]> = {
  sports: [
    { key: 'name', label: 'Name', required: true, max: 120 },
    { key: 'category', label: 'Category', required: true, max: 40 },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'enrollmentRequired', label: 'Enrollment required', type: 'checkbox' },
  ],
  facilities: [
    { key: 'name', label: 'Name', required: true, max: 120 },
    { key: 'kind', label: 'Kind', type: 'select', choices: ['COURT', 'GROUND', 'ROOM', 'OTHER'], default: 'COURT' },
    { key: 'capacity', label: 'Capacity', type: 'number', required: true, default: 1 },
    { key: 'status', label: 'Operational status', type: 'select', choices: ['OPEN', 'OUT_OF_SERVICE', 'ARCHIVED'], default: 'OPEN' },
    { key: 'sportIds', label: 'Associated sports', type: 'sports' },
    { key: 'memberBookable', label: 'Members can book', type: 'checkbox' },
  ],
  programs: [
    { key: 'title', label: 'Title', required: true, max: 120 },
    { key: 'sportId', label: 'Sport', type: 'sport', required: true },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'enrollmentLimit', label: 'Enrollment limit (optional)', type: 'number' },
    { key: 'requiresMembership', label: 'Membership required', type: 'checkbox' },
  ],
};
const labels: Record<ManagedCatalogue, string> = { sports: 'sport', facilities: 'facility', programs: 'program' };

@Component({
  selector: 'scx-live-catalogue-admin',
  imports: [CataloguePhotoEditor, DataTable, Dialog, FormField, LiveCataloguePanel],
  templateUrl: './live-catalogue-admin.html',
  styleUrl: './admin-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveCatalogueAdmin {
  readonly kind = input.required<ManagedCatalogue>();
  private readonly api = inject(CatalogueAdminApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly label = computed(() => labels[this.kind()]);
  protected readonly fields = computed<readonly Field[]>(() => [
    ...fields[this.kind()],
    { key: 'slug', label: 'Public URL slug', required: true, max: 80 },
    { key: 'published', label: 'Publish on the live website', type: 'checkbox' },
  ]);
  protected readonly list = createCursorCatalogue<ManagedCatalogueRow, ApiQuery>(
    query => this.api.list(this.kind(), { ...query, limit: 10 }), {},
  );
  protected readonly listing = projectCatalogue(this.list, row => row);
  protected readonly sports = rxResource({
    params: () => this.kind() === 'sports' ? undefined : this.kind(),
    stream: () => this.api.sports(),
  });
  private readonly bookings = inject(BookingsApi);
  private readonly trainingRoster = createCursorCatalogue<TrainingEnrollment & { memberNo: string; memberName: string }, { programId: string }>(
    ({ programId, cursor }) => this.bookings.listTrainingRoster(programId, { cursor, limit: 8 }), { programId: '' },
  );
  protected readonly roster = projectCatalogue(this.trainingRoster, row => row);
  protected readonly columns = computed<readonly TableColumn<ManagedCatalogueRow>[]>(() => [
    { id: 'name', label: 'Name', value: row => this.name(row) },
    { id: 'slug', label: 'Public URL slug', value: row => row.slug },
    { id: 'publication', label: 'Publication', value: row => row.published ? 'Published' : 'Draft' },
    { id: 'status', label: 'Status', value: row => 'status' in row ? row.status : row.published ? 'Live' : 'Inactive' },
    ...(this.kind() === 'programs' ? [
      { id: 'enrolled', label: 'Active enrollments', value: (row: ManagedCatalogueRow) => row.activeEnrollmentCount ?? 'Unavailable' },
      { id: 'seats', label: 'Seats left', value: (row: ManagedCatalogueRow) =>
        row.remainingSeats === null ? 'Unlimited' : row.remainingSeats ?? 'Unavailable' },
    ] : []),
  ]);
  protected readonly rowId = (row: ManagedCatalogueRow) => row.id;
  protected readonly selected = signal<ManagedCatalogueRow | null>(null);
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly canClose = () => !this.busy();
  protected readonly error = signal('');
  protected readonly photo = signal<File | null | undefined>(undefined);

  constructor() {
    effect(() => {
      this.kind();
      this.list.load();
    });
  }

  protected name(row: ManagedCatalogueRow): string {
    return 'title' in row ? row.title : row.name;
  }

  protected filter(search: string, visibility: string, sort: string, status?: string): void {
    this.list.setCriteria({ q: search.trim() || undefined, visibility: visibility || undefined,
      sort: sort || undefined, status: status || undefined });
  }

  protected value(field: Field): unknown {
    const row = this.selected() as unknown as Record<string, unknown> | null;
    return row?.[field.key] ?? field.default ?? '';
  }

  protected sportSelected(field: Field, id: string): boolean {
    const value = this.value(field);
    return Array.isArray(value) ? value.includes(id) : value === id;
  }

  protected open(dialog: Dialog, row: ManagedCatalogueRow | null = null): void {
    this.selected.set(row);
    this.photo.set(undefined);
    this.error.set('');
    this.editing.set(true);
    dialog.open();
  }

  protected openRoster(dialog: Dialog): void {
    const program = this.selected();
    if (!program || this.kind() !== 'programs') return;
    if (this.trainingRoster.criteria().programId === program.id) this.trainingRoster.refresh();
    else this.trainingRoster.setCriteria({ programId: program.id });
    dialog.open();
  }

  protected save(form: HTMLFormElement, dialog: Dialog): void {
    if (this.busy() || (this.kind() !== 'sports' && !this.sports.hasValue()) || !form.reportValidity()) return;
    const data = new FormData(form);
    const values: CatalogueWrite = {};
    for (const field of this.fields()) {
      if (field.key === 'slug' && this.selected()) continue;
      const value = String(data.get(field.key) ?? '').trim();
      if (field.required && !value) {
        this.error.set(field.label + ' is required.');
        return;
      }
      if (field.type === 'checkbox') values[field.key] = data.has(field.key);
      else if (field.type === 'number') values[field.key] = value ? Number(value) : null;
      else if (field.type === 'sports') values[field.key] = data.getAll(field.key).map(String);
      else values[field.key] = value;
    }
    if (this.selected()?.published && values['published'] === false) {
      this.error.set('Use Deactivate to remove this record from the live website.');
      return;
    }
    if (this.selected()) {
      for (const field of this.fields()) {
        const current = this.value(field);
        const candidate = values[field.key];
        if (candidate === current || (candidate === null && current === '') ||
            (Array.isArray(current) && Array.isArray(candidate) && current.length === candidate.length &&
              current.every(id => candidate.includes(id)))) delete values[field.key];
      }
      if (!Object.keys(values).length && this.photo() === undefined) {
        dialog.close();
        return;
      }
    }
    this.mutate(values, dialog, 'Changes saved.', this.photo());
  }

  protected deactivate(dialog: Dialog): void {
    if (!this.busy() && this.selected()?.published) this.mutate({ published: false }, dialog, 'Record deactivated.');
  }

  private mutate(values: CatalogueWrite, dialog: Dialog, message: string, photo?: File | null): void {
    this.busy.set(true);
    this.error.set('');
    this.api.save(this.kind(), values, this.selected()?.id, photo)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.busy.set(false);
          dialog.close();
          this.list.refresh();
          this.toast.show(message, 'success');
        },
        error: error => {
          const failure = normalizeApiError(error);
          this.error.set(Object.values(failure.details.fields ?? {}).flat().join(' ') || failure.message);
        },
      });
  }
}
