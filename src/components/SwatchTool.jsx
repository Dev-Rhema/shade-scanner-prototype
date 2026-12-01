import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { describeDepth, describeUndertone, labToHex, medianLab } from '../lib/color'
import { measureSwatch } from '../lib/swatch'

const ANALYSIS_WIDTH = 480
const CAPTURE_FRAMES = 30
const STORAGE_KEY = 'shade-finder:measured-shades'

/**
 * Internal tool (open with ?tool=swatches). Measures each foundation shade swatched on white
 * paper, using the same paper correction as the face scan, and exports the result as shades.js.
 */
export default function SwatchTool() {
  const videoRef = useRef(null)
  const overlayRef = useRef(null)
  const captureRef = useRef(null)
  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState('')
  const [status, setStatus] = useState({ ok: false, message: 'Starting camera' })
  const [code, setCode] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [shades, setShades] = useState(() => JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'))
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shades))
  }, [shades])

  useEffect(() => {
    let cancelled = false
    let stream
    let raf = 0
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        })
        if (cancelled) return stream.getTracks().forEach((t) => t.stop())
        const video = videoRef.current
        video.srcObject = stream
        await video.play()
        const w = ANALYSIS_WIDTH
        const h = Math.round((w * video.videoHeight) / video.videoWidth)
        const work = Object.assign(document.createElement('canvas'), { width: w, height: h })
        const ctx = work.getContext('2d', { willReadFrequently: true })
        const overlay = overlayRef.current
        overlay.width = w
        overlay.height = h
        const octx = overlay.getContext('2d')
        const side = Math.min(w, h)
        const inner = box(w, h, side * 0.18)
        const outer = box(w, h, side * 0.34)
        setPhase('live')
        let lastUi = 0
        const loop = () => {
          raf = requestAnimationFrame(loop)
          if (video.readyState < 2) return
          ctx.drawImage(video, 0, 0, w, h)
          const result = measureSwatch(ctx.getImageData(0, 0, w, h), inner, outer)
          drawBoxes(octx, w, h, inner, outer, result.ok)
          const cap = captureRef.current
          if (cap && result.ok) {
            cap.labs.push(result.lab)
            if (cap.labs.length >= CAPTURE_FRAMES) {
              captureRef.current = null
              cap.done(medianLab(cap.labs))
            }
          }
          const now = performance.now()
          if (now - lastUi > 150) {
            lastUi = now
            setStatus(result)
          }
        }
        raf = requestAnimationFrame(loop)
      } catch (err) {
        if (!cancelled) {
          setPhase('error')
          setError(err.name === 'NotAllowedError' ? 'Camera access was blocked.' : `Camera unavailable (${err.message}).`)
        }
      }
    }
    start()
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const id = code.trim().toUpperCase()

  function capture() {
    setCapturing(true)
    captureRef.current = {
      labs: [],
      done: (lab) => {
        const entry = {
          id,
          name: `Shade ${id}`,
          depth: describeDepth(lab.l),
          undertone: describeUndertone(lab),
          hex: labToHex(lab),
          lab: { l: round(lab.l), a: round(lab.a), b: round(lab.b) },
        }
        setShades((list) => [...list.filter((s) => s.id !== id), entry].sort((a, b) => b.lab.l - a.lab.l))
        setCode('')
        setCapturing(false)
      },
    }
  }

  function exportFile() {
    const body = shades.map((s) => `  ${JSON.stringify(s).replace(/"(\w+)":/g, '$1: ')},`).join('\n')
    const text = `// Measured with the swatch tool (?tool=swatches).\n\nexport const SHADES = [\n${body}\n]\n`
    navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})
    const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))
    Object.assign(document.createElement('a'), { href: url, download: 'shades.js' }).click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-section">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-display">
          Measure <em>shades</em>.
        </h1>
        <p className="text-muted">
          Swatch each shade on plain white printer paper: a thin, even patch about 3 cm wide, like on skin. Hold it in
          daylight so the swatch fills the inner box and paper fills the outer one.
        </p>
      </div>

      <section className="flex flex-col gap-4">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm bg-ink">
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
          <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
          {phase !== 'live' && (
            <div className="absolute inset-0 flex items-center justify-center bg-ink p-6 text-center">
              <p className="text-small text-paper/80">{phase === 'error' ? error : 'Starting camera'}</p>
            </div>
          )}
        </div>
        <p className="flex items-center gap-2 text-small">
          <span className={`size-[6px] shrink-0 rounded-full ${status.ok ? 'bg-ok' : 'bg-faint'}`} />
          <span className={status.ok ? 'text-ink' : 'text-muted'}>{capturing ? 'Measuring. Hold still.' : status.message}</span>
        </p>
        <label className="flex flex-col gap-1">
          <span className="text-label text-muted uppercase">Shade code</span>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="230N" />
        </label>
        <Button className="w-full" disabled={!id || !status.ok || capturing} onClick={capture}>
          {capturing ? 'Measuring' : id ? `Measure ${id}` : 'Enter a shade code'}
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-heading">Measured</h2>
          <span className="font-mono text-data text-faint">{shades.length} shades</span>
        </div>
        {shades.length === 0 ? (
          <p className="text-small text-muted">Nothing measured yet.</p>
        ) : (
          <ul className="border-t border-line">
            {shades.map((s) => (
              <li key={s.id} className="flex items-center gap-4 border-b border-line py-3">
                <span className="size-7 shrink-0 rounded-full" style={{ background: s.hex }} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-medium leading-tight">{s.name}</p>
                  <p className="font-mono text-data text-faint">
                    L {s.lab.l} · a {s.lab.a} · b {s.lab.b}
                  </p>
                </div>
                <Button variant="quiet" onClick={() => setShades((list) => list.filter((x) => x.id !== s.id))}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Card className="gap-3">
          <p className="text-small text-muted">
            Export replaces <span className="font-mono text-data">src/lib/shades.js</span>. Measure every shade under the
            same daylight, on the same paper.
          </p>
          <Button variant="outline" className="w-full" disabled={shades.length === 0} onClick={exportFile}>
            {copied ? 'Downloaded and copied' : 'Export shades.js'}
          </Button>
        </Card>
      </section>
    </div>
  )
}

function box(w, h, half) {
  return { x0: w / 2 - half, x1: w / 2 + half, y0: h / 2 - half, y1: h / 2 + half }
}

function round(v) {
  return Math.round(v * 10) / 10
}

function drawBoxes(ctx, w, h, inner, outer, ok) {
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 1
  ctx.strokeStyle = ok ? 'rgba(245,241,236,0.95)' : 'rgba(245,241,236,0.5)'
  ctx.setLineDash([6, 4])
  ctx.strokeRect(outer.x0, outer.y0, outer.x1 - outer.x0, outer.y1 - outer.y0)
  ctx.setLineDash([])
  ctx.strokeRect(inner.x0, inner.y0, inner.x1 - inner.x0, inner.y1 - inner.y0)
}
