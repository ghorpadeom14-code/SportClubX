import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { normalizeApiError } from '../../data-access/api/api-error';
import { VideoBackground } from '../../shared/motion/video-background';
import { Icon } from '../../shared/ui/icon';
import { PreviewState } from '../../shared/ui/preview-state';
import { PublicDirectoryData, directoryLabels, facilityKinds, type DirectoryKind } from './directory-data';

@Component({
  selector: 'scx-directory-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, VideoBackground, Icon, PreviewState],
  providers: [PublicDirectoryData],
  templateUrl: './directory-detail.html',
  styleUrl: './directory.scss',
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

  protected readonly detail = rxResource({
    params: () => this.slug() || undefined,
    stream: ({ params }) => this.data.detail(this.kind, params),
  });
  protected readonly record = computed(() => this.detail.hasValue() ? this.detail.value() : undefined);
  protected readonly error = computed(() => {
    const error = this.detail.error();
    return error ? normalizeApiError(error) : null;
  });
  protected readonly missing = computed(() => this.error()?.kind === 'not-found');

  private readonly sportId = computed(() => {
    const entry = this.record();
    return entry?.kind === 'sports' ? entry.id : undefined;
  });
  protected readonly programs = rxResource({
    params: this.sportId,
    stream: ({ params }) => this.data.programs(params),
  });
  protected readonly facilities = rxResource({
    params: this.sportId,
    stream: ({ params }) => this.data.facilities(params),
  });
  protected readonly coaches = rxResource({
    params: this.sportId,
    stream: ({ params }) => this.data.coaches(params),
  });
  protected readonly sportIndex = rxResource({
    params: () => {
      const entry = this.record();
      return entry && entry.kind !== 'sports' && entry.sportIds.length ? entry.id : undefined;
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
