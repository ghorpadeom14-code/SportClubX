# Forest Volt design direction

The approved future design uses an original SportClubX mark, mature premium visual language, responsive mobile/tablet/desktop layout, and consistent light, dark and system themes across all portals. Phase 01 SCSS remains the working base. The Forest Volt tokens below are the Phase 03 target.

| Token | Value | Suggested role |
| --- | --- | --- |
| Midnight Forest | `#091918` | Dark background |
| Deep Forest | `#102A2A` | Dark surfaces and ink |
| Emerald Teal | `#267568` | Brand mid-tone and selected semantic accents |
| Electric Lime | `#C5F467` | High-energy accent, controlled against measured backgrounds |
| Graphite Green | `#263B36` | Secondary ink and separators |
| Soft Mint | `#DCEFE8` | Tinted surface |
| Mist White | `#F5F8F6` | Light background |
| Pure White | `#FFFFFF` | Raised light surface |

Use semantic tokens for surfaces, foregrounds, action, focus, warning, success and errors. Choose roles through contrast testing in each theme; avoid color-only status. Plus Jakarta Sans remains a proposed typeface. Phase 03 will review text sizes, chart labels, form controls, focus, spacing and accessible typography with realistic data densities. Target WCAG 2.2 AA and test keyboard, focus order, screen-reader interactions and touch equivalents.

Plan distinct public/authenticated layouts with shared tokens and consistent components. The original login and signup should feel familiar and efficient, with clear hierarchy and an accessible Google sign-in option once configured. Keep auth inputs readable, support paste and password managers, show field-level feedback and offer clearly labeled recovery and registration paths. Keep all sensitive workflow results grounded in backend state.
