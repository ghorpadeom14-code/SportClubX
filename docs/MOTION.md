# Motion and interaction

Phase 03 uses a locally scoped hero spotlight, restrained hero entrance, subtle sport card hover, interactive disclosure and dialog transitions, form focus feedback, and color transitions on theme changes. The spotlight uses requestAnimationFrame and runs only for a fine hover pointer without reduced motion. Touch and keyboard interactions keep all primary actions independently available.

## Marquee

Two equal-width groups slide by one complete group width, so repetition loops without a gap. The pause button freezes the current position. Only one accessible text copy is present. Reduced motion replaces scrolling with static, wrapping text. [WCAG guidance for continuous motion](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

## Video-ready surfaces

`scx-video-background` keeps a responsive poster behind the media and content overlay. It supports ordered MP4/WebM sources, muted inline looping, pause and play, optional deferred loading, offscreen suspension, and a poster on load or error. Reduced motion prevents autoplay and leaves an explicit play option when sources exist. [MDN autoplay guidance](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)

The homepage plays one edited, silent loop using real football, basketball and tennis footage. Desktop account panels share that loop and retain a separate form region. Mobile account panels use the lighter poster. Sports keep photographs on the cards and offer playback on demand inside detail dialogs. Opening a sport detail pauses the homepage loop until the dialog closes. The player pauses offscreen or when the tab is hidden, preserves explicit pause, and releases the media when the view closes. Where the browser reports reduced data, it waits for Play before requesting a video. See [Assets](ASSETS.md) for credits and formats. Scene selection, particles, parallax, magnetic effects and global route choreography are later-phase work.
