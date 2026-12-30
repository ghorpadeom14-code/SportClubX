import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injectable, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';

interface CredentialResponse { credential?: string; state?: string }
interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: CredentialResponse) => void; ux_mode: 'popup' }): void;
  renderButton(host: HTMLElement, options: {
    type: 'standard'; theme: 'outline'; size: 'large'; width: string;
    text: 'signin_with' | 'signup_with'; state: string;
  }): void;
}
type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleIdentity } } };
// The rendered GIS iframe extends 10px beyond each edge of the requested button.
const googleFrameAllowance = 20;

@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private readonly document = inject(DOCUMENT);
  readonly clientId = this.document.querySelector('meta[name="sportclubx-google-client-id"]')?.getAttribute('content')?.trim() ?? '';
  private readonly callbacks = new Map<string, (credential: string) => void>();
  private sdk?: Promise<GoogleIdentity>;
  private initialized = false;
  private sequence = 0;

  mount(host: HTMLElement, text: 'signin_with' | 'signup_with', onCredential: (credential: string) => void,
        onReady: () => void, onError: () => void): () => void {
    const state = 'sportclubx-google-' + ++this.sequence;
    this.callbacks.set(state, onCredential);
    let observer: ResizeObserver | undefined;
    let renderedWidth = 0;
    this.load().then(sdk => {
      if (!this.callbacks.has(state)) return;
      if (!this.initialized) {
        sdk.initialize({
          client_id: this.clientId, ux_mode: 'popup',
          callback: response => {
            if (response.state && response.credential) this.callbacks.get(response.state)?.(response.credential);
          },
        });
        this.initialized = true;
      }
      const render = () => {
        if (!this.callbacks.has(state)) return;
        const width = Math.min(400, host.clientWidth - googleFrameAllowance);
        if (width <= 0 || width === renderedWidth) return;
        renderedWidth = width;
        host.replaceChildren();
        try {
          sdk.renderButton(host, { type: 'standard', theme: 'outline', size: 'large', width: String(width), text, state });
          onReady();
        } catch {
          host.replaceChildren();
          onError();
        }
      };
      render();
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(render);
        observer.observe(host);
      }
    }).catch(() => {
      if (this.callbacks.has(state)) onError();
    });
    return () => {
      observer?.disconnect();
      this.callbacks.delete(state);
      host.replaceChildren();
    };
  }

  private load(): Promise<GoogleIdentity> {
    if (this.sdk) return this.sdk;
    const window = this.document.defaultView as GoogleWindow | null;
    const existing = window?.google?.accounts?.id;
    if (existing) return Promise.resolve(existing);
    this.sdk = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      const complete = (sdk?: GoogleIdentity) => {
        clearTimeout(timer);
        script.onload = null;
        script.onerror = null;
        if (sdk) resolve(sdk);
        else {
          script.remove();
          reject(new Error('Google Sign-In could not load.'));
        }
      };
      const timer = setTimeout(() => complete(), 12_000);
      script.onload = () => complete(window?.google?.accounts?.id);
      script.onerror = () => complete();
      this.document.head.append(script);
    }).catch(error => {
      this.sdk = undefined;
      throw error;
    });
    return this.sdk;
  }
}

@Component({
  selector: 'scx-google-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (service.clientId) {
      <div #host class="google-button" [attr.inert]="disabled() ? '' : null"></div>
      @if (status() === 'loading') { <p class="muted" role="status">Loading Google Sign-In…</p> }
      @if (status() === 'error') {
        <p class="muted" role="status">Google Sign-In could not load. You can still use email.</p>
        <button type="button" class="button button--outline button--small" (click)="render()">Retry Google Sign-In</button>
      }
    } @else {
      <p class="muted">Google Sign-In is unavailable. Use your email to continue.</p>
    }
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    .google-button { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; inline-size: 100%; }
  `],
})
export class GoogleSignIn {
  readonly disabled = input(false);
  readonly signup = input(false);
  readonly credential = output<string>();
  protected readonly service = inject(GoogleIdentityService);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');
  private cleanup?: () => void;

  constructor() {
    afterNextRender(() => this.render());
    inject(DestroyRef).onDestroy(() => this.cleanup?.());
  }

  protected render(): void {
    const host = this.host()?.nativeElement;
    if (!host) return;
    this.cleanup?.();
    this.status.set('loading');
    this.cleanup = this.service.mount(host, this.signup() ? 'signup_with' : 'signin_with',
      credential => { if (!this.disabled()) this.credential.emit(credential); },
      () => this.status.set('ready'), () => this.status.set('error'));
  }
}
