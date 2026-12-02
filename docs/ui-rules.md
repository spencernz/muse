# Muse UI rules

Use the existing Muse screens as the visual baseline. The [Metro prototype](../design/muse_metro_prototype.html) still guides layout and typography, but Muse now uses rounded geometry (see [the rounded theme cycle](cycles/2026-12-02-rounded-theme/spec.md)). Take corner radii from the `--muse-radius-*` tokens in `src/theme.css`: pill or circle for buttons, small for rows and inputs, medium for artwork and cards, and large for dialogs and popovers. Keep the English-language desktop presentation coherent across changed screens in Light and Dark. Record intentional departures in the cycle spec.

Reuse the existing UI components, tokens, and navigation patterns. Keep controls keyboard accessible, with visible focus, meaningful labels, and clear loading, empty, and error states. Honor reduced-motion preferences for transitions and visual effects.

For changed UI, inspect the affected screen in the desktop app at a normal and narrow window width. Check keyboard navigation, focus, long text, and relevant loading, empty, and error states. Record the inspection and any limitation in the cycle plan.
