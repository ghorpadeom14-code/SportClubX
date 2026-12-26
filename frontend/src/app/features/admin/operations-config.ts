import type { IconName } from '../../shared/ui/icon';

export const adminOperationLinks: readonly { id: string; label: string; icon: IconName; description: string }[] = [
  { id: 'memberships', label: 'Memberships', icon: 'award', description: 'Published plans and member subscriptions.' },
  { id: 'bookings', label: 'Bookings', icon: 'calendar', description: 'Facility reservations and outcomes.' },
  { id: 'events', label: 'Events', icon: 'team', description: 'Events, registrations and attendance.' },
  { id: 'finance', label: 'Invoices and payments', icon: 'card', description: 'Offline payments and invoice history.' },
];

export const operationTabs = {
  memberships: [{ id: 'subscriptions', label: 'Subscriptions' }, { id: 'plans', label: 'Membership plans' }],
  schedule: [{ id: 'slots', label: 'Slots' }, { id: 'hours', label: 'Operating hours' }, { id: 'blackouts', label: 'Blackouts' }],
  bookings: [{ id: 'reservations', label: 'Reservations' }],
  events: [{ id: 'events', label: 'Events' }, { id: 'registrations', label: 'Registrations and attendance' }],
  finance: [{ id: 'invoices', label: 'Invoices' }, { id: 'payments', label: 'Offline payments' }],
} as const;

export type OperationSection = keyof typeof operationTabs;
export type OperationTab = (typeof operationTabs)[OperationSection][number]['id'];
export type OperationRow = { readonly id: string } & Readonly<Record<string, unknown>>;
type FieldKind = 'text' | 'number' | 'money' | 'datetime-local' | 'date' | 'checkbox' | 'select' | 'lines';
export interface OperationField {
  readonly key: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly optional?: boolean;
  readonly choices?: readonly string[];
  readonly initial?: string | number | boolean;
  readonly sendNull?: boolean;
}
export interface OperationCommand {
  readonly label: string;
  readonly method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly path: readonly string[];
  readonly fields?: readonly OperationField[];
  readonly fixed?: Readonly<Record<string, unknown>>;
  readonly useRowValues?: boolean;
  readonly idempotent?: boolean;
}

const text = (key: string, label: string, optional = false, sendNull = false): OperationField =>
  ({ key, label, kind: 'text', optional, sendNull });
const select = (key: string, label: string, ...choices: string[]): OperationField =>
  ({ key, label, kind: 'select', choices });
const number = (key: string, label: string, initial?: number): OperationField => ({ key, label, kind: 'number', initial });
const dateTime = (key: string, label: string, optional = false): OperationField => ({ key, label, kind: 'datetime-local', optional });
const checkbox = (key: string, label: string): OperationField => ({ key, label, kind: 'checkbox' });
const reason = text('reason', 'Reason');
const start = dateTime('startsAt', 'Starts at');
const end = dateTime('endsAt', 'Ends at');
const planId = text('planVersionId', 'Plan ID');
const facilityId = text('facilityId', 'Facility ID');
const sportId = text('sportId', 'Sport ID');
const planFields = [
  text('planName', 'Plan name'), { key: 'price', label: 'Price', kind: 'money' } as const,
  text('currency', 'Currency (three-letter code)'), number('termMonths', 'Duration (months)', 1),
  number('activeBookingLimit', 'Active booking limit', 1), number('weeklyBookingLimit', 'Weekly booking limit', 1),
  number('advanceBookingDays', 'Advance booking days', 7), { key: 'benefits', label: 'Benefits (one per line)', kind: 'lines', optional: true } as const,
  checkbox('published', 'Publish plan'),
];
const eventFields = [
  text('slug', 'Public slug'), text('title', 'Title'), select('kind', 'Kind', 'EVENT', 'TOURNAMENT'),
  text('sportId', 'Sport ID (required for tournaments)', true, true), number('capacity', 'Capacity', 1),
  start, end, dateTime('registrationClosesAt', 'Registration deadline'),
  checkbox('published', 'Publish event'), checkbox('requiresMembership', 'Requires active membership'),
];

export const columns: Record<OperationTab, readonly [string, string][]> = {
  subscriptions: [['memberId', 'Member ID'], ['planCode', 'Plan'], ['activationKind', 'Activation'], ['effectiveStatus', 'Status'], ['startsAt', 'Starts'], ['endsAt', 'Ends']],
  plans: [['planName', 'Plan'], ['planCode', 'Code'], ['price', 'Price'], ['currency', 'Currency'], ['published', 'Published']],
  slots: [['facilityId', 'Facility ID'], ['startsAt', 'Starts'], ['endsAt', 'Ends'], ['isOpen', 'Open']],
  hours: [],
  blackouts: [['startsAt', 'Starts'], ['endsAt', 'Ends'], ['reason', 'Reason'], ['releasedAt', 'Released']],
  reservations: [['memberId', 'Member ID'], ['facilityId', 'Facility ID'], ['startsAt', 'Starts'], ['status', 'Status']],
  events: [['title', 'Event'], ['startsAt', 'Starts'], ['status', 'Status'], ['capacity', 'Capacity'], ['published', 'Published']],
  registrations: [['memberNo', 'Member'], ['memberName', 'Name'], ['status', 'Status'], ['attendance', 'Attendance']],
  invoices: [['invoiceNo', 'Invoice'], ['memberId', 'Member ID'], ['chargeTotal', 'Total'], ['outstanding', 'Outstanding'], ['currency', 'Currency']],
  payments: [['receiptNo', 'Receipt'], ['invoiceId', 'Invoice ID'], ['amount', 'Amount'], ['currency', 'Currency'],
    ['verificationStatus', 'Verification'], ['reversalState', 'Reversal']],
};

export function operationPath(tab: OperationTab, scope: string): string[] {
  switch (tab) {
    case 'subscriptions': return ['memberships'];
    case 'plans': return ['plan-versions'];
    case 'blackouts': return ['facilities', scope, 'blackouts'];
    case 'hours': return ['facilities', scope, 'operating-hours'];
    case 'registrations': return ['events', scope, 'registrations'];
    default: return [tab];
  }
}

export function addCommands(tab: OperationTab, scope: string): OperationCommand[] {
  const path = operationPath(tab, scope);
  switch (tab) {
    case 'subscriptions': return [{ label: 'Issue subscription', method: 'POST', path,
      fields: [text('memberId', 'Member ID or member number'), planId, start, dateTime('endsAt', 'Custom end (optional)', true)] }];
    case 'plans': return [{ label: 'Add plan', method: 'POST', path,
      fields: [select('planCode', 'Plan code', 'SILVER', 'GOLD', 'PLATINUM'), ...planFields] }];
    case 'slots': return [{ label: 'Add slot', method: 'POST', path, fields: [start, end], fixed: { facilityId: scope } }];
    case 'blackouts': return [
      { label: 'Add timed blackout', method: 'POST', path, fields: [start, end, reason] },
      { label: 'Mark unavailable date', method: 'POST', path, fields: [{ key: 'date', label: 'Date', kind: 'date' }, reason] },
    ];
    case 'events': return [{ label: 'Add event', method: 'POST', path, fields: [...eventFields, select('status', 'Status', 'DRAFT', 'OPEN')] }];
    default: return [];
  }
}

export function rowCommands(tab: OperationTab, scope: string, row: OperationRow): OperationCommand[] {
  const path = [...operationPath(tab, scope), row.id];
  switch (tab) {
    case 'subscriptions': {
      const actions: OperationCommand[] = [];
      if (row['effectiveStatus'] === 'PENDING') actions.push(
        { label: 'Approve subscription', method: 'POST', path: [...path, 'actions'], fixed: { action: 'APPROVE' } },
      );
      if (['PENDING', 'SCHEDULED', 'ACTIVE'].includes(String(row['effectiveStatus']))) actions.push(
        { label: 'Cancel subscription', method: 'POST', path: [...path, 'actions'], fixed: { action: 'CANCEL' } },
      );
      if (row['activationKind'] !== 'COMPLIMENTARY' &&
          ['SCHEDULED', 'ACTIVE', 'EXPIRED'].includes(String(row['effectiveStatus']))) actions.push(
        { label: 'Renew subscription', method: 'POST', path: [...path, 'actions'], fixed: { action: 'RENEW' },
          fields: [text('planVersionId', 'Replacement plan ID (optional)', true)] },
      );
      return actions;
    }
    case 'plans': return [
      { label: 'Edit plan', method: 'PATCH', path, fields: planFields, useRowValues: true },
      { label: row['published'] ? 'Unpublish plan' : 'Publish plan', method: 'PATCH', path, fixed: { published: !row['published'] } },
    ];
    case 'slots': return [{ label: row['isOpen'] ? 'Close slot' : 'Reopen slot', method: 'PATCH', path, fixed: { isOpen: !row['isOpen'] } }];
    case 'blackouts': return row['releasedAt'] ? [] : [{ label: 'Release blackout', method: 'DELETE', path }];
    case 'reservations': {
      if (row['status'] !== 'CONFIRMED') return [];
      return [
        { label: 'Reschedule booking', method: 'POST', path: [...path, 'reschedule'], useRowValues: true, idempotent: true,
          fields: [facilityId, sportId, start, end, number('partySize', 'Party size')] },
        ...([['Cancel booking', 'CANCEL'], ['Mark completed', 'COMPLETE'], ['Mark no-show', 'MARK_NO_SHOW']] as const)
          .map(([label, action]) => ({ label, method: 'POST' as const, path: [...path, 'actions'], fields: [reason], fixed: { action } })),
      ];
    }
    case 'events': {
      const commands: OperationCommand[] = [
        { label: 'Edit event', method: 'PATCH', path, fields: eventFields, useRowValues: true },
        { label: row['published'] ? 'Unpublish event' : 'Publish event', method: 'PATCH', path, fixed: { published: !row['published'] } },
      ];
      const transitions: Readonly<Record<string, readonly string[]>> = {
        DRAFT: ['OPEN', 'CANCELED'], OPEN: ['CLOSED', 'COMPLETED', 'CANCELED'], CLOSED: ['OPEN', 'COMPLETED', 'CANCELED'],
      };
      for (const status of transitions[String(row['status'])] ?? []) {
        const label = { OPEN: 'Open registration', CLOSED: 'Close registration', CANCELED: 'Cancel event', COMPLETED: 'Complete event' }[status]!;
        commands.push({ label, method: 'PATCH', path, fixed: { status } });
      }
      return commands;
    }
    case 'registrations': return row['status'] === 'CONFIRMED' ? [{
      label: 'Mark attendance', method: 'PUT', path: [...path, 'attendance'],
      fields: [select('status', 'Attendance status', 'PRESENT', 'ABSENT', 'EXCUSED')],
    }] : [];
    case 'invoices': return row['lifecycle'] === 'VOID' || Number(row['outstanding']) <= 0 ? [] : [{
      label: 'Record offline payment', method: 'POST', path: [...path, 'payments'],
      fields: [text('sourceReference', 'Unique receipt or transaction reference'), { key: 'amount', label: 'Amount', kind: 'money' },
        select('method', 'Method', 'CASH', 'TRANSFER', 'TERMINAL'), dateTime('receivedAt', 'Received at')],
    }];
    case 'payments':
      if (row['verificationStatus'] === 'PENDING') return [
        { label: 'Verify payment', method: 'POST', path: [...path, 'decision'], fixed: { action: 'VERIFY' } },
        { label: 'Reject payment', method: 'POST', path: [...path, 'decision'], fields: [reason], fixed: { action: 'REJECT' } },
      ];
      return row['verificationStatus'] === 'VERIFIED' && row['reversalState'] === 'NONE'
        ? [{ label: 'Reverse payment', method: 'POST', path: [...path, 'reversals'], fields: [reason] }] : [];
    default: return [];
  }
}
