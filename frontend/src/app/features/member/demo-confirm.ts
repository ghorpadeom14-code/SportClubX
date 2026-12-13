import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { Dialog } from '../../shared/ui/dialog';
import { ToastService } from '../../shared/ui/toast';

@Component({
  selector: 'scx-demo-confirm',
  imports: [Dialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <scx-dialog #dialog [title]="title()" description="This action changes the sample workspace in this tab.">
      @if (message()) { <p role="alert" class="error">{{ message() }}</p> }
      <div class="actions">
        <button type="button" class="button button--outline" (click)="dialog.close()">Back</button>
        <button type="button" class="button button--primary" (click)="confirm()">Confirm</button>
      </div>
    </scx-dialog>
  `,
  styles: [`.actions { display:flex; flex-wrap:wrap; gap:.6rem; margin-top:1rem; } .error { color:var(--danger); margin-top:.7rem; }`],
})
export class DemoConfirm {
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly toast = inject(ToastService);
  private action: (() => string | null) | null = null;
  protected readonly title = signal('Confirm demo action');
  protected readonly message = signal('');

  open(title: string, action: () => string | null): void {
    this.title.set(title);
    this.message.set('');
    this.action = action;
    this.dialog().open();
  }

  protected confirm(): void {
    if (!this.action) return;
    const error = this.action();
    if (error) {
      this.message.set(error);
      return;
    }
    this.action = null;
    this.dialog().close();
    this.toast.show('Demo changes saved.', 'success');
  }
}
