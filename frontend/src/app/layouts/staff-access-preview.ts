import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DataTable, TableColumn } from '../shared/ui/data-table';

interface RoleTemplate {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
}

const templates: readonly RoleTemplate[] = [
  { id: 'reception', name: 'Reception', purpose: 'Member enquiries and reservation support' },
  { id: 'sales', name: 'Sales cashier', purpose: 'Membership support and approved receipt recording' },
  { id: 'operations', name: 'Club operations', purpose: 'Facilities, schedules, attendance and events' },
  { id: 'governance', name: 'Super Admin', purpose: 'Staff access, configuration and audit oversight' },
];

@Component({
  selector: 'scx-staff-access-preview',
  imports: [DataTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="role-templates-title">
      <h2 id="role-templates-title">Staff access preview</h2>
      <p class="muted">These role templates describe responsibilities. Staff identities and assignments are unavailable.</p>
      <scx-data-table label="Role templates" [records]="templates" [columns]="columns" [rowId]="roleId" />
    </section>
  `,
  styles: ['section > p { font-size: .88rem; margin-block: .45rem 1rem; }'],
})
export class StaffAccessPreview {
  protected readonly templates = templates;
  protected readonly roleId = (role: RoleTemplate) => role.id;
  protected readonly columns: readonly TableColumn<RoleTemplate>[] = [
    { id: 'role', label: 'Role', sortable: true, value: role => role.name },
    { id: 'purpose', label: 'Typical responsibilities', value: role => role.purpose },
  ];
}
