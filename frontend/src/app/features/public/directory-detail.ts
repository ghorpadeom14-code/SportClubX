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
    .detail-section > .muted + .program-grid { margin-block-start: .75rem; }
    .program-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 25rem), 1fr));
      gap: .8rem; max-inline-size: 66rem; align-items: start;
    }
    .program-card { min-inline-size: 0; overflow: hidden; }
    .program-card:only-child { inline-size: min(100%, 42rem); }
    .program-card scx-coach-photo { max-block-size: 12rem; background: var(--surface-muted); }
    .program-copy { display: grid; gap: .45rem; padding: clamp(.8rem, 2vw, 1.15rem); min-inline-size: 0; }
    .program-copy h3 { font-size: clamp(1rem, 1.65vw, 1.25rem); line-height: 1.25; }
    .program-copy p { color: var(--ink-muted); font-size: .88rem; }
    .program-meta { display: flex; flex-wrap: wrap; gap: .35rem; margin-block-start: .15rem; }
    #programs > .text-link { margin-block-start: .5rem; }
    @media (min-width: 600px) {
      .program-card--media { display: grid; grid-template-columns: minmax(8rem, 2fr) minmax(0, 3fr); align-items: center; }
      .program-card scx-coach-photo { align-self: start; max-block-size: none; aspect-ratio: 4 / 3; }
    }
    @media (max-width: 640px) {
      .directory-detail-page { padding-block: .75rem 2rem; }
      .directory-detail-page .directory-header { margin-block: .2rem 1rem; padding: .9rem; }
      .directory-detail-page .directory-header h1 { margin-block: .15rem .4rem; font-size: clamp(2rem, 9vw, 2.8rem); }
      .directory-detail-page .directory-header .button { margin-block-start: .5rem; }
      .detail-section { margin-block-start: 1.1rem; }
      .detail-media { min-block-size: 0; }
      .detail-grid { gap: .6rem; }
      .detail-grid .fact { padding: .8rem; }
      .profile-grid .detail-image--portrait {
        inline-size: min(100%, clamp(10.5rem, 52vw, 14rem)); justify-self: center;
      }
      .facility-detail-grid .detail-image--facility { inline-size: min(100%, 22rem); justify-self: center; }
      .facility-detail-grid .detail-image--facility scx-coach-photo { aspect-ratio: 16 / 9; }
    }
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
