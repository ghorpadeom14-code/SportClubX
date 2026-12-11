# Phase 04A · Cinematic media checkpoint

The Forest Volt homepage plays a short edited loop with real football, basketball and tennis footage. Desktop sign-in, signup and password recovery use the same loop in the split-screen media panel. Phones use a lighter homepage rendition and a static account poster, including short touch viewports in landscape. The existing card artwork, typography, marquee, routes and Django endpoint remain available.

## Local assets

Numbers are file sizes in bytes. Encodings are VP9 WebM and H.264 MP4 at 24 fps. FFmpeg stream inspection confirmed that the files have no audio tracks.

| Rendition | Size and duration | WebM bytes | MP4 bytes |
| --- | --- | ---: | ---: |
| `videos/club-montage` | 1280 × 720, 9.21 s | 1,722,843 | 1,787,212 |
| `videos/club-montage-mobile` | 480 × 640, 9.21 s | 531,428 | 417,669 |
| `videos/tennis-practice` | 768 × 432, 5.58 s | 241,199 | 254,802 |
| `videos/basketball-practice` | 768 × 432, 5.58 s | 395,694 | 444,453 |
| `videos/football-practice` | 768 × 432, 5.58 s | 841,986 | 729,167 |

`images/backgrounds/track-hero-desktop.webp` is 61,492 bytes. `images/backgrounds/track-hero-mobile.webp` is 35,194 bytes. They are responsive derivatives of SportClubX’s original artwork and match the opening and closing frames of the montage. [Source credits, licenses, edits and mapping](ASSETS.md)

## Playback, accessibility and performance

- Video is decorative. Headlines, labels, forms, navigation and sport details remain independently usable. Playback controls have explicit accessible names and descriptions, visible focus, and 44 px targets.
- The selected local rendition is requested only when playback is eligible. Offscreen and hidden-tab playback pauses. A sport detail dialog pauses the underlying homepage and releases its own media when dismissed. Save Data where reported and reduced motion require explicit Play. Mobile account routes never request a background video.
- The backdrop holds its layout while the poster and video load. On rejection it retains the poster and exposes Play. WebM errors can advance to MP4. If both fail, the poster remains and Retry is offered.
- MP4 files use fast start and are served as static files separate from the JavaScript bundle. Production hosting should preserve byte ranges, correct media MIME types and cache versioned files. File sizes and request ordering here come from the local build. Real-world latency, CDN cache hit rates and battery impact require deployment and physical-device validation.

## Playback gallery

[Desktop homepage](screenshots/phase04a-hero-playing.jpg) · [Mobile homepage](screenshots/phase04a-mobile-playing.jpg) · [Desktop sign-in](screenshots/phase04a-auth-playing.jpg) · [Mobile account poster](screenshots/phase04a-auth-mobile-poster.jpg)

The Angular production build passed at 276.23 kB initial raw size (74.94 kB estimated transfer). All 23 Angular tests, Django’s system check and both Django health tests passed. Chrome covered eight routes at 320, 375, 430, 768, 1024, 1440 and 1920 px, plus 844 × 390 landscape. The browser verified Light, Dark and System appearance, touch and keyboard media controls, marquee behavior, and no horizontal overflow or console errors.

See [Testing](TESTING.md) for the reproducible Angular and Chrome test commands. Chrome emulates viewport and touch behavior on Windows. Mobile Safari and physical-device performance remain release checks.

## Phase 04B starting point

Use the typed media registry and retain the verified poster, pause and reduced-motion behavior. If the club needs custom imagery, replace the montage with commissioned or client-cleared footage. Additional motion should reuse the existing controls and be tested against a measurable mobile budget. Account and booking backends remain separate work.

## Files

18 modified and 19 created.

```text
Modified docs/ASSETS.md
Modified docs/DESIGN.md
Modified docs/MOTION.md
Modified docs/TESTING.md
Modified frontend/src/app/features/authentication/auth-page.html
Modified frontend/src/app/features/authentication/auth-page.scss
Modified frontend/src/app/features/authentication/auth-page.ts
Modified frontend/src/app/features/public/home-page.html
Modified frontend/src/app/features/public/home-page.scss
Modified frontend/src/app/features/public/home-page.ts
Modified frontend/src/app/features/public/public-preview.ts
Modified frontend/src/app/features/public/sport-card.ts
Modified frontend/src/app/shared/motion/video-background.spec.ts
Modified frontend/src/app/shared/motion/video-background.ts
Modified frontend/src/app/shared/ui/dialog.ts
Modified frontend/src/index.html
Modified scripts/verify-visual.cjs
Modified scripts/visual-scenarios.cjs
Created  docs/PHASE_04A.md
Created  docs/screenshots/phase04a-auth-mobile-poster.jpg
Created  docs/screenshots/phase04a-auth-playing.jpg
Created  docs/screenshots/phase04a-hero-playing.jpg
Created  docs/screenshots/phase04a-mobile-playing.jpg
Created  frontend/public/images/backgrounds/track-hero-desktop.webp
Created  frontend/public/images/backgrounds/track-hero-mobile.webp
Created  frontend/public/videos/basketball-practice.mp4
Created  frontend/public/videos/basketball-practice.webm
Created  frontend/public/videos/club-montage-mobile.mp4
Created  frontend/public/videos/club-montage-mobile.webm
Created  frontend/public/videos/club-montage.mp4
Created  frontend/public/videos/club-montage.webm
Created  frontend/public/videos/football-practice.mp4
Created  frontend/public/videos/football-practice.webm
Created  frontend/public/videos/tennis-practice.mp4
Created  frontend/public/videos/tennis-practice.webm
Created  frontend/src/app/data-access/media/club-media.ts
Created  scripts/video-scenarios.cjs
```
