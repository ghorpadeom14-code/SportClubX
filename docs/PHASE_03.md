# Phase 03 · Visual checkpoint

Phase 03 delivers the original Forest Volt brand, public homepage, account form prototypes and three portal shells. The Angular interface remains independent of the Phase 01 Django health API. Designs, asset details and the media handoff are in [Design](DESIGN.md), [Assets](ASSETS.md) and [Motion](MOTION.md).

## Route preview

| Route | Phase 03 experience |
| --- | --- |
| `/` | Cinematic track poster, responsive navigation, pausable marquee, filtered sports, facilities and coaching previews, tier previews, illustrative events, club purpose and signup CTA |
| `/auth`, `/auth/sign-in` | Sign-in form preview with accessible validation, password visibility and Google information dialog |
| `/auth/register`, `/auth/forgot-password` | Signup and recovery prototypes with frontend-only validation |
| `/member` | Member overview, sport and reservation sections, membership and account previews |
| `/admin` | Operations overview, scheduling, member, facility and account previews |
| `/super-admin` | Governance overview, analytics, staff access and audit previews |
| `/not-found` | Branded missing-page state and return link |

The shared components include the theme control, SVG icon and logo, native button styling, field wrapper, select and checkbox styling, dialog, tabs, dismissible notice, empty state, stat cards, sports and membership cards, coaching and facility editorial previews, marquee and video backdrop. Public and mobile navigation point to working sections or prototypes.

## Browser gallery

| View | Phase 02 | Phase 03 |
| --- | --- | --- |
| Homepage desktop | [Before · 1440 px](screenshots/phase02-desktop.jpg) | [After · 1440 px](screenshots/phase03-desktop.jpg) · [Featured sports](screenshots/phase03-sports-desktop.jpg) |
| Homepage mobile | [Before · 390 px](screenshots/phase02-mobile.jpg) | [After · 390 px](screenshots/phase03-mobile.jpg) |
| Account forms | Phase 02 route shell | [Desktop sign-in](screenshots/phase03-sign-in-desktop.jpg) · [Mobile signup](screenshots/phase03-signup-mobile.jpg) |
| Portals | Phase 02 route shells | [Member](screenshots/phase03-member-desktop.jpg) · [Member dark](screenshots/phase03-member-dark.jpg) · [Admin](screenshots/phase03-admin-desktop.jpg) · [Super Admin](screenshots/phase03-super-admin-desktop.jpg) |

## Verification and handoff

The Angular production build passed at 276.18 kB initial raw size (74.89 kB estimated transfer), with all 17 Angular tests passing. Django’s system check and both health tests passed. Chrome completed the route, keyboard, contrast, motion and responsive checks without console errors. A synthetic WebM played and looped in Chrome, and invalid video fell back to the poster.

See [Testing](TESTING.md) for the production-build Chrome checks and commands. Responsive coverage includes 320, 375, 430, 768, 1024, 1440 and 1920 px plus 844 × 390 landscape. The design supports keyboard menus, visible focus, theme persistence, light/dark contrast, a reduced-motion alternative and controls for the moving marquee and video. Live authentication, connected payments and real portal records remain future implementation work.

Approved production sports footage is the input for Phase 04 motion planning. Prepare licensed, poster-matched clips and define mobile encoding and performance budgets before multi-sport sequencing. No runtime or development package was added.

## Phase 03 files

24 modified and 65 created.

```text
Modified README.md
Modified docs/ARCHITECTURE.md
Modified docs/ASSETS.md
Modified docs/DESIGN.md
Modified docs/MOTION.md
Modified docs/ROADMAP.md
Modified docs/TESTING.md
Modified frontend/src/app/app.config.ts
Modified frontend/src/app/app.html
Modified frontend/src/app/app.routes.spec.ts
Modified frontend/src/app/app.scss
Modified frontend/src/app/app.ts
Modified frontend/src/app/features/admin/admin.routes.ts
Modified frontend/src/app/features/authentication/authentication.routes.ts
Modified frontend/src/app/features/member/member.routes.ts
Modified frontend/src/app/features/public/public.routes.ts
Modified frontend/src/app/features/super-admin/super-admin.routes.ts
Modified frontend/src/app/shared/components/feedback/route-shell.ts
Modified frontend/src/index.html
Modified frontend/src/styles.scss
Modified frontend/src/styles/base/_document.scss
Modified frontend/src/styles/motion/_preferences.scss
Modified frontend/src/styles/themes/_theme.scss
Modified frontend/src/styles/tokens/_foundation.scss
Created  docs/PHASE_03.md
Created  docs/screenshots/phase02-desktop.jpg
Created  docs/screenshots/phase02-mobile.jpg
Created  docs/screenshots/phase03-admin-desktop.jpg
Created  docs/screenshots/phase03-desktop.jpg
Created  docs/screenshots/phase03-member-dark.jpg
Created  docs/screenshots/phase03-member-desktop.jpg
Created  docs/screenshots/phase03-mobile.jpg
Created  docs/screenshots/phase03-sign-in-desktop.jpg
Created  docs/screenshots/phase03-signup-mobile.jpg
Created  docs/screenshots/phase03-sports-desktop.jpg
Created  docs/screenshots/phase03-super-admin-desktop.jpg
Created  frontend/public/brand/sportclubx-horizontal.svg
Created  frontend/public/brand/sportclubx-on-dark.svg
Created  frontend/public/brand/sportclubx-symbol.svg
Created  frontend/public/favicon.svg
Created  frontend/public/fonts/barlow-condensed-700.woff2
Created  frontend/public/fonts/barlow-condensed-800.woff2
Created  frontend/public/fonts/barlow-condensed-OFL.txt
Created  frontend/public/fonts/plus-jakarta-sans-OFL.txt
Created  frontend/public/fonts/plus-jakarta-sans.woff2
Created  frontend/public/images/backgrounds/track-hero.jpg
Created  frontend/public/images/coaches/training.jpg
Created  frontend/public/images/facilities/club-courts.jpg
Created  frontend/public/images/sports/basketball.jpg
Created  frontend/public/images/sports/football.jpg
Created  frontend/public/images/sports/tennis.jpg
Created  frontend/src/app/core/theme/theme.spec.ts
Created  frontend/src/app/core/theme/theme.ts
Created  frontend/src/app/features/authentication/auth-page.html
Created  frontend/src/app/features/authentication/auth-page.scss
Created  frontend/src/app/features/authentication/auth-page.ts
Created  frontend/src/app/features/public/editorial-card.ts
Created  frontend/src/app/features/public/home-page.html
Created  frontend/src/app/features/public/home-page.scss
Created  frontend/src/app/features/public/home-page.ts
Created  frontend/src/app/features/public/membership-card.ts
Created  frontend/src/app/features/public/public-layout.html
Created  frontend/src/app/features/public/public-layout.scss
Created  frontend/src/app/features/public/public-layout.ts
Created  frontend/src/app/features/public/public-preview.ts
Created  frontend/src/app/features/public/sport-card.ts
Created  frontend/src/app/layouts/portal-previews.ts
Created  frontend/src/app/layouts/portal-profile.scss
Created  frontend/src/app/layouts/portal-profile.ts
Created  frontend/src/app/layouts/portal-shell.html
Created  frontend/src/app/layouts/portal-shell.scss
Created  frontend/src/app/layouts/portal-shell.ts
Created  frontend/src/app/shared/motion/spotlight.ts
Created  frontend/src/app/shared/motion/tagline-marquee.spec.ts
Created  frontend/src/app/shared/motion/tagline-marquee.ts
Created  frontend/src/app/shared/motion/video-background.spec.ts
Created  frontend/src/app/shared/motion/video-background.ts
Created  frontend/src/app/shared/ui/brand-logo.ts
Created  frontend/src/app/shared/ui/dialog.ts
Created  frontend/src/app/shared/ui/form-field.ts
Created  frontend/src/app/shared/ui/icon.ts
Created  frontend/src/app/shared/ui/notice.ts
Created  frontend/src/app/shared/ui/preview-state.ts
Created  frontend/src/app/shared/ui/stat-card.ts
Created  frontend/src/app/shared/ui/tabs.ts
Created  frontend/src/app/shared/ui/theme-control.ts
Created  frontend/src/styles/components/_controls.scss
Created  scripts/verify-visual.cjs
Created  scripts/visual-scenarios.cjs
```
