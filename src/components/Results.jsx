import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { describeDepth, describeUndertone, labToHex } from '../lib/color'
import { confidenceLevel, matchShades } from '../lib/match'
import BagDialog from './BagDialog'

const CONFIDENCE_TEXT = {
  High: 'Clear scan with paper. These shades should be very close.',
  Medium: 'Good scan. Compare the top shades side by side.',
  Low: 'Light may have affected this scan. Try again in daylight with paper.',
}

const PREVIEW_COUNT = 6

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

export default function Results({ result, bag, onAdd, onRescan }) {
  const { skinLab, spread, snapshot, calibrated } = result
  const ranked = useMemo(() => matchShades(skinLab, Infinity), [skinLab])
  const matches = ranked.slice(0, 3)
  const [selectedId, setSelectedId] = useState(matches[0].id)
  const [query, setQuery] = useState('')
  const [justAdded, setJustAdded] = useState(null)

  const skinHex = labToHex(skinLab)
  const selected = ranked.find((m) => m.id === selectedId)
  const confidence = confidenceLevel(matches[0].dE, spread, calibrated)

  const q = query.trim().toLowerCase()
  const browse = q
    ? ranked.filter((s) => `${s.id} ${s.name} ${s.depth} ${s.undertone}`.toLowerCase().includes(q))
    : ranked.slice(3, 3 + PREVIEW_COUNT)

  function add(shade) {
    onAdd(shade.id)
    setJustAdded(shade)
  }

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
              <dt className="text-muted">Calibration</dt>
              <dd>{calibrated ? 'With paper' : 'Without paper'}</dd>
            </dl>
            <p className="border-t border-line pt-3 text-small text-muted">{CONFIDENCE_TEXT[confidence]}</p>
          </div>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex h-[144px] overflow-hidden rounded-sm" aria-label="Comparison">
          <div className="flex flex-1 items-end p-3" style={{ background: skinHex }}>
            <span className="bg-paper/85 px-2 py-1 text-label uppercase">Your skin</span>
          </div>
          <div className="w-px bg-paper" />
          <div className="flex flex-1 items-end justify-end p-3" style={{ background: selected.hex }}>
            <span className="bg-paper/85 px-2 py-1 text-label uppercase">{selected.id}</span>
          </div>
        </div>
        <Button className="w-full" disabled={bag.includes(selected.id)} onClick={() => add(selected)}>
          {bag.includes(selected.id) ? `${selected.id} is in your bag` : `Add ${selected.id} to bag`}
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading">Recommended</h2>
        <ul className="border-t border-line">
          {matches.map((shade, i) => {
            const inBag = bag.includes(shade.id)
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
                {inBag && <span className="font-mono text-data text-muted">In bag</span>}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading">All shades</h2>
        <label className="mt-3 flex flex-col gap-1">
          <span className="text-label text-muted uppercase">Search the range</span>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="230, deep, warm" />
        </label>
        <ul>
          {browse.map((shade) => (
            <li
              key={shade.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(shade.id)}
              onKeyDown={(e) => e.key === 'Enter' && setSelectedId(shade.id)}
              className="flex cursor-pointer items-center gap-4 border-b border-line py-3"
            >
              <Swatch hex={shade.hex} selected={shade.id === selectedId} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-medium leading-tight">{shade.name}</p>
                <p className="text-small text-muted">{meta(shade)}</p>
              </div>
              <p className="font-mono text-data text-faint">ΔE {shade.dE.toFixed(1)}</p>
            </li>
          ))}
          {browse.length === 0 && <li className="py-4 text-small text-muted">No shades match “{query}”.</li>}
        </ul>
      </section>

      <Button variant="outline" className="w-full" onClick={onRescan}>
        Scan again
      </Button>

      <BagDialog shade={justAdded} meta={justAdded && meta(justAdded)} onClose={() => setJustAdded(null)} />
    </div>
  )
}
