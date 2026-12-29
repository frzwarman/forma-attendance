# Forma brand assets

- Navy `#00243f` (background), red `#ec1c24` (accent), gold `#d1aa67` (winner highlight), white surfaces with near-black
  `#1e1e1e` text.
- `forma-logo.png` stands on a white capsule wherever the ground is dark. `forma-sphere.webp` is the ring in the corner of
  the check-in page.

`node scripts/sample-event.mjs` draws the icons, the ring and the pictures of the sample event. Interface icons are inline
SVG generated from lucide's data by `node scripts/generate-icons.cjs` (`src/components/icons.tsx`), so no icon package
ships to the browser.
