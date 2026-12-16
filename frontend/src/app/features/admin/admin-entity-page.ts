import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DataTable, type TableColumn, type TableFilter } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { ToastService } from '../../shared/ui/toast';
import { DemoConfirm } from '../member/demo-confirm';
import { adminSections, facilityTypes, membershipStatuses, singular, sportTypes } from '../../data-access/demo/demo-club-data';
import type { AdminDraft, AdminEntity, AdminKind, MembershipStatus } from '../../data-access/demo/demo-club-data';
import { AdminDemoStore } from '../../data-access/demo/demo-club-store';

const columns = {
  name: { id: 'name', label: 'Name', value: (row: AdminEntity) => row.name, sortable: true },
  id: { id: 'id', label: 'Identifier', value: (row: AdminEntity) => row.id, sortable: true },
  email: { id: 'email', label: 'Sample email', value: (row: AdminEntity) => 'email' in row ? row.email : '' },
  status: { id: 'status', label: 'Status', value: (row: AdminEntity) => row.status, sortable: true,
    badge: (row: AdminEntity) => row.status === 'Active' ? 'success' as const : 'neutral' as const },
} satisfies Record<string, TableColumn<AdminEntity>>;

@Component({
  selector: 'scx-admin-entity-page',
  imports: [DataTable, Dialog, FormField, ReactiveFormsModule, DemoConfirm, DatePipe],
  templateUrl: './admin-entity-page.html',
  styleUrl: './admin-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEntityPage {
  readonly kind = input.required<AdminKind>();
  protected readonly store = inject(AdminDemoStore);
  private readonly toast = inject(ToastService);
  private readonly forms = inject(NonNullableFormBuilder);
  protected readonly entityLabel = computed(() => singular[this.kind()]);
  protected readonly listLabel = computed(() => adminSections.find(section => section.id === this.kind())?.label ?? '');
  protected readonly records = computed(() => this.store.records(this.kind()));
  protected readonly selectedId = signal('');
  protected readonly selected = computed(() => this.records().find(row => row.id === this.selectedId()));
  protected readonly previous = signal<AdminEntity | undefined>(undefined);
  protected readonly editingSports = signal<readonly string[]>([]);
  protected readonly error = signal('');
  protected readonly facilityTypes = facilityTypes;
  protected readonly sportTypes = sportTypes;
  protected readonly membershipStatuses = membershipStatuses;
  protected readonly rowId = (record: AdminEntity) => record.id;
  protected readonly form = this.forms.group({
    id: ['', [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{1,23}$/i)]],
    name: ['', [Validators.required, Validators.maxLength(80)]],
    email: [''],
    published: [false], specialization: [''], biography: [''], qualifications: [''],
    membership: ['None' as MembershipStatus],
    department: [''], jobRole: [''], category: [''],
    capacity: ['4'], sportType: ['Individual' as typeof sportTypes[number]],
    facilityType: ['Indoor' as typeof facilityTypes[number]],
  });

  protected readonly tableColumns = computed<readonly TableColumn<AdminEntity>[]>(() => {
    const common = [columns.name, columns.id];
    switch (this.kind()) {
      case 'members': return [...common, columns.email, {
        id: 'membership', label: 'Membership', sortable: true,
        value: row => row.kind === 'members' ? this.store.membershipStatus(row) : '',
      }, columns.status];
      case 'sports': return [...common, {
        id: 'category', label: 'Category', sortable: true, value: row => row.kind === 'sports' ? row.category + ' · ' + row.sportType : '',
      }, { id: 'enrolments', label: 'Active enrolments', sortable: true, value: row => this.store.enrolmentCount(row.id) }, columns.status];
      case 'facilities': return [...common, {
        id: 'facilityType', label: 'Type', sortable: true, value: row => row.kind === 'facilities' ? row.facilityType : '',
      }, {
        id: 'capacity', label: 'Capacity', sortable: true, value: row => row.kind === 'facilities' ? row.capacity : '',
      }, columns.status];
      case 'coaches': return [...common, columns.email, {
        id: 'publication', label: 'Publication', value: row => row.kind === 'coaches' && row.published === true ? 'Published' : 'Draft',
      }, {
        id: 'sports', label: 'Assigned sports', value: row => 'sportIds' in row ? this.store.sportNames(row.sportIds) : '',
      }, columns.status];
      case 'staff': return [...common, columns.email, {
        id: 'department', label: 'Department and role', sortable: true,
        value: row => row.kind === 'staff' ? row.department + ' · ' + row.jobRole : '',
      }, columns.status];
    }
  });

  protected readonly filters = computed<readonly TableFilter<AdminEntity>[]>(() => {
    const common: TableFilter<AdminEntity>[] = [
      { id: 'active', label: 'Active', matches: row => row.status === 'Active' },
      { id: 'inactive', label: 'Inactive', matches: row => row.status === 'Inactive' },
    ];
    if (this.kind() === 'coaches') return [...common,
      { id: 'published', label: 'Published', matches: row => row.kind === 'coaches' && row.published === true },
      { id: 'draft', label: 'Draft', matches: row => row.kind === 'coaches' && row.published !== true },
    ];
    if (this.kind() === 'members') return [...common, ...membershipStatuses.map(status => ({
      id: 'membership-' + status, label: 'Membership: ' + status,
      matches: (row: AdminEntity) => row.kind === 'members' && this.store.membershipStatus(row) === status,
    })), { id: 'membership-paused', label: 'Membership: Paused', matches: row => row.kind === 'members' && this.store.membershipStatus(row) === 'Paused' }];
    if (this.kind() === 'sports') return [...common, ...sportTypes.map(type => ({
      id: type, label: type, matches: (row: AdminEntity) => row.kind === 'sports' && row.sportType === type,
    }))];
    if (this.kind() === 'facilities') return [...common, ...facilityTypes.map(type => ({
      id: type, label: type, matches: (row: AdminEntity) => row.kind === 'facilities' && row.facilityType === type,
    }))];
    return common;
  });

  protected associated(sportId: string): readonly AdminEntity[] {
    return this.store.data().entities.filter(resource => (resource.kind === 'coaches' || resource.kind === 'facilities') &&
      resource.sportIds.includes(sportId));
  }

  protected openDetails(row: AdminEntity, detail: Dialog): void {
    this.selectedId.set(row.id);
    detail.open();
  }

  protected openEditor(dialog: Dialog, record?: AdminEntity): void {
    this.previous.set(record);
    this.error.set('');
    this.editingSports.set(record && 'sportIds' in record ? [...record.sportIds] : []);
    this.form.reset({
      id: record?.id ?? this.store.nextId(this.kind()), name: record?.name ?? '',
      email: record && 'email' in record ? record.email : '',
      published: record?.kind === 'coaches' && record.published === true,
      specialization: record?.kind === 'coaches' ? record.specialization ?? '' : '',
      biography: record?.kind === 'coaches' ? record.biography ?? '' : '',
      qualifications: record?.kind === 'coaches' ? record.qualificationLabels?.join('\n') ?? '' : '',
      membership: record?.kind === 'members' ? record.membership : 'None',
      category: record?.kind === 'sports' ? record.category : '',
      sportType: record?.kind === 'sports' ? record.sportType : 'Individual',
      facilityType: record?.kind === 'facilities' ? record.facilityType : 'Indoor',
      capacity: String(record?.kind === 'facilities' ? record.capacity : 4),
      department: record?.kind === 'staff' ? record.department : '',
      jobRole: record?.kind === 'staff' ? record.jobRole : '',
    });
    dialog.open();
  }

  protected setSport(id: string, checked: boolean): void {
    this.editingSports.update(sports => checked ? [...sports, id] : sports.filter(sport => sport !== id));
  }

  protected save(editor: Dialog): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('Enter a valid name and identifier.');
      return;
    }
    const values = this.form.getRawValue();
    const base = { id: values.id, name: values.name };
    const sportIds = this.editingSports();
    let draft: AdminDraft;
    switch (this.kind()) {
      case 'members': draft = { ...base, kind: 'members', email: values.email, sportIds, membership: values.membership }; break;
      case 'sports': draft = { ...base, kind: 'sports', category: values.category.trim(), sportType: values.sportType }; break;
      case 'coaches':
        draft = { ...base, kind: 'coaches', email: values.email, sportIds, published: values.published,
          specialization: values.specialization.trim(), biography: values.biography.trim(),
          qualificationLabels: values.qualifications.split('\n').map(label => label.trim()).filter(Boolean) };
        break;
      case 'facilities': draft = { ...base, kind: 'facilities', facilityType: values.facilityType, capacity: Number(values.capacity), sportIds }; break;
      case 'staff': draft = { ...base, kind: 'staff', email: values.email, department: values.department.trim(), jobRole: values.jobRole.trim() }; break;
    }
    const error = this.store.save(draft, this.previous());
    this.error.set(error ?? '');
    if (!error) {
      editor.close();
      this.toast.show('Sample ' + this.entityLabel() + ' saved.', 'success');
    }
  }

  protected deleteCoach(record: AdminEntity, detail: Dialog, confirmation: DemoConfirm): void {
    detail.close();
    confirmation.open('Delete ' + record.name, () => this.store.deleteCoach(record.id));
  }

  protected openStatus(record: AdminEntity, detail: Dialog, confirmation: DemoConfirm): void {
    detail.close();
    confirmation.open((record.status === 'Active' ? 'Deactivate ' : 'Reactivate ') + record.name, () => this.store.toggleStatus(record));
  }
}
