# Motion and interaction

Phase 03 uses a locally scoped hero spotlight, restrained hero entrance, subtle sport card hover, interactive disclosure and dialog transitions, form focus feedback, and color transitions on theme changes. The spotlight uses requestAnimationFrame and runs only for a fine hover pointer without reduced motion. Touch and keyboard interactions keep all primary actions independently available.

## Marquee

Two equal-width groups slide by one complete group width, so repetition loops without a gap. The pause button freezes the current position. Only one accessible text copy is present. Reduced motion replaces scrolling with static, wrapping text. [WCAG guidance for continuous motion](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

## Video-ready surfaces

`scx-video-background` keeps a responsive poster behind the media and content overlay. It supports ordered MP4/WebM sources, muted inline looping, pause and play, optional deferred loading, offscreen suspension, and a poster on load or error. Reduced motion prevents autoplay and leaves an explicit play option when sources exist. [MDN autoplay guidance](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)

The homepage and account panel currently use the track poster. Phase 04 preparation includes approving licensed sports clips, poster crops, mobile size and performance budgets, and a media sequence review. Multi-sport sequencing, particles, parallax, magnetic effects and global route choreography remain later-phase work.
