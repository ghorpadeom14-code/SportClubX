# Motion and interaction

Approved future effects include cinematic and sport-specific video backgrounds, an interactive cursor spotlight, subtle card tilt, magnetic-button feedback, parallax and scroll-driven motion, and smooth page transitions. Preserve access, focus, text contrast and form entry on every surface. Use motion to signal state or orientation where possible.

| Surface | Planned treatment |
| --- | --- |
| Public home and sport pages | Cinematic arena or featured sport footage with approved poster and readable overlay. |
| Authentication | Optimized sports photography with a stable, high-contrast form area. |
| Member | restrained athletic or track-inspired movement in non-critical areas. |
| Admin | subtle grid or ambient surface motion; prioritize table and form readability. |
| Super Admin | low-motion feedback on dashboards and controls, with stable labels and values. |

Use fine-pointer and hover capability checks for spotlight, tilt and magnetic animation. Preserve target position and click area. Touch devices use visible pressed states or static feedback, and keyboard uses language and focus styling. Provide system reduced-motion support, in-product pause for background media and motion preference persistence. Prefer transform/opacity, suspend offscreen effects and disable them in inactive tabs. If motion assets fail or data/memory constraints apply, show the static fallback with the same information.

Muted autoplay is allowed for approved decorative video only with visible pause/play, a static poster and fallback. Skip autoplay for reduced motion and offer intentional playback where appropriate. Key status changes, form errors, schedules and financial data remain legible at rest. Phase 03 should prototype the simplest accessible behavior first and budget media, transitions and JS together.
