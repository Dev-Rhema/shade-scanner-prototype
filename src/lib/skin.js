import { averageLab, deltaE, labToLch, linearToLab, medianLab, toLinear } from './color'

// MediaPipe face-mesh landmark indices used for sampling. Checked against real portraits:
// cheeks and lower cheeks are clean skin on every face; jaw, chin and forehead are useful
// but can land on beard, stubble, a fringe or shine, so they're weighted lower and are
// dropped automatically when they disagree with the rest (see pickConsistentRegions).
const REGIONS = [
  { name: 'Right cheek', index: 50, weight: 0.25, size: 0.065 },
  { name: 'Left cheek', index: 280, weight: 0.25, size: 0.065 },
  { name: 'Right lower cheek', index: 207, weight: 0.125, size: 0.05 },
  { name: 'Left lower cheek', index: 427, weight: 0.125, size: 0.05 },
  { name: 'Right jaw', index: 135, weight: 0.075, size: 0.04 },
  { name: 'Left jaw', index: 364, weight: 0.075, size: 0.04 },
  { name: 'Chin', index: 199, weight: 0.05, size: 0.045 },
  { name: 'Forehead', index: 151, weight: 0.05, size: 0.05 },
]
const CHEEKS = [50, 280]

// The cheeks are the anchor: on real faces they are reliably bare skin, and they face the
// camera the same way the paper does, so the paper correction fits them best. Other regions
// only count when they agree with the cheeks; beard, stubble, hair, shadow and shine don't.
const MAX_REGION_DE = 8
const MIN_CONSISTENT_REGIONS = 3

/** Keeps the cheeks plus any other region that agrees with them. */
export function pickConsistentRegions(regions) {
  const cheeks = regions.filter((r) => CHEEKS.includes(r.index))
  if (cheeks.length < CHEEKS.length) return []
  const anchor = medianLab(cheeks.map((r) => r.lab))
  return regions.filter((r) => CHEEKS.includes(r.index) || deltaE(anchor, r.lab) <= MAX_REGION_DE)
}
const FACE_RIGHT_EDGE = 234
const FACE_LEFT_EDGE = 454
const FACE_TOP = 10
const CHIN_BOTTOM = 152
const NOSE_TIP = 1
const RIGHT_EYE_OUTER = 33
const LEFT_EYE_OUTER = 263

// Ordinary printer paper is close to neutral white at roughly L* 95 (Y ≈ 0.88).
// When paper is visible we scale each channel so the paper lands on that value,
// which removes both the colour of the light and the camera's exposure changes.
export const PAPER_WHITE_Y = 0.88

// Phone cameras compress highlights well before 255, so paper that bright has been squashed
// and would give a wrong correction. Reject it rather than use it (tested: squashed paper
// that slipped under the clipping limit gave readings ~17 ΔE off, worse than no paper).
export const PAPER_MAX_SRGB = 238
export const PAPER_MAX_CLIPPED = 0.03

/** Per-channel gains that bring measured paper (linear RGB) to the reference white. */
export function paperGains(paperRgb) {
  return paperRgb.map((c) => PAPER_WHITE_Y / Math.max(c, 1e-4))
}

/**
 * Reads the pixels in a circle and returns a robust average colour in linear light.
 * - Pixels that don't look like skin (hair, brows, grey/blue shadows) are dropped.
 * - Of the rest, the brightest 15% (shine) and darkest 15% (shadow, pores) are discarded.
 */
function sampleCircle(image, cx, cy, radius) {
  const { data, width, height } = image
  const all = []
  const r2 = radius * radius
  const x0 = Math.max(0, Math.floor(cx - radius))
  const x1 = Math.min(width - 1, Math.ceil(cx + radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const y1 = Math.min(height - 1, Math.ceil(cy + radius))
  let clipped = 0

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy > r2) continue
      const i = (y * width + x) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      if (r >= 250 || g >= 250 || b >= 250) clipped++
      all.push([r, g, b])
    }
  }
  if (all.length < 20) return null

  // Skin is (almost) always red ≥ green > blue. Under strongly tinted light
  // this test can reject everything, so fall back to all pixels in that case.
  const skinLike = all.filter(([r, g, b]) => r > b && r >= g * 0.95 && r - b > 8)
  const px = skinLike.length >= all.length * 0.4 ? skinLike : all

  const lin = px.map(([r, g, b]) => {
    const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b)
    return [lr, lg, lb, 0.2126 * lr + 0.7152 * lg + 0.0722 * lb]
  })
  lin.sort((p, q) => p[3] - q[3])
  const lo = Math.floor(lin.length * 0.15)
  const hi = Math.ceil(lin.length * 0.85)
  let r = 0, g = 0, b = 0
  for (let k = lo; k < hi; k++) {
    r += lin[k][0]
    g += lin[k][1]
    b += lin[k][2]
  }
  const n = hi - lo
  return { rgb: [r / n, g / n, b / n], clippedRatio: clipped / all.length }
}

/**
 * Looks for a sheet of white paper held below the chin.
 * Picks out pixels in the search area that are brighter than the skin and much less
 * red/orange than the skin *in the same light*, so it still works under warm bulbs and
 * when some neck, hand or background is in the area too.
 */
function findPaper(image, box, skin) {
  const { data, width, height } = image
  const x0 = Math.max(0, Math.round(box.x0))
  const x1 = Math.min(width - 1, Math.round(box.x1))
  const y0 = Math.max(0, Math.round(box.y0))
  const y1 = Math.min(height - 1, Math.round(box.y1))
  if (x1 - x0 < 20 || y1 - y0 < 10) return { found: false }

  const minY = Math.max(0.12, skin.Y * 1.15)
  const maxRedBlue = skin.redBlue * 0.8
  let total = 0, n = 0, clipped = 0, r = 0, g = 0, b = 0, ySum = 0, ySq = 0
  const raw = [0, 0, 0] // sRGB channel sums over all paper pixels, clipped ones included
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      total++
      const i = (y * width + x) * 4
      const lr = toLinear(data[i]), lg = toLinear(data[i + 1]), lb = toLinear(data[i + 2])
      const Y = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
      const redBlue = lr / Math.max(1e-4, lb)
      const tint = Math.max(lr, lg, lb) / Math.max(1e-4, Math.min(lr, lg, lb))
      if (Y < minY || redBlue > maxRedBlue || tint > 2.6) continue
      n++
      raw[0] += data[i]; raw[1] += data[i + 1]; raw[2] += data[i + 2]
      if (data[i] >= 250 || data[i + 1] >= 250 || data[i + 2] >= 250) {
        clipped++
        continue
      }
      r += lr; g += lg; b += lb; ySum += Y; ySq += Y * Y
    }
  }

  // Need a decent patch of paper-like pixels.
  if (total < 50 || n < total * 0.3) return { found: false }
  if (clipped > n * PAPER_MAX_CLIPPED || Math.max(...raw) / n > PAPER_MAX_SRGB) return { found: false, overexposed: true }
  const m = n - clipped
  r /= m; g /= m; b /= m
  const meanY = ySum / m
  const variation = Math.sqrt(Math.max(0, ySq / m - meanY * meanY)) / meanY
  if (variation > 0.2) return { found: false } // patchy: probably not a flat sheet
  return { found: true, rgb: [r, g, b] }
}

/**
 * Analyses one video frame: samples skin regions and runs quality checks.
 * `landmarks` are normalised (0–1) MediaPipe points; `image` is ImageData of the frame.
 */
export function analyseFrame(landmarks, image) {
  if (!landmarks) {
    return { ok: false, message: 'Place your face inside the oval.', regions: [] }
  }

  const { width, height } = image
  const pt = (i) => ({ x: landmarks[i].x * width, y: landmarks[i].y * height })

  const right = pt(FACE_RIGHT_EDGE)
  const left = pt(FACE_LEFT_EDGE)
  const faceWidth = Math.hypot(left.x - right.x, left.y - right.y)
  const faceRatio = faceWidth / width
  const chin = pt(CHIN_BOTTOM)
  const top = pt(FACE_TOP)
  const faceHeight = Math.hypot(chin.x - top.x, chin.y - top.y)

  const nose = pt(NOSE_TIP)
  const midX = (left.x + right.x) / 2
  const yaw = Math.abs(nose.x - midX) / faceWidth

  const eyeR = pt(RIGHT_EYE_OUTER)
  const eyeL = pt(LEFT_EYE_OUTER)
  const tilt = Math.abs((Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x) * 180) / Math.PI)

  const samples = []
  for (const region of REGIONS) {
    const c = pt(region.index)
    const radius = Math.max(4, faceWidth * region.size)
    const sample = sampleCircle(image, c.x, c.y, radius)
    if (sample) samples.push({ ...region, x: c.x, y: c.y, radius, ...sample })
  }
  // Decide which regions are really skin before using them as the reference for paper detection.
  const rawKept = new Set(pickConsistentRegions(samples.map((s) => ({ ...s, lab: linearToLab(s.rgb) }))).map((s) => s.index))
  const skinSamples = samples.filter((s) => rawKept.has(s.index))
  const skinRgb = [0, 1, 2].map((k) => skinSamples.reduce((sum, s) => sum + s.rgb[k], 0) / Math.max(1, skinSamples.length))
  const skin = {
    Y: 0.2126 * skinRgb[0] + 0.7152 * skinRgb[1] + 0.0722 * skinRgb[2],
    redBlue: skinRgb[0] / Math.max(1e-4, skinRgb[2]),
  }

  // Paper search area: below the chin, about as wide as the face.
  const paperBox = {
    x0: midX - faceWidth * 0.4,
    x1: midX + faceWidth * 0.4,
    y0: chin.y + faceHeight * 0.05,
    y1: chin.y + faceHeight * 0.45,
  }
  const paper = findPaper(image, paperBox, skin)
  const gains = paper.found ? paperGains(paper.rgb) : null

  const allRegions = samples.map(({ rgb, ...region }) => ({
    ...region,
    lab: linearToLab(gains ? rgb.map((v, k) => v * gains[k]) : rgb),
  }))
  const regions = allRegions.filter((r) => rawKept.has(r.index))

  const base = { regions, allRegions, paperBox, calibrated: paper.found, paperOverexposed: !!paper.overexposed }
  const fail = (message, extra) => ({ ok: false, message, ...base, ...extra })

  if (faceRatio < 0.25) return fail('Move a little closer.')
  if (faceRatio > 0.85) return fail('Move back a little.')
  if (yaw > 0.1) return fail('Look straight at the camera.')
  if (tilt > 10 && tilt < 170) return fail('Keep your head level.')
  if (samples.length < REGIONS.length) return fail('Keep your whole face in view.')
  if (regions.length < MIN_CONSISTENT_REGIONS) {
    return fail('Keep hair and hands away from your cheeks.')
  }

  const skinLab = averageLab(regions)
  const cheekR = regions.find((r) => r.index === CHEEKS[0])
  const cheekL = regions.find((r) => r.index === CHEEKS[1])
  const { h, c } = labToLch(skinLab)

  // With paper, exposure is already normalised, so the darkness check only applies without it.
  if (!paper.found && skinLab.l < 18) return fail('Too dark. Find more light.', { skinLab })
  if (regions.some((r) => r.clippedRatio > 0.12)) return fail('Too much glare. Soften the light.', { skinLab })
  if (Math.abs(cheekR.lab.l - cheekL.lab.l) > 7) {
    return fail('Uneven light. Face the light directly.', { skinLab })
  }
  if (h < 20 || h > 100 || c > 45) {
    return fail('Coloured light. Use daylight or white light.', { skinLab })
  }

  return {
    ok: true,
    message: paper.found
      ? 'Paper found. Ready to scan.'
      : paper.overexposed
        ? 'Paper too bright to use. Hold it closer so it fills the bottom of the screen.'
        : 'Hold white paper under your chin.',
    ...base,
    skinLab,
  }
}
