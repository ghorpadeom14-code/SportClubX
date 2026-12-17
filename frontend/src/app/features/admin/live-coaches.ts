import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, type Observable } from 'rxjs';
import { CoachesApi, type CoachesQuery } from '../../data-access/api/coaches-api';
import { CatalogueAdminApi } from '../../data-access/api/catalogue-admin-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import type { CoachWrite, ManagedCoach } from '../../data-access/models/catalogue';
import { createCursorCatalogue } from '../../data-access/state/cursor-catalogue';
import { DataTable, type TableColumn } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { ToastService } from '../../shared/ui/toast';
import { projectCatalogue } from '../public/live-catalogue-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { CataloguePhotoEditor } from './catalogue-photo-editor';

type Criteria = Omit<CoachesQuery, 'cursor'> & { visibility?: 'PUBLIC' | 'DRAFT' };

@Component({
  selector: 'scx-live-coaches',
  imports: [CataloguePhotoEditor, DataTable, Dialog, FormField, LiveCataloguePanel, ReactiveFormsModule],
  templateUrl: './live-coaches.html',
  styleUrl: './admin-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveCoaches {
  private readonly api = inject(CoachesApi);
  private readonly catalogue = inject(CatalogueAdminApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly list = createCursorCatalogue<ManagedCoach, Criteria>(query => this.api.listManaged({ ...query, limit: 6 }), {});
  protected readonly listing = projectCatalogue(this.list, item => item);
  protected readonly sports = rxResource({ stream: () => this.catalogue.sports() });
  protected readonly columns: readonly TableColumn<ManagedCoach>[] = [
    { id: 'name', label: 'Name', value: row => row.displayName },
    { id: 'slug', label: 'Public URL slug', value: row => row.slug },
    { id: 'visibility', label: 'Publication', value: row => row.published ? 'Published' : 'Draft' },
  ];
  protected readonly rowId = (row: ManagedCoach) => row.id;
  protected readonly selected = signal<ManagedCoach | null>(null);
  protected readonly busy = signal(false);
  protected readonly canClose = () => !this.busy();
  protected readonly error = signal('');
  protected readonly pickedPhoto = signal<File | null | undefined>(undefined);
  protected readonly managing = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    displayName: ['', [Validators.required, Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(/^[-_a-z0-9]{1,80}$/)]],
    biography: [''], specialization: ['', Validators.maxLength(160)], experience: ['', Validators.maxLength(240)],
    qualifications: [''], sportIds: [[] as string[]], published: [false],
  });

  constructor() { this.list.load(); }

  protected filter(q: string, sportId: string, order: string, visibility: string): void {
    this.list.setCriteria({
      q: q.trim() || undefined, sportId: sportId || undefined, sort: order === '-name' ? '-name' : 'name',
      visibility: visibility === 'PUBLIC' || visibility === 'DRAFT' ? visibility : undefined,
    });
  }

  protected edit(dialog: Dialog, row: ManagedCoach | null = null): void {
    this.selected.set(row);
    this.error.set('');
    this.pickedPhoto.set(undefined);
    this.managing.set(true);
    this.form.reset({
      displayName: row?.displayName ?? '', slug: row?.slug ?? '', biography: row?.biography ?? '',
      specialization: row?.specialization ?? '', experience: row?.experience ?? '',
      qualifications: row?.qualificationLabels.join('\n') ?? '', sportIds: [...(row?.sportIds ?? [])],
      published: row?.published ?? false,
    });
    dialog.open();
  }

  protected toggleSport(id: string, checked: boolean): void {
    const field = this.form.controls.sportIds;
    field.setValue(checked ? [...field.value, id] : field.value.filter(value => value !== id));
  }

  protected save(dialog: Dialog): void {
    if (this.busy() || !this.sports.hasValue()) return;
    const form = this.form.getRawValue();
    const sportIds = form.sportIds;
    const qualificationLabels = form.qualifications.split('\n').map(label => label.trim()).filter(Boolean);
    if (this.form.invalid || !form.displayName.trim() || sportIds.some(id => !/^\d+$/.test(id)) ||
        new Set(sportIds).size !== sportIds.length || qualificationLabels.length > 30 ||
        qualificationLabels.some(label => label.length > 160)) {
      this.error.set('Check the name, slug, sport IDs and qualification labels.');
      return;
    }
    if (this.selected()?.published && !form.published) {
      this.error.set('Use Deactivate to remove this profile from the live website.');
      return;
    }
    const draft: CoachWrite = {
      slug: form.slug, displayName: form.displayName.trim(), biography: form.biography.trim(),
      specialization: form.specialization.trim(), experience: form.experience.trim(),
      sportIds, qualificationLabels, published: form.published, photo: this.pickedPhoto(),
    };
    this.mutate(this.api.save(draft, this.selected()?.id), dialog, 'Coach saved.');
  }

  protected deactivate(dialog: Dialog): void {
    const row = this.selected();
    if (row?.published && !this.busy()) this.mutate(this.api.delete(row.id), dialog, 'Coach deactivated.');
  }

  private mutate(request: Observable<unknown>, dialog: Dialog, message: string): void {
    this.busy.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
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
