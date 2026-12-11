import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { ThemeControl } from '../../shared/ui/theme-control';

@Component({
  selector: 'scx-public-layout',
  imports: [RouterLink, RouterOutlet, BrandLogo, Dialog, Icon, ThemeControl],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayout {
  protected readonly links = [
    { href: '#sports', label: 'Sports' }, { href: '#facilities', label: 'Facilities' },
    { href: '#membership', label: 'Membership' }, { href: '#coaches', label: 'Coaches' },
    { href: '#events', label: 'Events' }, { href: '#purpose', label: 'Our Purpose' },
  ];
}
