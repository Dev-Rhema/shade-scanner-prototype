import { averageLab, labToLch, linearToLab, srgbToLinear } from './color'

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
const FACE_TOP = 10
const CHIN_BOTTOM = 152

// White paper held under the chin is the reference: it sits in the same light as the face, so
// measuring how the light and the camera change the paper tells us how they changed the skin.
// Ordinary printer paper is close to neutral white at roughly L* 95 (Y ≈ 0.88).
const PAPER_WHITE_Y = 0.88
// Paper that is blown out (or squashed right up against 255 by the camera) gives a wrong
// correction, so it is rejected rather than used. Normal white paper (around 230–245) is accepted.
const PAPER_MAX_SRGB = 247
const PAPER_MAX_CLIPPED = 0.05
// Paper this dim means the scene is too dark (or lit from behind) for a clean reading.
const PAPER_MIN_Y = 0.15

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => srgbToLinear(i))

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
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2]
      if (r >= 250 || g >= 250 || b >= 250) clipped++
      px.push([r, g, b, 0.2126 * r + 0.7152 * g + 0.0722 * b])
    }
  }
  if (px.length < 20) return null

  px.sort((p, q) => p[3] - q[3])
  const lo = Math.floor(px.length * 0.15)
  const hi = Math.ceil(px.length * 0.85)
  let r = 0,
    g = 0,
    b = 0
  for (let k = lo; k < hi; k++) {
    r += px[k][0]
    g += px[k][1]
    b += px[k][2]
  }
  const n = hi - lo
  return { rgb: [r / n, g / n, b / n], clippedRatio: clipped / px.length }
}

/**
 * Looks for a sheet of white paper held below the chin. Picks out pixels in the search area that
 * are brighter than the skin and much less red/orange than the skin in the same light, so it
 * works under warm bulbs and when some neck, hand or background is in the area too.
 * When the paper can't be used, `problem` says why, so the user can be told what to fix.
 */
function findPaper(image, box, skin) {
  const { data, width, height } = image
  const x0 = Math.max(0, Math.round(box.x0))
  const x1 = Math.min(width - 1, Math.round(box.x1))
  const y0 = Math.max(0, Math.round(box.y0))
  const y1 = Math.min(height - 1, Math.round(box.y1))
  // Most of the box is below the bottom of the picture.
  if (x1 - x0 < 20 || y1 - y0 < (box.y1 - box.y0) * 0.6) return { found: false, problem: 'offscreen' }

  const relY = skin.Y * 1.15 // paper is brighter than skin in the same light
  const minY = Math.max(0.12, relY)
  const maxRedBlue = skin.redBlue * 0.8
  let total = 0,
    n = 0,
    dim = 0, // paper-like but below the absolute floor: the whole scene is too dark
    shaded = 0, // white-ish but darker than the skin: paper in shadow
    clipped = 0,
    r = 0,
    g = 0,
    b = 0,
    ySum = 0,
    ySq = 0,
    xPos = 0,
    yPos = 0
  const raw = [0, 0, 0] // sRGB sums over all paper pixels, clipped ones included
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      total++
      const i = (y * width + x) * 4
      const lr = LINEAR[data[i]],
        lg = LINEAR[data[i + 1]],
        lb = LINEAR[data[i + 2]]
      const Y = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
      const redBlue = lr / Math.max(1e-4, lb)
      const tint = Math.max(lr, lg, lb) / Math.max(1e-4, Math.min(lr, lg, lb))
      if (redBlue > maxRedBlue || tint > 2.6) continue
      if (Y < minY) {
        if (Y >= relY) dim++
        else if (Y >= minY * 0.35 && tint < 1.5) shaded++
        continue
      }
      n++
      xPos += x
      yPos += y
      raw[0] += data[i]
      raw[1] += data[i + 1]
      raw[2] += data[i + 2]
      if (data[i] >= 250 || data[i + 1] >= 250 || data[i + 2] >= 250) {
        clipped++
        continue
      }
      r += lr
      g += lg
      b += lb
      ySum += Y
      ySq += Y * Y
    }
  }

  if (total < 50) return { found: false, problem: 'offscreen' }
  const coverage = n / total
  if (dim / total >= 0.3) return { found: false, problem: 'dark' }
  if (coverage >= 0.08 && shaded / total >= 0.2 && shaded > n * 0.5) return { found: false, problem: 'patchy' }
  if (coverage < 0.08) return { found: false, problem: 'none' }
  if (coverage < 0.3) {
    // Some paper is there but it doesn't fill the box: say which way to move it.
    const cx = (xPos / n - x0) / Math.max(1, x1 - x0)
    const cy = (yPos / n - y0) / Math.max(1, y1 - y0)
    if (cy > 0.62) return { found: false, problem: 'low' }
    if (Math.abs(cx - 0.5) > 0.2) return { found: false, problem: 'off-centre' }
    return { found: false, problem: 'small' }
  }
  if (clipped > n * PAPER_MAX_CLIPPED || Math.max(...raw) / n > PAPER_MAX_SRGB)
    return { found: false, problem: 'bright', overexposed: true }
  const m = n - clipped
  r /= m
  g /= m
  b /= m
  const meanY = ySum / m
  const variation = Math.sqrt(Math.max(0, ySq / m - meanY * meanY)) / meanY
  if (variation > 0.2) return { found: false, problem: 'patchy' } // shadow or crease across the sheet
  if (meanY < PAPER_MIN_Y) return { found: false, problem: 'dark' }
  return { found: true, rgb: [r, g, b] }
}

/**
 * With no face found: is the middle of the picture mostly white paper? That means the paper is
 * held up in front of the face instead of under the chin.
 */
function paperCoversFace(image) {
  const { data, width, height } = image
  let total = 0,
    white = 0
  for (let y = Math.round(height * 0.25); y < height * 0.85; y += 4) {
    for (let x = Math.round(width * 0.25); x < width * 0.75; x += 4) {
      total++
      const i = (y * width + x) * 4
      const lo = Math.min(data[i], data[i + 1], data[i + 2])
      const hi = Math.max(data[i], data[i + 1], data[i + 2])
      if (lo > 150 && hi - lo < 40) white++
    }
  }
  return total > 0 && white / total > 0.55
}

// What to tell the user for each paper problem. `chip` is the short label on the camera view.
const PAPER_HELP = {
  none: {
    chip: 'Hold paper in the box',
    message: 'Hold white paper flat in the box under your chin.',
  },
  offscreen: {
    chip: 'Box is off screen',
    message: 'Hold the phone a little lower so the box under your chin is on screen.',
  },
  low: {
    chip: 'Paper too low',
    message: 'Raise the paper so its top edge is just under your chin.',
  },
  'off-centre': {
    chip: 'Paper off centre',
    message: 'Move the paper to the middle, straight under your chin.',
  },
  small: {
    chip: 'Paper too far',
    message: 'Bring the paper a little closer to the camera so it fills the box.',
  },
  covering: {
    chip: 'Paper too high',
    message: 'Lower the paper a little. It is covering your chin.',
  },
  bright: {
    chip: 'Too bright',
    message: 'Too much light on the paper. Tilt it down a little or step back from the light.',
    warn: true,
  },
  patchy: {
    chip: 'Shadow on paper',
    message: 'Part of the paper is in shadow. Hold it flat and face the light.',
    warn: true,
  },
  dark: {
    chip: 'Too dark',
    message: 'Too dark. Face a window or lamp, with the light in front of you.',
    warn: true,
  },
}

/**
 * Analyses one video frame: samples skin regions, finds the paper, and runs quality checks.
 * `landmarks` are normalised (0–1) MediaPipe points; `image` is ImageData of the frame.
 * `ok` means everything is right to scan: face, light and paper. `message` is the one thing the
 * user should fix next. `paper` describes the paper for the label on the camera view.
 */
export function analyseFrame(landmarks, image) {
  if (!landmarks) {
    const covered = paperCoversFace(image)
    return {
      ok: false,
      calibrated: false,
      message: covered
        ? 'The paper is covering your face. Lower it to under your chin.'
        : 'Place your face inside the oval.',
      paper: covered ? { chip: 'Paper too high' } : null,
      regions: [],
    }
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
    if (!sample) continue
    samples.push({
      ...region,
      x: c.x,
      y: c.y,
      radius,
      linear: sample.rgb.map(srgbToLinear),
      clippedRatio: sample.clippedRatio,
    })
  }

  // Skin reference for telling paper apart from skin. Cheeks only: the chin can be hidden by the paper.
  const cheeks = samples.filter((s) => s.index === 50 || s.index === 280)
  const refs = cheeks.length ? cheeks : samples
  const skinRgb = [0, 1, 2].map((k) => refs.reduce((sum, s) => sum + s.linear[k], 0) / Math.max(1, refs.length))
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const skin = {
    Y: lum(skinRgb),
    redBlue: skinRgb[0] / Math.max(1e-4, skinRgb[2]),
  }

  // Paper held so high it covers the chin: the chin sample looks like paper, not skin.
  const chinSample = samples.find((s) => s.index === 199)
  const chinCovered =
    !!chinSample &&
    lum(chinSample.linear) > skin.Y * 1.35 &&
    chinSample.linear[0] / Math.max(1e-4, chinSample.linear[2]) < skin.redBlue * 0.8

  // Where the paper should be: just below the chin, about as wide as the face.
  const paperBox = {
    x0: midX - faceWidth * 0.4,
    x1: midX + faceWidth * 0.4,
    y0: chin.y + faceHeight * 0.05,
    y1: chin.y + faceHeight * 0.45,
  }
  const found = chinCovered ? { found: false, problem: 'covering' } : findPaper(image, paperBox, skin)
  const gains = found.found ? found.rgb.map((v) => PAPER_WHITE_Y / Math.max(v, 1e-4)) : [1, 1, 1]

  const regions = samples.map(({ linear, ...r }) => ({
    ...r,
    lab: linearToLab(linear.map((v, k) => v * gains[k])),
  }))

  const paper = found.found ? { chip: 'Paper found', found: true } : PAPER_HELP[found.problem]
  const base = {
    regions,
    paperBox,
    calibrated: found.found,
    paperOverexposed: !!found.overexposed,
    paper,
  }
  const fail = (message, extra) => ({ ok: false, message, ...base, ...extra })

  // 1. Face position.
  if (faceRatio < 0.25) return fail('Move a little closer.')
  if (faceRatio > 0.85) return fail('Move back a little.')
  if (yaw > 0.1) return fail('Look straight at the camera.')
  if (tilt > 10 && tilt < 170) return fail('Keep your head level.')
  if (regions.length < REGIONS.length) return fail('Keep your whole face in view.')

  // 2. The paper. Without it the light can't be corrected, so nothing else matters yet.
  if (!found.found) return fail(paper.message)

  // 3. The light on the skin, now corrected with the paper.
  const skinLab = averageLab(regions)
  const cheekR = regions.find((r) => r.index === 50)
  const cheekL = regions.find((r) => r.index === 280)
  const { h, c } = labToLch(skinLab)

  if (regions.some((r) => r.clippedRatio > 0.12))
    return fail('Shine on your skin. Step back from the light or turn it down.', { skinLab })
  if (Math.abs(cheekR.lab.l - cheekL.lab.l) > 7)
    return fail('One side of your face is darker. Turn to face the light.', {
      skinLab,
    })
  if (h < 20 || h > 100 || c > 45)
    return fail('The light is coloured. Use daylight or a plain white light.', {
      skinLab,
    })

  return { ok: true, message: 'Paper found. Ready to scan.', ...base, skinLab }
}
