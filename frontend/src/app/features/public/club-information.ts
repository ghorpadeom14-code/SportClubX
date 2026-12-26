import { Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';

@Component({
  selector: 'scx-club-about',
  imports: [RouterLink, ScrollReveal],
  styleUrl: './directory.scss',
  template: `
    <main id="main-content" tabindex="-1" class="container directory">
      <header class="directory-header" scxScrollReveal>
        <p class="kicker">Beyond the Game</p>
        <h1 class="display-title">About SportClubX</h1>
        <p>SportClubX brings courts, training and club life together. Start a new sport, build your skills or make time for a match with friends.</p>
      </header>
      <section class="panel fact" scxScrollReveal>
        <h2>Space for every kind of athlete</h2>
        <p>Explore the sports, playing spaces and coaching that make up the SportClubX experience.</p>
        <a class="text-link" routerLink="/sports">Explore sports</a>
        <a class="text-link" routerLink="/facilities">Explore facilities</a>
        <a class="text-link" routerLink="/coaches">Explore coaching</a>
      </section>
    </main>
  `,
})
export class ClubAbout {}

@Component({
  selector: 'scx-club-contact',
  imports: [RouterLink, ReactiveFormsModule, ScrollReveal],
  styleUrl: './directory.scss',
  styles: ['form { display: grid; gap: .8rem; } label { display: grid; gap: .2rem; } form button { justify-self: start; } .field-error { color: var(--danger); }'],
  template: `
    <main id="main-content" tabindex="-1" class="container directory">
      <header class="directory-header" scxScrollReveal>
        <h1 class="display-title">Contact</h1>
        <p>Club contact details and online submissions are pending. You can check a draft enquiry below.</p>
      </header>
      <div class="detail-grid">
        <section class="panel fact" scxScrollReveal>
          <h2>Club enquiries</h2>
          <p>For plan details, see the <a routerLink="/memberships">membership comparison</a>. Event listings show published registration information when available.</p>
          <a routerLink="/events" class="text-link">Browse events</a>
        </section>
        <section class="panel fact" scxScrollReveal [revealDelay]="70">
          <h2>Draft an enquiry</h2>
          <form [formGroup]="form" (ngSubmit)="check()" novalidate>
            <label>Name <input class="control" autocomplete="name" formControlName="name" required maxlength="120"
              [attr.aria-invalid]="invalid('name')" [attr.aria-describedby]="invalid('name') ? 'name-error' : null"></label>
            @if (invalid('name')) { <p id="name-error" class="field-error">Enter your name.</p> }
            <label>Email <input class="control" type="email" autocomplete="email" formControlName="email" required maxlength="254"
              [attr.aria-invalid]="invalid('email')" [attr.aria-describedby]="invalid('email') ? 'email-error' : null"></label>
            @if (invalid('email')) { <p id="email-error" class="field-error">Enter a valid email address.</p> }
            <label>Message <textarea class="control" rows="5" formControlName="message" required maxlength="2000"
              [attr.aria-invalid]="invalid('message')" [attr.aria-describedby]="invalid('message') ? 'message-error' : null"></textarea></label>
            @if (invalid('message')) { <p id="message-error" class="field-error">Enter a message of up to 2,000 characters.</p> }
            <button class="button button--primary" type="submit">Check draft</button>
            <p role="status">{{ checked() ? 'Draft checked. Online submission is unavailable.' : '' }}</p>
          </form>
        </section>
      </div>
    </main>
  `,
})
export class ClubContact {
  protected readonly checked = signal(false);
  protected readonly form = new FormGroup({
    name: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]),
    email: new FormControl('', [Validators.required, Validators.email, Validators.maxLength(254)]),
    message: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(2000)]),
  });

  protected invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.touched && control.invalid;
  }

  protected check(): void {
    this.form.markAllAsTouched();
    this.checked.set(this.form.valid);
  }
}
