# Shade Finder (prototype)

Face scan → skin tone → top 3 foundation shades. Runs entirely in the browser; no images are uploaded.

```bash
npm install
npm run dev
```

## How it works

1. `src/components/Scanner.jsx`: opens the camera and runs MediaPipe Face Landmarker every frame.
2. `src/lib/skin.js`: samples cheeks, chin and forehead (dropping shine and shadow pixels) and runs the quality checks (distance, angle, darkness, glare, uneven light, coloured light).
3. A scan collects 45 good frames and takes the median colour (CIELAB).
4. `src/lib/match.js`: ranks shades by CIEDE2000 colour difference and returns the top 3.

## Using real shades

Edit `src/lib/shades.js`. The current colours are placeholders: replace each `hex` with the measured colour of that shade.

## Testing on a phone

Browsers only allow camera access on `https://` or `localhost`. To test on a phone, deploy it (for example to Netlify or Cloudflare Pages) or use an HTTPS tunnel.
