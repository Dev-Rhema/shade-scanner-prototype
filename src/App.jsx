import { useState } from 'react'
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from '@/components/ui/navigation-menu'
import Intro from './components/Intro'
import Scanner from './components/Scanner'
import Results from './components/Results'
import { hexToLab } from './lib/color'

const SCREENS = {
  intro: { name: 'Prepare', step: 1 },
  scan: { name: 'Scan', step: 2 },
  results: { name: 'Results', step: 3 },
}

// Dev only: open ?demo=results to see the results screen without scanning.
const DEMO_RESULT = { skinLab: hexToLab('#b08872'), spread: 1.1, calibrated: true, frames: 45, snapshot: null }
const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null

export default function App() {
  const [step, setStep] = useState(demo === 'results' ? 'results' : demo === 'scan' ? 'scan' : 'intro')
  const [result, setResult] = useState(demo === 'results' ? DEMO_RESULT : null)
  const [bag, setBag] = useState([])
  const screen = SCREENS[step]

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-line bg-paper">
        <div className="mx-auto flex h-nav max-w-column items-center justify-between px-gutter">
          <span className="font-display text-wordmark">Shade Finder</span>
          <NavigationMenu>
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuLink href="#">Shop</NavigationMenuLink>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink active href="#">
                  Finder
                </NavigationMenuLink>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink href="#">
                  Bag <span className="font-mono text-data tracking-normal normal-case">{bag.length}</span>
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </div>
      </header>

      <main className="mx-auto max-w-column px-gutter pt-6 pb-8">
        <div className="mb-6 flex items-baseline justify-between border-b border-line pb-3">
          <span className="text-label text-muted uppercase">{screen.name}</span>
          <span className="font-mono text-data text-faint">{screen.step} / 3</span>
        </div>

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
          <Results
            result={result}
            bag={bag}
            onAdd={(id) => setBag((b) => (b.includes(id) ? b : [...b, id]))}
            onRescan={() => setStep('scan')}
          />
        )}
      </main>
    </div>
  )
}
