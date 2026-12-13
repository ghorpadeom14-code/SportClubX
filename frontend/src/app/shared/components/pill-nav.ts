import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, viewChild, viewChildren } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

export interface PillNavItem {
  readonly label: string;
  readonly value: string;
  readonly route?: string;
}

@Component({
  selector: 'scx-pill-nav',
  imports: [RouterLink],
  template: `
    <div #track class="pill-track" [class.sport-filters]="isFilter()" [attr.role]="isFilter() ? 'group' : null"
      [attr.aria-label]="label()">
      @if (!isFilter()) { <span class="pill-underlay" aria-hidden="true"></span> }
      @for (item of items(); track item.value) {
        @let active = item.value === activeValue();
        @if (item.route) {
          <a #pill class="chip" [class.selected]="active" [routerLink]="item.route"
            [attr.aria-current]="active ? 'page' : null">{{ item.label }}</a>
        } @else {
          <button #pill type="button" class="chip" [class.selected]="active" [value]="item.value"
            [attr.aria-pressed]="active" [attr.aria-controls]="controls()" (click)="selectionChange.emit(item.value)">{{ item.label }}</button>
        }
      }
      <span class="category-dot" aria-hidden="true"></span>
    </div>
  `,
  styleUrl: './pill-nav.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PillNavComponent {
  readonly items = input.required<readonly PillNavItem[]>();
  readonly selected = input<string>();
  readonly label = input<string>();
  readonly controls = input<string>();
  readonly selectionChange = output<string>();
  protected readonly isFilter = computed(() => this.selected() !== undefined);
  private readonly router = inject(Router);
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly pills = viewChildren<ElementRef<HTMLElement>>('pill');

  protected readonly activeValue = computed(() => {
    if (this.isFilter()) return this.selected();
    this.router.lastSuccessfulNavigation();
    return this.items().find(item => item.route && this.router.isActive(item.route, {
      paths: item.route === '/' ? 'exact' : 'subset', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored',
    }))?.value;
  });

  constructor() {
    afterRenderEffect({
      mixedReadWrite: onCleanup => {
        const track = this.track().nativeElement;
        const pills = this.pills();
        const index = this.items().findIndex(item => item.value === this.activeValue());
        const active = pills[index]?.nativeElement;
        const positionDot = () => {
          track.toggleAttribute('data-selected', !!active);
          if (!active) return;
          track.style.setProperty('--pill-start', active.offsetLeft + 'px');
          track.style.setProperty('--pill-width', active.offsetWidth + 'px');
          track.style.setProperty('--category-dot-x', (active.offsetLeft + active.offsetWidth / 2) + 'px');
        };

        positionDot();
        if (active && typeof ResizeObserver !== 'undefined') {
          const resize = new ResizeObserver(positionDot);
          pills.forEach(pill => resize.observe(pill.nativeElement));
          onCleanup(() => resize.disconnect());
        }
      },
    });
  }
}
