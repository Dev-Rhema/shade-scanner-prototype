import { averageLab, deltaE, labToLch, linearToLab, medianLab, toLinear } from './color'

// MediaPipe face-mesh landmark indices used for sampling. Checked against real portraits:
// cheeks and lower cheeks are clean skin on every face; jaw, chin and forehead are useful
// but can land on beard, stubble, a fringe or shine, so they're weighted lower and are
// dropped automatically when they disagree with the cheeks (see pickConsistentRegions).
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

// The cheeks are the anchor: on real faces they are reliably bare skin and face the camera
// most directly. Other regions only count when they agree with the cheeks; beard, stubble,
// hair, shadow and shine don't.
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
const NOSE_TIP = 1
const RIGHT_EYE_OUTER = 33
const LEFT_EYE_OUTER = 263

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
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2]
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
    const lr = toLinear(r),
      lg = toLinear(g),
      lb = toLinear(b)
    return [lr, lg, lb, 0.2126 * lr + 0.7152 * lg + 0.0722 * lb]
  })
  lin.sort((p, q) => p[3] - q[3])
  const lo = Math.floor(lin.length * 0.15)
  const hi = Math.ceil(lin.length * 0.85)
  let r = 0,
    g = 0,
    b = 0
  for (let k = lo; k < hi; k++) {
    r += lin[k][0]
    g += lin[k][1]
    b += lin[k][2]
  }
  const n = hi - lo
  return { rgb: [r / n, g / n, b / n], clippedRatio: clipped / all.length }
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
    if (sample) {
      const { rgb, ...rest } = sample
      samples.push({ ...region, x: c.x, y: c.y, radius, ...rest, lab: linearToLab(rgb) })
    }
  }
  const regions = pickConsistentRegions(samples)

  const fail = (message, extra) => ({ ok: false, message, regions, ...extra })

  if (faceRatio < 0.25) return fail('Move a little closer.')
  if (faceRatio > 0.85) return fail('Move back a little.')
  if (yaw > 0.1) return fail('Look straight at the camera.')
  if (tilt > 10 && tilt < 170) return fail('Keep your head level.')
  if (samples.length < REGIONS.length) return fail('Keep your whole face in view.')
  if (regions.length < MIN_CONSISTENT_REGIONS) return fail('Keep hair and hands away from your cheeks.')

  const skinLab = averageLab(regions)
  const cheekR = regions.find((r) => r.index === CHEEKS[0])
  const cheekL = regions.find((r) => r.index === CHEEKS[1])
  const { h, c } = labToLch(skinLab)

  if (skinLab.l < 18) return fail('Too dark. Find more light.', { skinLab })
  if (regions.some((r) => r.clippedRatio > 0.12)) return fail('Too much glare. Soften the light.', { skinLab })
  if (Math.abs(cheekR.lab.l - cheekL.lab.l) > 7) {
    return fail('Uneven light. Face the light directly.', { skinLab })
  }
  if (h < 20 || h > 100 || c > 45) {
    return fail('Coloured light. Use daylight or white light.', { skinLab })
  }

  return { ok: true, message: 'Ready to scan.', regions, skinLab }
}
