import { useState } from 'react'
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from '@/components/ui/navigation-menu'
import Intro from './components/Intro'
import Scanner from './components/Scanner'
import Results from './components/Results'
import { hexToLab } from './lib/color'

const STEPS = [
  { id: 'intro', name: 'Prepare' },
  { id: 'scan', name: 'Scan' },
  { id: 'results', name: 'Results' },
]

// Dev only: open ?demo=results to see the results screen without scanning.
const DEMO_RESULT = { skinLab: hexToLab('#b08872'), spread: 1.1, calibrated: true, frames: 45, snapshot: null }
const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null

export default function App() {
  const [step, setStep] = useState(demo === 'results' ? 'results' : demo === 'scan' ? 'scan' : 'intro')
  const [result, setResult] = useState(demo === 'results' ? DEMO_RESULT : null)

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-line bg-paper">
        <div className="mx-auto flex h-nav max-w-column items-center justify-between px-gutter">
          <span className="font-display text-wordmark">Shade Finder</span>
          <NavigationMenu aria-label="Steps">
            <NavigationMenuList>
              {STEPS.map((s) => (
                <NavigationMenuItem key={s.id}>
                  <NavigationMenuLink asChild active={step === s.id}>
                    <button
                      type="button"
                      aria-current={step === s.id ? 'step' : undefined}
                      disabled={s.id === 'results' && !result}
                      onClick={() => setStep(s.id)}
                      className="disabled:cursor-default disabled:text-faint"
                    >
                      {s.name}
                    </button>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              ))}
            </NavigationMenuList>
          </NavigationMenu>
        </div>
      </header>

      <main className="mx-auto max-w-column px-gutter pt-6 pb-8">
        {step === 'intro' && <Intro onStart={() => setStep('scan')} />}
        {step === 'scan' && (
          <Scanner
            onCancel={() => setStep('intro')}
            onComplete={(r) => {
              setResult(r)
              setStep('results')
            }}
          />
        )}
        {step === 'results' && result && (
          <Results result={result} onRescan={() => setStep('scan')} />
        )}
      </main>
    </div>
  )
}
