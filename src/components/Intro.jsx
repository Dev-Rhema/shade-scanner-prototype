import { Button } from '@/components/ui/button'
import PaperDialog from './PaperDialog'

const STEPS = [
  { title: 'Face a window', text: 'Soft daylight in front of you. No overhead or coloured lights.' },
  { title: 'Hold white paper under your chin', text: 'Plain printer paper lets the scan correct for your light.', paper: true },
  { title: 'Bare skin if you can', text: 'Foundation or tinted products change the reading.' },
  { title: 'Hold still', text: 'Look straight at the camera for about two seconds.' },
]

export default function Intro({ onStart }) {
  return (
    <div className="flex flex-col gap-section">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-display">
          Find your <em>shade</em>.
        </h1>
        <p className="text-muted">A short face scan reads your skin tone and recommends the three closest shades in the range.</p>
      </div>

      <ol className="border-t border-line">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4 border-b border-line py-4">
            <span className="w-[40px] shrink-0 font-display text-heading text-faint">{String(i + 1).padStart(2, '0')}</span>
            <div className="flex flex-col gap-1">
              <p className="font-medium leading-tight">{step.title}</p>
              <p className="text-small text-muted">
                {step.text}{' '}
                {step.paper && (
                  <PaperDialog>
                    <Button variant="quiet" className="text-ink underline hover:text-clay">
                      Why paper?
                    </Button>
                  </PaperDialog>
                )}
              </p>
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
