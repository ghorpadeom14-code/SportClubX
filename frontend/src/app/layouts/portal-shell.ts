import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogo } from '../shared/ui/brand-logo';
import { Dialog } from '../shared/ui/dialog';
import { Icon } from '../shared/ui/icon';
import { PreviewState } from '../shared/ui/preview-state';
import { StatCard } from '../shared/ui/stat-card';
import { Tabs } from '../shared/ui/tabs';
import { ThemeControl } from '../shared/ui/theme-control';
import { PortalProfile } from './portal-profile';
import { PortalKind, portalPreviews } from './portal-previews';

@Component({
  selector: 'scx-portal-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BrandLogo, Dialog, Icon, PreviewState, StatCard, Tabs, ThemeControl, PortalProfile],
  templateUrl: './portal-shell.html',
  styleUrl: './portal-shell.scss',
})
export class PortalShell {
  readonly portalKind = input.required<PortalKind>();
  protected readonly config = computed(() => portalPreviews[this.portalKind()]);
  protected readonly sectionId = signal('overview');
  protected readonly selected = computed(() =>
    this.config().items.find(item => item.id === this.sectionId()) ?? this.config().items[0],
  );
  protected readonly tabs = [{ id: 'activity', label: 'Recent activity' }, { id: 'updates', label: 'Updates' }];
  protected readonly focusTab = signal('activity');

  protected choose(sectionId: string): void {
    this.sectionId.set(sectionId);
  }
}
