import { useEffect, useRef, useState } from 'react'
import { getFaceLandmarker } from '../lib/faceLandmarker'
import { analyseFrame } from '../lib/skin'
import { deltaE, labToHex, labToLch, medianLab } from '../lib/color'

const ANALYSIS_WIDTH = 480 // frames are downscaled to this width for speed
const TARGET_FRAMES = 45 // good frames needed for a scan (~1.5–3 s)
const SCAN_TIMEOUT_MS = 8000
const SETTLE_FRAMES = 10 // consecutive good frames before readings count (lets auto-exposure/white balance settle)

export default function Scanner({ onComplete, onCancel }) {
  const videoRef = useRef(null)
  const overlayRef = useRef(null)
  const scanRef = useRef(null) // { frames: { lab, calibrated }[], startedAt, snapshot }
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const [phase, setPhase] = useState('loading') // loading | live | error
  const [error, setError] = useState('')
  const [status, setStatus] = useState({ ok: false, message: 'Starting camera…' })
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    let cancelled = false
    let stream
    let raf = 0

    async function start() {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error('insecure'), { name: 'InsecureContext' })
        }
        const [landmarker, s] = await Promise.all([
          getFaceLandmarker(),
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          }),
        ])
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        const video = videoRef.current
        video.srcObject = s
        await video.play()
        if (cancelled) return

        const w = ANALYSIS_WIDTH
        const h = Math.round((ANALYSIS_WIDTH * video.videoHeight) / video.videoWidth)
        const work = document.createElement('canvas')
        work.width = w
        work.height = h
        const workCtx = work.getContext('2d', { willReadFrequently: true })
        const overlay = overlayRef.current
        overlay.width = w
        overlay.height = h
        const overlayCtx = overlay.getContext('2d')

        setPhase('live')
        let lastVideoTime = -1
        let lastUi = 0
        let goodStreak = 0
        let overexposedFrames = 0
        const track = s.getVideoTracks()[0]
        let lastCalibrated = false

        const loop = () => {
          raf = requestAnimationFrame(loop)
          if (video.readyState < 2 || video.currentTime === lastVideoTime) return
          lastVideoTime = video.currentTime

          const now = performance.now()
          const result = landmarker.detectForVideo(video, now)
          workCtx.drawImage(video, 0, 0, w, h)
          const image = workCtx.getImageData(0, 0, w, h)
          const analysis = analyseFrame(result.faceLandmarks?.[0], image)

          drawOverlay(overlayCtx, w, h, analysis)

          // A change in calibration (paper appearing/disappearing) also restarts the settle count.
          const calibrationChanged = analysis.calibrated !== lastCalibrated
          lastCalibrated = analysis.calibrated
          goodStreak = analysis.ok && !calibrationChanged ? goodStreak + 1 : 0

          // White paper blown out to pure white can't be used as a reference. Where the
          // camera allows it (mostly Android Chrome), step the exposure down until it isn't.
          overexposedFrames = analysis.paperOverexposed ? overexposedFrames + 1 : 0
          if (overexposedFrames > 15) {
            overexposedFrames = 0
            lowerExposure(track)
          }

          const scan = scanRef.current
          if (scan) {
            if (analysis.ok && goodStreak >= SETTLE_FRAMES) {
              scan.frames.push({ lab: analysis.skinLab, calibrated: analysis.calibrated })
              if (!scan.snapshot && scan.frames.length > TARGET_FRAMES / 2) {
                scan.snapshot = takeSnapshot(video)
              }
            }
            if (scan.frames.length >= TARGET_FRAMES) {
              scanRef.current = null
              finish(scan)
              return
            }
            if (now - scan.startedAt > SCAN_TIMEOUT_MS) {
              scanRef.current = null
              setScanning(false)
              setProgress(0)
              setStatus({ ok: false, message: 'Scan interrupted: keep still in good light and try again' })
              lastUi = now + 1500 // keep that message on screen briefly
              return
            }
          }

          if (now - lastUi > 120) {
            lastUi = now
            setStatus(analysis)
            if (scan) setProgress(scan.frames.length / TARGET_FRAMES)
          }
        }
        raf = requestAnimationFrame(loop)
      } catch (err) {
        if (cancelled) return
        setPhase('error')
        if (err.name === 'InsecureContext') {
          setError('The camera only works on a secure page (https:// or localhost).')
        } else if (err.name === 'NotAllowedError') {
          setError('Camera access was blocked. Allow camera access in your browser settings and try again.')
        } else if (err.name === 'NotFoundError') {
          setError('No camera was found on this device.')
        } else {
          setError(`Something went wrong starting the scanner (${err.message || err.name}).`)
        }
      }
    }

    function finish(scan) {
      // Never mix corrected and uncorrected readings: use the calibrated frames if most frames had paper.
      const withPaper = scan.frames.filter((f) => f.calibrated)
      const calibrated = withPaper.length >= scan.frames.length * 0.6
      const labs = (calibrated ? withPaper : scan.frames.filter((f) => !f.calibrated)).map((f) => f.lab)
      const skinLab = medianLab(labs)
      const spread = labs.reduce((sum, lab) => sum + deltaE(skinLab, lab), 0) / labs.length
      setProgress(1)
      onCompleteRef.current({
        skinLab,
        spread,
        calibrated,
        frames: labs.length,
        snapshot: scan.snapshot || takeSnapshot(videoRef.current),
      })
    }

    start()
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  function startScan() {
    scanRef.current = { frames: [], startedAt: performance.now(), snapshot: null }
    setScanning(true)
    setProgress(0)
  }

  const live = status.skinLab
  const lch = live ? labToLch(live) : null

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-ink shadow-lg">
        <video
          ref={videoRef}
          playsInline
          muted
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
        <canvas
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />

        {/* Face guide oval */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`h-[62%] w-[62%] rounded-[50%] border-4 border-dashed transition-colors ${
              status.ok ? 'border-emerald-400/90' : 'border-white/60'
            }`}
          />
        </div>

        {phase === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/80 text-white">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
            <p className="text-sm">Loading scanner…</p>
          </div>
        )}

        {phase === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/90 p-6 text-center text-white">
            <p>{error}</p>
          </div>
        )}

        {phase === 'live' && (
          <div className="absolute inset-x-0 top-0 p-4">
            <div
              className={`mx-auto w-fit rounded-full px-4 py-2 text-center text-sm font-medium shadow transition-colors ${
                status.ok ? 'bg-emerald-500 text-white' : 'bg-white/90 text-ink'
              }`}
            >
              {status.message}
            </div>
          </div>
        )}

        {scanning && (
          <div className="absolute inset-x-0 bottom-0 p-4">
            <div className="h-2 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-center text-sm font-medium text-white drop-shadow">Scanning… hold still</p>
          </div>
        )}
      </div>

      <button
        onClick={startScan}
        disabled={phase !== 'live' || scanning || !status.ok}
        className="w-full rounded-full bg-blush-600 py-4 font-semibold text-white shadow transition hover:bg-blush-500 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500"
      >
        {scanning ? 'Scanning…' : 'Scan my skin'}
      </button>

      <div className="flex items-center justify-between text-sm">
        <button onClick={onCancel} className="text-stone-500 underline-offset-4 hover:underline">
          Back
        </button>
        <button
          onClick={() => setShowDetails((v) => !v)}
          className="text-stone-500 underline-offset-4 hover:underline"
        >
          {showDetails ? 'Hide' : 'Show'} live readings
        </button>
      </div>

      {showDetails && (
        <div className="flex items-center gap-4 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <div
            className="h-14 w-14 shrink-0 rounded-full border border-stone-200"
            style={{ background: live ? labToHex(live) : '#eee' }}
          />
          {lch ? (
            <dl className="grid grid-cols-3 gap-x-4 gap-y-1 font-mono text-xs">
              <dt className="text-stone-400">L*</dt>
              <dt className="text-stone-400">chroma</dt>
              <dt className="text-stone-400">hue°</dt>
              <dd>{lch.l.toFixed(1)}</dd>
              <dd>{lch.c.toFixed(1)}</dd>
              <dd>{lch.h.toFixed(1)}</dd>
            </dl>
          ) : (
            <p className="text-stone-400">No reading yet</p>
          )}
        </div>
      )}
    </div>
  )
}

/** Lowers exposure compensation by one step, if the camera supports it. */
function lowerExposure(track) {
  const range = track?.getCapabilities?.().exposureCompensation
  if (!range) return
  const current = track.getSettings().exposureCompensation ?? 0
  const next = Math.max(range.min, current - (range.step || 0.33))
  if (next < current) {
    track.applyConstraints({ advanced: [{ exposureCompensation: next }] }).catch(() => {})
  }
}

/** Draws the sampled skin areas on top of the video. */
function drawOverlay(ctx, w, h, analysis) {
  ctx.clearRect(0, 0, w, h)
  if (analysis.calibrated && analysis.paperBox) {
    const b = analysis.paperBox
    ctx.save()
    ctx.setLineDash([6, 4])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    ctx.restore()
  }
  ctx.lineWidth = 2
  for (const r of analysis.regions) {
    ctx.beginPath()
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2)
    ctx.fillStyle = labToHex(r.lab)
    ctx.fill()
    ctx.strokeStyle = analysis.ok ? '#34d399' : 'rgba(255,255,255,0.8)'
    ctx.stroke()
  }
}

/** Mirrored JPEG of the current frame, kept in memory only (never uploaded). */
function takeSnapshot(video) {
  const c = document.createElement('canvas')
  const scale = Math.min(1, 720 / video.videoWidth)
  c.width = Math.round(video.videoWidth * scale)
  c.height = Math.round(video.videoHeight * scale)
  const ctx = c.getContext('2d')
  ctx.translate(c.width, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}
