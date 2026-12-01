import { averageLab, labToLch, rgbToLab } from './color'

// MediaPipe face-mesh landmark indices used for sampling.
const REGIONS = [
  { name: 'Right cheek', index: 50, weight: 0.3, size: 0.07 },
  { name: 'Left cheek', index: 280, weight: 0.3, size: 0.07 },
  { name: 'Chin', index: 199, weight: 0.25, size: 0.055 },
  { name: 'Forehead', index: 151, weight: 0.15, size: 0.06 },
]
const FACE_RIGHT_EDGE = 234
const FACE_LEFT_EDGE = 454
const NOSE_TIP = 1
const RIGHT_EYE_OUTER = 33
const LEFT_EYE_OUTER = 263

/**
 * Reads the pixels in a circle and returns a trimmed-mean colour.
 * The brightest 15% (shine) and darkest 15% (shadow, pores, hair) are discarded.
 */
function sampleCircle(image, cx, cy, radius) {
  const { data, width, height } = image
  const px = []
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
      px.push([r, g, b, 0.2126 * r + 0.7152 * g + 0.0722 * b])
    }
  }
  if (px.length < 20) return null

  px.sort((p, q) => p[3] - q[3])
  const lo = Math.floor(px.length * 0.15)
  const hi = Math.ceil(px.length * 0.85)
  let r = 0, g = 0, b = 0
  for (let k = lo; k < hi; k++) {
    r += px[k][0]
    g += px[k][1]
    b += px[k][2]
  }
  const n = hi - lo
  return { rgb: [r / n, g / n, b / n], clippedRatio: clipped / px.length }
}

/**
 * Analyses one video frame: samples skin regions and runs quality checks.
 * `landmarks` are normalised (0–1) MediaPipe points; `image` is ImageData of the frame.
 */
export function analyseFrame(landmarks, image) {
  if (!landmarks) {
    return { ok: false, message: 'Position your face inside the oval', regions: [] }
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

  const regions = []
  for (const region of REGIONS) {
    const c = pt(region.index)
    const radius = Math.max(4, faceWidth * region.size)
    const sample = sampleCircle(image, c.x, c.y, radius)
    if (!sample) continue
    const lab = rgbToLab(...sample.rgb)
    regions.push({ ...region, x: c.x, y: c.y, radius, lab, clippedRatio: sample.clippedRatio })
  }

  const fail = (message) => ({ ok: false, message, regions })

  if (faceRatio < 0.25) return fail('Move a little closer')
  if (faceRatio > 0.85) return fail('Move back a little')
  if (yaw > 0.1) return fail('Look straight at the camera')
  if (tilt > 10 && tilt < 170) return fail('Keep your head level')
  if (regions.length < REGIONS.length) return fail('Keep your whole face in view')

  const skinLab = averageLab(regions)
  const cheekR = regions.find((r) => r.index === 50)
  const cheekL = regions.find((r) => r.index === 280)
  const { h, c } = labToLch(skinLab)

  if (skinLab.l < 18) return { ...fail('Too dark: find more light'), skinLab }
  if (regions.some((r) => r.clippedRatio > 0.12)) return { ...fail('Too much glare: soften the light'), skinLab }
  if (Math.abs(cheekR.lab.l - cheekL.lab.l) > 7) {
    return { ...fail('Uneven light: face the light directly'), skinLab }
  }
  if (h < 20 || h > 100 || c > 45) {
    return { ...fail('Coloured light detected: use daylight or white light'), skinLab }
  }

  return { ok: true, message: 'Looking good: hold still', regions, skinLab }
}
