import { Button } from '@/components/ui/button'

const STEPS = [
  { title: 'Face a window', text: 'Soft daylight in front of you. No overhead or coloured lights.' },
  {
    title: 'Hold white paper under your chin',
    text: 'Plain printer paper, held flat and facing the camera. It lets the scan correct for your light.',
    figure: true,
  },
  { title: 'Bare skin if you can', text: 'Foundation or tinted products change the reading.' },
  { title: 'Hold still', text: 'Look straight at the camera for about two seconds.' },
]

/** How to hold the paper: a phone screen showing a face with a sheet held flat under the chin. */
function PaperFigure() {
  const skin = '#b88a6c'
  const skinShade = '#a67a5d'
  return (
    <figure className="mt-3 flex flex-col gap-2">
      <svg
        viewBox="0 0 280 230"
        className="w-full max-w-[280px] rounded-sm border border-line bg-surface"
        role="img"
        aria-label="A face on a phone screen with a sheet of white paper held flat just under the chin"
      >
        {/* phone screen */}
        <rect x="74" y="10" width="132" height="210" rx="16" fill="#f5f1ec" stroke="#cfc4b8" strokeWidth="1.5" />
        {/* shoulders, neck, head */}
        <path d="M86 220 C 90 170, 190 170, 194 220 Z" fill={skinShade} />
        <rect x="127" y="112" width="26" height="40" fill={skinShade} />
        <ellipse cx="140" cy="78" rx="33" ry="41" fill={skin} />
        {/* the paper, with the dashed guide box the scanner shows */}
        <rect x="96" y="125" width="88" height="66" fill="none" stroke="#3f6b4e" strokeWidth="1.5" />
        <rect x="101" y="130" width="78" height="56" fill="#ffffff" stroke="#1c1714" strokeWidth="1" />
        {/* hands holding the sheet */}
        <rect x="94" y="166" width="14" height="24" rx="7" fill={skin} />
        <rect x="172" y="166" width="14" height="24" rx="7" fill={skin} />
        {/* "paper found" tick */}
        <circle cx="140" cy="158" r="10" fill="#3f6b4e" />
        <path d="M135 158l3.5 3.5 6.5-7" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <figcaption className="text-small text-muted">
        Fill the box under your chin with the paper. A green tick shows when it's found.
      </figcaption>
    </figure>
  )
}

export default function Intro({ onStart }) {
  return (
    <div className="flex flex-col gap-section">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-display">
          Find your <em>shade</em>.
        </h1>
        <p className="text-muted">
          A short face scan reads your skin tone and recommends the three closest shades in the range. You'll need a
          sheet of plain white paper.
        </p>
      </div>

      <ol className="border-t border-line">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4 border-b border-line py-4">
            <span className="w-[40px] shrink-0 font-display text-heading text-faint">
              {String(i + 1).padStart(2, '0')}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-medium leading-tight">{step.title}</p>
              <p className="text-small text-muted">{step.text}</p>
              {step.figure && <PaperFigure />}
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3">
        <Button className="w-full" onClick={onStart}>
          Start scan
        </Button>
        <p className="text-center text-small text-faint">Your camera image stays on this device.</p>
      </div>
    </div>
  )
}
