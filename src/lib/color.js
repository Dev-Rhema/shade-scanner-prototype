import { converter, differenceCiede2000, formatHex } from 'culori'

const toLab = converter('lab65')
const toLch = converter('lch65')

/** CIEDE2000 colour difference. ~1 = barely visible, ~3 = noticeable, 6+ = clearly different. */
export const deltaE = differenceCiede2000()

export function rgbToLab(r, g, b) {
  return toLab({ mode: 'rgb', r: r / 255, g: g / 255, b: b / 255 })
}

/** sRGB 0–255 channel → linear light 0–1. Colour maths (averaging, white balance) belongs in linear light. */
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
export function toLinear(channel) {
  return LINEAR[channel]
}

/** Linear RGB (0–1) → Lab. */
export function linearToLab([r, g, b]) {
  return toLab({ mode: 'lrgb', r, g, b })
}

export function hexToLab(hex) {
  return toLab(hex)
}

export function labToHex(lab) {
  return formatHex({ mode: 'lab65', l: lab.l, a: lab.a, b: lab.b })
}

export function labToLch(lab) {
  const lch = toLch({ mode: 'lab65', l: lab.l, a: lab.a, b: lab.b })
  return { l: lch.l, c: lch.c, h: lch.h ?? 0 }
}

/** Weighted average of Lab colours. */
export function averageLab(items) {
  let l = 0, a = 0, b = 0, w = 0
  for (const { lab, weight = 1 } of items) {
    l += lab.l * weight
    a += lab.a * weight
    b += lab.b * weight
    w += weight
  }
  return { mode: 'lab65', l: l / w, a: a / w, b: b / w }
}

function median(values) {
  const s = [...values].sort((x, y) => x - y)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Per-channel median of many Lab readings (robust to odd frames). */
export function medianLab(labs) {
  return {
    mode: 'lab65',
    l: median(labs.map((c) => c.l)),
    a: median(labs.map((c) => c.a)),
    b: median(labs.map((c) => c.b)),
  }
}

export function describeDepth(l) {
  if (l >= 77) return 'Fair'
  if (l >= 72) return 'Fair-Light'
  if (l >= 67) return 'Light'
  if (l >= 62) return 'Light-Medium'
  if (l >= 57) return 'Medium'
  if (l >= 52) return 'Medium-Tan'
  if (l >= 46) return 'Tan'
  if (l >= 40) return 'Tan-Deep'
  if (l >= 34) return 'Deep'
  if (l >= 28) return 'Deep-Rich'
  return 'Rich'
}

/** Undertone from hue angle: lower = pinker (cool), higher = more golden (warm). */
export function describeUndertone(lab) {
  const { h } = labToLch(lab)
  if (h < 55) return 'Cool'
  if (h > 65) return 'Warm'
  return 'Neutral'
}
