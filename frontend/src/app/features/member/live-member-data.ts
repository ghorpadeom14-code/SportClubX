import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, type Observable } from 'rxjs';
import { normalizeApiError, type ApiError } from '../../data-access/api/api-error';
import type { ApiQuery } from '../../data-access/api/api-url';
import type { CursorQuery, Page } from '../../data-access/contracts/pagination';
import { createCursorCatalogue } from '../../data-access/state/cursor-catalogue';
import { ToastService } from '../../shared/ui/toast';
import { projectCatalogue } from '../public/live-catalogue-data';

export function memberList<Row, Criteria extends ApiQuery = ApiQuery>(
  load: (query: Criteria & CursorQuery) => Observable<Page<Row>>, initial = {} as Criteria, autoload = true,
) {
  const data = createCursorCatalogue<Row, Criteria>(query => load({ ...query, limit: 8 }), initial);
  if (autoload) data.load();
  return { ...data, ...projectCatalogue(data, value => value) };
}

export function memberAction() {
  const destroy = inject(DestroyRef);
  const toast = inject(ToastService);
  const busy = signal(false);
  const error = signal('');
  return {
    busy, error,
    run<T>(request: Observable<T>, message: string, done: (result: T) => void, failed?: (error: ApiError) => void) {
      if (busy()) return;
      busy.set(true);
      error.set('');
      request.pipe(takeUntilDestroyed(destroy), finalize(() => busy.set(false))).subscribe({
        next: result => { done(result); toast.show(message, 'success'); },
        error: cause => {
          const failure = normalizeApiError(cause);
          error.set(Object.values(failure.details.fields ?? {}).flat().join(' ') || failure.message);
          failed?.(failure);
        },
      });
    },
  };
}
