import { Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { sportMedia } from '../../data-access/media/club-media';

@Component({
  selector: 'scx-club-about',
  imports: [RouterLink, ScrollReveal],
  styleUrl: './directory.scss',
  template: `
    <main id="main-content" tabindex="-1" class="container directory about-page">
      <section class="about-hero" aria-labelledby="about-title" scxScrollReveal>
        <div class="about-hero-copy">
          <p class="kicker">Beyond the Game</p>
          <h1 class="display-title" id="about-title">Find your place in the game.</h1>
          <p>SportClubX brings sports, playing spaces, coaching and club activities together. Explore what is available, choose how you want to take part, and keep your next step in view.</p>
          <div class="about-actions">
            <a class="button button--primary" routerLink="/sports">Explore sports</a>
            <a class="button button--outline" routerLink="/memberships">View memberships</a>
          </div>
        </div>
        <figure class="about-image media-skeleton">
          <img [src]="photo" alt="Football practice on a club pitch" width="760" height="500" loading="eager" decoding="async">
        </figure>
      </section>

      <section class="about-offerings" aria-labelledby="about-offerings-title" scxScrollReveal>
        <header class="section-header">
          <div><p class="kicker">One club, more ways to play</p><h2 class="display-title" id="about-offerings-title">Make room for your game.</h2></div>
          <p class="muted section-intro">Start with the activity that matters to you, then explore the people and spaces around it.</p>
        </header>
        <div class="three-grid">
          <article class="panel about-card">
            <span class="about-index" aria-hidden="true">01</span>
            <h3>Discover sports</h3>
            <p>Compare published sports and follow the programs connected to each one.</p>
            <a class="text-link" routerLink="/sports">Browse sports</a>
          </article>
          <article class="panel about-card">
            <span class="about-index" aria-hidden="true">02</span>
            <h3>Find your space</h3>
            <p>See facility details and use the Member portal to check current booking eligibility.</p>
            <a class="text-link" routerLink="/facilities">Explore facilities</a>
          </article>
          <article class="panel about-card">
            <span class="about-index" aria-hidden="true">03</span>
            <h3>Keep playing</h3>
            <p>Explore coaching profiles, membership information and published club events.</p>
            <a class="text-link" routerLink="/coaches">Meet the coaches</a>
          </article>
        </div>
      </section>

      <section class="about-next panel" aria-labelledby="about-next-title" scxScrollReveal>
        <div>
          <p class="kicker">Your next step</p>
          <h2 id="about-next-title">Ready to explore?</h2>
          <p class="muted">Browse current club information or get in touch to draft an enquiry.</p>
        </div>
        <div class="about-actions">
          <a class="button button--outline" routerLink="/events">View events</a>
          <a class="button button--primary" routerLink="/contact">Contact the club</a>
        </div>
      </section>
    </main>
  `,
})
export class ClubAbout {
  protected readonly photo = sportMedia.football.poster;
}

@Component({
  selector: 'scx-club-contact',
  imports: [RouterLink, ReactiveFormsModule, ScrollReveal],
  styleUrl: './directory.scss',
  template: `
    <main id="main-content" tabindex="-1" class="container directory">
      <header class="directory-header" scxScrollReveal>
        <p class="kicker">Start a conversation</p>
        <h1 class="display-title">Contact</h1>
        <p>Questions about taking part? Explore the club information below or prepare an enquiry draft. Contact details and online message delivery have not been published.</p>
      </header>
      <div class="detail-grid contact-layout">
        <section class="panel fact contact-options" aria-labelledby="contact-options-title" scxScrollReveal>
          <p class="kicker">Useful starting points</p>
          <h2 id="contact-options-title">Explore the club</h2>
          <p>These pages show the information currently available. Booking and registration actions continue through the Member portal when eligible.</p>
          <nav aria-label="Club information">
            <a class="text-link" routerLink="/memberships">Membership information</a>
            <a class="text-link" routerLink="/events">Events and registration</a>
            <a class="text-link" routerLink="/facilities">Facilities and booking</a>
          </nav>
          <p class="contact-unavailable">No public email address or phone number is available on this site.</p>
        </section>
        <section class="panel fact contact-form-panel" aria-labelledby="contact-form-title" scxScrollReveal [revealDelay]="70">
          <p class="kicker">No message is sent</p>
          <h2 id="contact-form-title">Draft an enquiry</h2>
          <p class="muted">Check your draft locally. Online contact submission is not connected.</p>
          <form class="contact-form" [formGroup]="form" (ngSubmit)="check()" novalidate>
            <label for="contact-name">Name</label>
            <input id="contact-name" class="control" autocomplete="name" formControlName="name" required maxlength="120"
              [attr.aria-invalid]="invalid('name')" [attr.aria-describedby]="invalid('name') ? 'name-error' : null" (input)="updateDraft()">
            @if (invalid('name')) { <p id="name-error" class="field-error">Enter your name.</p> }

            <label for="contact-email">Email</label>
            <input id="contact-email" class="control" type="email" autocomplete="email" formControlName="email" required maxlength="254"
              [attr.aria-invalid]="invalid('email')" [attr.aria-describedby]="invalid('email') ? 'email-error' : null" (input)="updateDraft()">
            @if (invalid('email')) { <p id="email-error" class="field-error">Enter a valid email address.</p> }

            <label for="contact-message">Message</label>
            <textarea id="contact-message" class="control" rows="5" formControlName="message" required maxlength="2000"
              [attr.aria-invalid]="invalid('message')" [attr.aria-describedby]="invalid('message') ? 'message-error' : null" (input)="updateDraft()"></textarea>
            @if (invalid('message')) { <p id="message-error" class="field-error">Enter a message of up to 2,000 characters.</p> }
            <button class="button button--primary" type="submit">Check draft</button>
            @if (checked()) {
              <p class="draft-status" role="status">Draft checked. Online submission is unavailable; your message was not sent.</p>
            }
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

  protected updateDraft(): void {
    this.checked.set(false);
  }

  protected check(): void {
    this.form.markAllAsTouched();
    this.checked.set(this.form.valid);
  }
}
