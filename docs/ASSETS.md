# Assets and media

## Delivered files

| Path under `frontend/public/` | Source and use |
| --- | --- |
| `brand/sportclubx-horizontal.svg`, `brand/sportclubx-on-dark.svg`, `brand/sportclubx-symbol.svg`, `favicon.svg` | Original hand-authored vector identity. See [Design](DESIGN.md) for geometry and minimum sizes. |
| `images/backgrounds/track-hero.jpg` | Original generated track-sprint editorial poster for public and account surfaces. |
| `images/sports/tennis.jpg`, `images/sports/basketball.jpg`, `images/sports/football.jpg` | Original generated sport catalogue imagery. |
| `images/facilities/club-courts.jpg`, `images/coaches/training.jpg` | Original generated facilities and coaching editorial imagery. |
| `fonts/plus-jakarta-sans.woff2`, `fonts/barlow-condensed-700.woff2`, `fonts/barlow-condensed-800.woff2` | Latin WOFF2 subsets from Google Fonts. Each family has its SIL Open Font License in the same directory. |

The six photographs were generated with the built-in ImageGen tool and encoded to JPEG at bounded widths for the site. They depict illustrative people and places. The club should approve final media before publication. [Plus Jakarta Sans license](https://github.com/google/fonts/blob/main/ofl/plusjakartasans/OFL.txt) · [Barlow Condensed license](https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt)

## Adding approved footage

There is no approved sports footage in the workspace. To add an approved clip, place it under `frontend/public/videos/`. Pass a local ordered source list to the video background in the homepage template, using `[{src: 'videos/club-track.webm', type: 'video/webm'}, {src: 'videos/club-track.mp4', type: 'video/mp4'}]`. Retain the poster and overlay. Recommended starting masters are a short 6–10 second loop, 16:9 safe crop, VP9 WebM and H.264 MP4, no audio track, and 720p/1080p variants sized to an agreed delivery budget. Verify the crop at 320 px and desktop. Use `[defer]="true"` below the fold. Obtain commercial rights and participant consent before publishing footage. Use captions or a transcript if an asset conveys information through speech or time-based action.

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
