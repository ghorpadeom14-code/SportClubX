import { DOCUMENT } from '@angular/common';
import { computed, Injectable, inject, signal } from '@angular/core';
import { demoCatalogue } from './demo-catalogue-fixtures';
import { facilityTypes, membershipStatuses, seedAdminWorkspace, singular, sportTypes } from './demo-club-data';
import type { AdminDraft, AdminEntity, AdminKind, AdminMember, AdminSport, AdminWorkspace } from './demo-club-data';

const key = 'sportclubx-admin-workspace';
const version = 1;
const prefixes: Record<AdminKind, string> = { members: 'MEM', sports: 'SPT', coaches: 'COA', facilities: 'FAC', staff: 'STF' };
const isText = (value: unknown): value is string => typeof value === 'string';
const hasDate = (value: unknown) => isText(value) && Number.isFinite(Date.parse(value));
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;

@Injectable({ providedIn: 'root' })
export class AdminDemoStore {
  private readonly document = inject(DOCUMENT);
  private canWrite = true;
  private readonly snapshot = signal(this.restore());
  readonly data = this.snapshot.asReadonly();
  readonly storageWarning = signal(this.canWrite ? '' : 'Stored demo records could not be read. Changes are available for this page only.');
  readonly sports = computed(() => this.data().entities.filter((entity): entity is AdminSport => entity.kind === 'sports'));
  readonly members = computed(() => this.data().entities.filter((entity): entity is AdminMember => entity.kind === 'members'));
  readonly unread = computed(() => this.data().activity.filter(item => !item.read).length);

  records(kind: AdminKind): readonly AdminEntity[] { return this.data().entities.filter(record => record.kind === kind); }

  nextId(kind: AdminKind): string {
    const prefix = prefixes[kind];
    const identifiers = this.records(kind).map(item => item.id);
    if (kind === 'coaches') identifiers.push(...(this.data().retiredCoachIds ?? []));
    const pattern = new RegExp('^' + prefix + '-(\\d{1,8})$', 'i');
    const highest = identifiers.reduce((number, id) => Math.max(number, Number(pattern.exec(id)?.[1] ?? 0)), 0);
    return prefix + '-' + String(highest + 1).padStart(3, '0');
  }

  sportNames(ids: readonly string[]): string {
    return ids.map(id => this.sports().find(sport => sport.id === id)?.name ?? id).join(', ');
  }

  enrolmentCount(id: string): number {
    return this.members().filter(member => member.status === 'Active' && member.sportIds.includes(id)).length;
  }

  membershipStatus(member: AdminMember): string {
    return member.status === 'Inactive' && member.membership === 'Active' ? 'Paused' : member.membership;
  }

  upcoming() { return this.data().operations.filter(operation => Date.parse(operation.startsAt) > Date.now()); }

  save(draft: AdminDraft, previous?: AdminEntity): string | null {
    const data = this.data();
    const current = previous && data.entities.find(item => item.kind === previous.kind && item.id === previous.id);
    if (previous && (!current || current.kind !== draft.kind || current.id !== draft.id)) return 'This record changed. Reopen it before saving.';
    const record = {
      ...draft, id: current ? current.id : draft.id.trim(), name: draft.name.trim(),
      ...('email' in draft ? { email: draft.email.trim().toLowerCase() } : {}),
      status: current?.status ?? 'Active',
      ...(draft.kind === 'coaches' ? { published: draft.published ?? (current?.kind === 'coaches' && current.published === true) } : {}),
      ...(draft.kind === 'members' ? { registeredAt: current?.kind === 'members' ? current.registeredAt : new Date().toISOString() } : {}),
    } as AdminEntity;
    const error = this.validate(record, current);
    if (error) return error;
    const records = current ? data.entities.map(item => item === current ? record : item) : [...data.entities, record];
    this.record(records, (current ? 'Updated ' : 'Added ') + record.name);
    return null;
  }

  toggleStatus(entity: AdminEntity): string | null {
    const data = this.data();
    const current = data.entities.find(item => item.kind === entity.kind && item.id === entity.id);
    if (!current || current.status !== entity.status) return 'This record changed. Reopen it and try again.';
    const status = current.status === 'Active' ? 'Inactive' : 'Active';
    const updated: AdminEntity = { ...current, status };
    if (status === 'Inactive') {
      if (current.kind === 'sports' && data.entities.some(item => item.status === 'Active' && 'sportIds' in item && item.sportIds.includes(current.id))) {
        return 'Reassign active members, coaches and facilities before deactivating this sport.';
      }
      if (this.assignedOperations(current).length) return 'This record has upcoming demo bookings or sessions. Reassign those before deactivating it.';
    } else {
      const error = this.validate(updated, current);
      if (error) return error;
    }
    this.record(data.entities.map(item => item === current ? updated : item),
      (status === 'Active' ? 'Reactivated ' : 'Deactivated ') + updated.name);
    return null;
  }

  deleteCoach(id: string): string | null {
    const coach = this.data().entities.find(item => item.kind === 'coaches' && item.id === id);
    if (!coach) return 'This coach is unavailable.';
    if (this.data().operations.some(operation => operation.coachId === id)) return 'This coach has linked demo sessions.';
    const data = this.data();
    this.record(data.entities.filter(item => item !== coach), 'Deleted ' + coach.name,
      [...(data.retiredCoachIds ?? []), id]);
    return null;
  }

  reset(): void {
    this.persist(seedAdminWorkspace());
  }

  markAllRead(): void {
    const data = this.data();
    this.persist({ ...data, activity: data.activity.map(item => ({ ...item, read: true })) });
  }

  assignedOperations(entity: AdminEntity) {
    return this.upcoming().filter(operation => entity.kind === 'facilities' && operation.facilityId === entity.id ||
      entity.kind === 'coaches' && operation.coachId === entity.id || entity.kind === 'sports' && operation.sportId === entity.id);
  }

  private validate(record: AdminEntity, previous?: AdminEntity): string | null {
    const entities = this.data().entities;
    if (!/^[a-z0-9][a-z0-9-]{1,23}$/i.test(record.id)) return 'Use an identifier with 2–24 letters, numbers or hyphens.';
    if (!record.name || record.name.length > 80) return 'Enter a name up to 80 characters.';
    if (this.data().retiredCoachIds?.some(id => id.toLowerCase() === record.id.toLowerCase()) ||
        entities.some(item => item !== previous && item.id.toLowerCase() === record.id.toLowerCase())) return 'That identifier is already in use.';
    if ('email' in record) {
      if (!validEmail(record.email)) return 'Enter a valid fictional email address.';
      if (entities.some(item => item !== previous && 'email' in item && item.email.toLowerCase() === record.email.toLowerCase())) {
        return 'That email already belongs to a demo record.';
      }
    }
    if ('sportIds' in record) {
      if (new Set(record.sportIds).size !== record.sportIds.length ||
          record.sportIds.some(id => !this.sports().some(sport => sport.id === id && (record.status === 'Inactive' || sport.status === 'Active')))) {
        return 'Choose existing sports that are active for this record.';
      }
      if (record.kind !== 'members' && !record.sportIds.length) return 'Assign at least one sport.';
      const operations = this.assignedOperations(record);
      if (operations.some(operation => !record.sportIds.includes(operation.sportId))) return 'An upcoming demo booking or session still uses that sport.';
      if (record.kind === 'facilities') {
        if (!facilityTypes.includes(record.facilityType) || !Number.isInteger(record.capacity) || record.capacity < 1 || record.capacity > 500) {
          return 'Choose a facility type and enter a whole capacity from 1 to 500.';
        }
        if (operations.some(operation => operation.participants > record.capacity)) return 'Capacity cannot be lower than the participant count of an upcoming demo booking.';
      }
    }
    if (record.kind === 'sports' && (!sportTypes.includes(record.sportType) || !record.category.trim() || record.category.length > 60)) {
      return 'Choose a sport type and enter a category up to 60 characters.';
    }
    if (record.kind === 'coaches' && ((record.biography?.length ?? 0) > 2000 || (record.specialization?.length ?? 0) > 120 ||
        (record.qualificationLabels?.length ?? 0) > 30 || record.qualificationLabels?.some(label => label.length > 160))) {
      return 'Use a shorter public coach profile or qualification list.';
    }
    if (record.kind === 'members' && !membershipStatuses.includes(record.membership)) return 'Select a valid membership status.';
    if (record.kind === 'staff' && [record.department, record.jobRole].some(value => !value.trim() || value.length > 60)) {
      return 'Enter a department and job role up to 60 characters each.';
    }
    return null;
  }

  private record(entities: readonly AdminEntity[], title: string, retiredCoachIds = this.data().retiredCoachIds): void {
    const data = this.data();
    this.persist({ ...data, entities, retiredCoachIds, activity: [{
      id: globalThis.crypto.randomUUID(), title, at: new Date().toISOString(), read: false,
    }, ...data.activity] });
  }

  private persist(data: AdminWorkspace): void {
    this.snapshot.set(data);
    if (!this.canWrite) return;
    try {
      this.document.defaultView?.sessionStorage.setItem(key, JSON.stringify({ version, data }));
    } catch {
      this.canWrite = false;
      this.storageWarning.set('Browser storage is unavailable. Changes are available for this page only.');
    }
  }

  private restore(): AdminWorkspace {
    try {
      const stored = this.document.defaultView?.sessionStorage.getItem(key);
      if (!stored) return seedAdminWorkspace();
      const parsed: { version?: number; data?: AdminWorkspace } = JSON.parse(stored);
      const data = parsed.data;
      if (parsed.version === version && data && Array.isArray(data.entities) && Array.isArray(data.operations) &&
          (data.retiredCoachIds === undefined || Array.isArray(data.retiredCoachIds) && data.retiredCoachIds.every(isText)) &&
          Array.isArray(data.activity) && data.entities.every(entity => this.isRecord(entity)) &&
          data.operations.every(item => isText(item?.title) && isText(item.id) && isText(item.facilityId) && isText(item.sportId) &&
            Number.isInteger(item.participants) && hasDate(item.startsAt)) &&
          data.activity.every(item => isText(item?.title) && isText(item.id) && hasDate(item.at) && typeof item.read === 'boolean')) {
        return { ...data, entities: data.entities.map(entity => entity.kind === 'coaches' && entity.published === undefined
          ? { ...entity, published: demoCatalogue.some(sport => entity.id === 'coach-' + sport.id) }
          : entity) };
      }
    } catch {
      // Keep an unreadable or newer snapshot available for recovery.
    }
    this.canWrite = false;
    return seedAdminWorkspace();
  }

  private isRecord(entity: AdminEntity): boolean {
    if (!entity || !Object.hasOwn(singular, entity.kind) || !isText(entity.id) || !isText(entity.name) ||
        (entity.status !== 'Active' && entity.status !== 'Inactive')) return false;
    if ('email' in entity && !isText(entity.email)) return false;
    if (entity.kind === 'staff') return isText(entity.email) && isText(entity.jobRole) && isText(entity.department);
    if (entity.kind === 'sports') return sportTypes.includes(entity.sportType) && isText(entity.category);
    if (!Array.isArray(entity.sportIds) || !entity.sportIds.every(isText)) return false;
    if (entity.kind === 'members') return isText(entity.email) && membershipStatuses.includes(entity.membership) && hasDate(entity.registeredAt);
    if (entity.kind === 'coaches') return isText(entity.email) &&
      (entity.published === undefined || typeof entity.published === 'boolean') &&
      (entity.specialization == null || isText(entity.specialization)) &&
      (entity.biography == null || isText(entity.biography)) &&
      (entity.qualificationLabels === undefined || Array.isArray(entity.qualificationLabels) && entity.qualificationLabels.every(isText));
    return facilityTypes.includes(entity.facilityType) && Number.isInteger(entity.capacity);
  }
}
