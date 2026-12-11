# Assets and media

## Delivered files

| Path under `frontend/public/` | Source and use |
| --- | --- |
| `brand/sportclubx-horizontal.svg`, `brand/sportclubx-on-dark.svg`, `brand/sportclubx-symbol.svg`, `favicon.svg` | Original hand-authored vector identity. See [Design](DESIGN.md) for geometry and minimum sizes. |
| `images/backgrounds/track-hero.jpg` | Original generated track-sprint editorial artwork. The desktop and mobile WebP derivatives are the lead frames and fallbacks for the homepage and account media. |
| `images/sports/tennis.jpg`, `images/sports/basketball.jpg`, `images/sports/football.jpg` | Original generated sport catalogue imagery. |
| `images/facilities/club-courts.jpg`, `images/coaches/training.jpg` | Original generated facilities and coaching editorial imagery. |
| `fonts/plus-jakarta-sans.woff2`, `fonts/barlow-condensed-700.woff2`, `fonts/barlow-condensed-800.woff2` | Latin WOFF2 subsets from Google Fonts. Each family has its SIL Open Font License in the same directory. |

The six photographs were generated with the built-in ImageGen tool and encoded to JPEG at bounded widths for the site. They depict illustrative people and places. The club should approve final media before publication. [Plus Jakarta Sans license](https://github.com/google/fonts/blob/main/ofl/plusjakartasans/OFL.txt) · [Barlow Condensed license](https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt)

## Licensed live-action footage

Retrieved 11 December 2026. Original download files remain in the ignored local preparation cache. Published renditions are original SportClubX edits combining live footage with existing original poster art. The edits include timed dissolves, framing and colour adjustments, and omit the source audio. The tennis shot is mirrored to keep the player in frame across crops. The opening and closing artwork form the loop seam.

| Sport | Original source and credit | License |
| --- | --- | --- |
| Tennis | [Tennis serve aerial view](https://mixkit.co/free-stock-video/tennis-serve-aerial-view-879/) · Mixkit | The item is marked for commercial and personal use under the [Mixkit Stock Video Free License](https://mixkit.co/license/#videoFree). |
| Basketball | [A Man Shooting A Basketball With A Jump Shot](https://www.pexels.com/video/a-man-shooting-a-basketball-with-a-jump-shot-5192152/) · Pavel Danilyuk | [Pexels License](https://www.pexels.com/license/) |
| Football | [A Person Playing with a Soccer Ball](https://www.pexels.com/video/a-person-playing-with-a-soccer-ball-5449935/) · Gustavo Fring | [Pexels License](https://www.pexels.com/license/) |

Both licenses permit editing and commercial website use for this integrated project. Attribution is optional and recorded above. The Pexels terms distinguish new creative works from distributing a source clip by itself or applying only resizing or grading. The Mixkit terms restrict stock redistribution and sale of items without creative alteration. Keep the edits with the SportClubX experience and preserve these terms if transferring any media. The people shown are illustrative participants in stock footage. [Pexels terms](https://www.pexels.com/terms-of-service/) · [Mixkit terms](https://mixkit.co/terms/)

## Media mapping and replacement

The typed registry is [club-media.ts](../frontend/src/app/data-access/media/club-media.ts). It keeps stable sport identifiers, display names, poster paths, photo alternatives, playback descriptions, responsive crops, format choices and source credits together.

| Surface | Configured local rendition family | Loading policy |
| --- | --- | --- |
| Homepage | `club-montage` desktop, `club-montage-mobile` at 800 px and below and on short touch viewports | Selects one source. VP9 WebM first, H.264 MP4 on codec or load failure. |
| Sign-in, signup and recovery | Shared desktop `club-montage`; mobile WebP poster | Desktop video waits until visible. Mobile renders only the poster. |
| Tennis, basketball and football details | `tennis-practice`, `basketball-practice`, `football-practice` | Each sport card is a photo. The detail dialog loads video only after Play. |
| Facilities and coaching | Existing original images | Lazy-loaded photographs. |

To replace an asset, put the edited source variants under `frontend/public/videos/` and update the matching registry entry. Keep the renditions silent, publish a matching poster in desktop and mobile crops, and supply licenses and source metadata for any replacement. Keep the composition to one short loop per surface. The component owns loading, reduced-motion preferences, reduced-data preferences where available, and fallback behavior. See [Phase 04A](PHASE_04A.md) for exact sizes.

## Image generation prompt set

### Hero

Use case: ads-marketing. Asset type: extra-wide cinematic website hero poster, 3:2 landscape or wider. Photoreal premium sports campaign, low camera looking diagonally across a dark outdoor athletics track at night, a powerful female sprinter with medium brown skin in unbranded dark teal running kit with tiny citron piping, starting a sprint, on far RIGHT side, face in profile facing right, athletic motion. The LEFT 48 percent is very dark deep forest with atmospheric empty space and faint track lines for website overlay. On right white floodlights, light mist and faint grandstand depth. Highly composed realistic editorial photography, charcoal and dark forest-green grading, natural skin, sharp athlete texture, no watermarks, no text, no logos, no graphics. Keep subject centered at x=70 percent so a mobile vertical crop can find her.

### Tennis

Use case: photorealistic-natural. Asset type: 4:3 landscape sport card photo. Premium editorial close medium shot of a real adult female tennis athlete in a minimal white kit in swing follow-through on an outdoor muted evergreen hard court, beautiful late afternoon rim light, forest beyond the fence, muted colors, dynamic realistic expression and racket. Subject center, no text, no brands, no composite, tasteful sports campaign photograph.

### Basketball

Use case: photorealistic-natural. Asset type: landscape 4:3 sport card photo. Dynamic close medium view of adult male basketball athlete dribbling on an indoor premium hardwood court, dark forest green walls, window light, real orange leather basketball, unbranded dark jersey, high skin and fabric detail, elegant dramatic sports editorial. Subject center. No logo, no text.

### Football

Use case: photorealistic-natural. Asset type: landscape 4:3 sport card photo. Real adult athletes playing small-sided association football on a beautiful green pitch under dramatic stadium lights in the blue hour, foreground athlete mid strike wearing navy forest unbranded kit, ball clearly visible, low camera, full-bleed premium sports photo, no text, no logos.

### Facility

Use case: photorealistic-natural. Asset type: wide landscape website editorial image. Photoreal architecture photograph of a premium indoor multipurpose sports club, looking from court level across immaculate muted teal and warm timber courts with clean white markings to tall glass windows and architectural timber roof trusses, afternoon shafts of light, trees outside, recognizable sport environment, no people necessary, no signage, no branding, no text, natural muted forest color grading.

### Coaching

Use case: photorealistic-natural. Asset type: wide landscape website editorial sports photo. Adult coach in unbranded forest-green jacket demonstrating racket footwork to adult trainees on an outdoor club court, relaxed candid interaction, side light, uncluttered background, rich textures, modern premium sports photography, natural skin, no logo, no text.
