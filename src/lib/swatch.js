import { linearToLab, toLinear } from './color'
import { PAPER_MAX_CLIPPED, PAPER_MAX_SRGB, paperGains } from './skin'

/**
 * Measures a foundation swatch painted on white paper, using the same paper correction
 * as the face scan. Measuring shades and faces the same way means the camera's own quirks
 * affect both equally, so they cancel out when the two are compared.
 *
 * `inner` is the box over the swatch; the paper reference is the ring between `inner` and `outer`.
 */
export function measureSwatch(image, inner, outer) {
  const { data, width, height } = image
  const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)))
  const swatch = []
  const ring = []
  let ringClipped = 0
  const raw = [0, 0, 0]

  for (let y = clamp(outer.y0, height - 1); y <= clamp(outer.y1, height - 1); y++) {
    for (let x = clamp(outer.x0, width - 1); x <= clamp(outer.x1, width - 1); x++) {
      const i = (y * width + x) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const lin = [toLinear(r), toLinear(g), toLinear(b)]
      const Y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
      const inInner = x >= inner.x0 && x <= inner.x1 && y >= inner.y0 && y <= inner.y1
      if (inInner) {
        swatch.push([...lin, Y])
      } else {
        ring.push([...lin, Y])
        raw[0] += r; raw[1] += g; raw[2] += b
        if (r >= 250 || g >= 250 || b >= 250) ringClipped++
      }
    }
  }
  if (swatch.length < 100 || ring.length < 100) return { ok: false, message: 'Move closer.' }

  // Paper: the brightest 60% of the ring (drops fingers, shadows and any swatch edge).
  ring.sort((p, q) => p[3] - q[3])
  const paperPx = ring.slice(Math.floor(ring.length * 0.4))
  if (ringClipped / ring.length > PAPER_MAX_CLIPPED || Math.max(...raw) / ring.length > PAPER_MAX_SRGB) {
    return { ok: false, message: 'Paper is too bright. Move out of direct light.' }
  }
  const paper = mean(paperPx)
  const paperY = 0.2126 * paper[0] + 0.7152 * paper[1] + 0.0722 * paper[2]
  const paperSpread = Math.sqrt(paperPx.reduce((s, p) => s + (p[3] - paperY) ** 2, 0) / paperPx.length) / paperY
  if (paperY < 0.1) return { ok: false, message: 'Too dark. Find more light.' }
  if (paperSpread > 0.12) return { ok: false, message: 'Uneven light on the paper. Keep shadows off it.' }

  // Swatch: middle 70% by brightness (drops paper showing through, streaks and shine).
  swatch.sort((p, q) => p[3] - q[3])
  const body = swatch.slice(Math.floor(swatch.length * 0.15), Math.ceil(swatch.length * 0.85))
  const swatchRgb = mean(body)
  const swatchY = 0.2126 * swatchRgb[0] + 0.7152 * swatchRgb[1] + 0.0722 * swatchRgb[2]
  if (swatchY > paperY * 0.85) return { ok: false, message: 'Place the swatch inside the box.' }

  const gains = paperGains(paper)
  return { ok: true, message: 'Hold still.', lab: linearToLab(swatchRgb.map((v, k) => v * gains[k])) }
}

function mean(px) {
  const out = [0, 0, 0]
  for (const p of px) {
    out[0] += p[0]; out[1] += p[1]; out[2] += p[2]
  }
  return out.map((v) => v / px.length)
}
