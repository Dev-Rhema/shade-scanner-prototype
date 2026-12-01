import { SHADES } from './shades'
import { deltaE, hexToLab, labToLch } from './color'

// Measured shades (from the swatch tool) carry their own Lab; placeholders fall back to hex.
const CATALOGUE = SHADES.map((s) => ({ ...s, lab: s.lab ? { mode: 'lab65', ...s.lab } : hexToLab(s.hex) }))

/** How a shade compares with the user's skin, in plain words. */
function describeRelation(skin, shade) {
  const s = labToLch(skin)
  const p = labToLch(shade)
  const parts = []
  const dL = p.l - s.l
  const dH = p.h - s.h
  if (dL > 1.5) parts.push('lighter')
  else if (dL < -1.5) parts.push('deeper')
  if (dH > 3) parts.push('warmer')
  else if (dH < -3) parts.push('cooler')
  return parts.length ? `Slightly ${parts.join(' & ')}` : 'Very close to your skin'
}

/** 0–100 "match" score from ΔE (for display only). */
function matchScore(dE) {
  return Math.max(0, Math.round(100 - dE * 4))
}

export function matchShades(skinLab, count = 3) {
  return CATALOGUE.map((shade) => {
    const dE = deltaE(skinLab, shade.lab)
    return { ...shade, dE, score: matchScore(dE), relation: describeRelation(skinLab, shade.lab) }
  })
    .sort((a, b) => a.dE - b.dE)
    .slice(0, count)
}

/**
 * Confidence combines how close the best shade is and how steady the scan was
 * (spread = average ΔE of individual frames from the final reading), and whether
 * the scan was calibrated with white paper.
 */
export function confidenceLevel(bestDE, spread, calibrated) {
  // Tested on real faces: with face-metered auto-exposure an uncalibrated scan loses skin depth
  // almost entirely (16–24 ΔE off), so it is always low confidence.
  if (!calibrated) return 'Low'
  if (bestDE < 3 && spread < 2) return 'High'
  if (bestDE < 6 && spread < 4) return 'Medium'
  return 'Low'
}
