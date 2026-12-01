const TIPS = [
  { title: 'Face a window', text: 'Soft daylight in front of you works best. Avoid overhead or coloured lights.' },
  { title: 'Hold white paper under your chin', text: 'Optional, but the most accurate option: plain printer paper lets the scan correct for your lighting and camera.' },
  { title: 'Bare skin if you can', text: 'Foundation or tinted products will change your reading.' },
  { title: 'Hold still', text: 'Look straight at the camera for about 2 seconds.' },
]

export default function Intro({ onStart }) {
  return (
    <div className="flex flex-col gap-8">
      <div className="text-center">
        <p className="text-xs font-semibold tracking-[0.2em] text-blush-500 uppercase">Shade Finder</p>
        <h1 className="mt-3 font-serif text-4xl leading-tight">Find your foundation shade in seconds</h1>
        <p className="mt-3 text-stone-600">
          A quick face scan reads your skin tone and recommends your 3 closest shades.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {TIPS.map((tip) => (
          <li key={tip.title} className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm">
            <div>
              <p className="font-semibold">{tip.title}</p>
              <p className="text-sm text-stone-600">{tip.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3">
        <button
          onClick={onStart}
          className="w-full rounded-full bg-blush-600 py-4 font-semibold text-white shadow transition hover:bg-blush-500"
        >
          Start face scan
        </button>
        <p className="text-center text-xs text-stone-500">
          Your camera image is processed on your device and never uploaded.
        </p>
      </div>
    </div>
  )
}
