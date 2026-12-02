import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { describeDepth, describeUndertone, labToHex } from '../lib/color'
import { confidenceLevel, matchShades } from '../lib/match'
import PerfectCorpCompare from './PerfectCorpCompare'

const CONFIDENCE_TEXT = {
  High: 'Clear scan. These shades should be very close.',
  Medium: 'Good scan. Compare the top shades side by side.',
  Low: 'Light may have affected this scan. Try again in daylight.',
}

function meta(shade) {
  return `${shade.depth}, ${shade.undertone.toLowerCase()}`
}

function Swatch({ hex, selected }) {
  return (
    <span
      className={`size-7 shrink-0 rounded-full ${selected ? 'outline outline-1 outline-offset-[3px] outline-clay' : ''}`}
      style={{ background: hex }}
    />
  )
}

export default function Results({ result, onRescan }) {
  const { skinLab, spread, snapshot } = result
  const matches = useMemo(() => matchShades(skinLab, 3), [skinLab])
  const [selectedId, setSelectedId] = useState(matches[0].id)

  const skinHex = labToHex(skinLab)
  const selected = matches.find((m) => m.id === selectedId)
  const confidence = confidenceLevel(matches[0].dE, spread)

  return (
    <div className="flex flex-col gap-section">
      <h1 className="font-display text-display">
        Your <em>shades</em>.
      </h1>

      <section className="-mt-4">
        <Card className="flex-row gap-0 overflow-hidden p-0">
          <div className="relative w-[112px] shrink-0" style={{ background: skinHex }}>
            {snapshot && <img src={snapshot} alt="Your scan" className="absolute inset-0 h-full w-full object-cover" />}
            <span className="absolute bottom-2 left-2 bg-paper/85 px-1 font-mono text-data">
              {skinHex.toUpperCase()}
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-4 p-card">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-small">
              <dt className="text-muted">Skin tone</dt>
              <dd>{describeDepth(skinLab.l)}</dd>
              <dt className="text-muted">Undertone</dt>
              <dd>{describeUndertone(skinLab)}</dd>
              <dt className="text-muted">Confidence</dt>
              <dd>{confidence}</dd>
            </dl>
            <p className="border-t border-line pt-3 text-small text-muted">{CONFIDENCE_TEXT[confidence]}</p>
          </div>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-label text-muted uppercase">Side by side</h2>
        <div className="flex h-[144px] overflow-hidden rounded-sm" aria-label="Comparison">
          <div className="flex flex-1 items-end p-3" style={{ background: skinHex }}>
            <span className="bg-paper/85 px-2 py-1 text-label uppercase">Your skin</span>
          </div>
          <div className="w-px bg-paper" />
          <div className="flex flex-1 items-end justify-end p-3" style={{ background: selected.hex }}>
            <span className="bg-paper/85 px-2 py-1 text-label uppercase">{selected.id}</span>
          </div>
        </div>
        <p className="text-small text-muted">Tap any shade below to compare it with your skin.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading">Recommended</h2>
        <ul className="border-t border-line">
          {matches.map((shade, i) => {
            return (
              <li
                key={shade.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(shade.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedId(shade.id)}
                className="flex cursor-pointer items-center gap-4 border-b border-line py-4"
              >
                <Swatch hex={shade.hex} selected={shade.id === selectedId} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-medium leading-tight">
                    {shade.name}
                    {i === 0 && <span className="ml-2 font-display font-normal text-faint italic">best match</span>}
                  </p>
                  <p className="text-small text-muted">
                    {meta(shade)} · {shade.relation.toLowerCase()}
                  </p>
                  <p className="font-mono text-data text-faint">ΔE {shade.dE.toFixed(1)}</p>
                </div>
                <p className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-display text-heading">{shade.score}%</span>
                  <span className="text-label text-muted uppercase">match</span>
                </p>
              </li>
            )
          })}
        </ul>
      </section>

      <PerfectCorpCompare faceCrop={result.faceCrop} ourLab={skinLab} />

      <Button variant="outline" className="w-full" onClick={onRescan}>
        Scan again
      </Button>
    </div>
  )
}
