import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ApiError, normalizeApiError } from '../../data-access/api/api-error';
import { VideoBackground } from '../../shared/motion/video-background';
import { Icon } from '../../shared/ui/icon';
import { PreviewState } from '../../shared/ui/preview-state';
import { CoachPhoto } from './coach-photo';
import { PublicDirectoryData, directoryLabels, facilityKinds, type DirectoryKind } from './directory-data';

@Component({
  selector: 'scx-directory-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, VideoBackground, Icon, PreviewState, CoachPhoto],
  providers: [PublicDirectoryData],
  templateUrl: './directory-detail.html',
  styleUrl: './directory.scss',
  styles: [`
    .detail-loading { min-block-size: min(76svh, 40rem); }
    .detail-skeleton { display: block; border-radius: var(--radius-md); background: var(--surface-muted); }
    .detail-skeleton--title { inline-size: min(75%, 25rem); block-size: clamp(2.6rem, 6vw, 4.3rem); }
    .detail-skeleton--line { inline-size: min(90%, 33rem); block-size: .85rem; margin-block-start: .85rem; }
    .detail-skeleton--line:last-child { inline-size: min(65%, 24rem); }
  `],
})
export class DirectoryDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(PublicDirectoryData);
  protected readonly kind = this.route.snapshot.data['kind'] as DirectoryKind;
  protected readonly labels = directoryLabels[this.kind];
  protected readonly isPreview = this.data.mode === 'preview';
  protected readonly facilityKinds = facilityKinds;
  private readonly slug = toSignal(this.route.paramMap.pipe(map(params => params.get('slug') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('slug') ?? '',
  });

  private readonly previewRecord = computed(() => this.data.previewRows(this.kind).find(entry => entry.slug === (this.kind === 'facilities' && this.slug() === 'club-courts' ? 'tennis-court' : this.slug())));
  protected readonly detail = rxResource({
    params: () => !this.isPreview && this.slug() ? {
      slug: this.slug(), revision: this.data.catalogueRevision(),
      coachRevision: this.kind === 'coaches' ? this.data.coachRevision() : 0,
    } : undefined,
    stream: ({ params }) => this.data.detail(this.kind, params.slug),
  });
  protected readonly record = computed(() => this.isPreview ? this.previewRecord() : this.detail.hasValue() ? this.detail.value() : undefined);
  protected readonly error = computed(() => {
    if (this.isPreview && !this.previewRecord()) return new ApiError('not-found');
    const error = this.detail.error();
    return error ? normalizeApiError(error) : null;
  });
  protected readonly missing = computed(() => this.error()?.kind === 'not-found');

  private readonly sportId = computed(() => {
    const entry = this.record();
    return entry?.kind === 'sports' ? entry.id : undefined;
  });
  protected readonly programs = rxResource({
    params: () => this.sportId() ? { sport: this.sportId()!, revision: this.data.catalogueRevision() } : undefined,
    stream: ({ params }) => this.data.programs(params.sport),
  });
  protected readonly facilities = rxResource({
    params: () => this.sportId() ? { sport: this.sportId()!, revision: this.data.catalogueRevision() } : undefined,
    stream: ({ params }) => this.data.facilities(params.sport),
  });
  protected readonly coaches = rxResource({
    params: () => { const sport = this.sportId(); return sport ? { sport, revision: this.data.coachRevision() } : undefined; },
    stream: ({ params }) => this.data.coaches(params.sport),
  });
  protected readonly sportIndex = rxResource({
    params: () => {
      const entry = this.record();
      return entry && entry.kind !== 'sports' && entry.sportIds.length
        ? { id: entry.id, revision: this.data.catalogueRevision() } : undefined;
    },
    stream: () => this.data.sportsIndex(),
  });
  protected readonly associatedSports = computed(() => {
    const entry = this.record();
    return entry && entry.kind !== 'sports' && this.sportIndex.hasValue()
      ? this.sportIndex.value().filter(sport => entry.sportIds.includes(sport.id))
      : [];
  });
}
