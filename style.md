# Shade Finder — Style

Quiet, editorial, skin-first. The interface should feel like printed packaging, not an app template: warm paper, ink type, hairlines instead of boxes, colour reserved for skin and shades.

## Fonts

| Token | Value |
|---|---|
| `--font-display` | "Instrument Serif", Georgia, serif |
| `--font-sans` | "Instrument Sans", ui-sans-serif, system-ui, sans-serif |
| `--font-mono` | ui-monospace, "SF Mono", Menlo, monospace |

Type scale (size / line-height / tracking):

| Role | Font | Size | Line | Tracking | Weight |
|---|---|---|---|---|---|
| display | display | 44px | 1.0 | -0.01em | 400 |
| title | display | 32px | 1.05 | -0.005em | 400 |
| heading | display | 24px | 1.15 | 0 | 400 |
| body | sans | 15px | 1.55 | 0 | 400 |
| body-strong | sans | 15px | 1.4 | 0 | 500 |
| small | sans | 13px | 1.5 | 0 | 400 |
| label | sans | 11px | 1.2 | 0.16em, uppercase | 500 |
| data | mono | 11px | 1.4 | 0 | 400 |

Display italics (`font-style: italic` on the serif) are used for one-word emphasis only.

## Colour

| Token | Value | Use |
|---|---|---|
| `--paper` | #F5F1EC | page background |
| `--surface` | #FBF8F4 | cards, dialog, inputs |
| `--ink` | #1C1714 | text, primary buttons |
| `--ink-soft` | #3A322D | hover on primary |
| `--muted` | #6E645D | secondary text |
| `--faint` | #9C918A | captions, data |
| `--line` | #E3DBD2 | hairlines, borders |
| `--line-strong` | #CFC4B8 | input underline, hover borders |
| `--clay` | #9A5B45 | the only accent: active nav, focus ring, selected state |
| `--clay-tint` | #F1E4DC | selected backgrounds |
| `--ok` | #3F6B4E | ready / calibrated indicators |
| `--error` | #A33A2E | errors |
| `--scrim` | rgba(28, 23, 20, 0.45) | dialog overlay |

No pure black, no pure white, no greys without warmth. No gradients.

## Radius

| Token | Value |
|---|---|
| `--radius-none` | 0 |
| `--radius-sm` | 2px | buttons, inputs, cards, camera frame |
| `--radius-md` | 4px | dialog |
| `--radius-full` | 9999px | shade swatches, status dots only |

## Shadow

| Token | Value |
|---|---|
| `--shadow-none` | none | everything by default |
| `--shadow-dialog` | 0 24px 48px -16px rgba(28, 23, 20, 0.28) | dialog only |

Depth comes from hairlines and the paper/surface contrast, not shadows.

## Spacing

4px base. Use only these steps:

| Token | Value |
|---|---|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 24px |
| `--space-6` | 32px |
| `--space-7` | 48px |
| `--space-8` | 64px |

Layout constants: page gutter 24px, content column max 440px, gap between page sections 48px, nav height 56px.

## Borders & focus

- Hairline: 1px solid `--line`.
- Focus: 1px solid `--clay` outline, 3px offset. Never a blurred glow ring.

## Motion

150ms, `cubic-bezier(0.2, 0, 0, 1)`. Fades and small (4px) translations only.

## Components

**Button**
- Primary: `--ink` fill, `--paper` text, label type (11px, uppercase, 0.16em), height 48px, radius-sm, full width on mobile. Hover `--ink-soft`. Disabled: 25% opacity.
- Outline: transparent, 1px `--ink` border, `--ink` text; hover fills `--ink` and text turns `--paper`.
- Quiet (link): `--muted` small text, underline on hover, no padding box.
- Small: height 32px, horizontal padding 16px.

**Input**
- No box. `--surface` is not used; the field sits on the page with a 1px `--line-strong` bottom border only, height 48px, body type, 0 horizontal padding.
- Focus: bottom border turns `--clay`. Placeholder `--faint`.
- Label above in label type, `--muted`.

**Card**
- `--surface` background, 1px `--line` border, radius-sm, no shadow, padding 20px.
- Lists of items are not cards: they are rows divided by hairlines.

**Nav**
- Full-width bar, 56px, `--paper` background, hairline bottom.
- Left: wordmark in display font 20px. Right: text links in label type, `--muted`; the active link is `--ink` with a 1px `--clay` underline 6px below the text. Bag link shows a count in data type.

**Dialog**
- `--surface`, radius-md, `--shadow-dialog`, max width 400px, padding 32px.
- Title in heading type, body in small type `--muted`.
- Close control is the word "Close" in label type, top-right — no X icon.
- Overlay: `--scrim`, no blur.

## Iconography

None. Use words and numbers. Numbered lists use the display font for the numerals ("01", "02").

## Voice

Short, plain sentences. No exclamation marks, no emoji.
