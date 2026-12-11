# Provisional design

| Forest Teal colour | Value |
| --- | --- |
| Deep Forest | `#102A2A` |
| Emerald Teal | `#267568` |
| Soft Mint | `#DCEFE8` |
| Mist White | `#F5F8F6` |
| Card White | `#FFFFFF` |
| Graphite Green | `#263B36` |
| Electric Mint | `#72D8B9` |
| Midnight Forest | `#091918` |

SCSS defines palette, typography, spacing, border, shadow, focus and motion custom properties. Light and dark themes map palette values to semantic roles. The default follows the operating system. A `data-theme` value of `light`, `dark` or `system` on the document element supports future theme controls. Phase 01 uses the OS preference and native controls.

The SCSS areas are tokens, themes, base and motion. Add global components and utilities styles when the approved design needs them. Keep feature-specific styles with their components.

The provisional primary typeface is Plus Jakarta Sans. Phase 01 uses the local system stack. Phase 03 will review type, contrast, brand assets and component styling.
