import { Directive, input, linkedSignal } from '@angular/core';

@Directive({
  selector: 'img[scxImageFallback]',
  host: {
    '[style.visibility]': 'failed() ? "hidden" : null',
    '(error)': 'failed.set(true)',
  },
})
export class ImageFallback {
  readonly scxImageFallback = input.required<string>();
  protected readonly failed = linkedSignal({
    source: this.scxImageFallback,
    computation: () => false,
  });
}
