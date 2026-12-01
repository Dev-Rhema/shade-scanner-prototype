import { useState } from 'react'
import Intro from './components/Intro'
import Scanner from './components/Scanner'
import Results from './components/Results'

export default function App() {
  const [step, setStep] = useState('intro') // intro | scan | results
  const [result, setResult] = useState(null)

  return (
    <main className="mx-auto min-h-svh w-full max-w-md px-5 py-8">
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
      {step === 'results' && result && <Results result={result} onRescan={() => setStep('scan')} />}
    </main>
  )
}
