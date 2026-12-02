import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { deltaE, describeDepth, describeUndertone, hexToLab, labToHex } from '../lib/color'
import { matchShades } from '../lib/match'

const ERROR_TEXT = {
  CreditInsufficiency: 'The YouCam account has no units left. Add units in the YouCam console.',
  error_no_face: 'Perfect Corp could not find a face in the photo.',
  error_pose: 'Perfect Corp says the face was not straight on. Scan again looking at the camera.',
}

/**
 * Test tool: sends the face photo from this scan to Perfect Corp's skin tone API and shows
 * its reading and matches next to ours, so the two can be compared under the same light.
 */
export default function PerfectCorpCompare({ faceCrop, ourLab }) {
  const [state, setState] = useState({ phase: 'idle' })

  async function run() {
    setState({ phase: 'loading' })
    try {
      const res = await fetch('/api/skin-tone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: faceCrop }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.skinColor) {
        const known = ERROR_TEXT[json.code] || Object.entries(ERROR_TEXT).find(([k]) => json.error?.includes(k))?.[1]
        throw new Error(known || json.error || `Request failed (${res.status})`)
      }
      setState({ phase: 'done', data: json })
    } catch (err) {
      setState({ phase: 'error', message: err.message })
    }
  }

  if (!faceCrop) return null
  const theirLab = state.data && hexToLab(state.data.skinColor)
  const theirMatches = theirLab ? matchShades(theirLab, 3) : []
  const ourHex = labToHex(ourLab)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-heading">Compare with Perfect Corp</h2>
        <p className="text-small text-muted">
          Test tool. Sends the face photo from this scan to Perfect Corp's skin tone API. Uses 20 units per run.
        </p>
      </div>

      {state.phase !== 'done' && (
        <Button variant="outline" className="w-full" disabled={state.phase === 'loading'} onClick={run}>
          {state.phase === 'loading' ? 'Analysing' : 'Run Perfect Corp analysis'}
        </Button>
      )}
      {state.phase === 'error' && <p className="text-small text-error">{state.message}</p>}

      {state.phase === 'done' && (
        <Card className="gap-4">
          <div className="grid grid-cols-2 gap-4 text-small">
            {[
              ['This app', ourHex, ourLab],
              ['Perfect Corp', state.data.skinColor, theirLab],
            ].map(([label, hex, lab]) => (
              <div key={label} className="flex flex-col gap-2">
                <span className="text-label text-muted uppercase">{label}</span>
                <span className="h-[56px] rounded-sm" style={{ background: hex }} />
                <span className="font-mono text-data">{hex.toUpperCase()}</span>
                <span>
                  {describeDepth(lab.l)}, {describeUndertone(lab).toLowerCase()}
                </span>
              </div>
            ))}
          </div>
          <p className="border-t border-line pt-3 font-mono text-data text-muted">
            Difference between the two readings: ΔE {deltaE(ourLab, theirLab).toFixed(1)}
            {state.data.faceQuality?.lighting ? ` · Perfect Corp lighting check: ${state.data.faceQuality.lighting}` : ''}
          </p>
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <span className="text-label text-muted uppercase">Perfect Corp's closest shades</span>
            <ul className="flex flex-col gap-2">
              {theirMatches.map((s) => (
                <li key={s.id} className="flex items-center gap-3 text-small">
                  <span className="size-5 shrink-0 rounded-full" style={{ background: s.hex }} />
                  <span className="flex-1">{s.name}</span>
                  <span className="font-mono text-data text-faint">{s.score}%</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}
    </section>
  )
}
