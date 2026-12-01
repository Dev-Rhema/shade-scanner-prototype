# Shade Finder (prototype)

Face scan → skin tone → top 3 foundation shades. Runs entirely in the browser; no images are uploaded.

```bash
npm install
npm run dev
```

## How it works

1. `src/components/Scanner.jsx`: opens the camera and runs MediaPipe Face Landmarker every frame.
2. `src/lib/skin.js`: samples cheeks, lower cheeks, jaw, chin and forehead, corrects them with the white paper under the chin, drops regions that disagree with the cheeks, and runs the quality checks (distance, angle, darkness, glare, uneven light, coloured light).
3. A scan collects 45 good frames and takes the median colour (CIELAB).
4. `src/lib/match.js`: ranks shades by CIEDE2000 colour difference and returns the top 3.

## Using real shades

The colours in `src/lib/shades.js` are placeholders. Measure the real range with the swatch tool:

1. Open the app with `?tool=swatches`.
2. Swatch each shade on plain white printer paper (thin, even, about 3 cm wide).
3. In daylight, hold it so the swatch fills the inner box and paper fills the outer box. Enter the shade code and press Measure.
4. When every shade is measured, press Export and replace `src/lib/shades.js` with the downloaded file.

The tool uses the same paper correction as the face scan, so camera quirks affect shades and faces equally and cancel out.

## Accuracy notes

- White paper under the chin is required for a reliable result. Without it, auto-exposure hides skin depth (tested: 16–24 ΔE off, every face matched to the same shade). With paper: under 1 ΔE in tests across warm, cool and dim light.
- Paper that is too bright (blown out or compressed by the camera) is rejected rather than used.
- Skin is read from the cheeks (anchor), lower cheeks, jaw, chin and forehead. Regions that disagree with the cheeks (beard, hair, shine, shadow) are dropped.
- Known limit: for deep skin, phone cameras that expose for the face often blow out white paper. Android Chrome lowers exposure automatically; iOS Safari can't. A professionally printed calibration card with a mid-grey patch would fix this.

## Testing on a phone

Browsers only allow camera access on `https://` or `localhost`. To test on a phone, deploy it (for example to Netlify or Cloudflare Pages) or use an HTTPS tunnel.
