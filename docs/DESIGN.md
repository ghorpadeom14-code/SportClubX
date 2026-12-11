# Forest Volt brand and visual system

**SportClubX · Beyond the Game.**

Phase 03 ships the public homepage, account prototypes and visual shells for Member, Admin and Super Admin. It uses the existing server-independent Angular routing foundation. Development-labelled catalogue sections and portal states use representative copy, with no live club or financial metrics.

## Brand assets

The original monogram combines two stepped diagonal track shapes with a continuous crossing stroke. Its negative space separates the lanes so the mark stays legible at small sizes. A custom vector wordmark accompanies the symbol. No image or typeface is embedded in the SVG wordmark.

| Asset | Geometry and intended use |
| --- | --- |
| `sportclubx-horizontal.svg` | 175 × 48 viewBox. Forest ink and teal mark for light surfaces. Use at 112 px wide or more. |
| `sportclubx-on-dark.svg` | Same viewBox, Pure White text with Electric Lime accents. Use on dark or photographic surfaces. |
| `sportclubx-symbol.svg` | 48 × 48 viewBox. Electric Lime for dark environments. Prefer 24 px or larger. |
| `favicon.svg` | Square with a Midnight Forest tile and inset mark. |

Allow about one quarter of the logo height as clear space around the visible mark. Preserve the viewBox aspect ratio and choose the appropriate background rendition. The Angular `scx-brand` component supports theme-aware, forced-dark and symbol display. [Brand assets](../frontend/public/brand/)

## Locked foundation tokens

| Colour | Hex | Application |
| --- | --- | --- |
| Midnight Forest | `#091918` | Dark base and action foreground |
| Deep Forest | `#102A2A` | Dark surfaces and light-theme heading ink |
| Emerald Teal | `#267568` | Light-theme links and accents |
| Electric Lime | `#C5F467` | Primary CTAs, marquee and selected dark-theme accents |
| Graphite Green | `#263B36` | Supporting dark surfaces |
| Soft Mint | `#DCEFE8` | Tonal surfaces and text on dark media |
| Mist White | `#F5F8F6` | Light canvas and dark-theme ink |
| Pure White | `#FFFFFF` | Raised light surfaces |

Components consume semantic variables for page, surface, ink, muted text, borders, accent, focus, disabled, hover, success, warning and danger. Light, Dark and System are persisted as a local display preference only. System responds to the current OS setting. Cinematic areas use a dark scoped treatment and tested text colours in all modes.

Plus Jakarta Sans provides variable interface typography. Barlow Condensed 700 and 800 provide editorial headings. Local WOFF2 files and licenses ship with the app. Fluid heading sizes, content widths, spacing, radius and shadows are shared from the token stylesheet. [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans) · [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed)

## Components and interaction

Native links, buttons, forms, selects, checkboxes, disclosure and dialogs provide the base semantics. Angular supplies reusable logo, icon, theme, field wrapper, dialog, tabs, notice, sport card, membership card, stat card and empty-state components. The public sport filter, portal tabs, preview dialogs, form validation and password toggle have working frontend behavior. The portal overview shares widgets while giving each role a distinct editorial treatment.

Phase 04A keeps the same Forest Volt layout, marquee and typography while introducing edited video behind the homepage headline and desktop account panel. Matching poster crops and the existing dark overlays preserve the composition during loads, pauses and failures. A small head script applies saved appearance before Angular starts, and the System theme continues to follow OS changes. [Motion](MOTION.md) describes playback and fallbacks. [Testing](TESTING.md) describes the responsive and keyboard checks.
