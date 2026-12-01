# Shade Finder — Layout spec

All values refer to tokens in style.md. One centred column (max 440px, 24px gutters) under a full-width nav.

## Global frame

- **Nav** (sticky, 56px, paper, hairline bottom). Inner row is aligned to the 440px column. Left: wordmark "Shade Finder" in display 20px. Right: three text links in label type — "Shop", "Shade finder" (active: ink + 1px clay underline 6px below), "Bag" followed by the item count in data type.
- **Page header row** at the top of every screen: screen name in label type (muted) on the left, step count "1 / 3" in data type (faint) on the right, hairline below, 32px below that to content.
- **Main**: 32px top padding, 64px bottom padding, 48px between sections.

## Screen 1 — Prepare

1. Display headline, two lines max: "Find your *shade*." — the word "shade" in serif italic.
2. 16px below: one body paragraph in muted, explaining the scan recommends the three closest shades.
3. 48px below: numbered list of four rows divided by hairlines (hairline above the first row too). Each row: 16px vertical padding; a 40px column with the numeral (display 24px, faint); then title (body, medium) and one line of explanation (small, muted).
   - 01 Face a window
   - 02 Hold white paper under your chin — explanation ends with a quiet link "Why paper?" that opens the paper dialog
   - 03 Bare skin if you can
   - 04 Hold still
4. 48px below: primary button "Start scan", full width, 48px tall.
5. 12px below: privacy line, small, faint, centred.

**Paper dialog**: surface, 4px radius, dialog shadow, 400px max, 32px padding. "Close" in label type top-right. Title (heading): "Why white paper?". Body (small, muted): two short sentences. Then a two-row comparison divided by hairlines: "Without paper" / "up to 22 ΔE off" and "With paper" / "about 1 ΔE off" (data type, right-aligned). Footer: outline button "Got it", full width.

## Screen 2 — Scan

1. Camera frame: full column width, 3:4, 2px radius, ink background, video mirrored and cropped to fill.
   - Face guide: centred oval, 62% of the frame, 1px line in paper at 40%; turns solid paper when ready.
   - Sampled areas: 1px rings. Detected paper: dashed rectangle.
   - Progress: 1px paper line along the bottom edge while scanning.
   - Loading and error states: centred text on ink (label type for loading, small for errors).
2. 16px below: status row. Left: 6px dot (ok green when ready, faint otherwise) + status text (small). Right: "Paper" + "on"/"off" in data type.
3. 24px below: primary button "Scan my skin" (disabled at 25% until ready).
4. 16px below: row of two quiet links — "Back" left, "Show readings" right.
5. Readings card (when open), 24px below: card with a 48px swatch and a 4-column data grid (L*, chroma, hue, paper).

## Screen 3 — Results

1. Title (display): "Your *shades*."
2. 32px below: summary card. Left: scan photo 80×100, 2px radius. Right: definition list, two columns (term in small muted, value in small ink), 8px row gap: Skin tone (with a 10px colour dot), Undertone, Confidence, Calibration.
3. 12px below the card: one small muted sentence explaining the confidence. No exchange or sample copy.
4. 48px below: comparison band, 144px tall, two halves touching, 2px radius. Left half filled with the skin colour, right half with the selected shade. Each half carries a label chip (paper at 85%, label type) in its bottom corner: "Your skin" / shade code.
5. 48px below: section label "Recommended" (label type, muted), 12px gap, then three rows divided by hairlines. Row: 16px vertical padding; 48px round swatch (selected: 1px clay outline, 3px offset); name (body, medium) followed by "best match" in serif italic faint on the first row; meta line (small, muted): "Medium, neutral · slightly lighter"; data line: "ΔE 1.4" (faint). Right side: small outline button "Add" (becomes "Added", muted border). Clicking the row selects it for the comparison band.
6. Adding opens the **bag dialog**: title "Added to bag", a row with the 48px swatch, shade name and meta, then footer with outline "Keep browsing" and primary "View bag" side by side.
7. 48px below: section label "All shades", then an underline input labelled "Search the range" (placeholder "Try 230, deep, warm"). Below it, the filtered shade rows (same row style, without the Add button, sorted by closeness to the user's skin, ΔE on the right in data type). Shows 6 rows until the user types.
8. 48px below: outline button "Scan again", full width.
