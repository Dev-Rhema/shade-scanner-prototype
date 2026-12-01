import { useMemo, useState } from 'react'
import { describeDepth, describeUndertone, labToHex } from '../lib/color'
import { confidenceLevel, matchShades } from '../lib/match'

const CONFIDENCE_STYLE = {
  High: 'bg-emerald-100 text-emerald-800',
  Medium: 'bg-amber-100 text-amber-800',
  Low: 'bg-rose-100 text-rose-800',
}

const CONFIDENCE_TEXT = {
  High: 'Great scan. These shades should be very close.',
  Medium: 'Good scan. Compare the top shades, or try a sample first.',
  Low: 'Lighting may have affected this scan. Try again in daylight, or order samples.',
}

export default function Results({ result, onRescan }) {
  const { skinLab, spread, snapshot, calibrated } = result
  const matches = useMemo(() => matchShades(skinLab), [skinLab])
  const [selectedId, setSelectedId] = useState(matches[0].id)
  const [bag, setBag] = useState([])

  const skinHex = labToHex(skinLab)
  const selected = matches.find((m) => m.id === selectedId)
  const confidence = confidenceLevel(matches[0].dE, spread, calibrated)

  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        <p className="text-xs font-semibold tracking-[0.2em] text-blush-500 uppercase">Your results</p>
        <h1 className="mt-2 font-serif text-3xl">Your recommended shades</h1>
      </div>

      {/* Skin summary */}
      <div className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm">
        {snapshot && <img src={snapshot} alt="Your scan" className="h-20 w-20 rounded-2xl object-cover" />}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="h-5 w-5 rounded-full border border-stone-200" style={{ background: skinHex }} />
            <p className="font-semibold">Your skin tone</p>
          </div>
          <p className="mt-1 text-sm text-stone-600">
            {describeDepth(skinLab.l)} · {describeUndertone(skinLab)} undertone
          </p>
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${CONFIDENCE_STYLE[confidence]}`}>
            {confidence} confidence
          </span>
        </div>
      </div>
      <p className="-mt-3 text-center text-sm text-stone-500">
        {CONFIDENCE_TEXT[confidence]}{' '}
        {calibrated
          ? 'Calibrated with white paper.'
          : 'For a more accurate result, scan again holding white paper under your chin.'}
      </p>

      {/* Side-by-side comparison */}
      <div className="flex flex-col items-center gap-3">
        <div className="relative h-40 w-40 overflow-hidden rounded-full shadow-lg ring-4 ring-white">
          <div className="absolute inset-y-0 left-0 w-1/2" style={{ background: skinHex }} />
          <div className="absolute inset-y-0 right-0 w-1/2" style={{ background: selected.hex }} />
        </div>
        <div className="flex w-40 justify-between text-xs text-stone-500">
          <span>Your skin</span>
          <span>{selected.id}</span>
        </div>
      </div>

      {/* Matches */}
      <ul className="flex flex-col gap-3">
        {matches.map((shade, i) => {
          const isSelected = shade.id === selectedId
          const inBag = bag.includes(shade.id)
          return (
            <li key={shade.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(shade.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedId(shade.id)}
                className={`flex cursor-pointer items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-2 transition ${
                  isSelected ? 'ring-blush-500' : 'ring-transparent hover:ring-blush-100'
                }`}
              >
                <span
                  className="h-14 w-14 shrink-0 rounded-full border border-stone-200 shadow-inner"
                  style={{ background: shade.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{shade.name}</p>
                    {i === 0 && (
                      <span className="rounded-full bg-blush-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blush-600 uppercase">
                        Best match
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-stone-600">
                    {shade.depth} · {shade.undertone}
                  </p>
                  <p className="text-xs text-stone-400">
                    {shade.relation} · {shade.score}% match{' '}
                    <span className="font-mono">(ΔE {shade.dE.toFixed(1)})</span>
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setBag((b) => (b.includes(shade.id) ? b : [...b, shade.id]))
                  }}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    inBag ? 'bg-emerald-100 text-emerald-800' : 'bg-ink text-white hover:bg-stone-700'
                  }`}
                >
                  {inBag ? 'Added ✓' : 'Add'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="rounded-2xl bg-blush-100 p-4 text-center text-sm text-blush-600">
        Not quite right? <strong>Free shade exchange</strong> on any shade recommended by the scan.
      </div>

      <button
        onClick={onRescan}
        className="w-full rounded-full border-2 border-ink py-3.5 font-semibold transition hover:bg-ink hover:text-white"
      >
        Scan again
      </button>
    </div>
  )
}
