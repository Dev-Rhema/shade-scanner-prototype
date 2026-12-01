import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getFaceLandmarker } from '../lib/faceLandmarker'
import { analyseFrame } from '../lib/skin'
import { deltaE, labToHex, labToLch, medianLab } from '../lib/color'

const ANALYSIS_WIDTH = 720 // analysis resolution: more pixels per skin region, still fast enough per frame
const TARGET_FRAMES = 45 // good frames needed for a scan (~1.5–3 s)
const SCAN_TIMEOUT_MS = 8000
const SETTLE_FRAMES = 10 // consecutive good frames before readings count (lets auto-exposure/white balance settle)
// The screen turns white during the scan to light the face from the front. The camera needs a
// moment to re-adjust to the new light, so frames from the first part of the flash are skipped.
const SCREEN_LIGHT_SETTLE_MS = 700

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
  const [status, setStatus] = useState({ ok: false, message: 'Starting camera' })
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [showDetails, setShowDetails] = useState(false)
  const [screenLight, setScreenLight] = useState(true)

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

        const w = Math.min(ANALYSIS_WIDTH, video.videoWidth)
        const h = Math.round((w * video.videoHeight) / video.videoWidth)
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
          if (overexposedFrames > 8) {
            overexposedFrames = 0
            lowerExposure(track)
          }

          const scan = scanRef.current
          if (scan) {
            if (analysis.ok && goodStreak >= SETTLE_FRAMES && now - scan.startedAt >= scan.settleMs) {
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
              setStatus({ ok: false, message: 'Scan interrupted. Keep still and try again.' })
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
    scanRef.current = {
      frames: [],
      startedAt: performance.now(),
      settleMs: screenLight ? SCREEN_LIGHT_SETTLE_MS : 0,
      snapshot: null,
    }
    setScanning(true)
    setProgress(0)
  }

  const live = status.skinLab
  const canScan = phase === 'live' && !scanning && status.ok
  const ready = canScan && status.calibrated
  const lch = live ? labToLch(live) : null
  const statusText =
    phase === 'loading'
      ? 'Starting camera'
      : phase === 'error'
        ? 'Camera unavailable'
        : scanning
          ? 'Scanning. Hold still.'
          : status.message

  return (
    <div className="flex flex-col">
      {scanning && screenLight && (
        // Pure white on purpose: this is a light source, not decoration. The paper sees the same
        // light, so its colour is corrected along with everything else.
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4"
          style={{ background: '#ffffff' }}
        >
          <p className="text-label text-ink uppercase">Hold still</p>
          <div className="h-px w-[160px] bg-line">
            <div className="h-full bg-ink transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm bg-ink">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`h-[62%] w-[62%] rounded-[50%] border transition-colors ${
              status.ok ? 'border-paper' : 'border-paper/40'
            }`}
          />
        </div>

        {phase === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink">
            <p className="text-label text-paper/70 uppercase">Loading scanner</p>
          </div>
        )}

        {phase === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink p-6 text-center">
            <p className="text-small text-paper">{error}</p>
          </div>
        )}

        {scanning && (
          <div className="absolute inset-x-0 bottom-0 h-px bg-paper/25">
            <div className="h-full bg-paper transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 text-small">
          <span className={`size-[6px] shrink-0 rounded-full ${ready ? 'bg-ok' : 'bg-faint'}`} />
          <span className={ready ? 'text-ink' : 'text-muted'}>{statusText}</span>
        </p>
        <p className="shrink-0 font-mono text-data text-faint">Paper {status.calibrated ? 'on' : 'off'}</p>
      </div>

      {/* Paper is required for the main scan: without it the camera's auto-exposure hides skin depth. */}
      <Button className="mt-5 w-full" onClick={startScan} disabled={!ready}>
        {scanning ? 'Scanning' : 'Scan my skin'}
      </Button>

      <div className="mt-4 flex items-center justify-between">
        <Button variant="quiet" onClick={onCancel}>
          Back
        </Button>
        <Button variant="quiet" disabled={!canScan} onClick={startScan} className="disabled:opacity-40">
          Scan without paper
        </Button>
        <Button variant="quiet" onClick={() => setShowDetails((v) => !v)}>
          {showDetails ? 'Hide readings' : 'Show readings'}
        </Button>
      </div>

      <label className="mt-4 flex cursor-pointer items-center justify-between border-t border-line pt-4 text-small">
        <span className="flex flex-col gap-1">
          <span>Use screen as light</span>
          <span className="text-muted">The screen turns white for two seconds to light your face.</span>
        </span>
        <input
          type="checkbox"
          checked={screenLight}
          onChange={(e) => setScreenLight(e.target.checked)}
          className="size-4 shrink-0 accent-ink"
        />
      </label>

      {showDetails && (
        <Card className="mt-5 flex-row items-center gap-5">
          <div
            className="size-7 shrink-0 rounded-full bg-line"
            style={live ? { background: labToHex(live) } : undefined}
          />
          {lch ? (
            <dl className="grid flex-1 grid-cols-4 gap-x-4 gap-y-1 font-mono text-data">
              <dt className="text-faint">L*</dt>
              <dt className="text-faint">chroma</dt>
              <dt className="text-faint">hue</dt>
              <dt className="text-faint">paper</dt>
              <dd>{lch.l.toFixed(1)}</dd>
              <dd>{lch.c.toFixed(1)}</dd>
              <dd>{lch.h.toFixed(1)}</dd>
              <dd>{status.calibrated ? 'on' : 'off'}</dd>
            </dl>
          ) : (
            <p className="text-small text-muted">No reading yet</p>
          )}
        </Card>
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
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(245,241,236,0.95)'
    ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    ctx.restore()
  }
  ctx.lineWidth = 1
  ctx.strokeStyle = analysis.ok ? 'rgba(245,241,236,0.95)' : 'rgba(245,241,236,0.45)'
  for (const r of analysis.regions) {
    ctx.beginPath()
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2)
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
