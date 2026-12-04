import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getFaceLandmarker } from '../lib/faceLandmarker'
import { analyseFrame } from '../lib/skin'
import { deltaE, labToHex, labToLch, medianLab } from '../lib/color'

const ANALYSIS_WIDTH = 480 // frames are downscaled to this width for speed
const TARGET_FRAMES = 45 // good frames needed for a scan (~1.5–3 s)
const SCAN_TIMEOUT_MS = 8000
// A new instruction must hold for this many frames before it replaces the one on screen,
// so the text doesn't flicker when something sits on the edge of a check.
const STEADY_FRAMES = 8

export default function Scanner({ onComplete, onCancel }) {
  const videoRef = useRef(null)
  const overlayRef = useRef(null)
  const scanRef = useRef(null) // { frames: Lab[], startedAt, snapshot }
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const [phase, setPhase] = useState('loading') // loading | live | error
  const [error, setError] = useState('')
  const [status, setStatus] = useState({
    ok: false,
    message: 'Starting camera',
  })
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
          throw Object.assign(new Error('insecure'), {
            name: 'InsecureContext',
          })
        }
        const [landmarker, s] = await Promise.all([
          getFaceLandmarker(),
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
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
        let lastAnalysis = null
        let candidate = ''
        let candidateFrames = 0
        let shownMessage = ''
        let brightPaperFrames = 0
        const track = s.getVideoTracks()[0]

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
          lastAnalysis = analysis

          // Paper too bright to use: where the browser allows it (mostly Android Chrome), step the
          // camera's exposure down until the paper is readable. iPhones don't allow this.
          brightPaperFrames = analysis.paperOverexposed ? brightPaperFrames + 1 : 0
          if (brightPaperFrames > 8) {
            brightPaperFrames = 0
            lowerExposure(track)
          }

          const scan = scanRef.current
          if (scan) {
            // Only frames corrected with the paper count towards the result.
            if (analysis.ok && analysis.calibrated) {
              scan.frames.push(analysis.skinLab)
              if (!scan.snapshot && scan.frames.length > TARGET_FRAMES / 2) {
                scan.snapshot = takeSnapshot(video)
                // A tight, unmirrored face crop taken in the same moment, for the Perfect Corp
                // comparison (its API needs the face to fill most of the image width).
                scan.faceCrop = takeFaceCrop(video, result.faceLandmarks[0])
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
              setStatus({
                ok: false,
                calibrated: false,
                paper: lastAnalysis?.paper,
                message: lastAnalysis?.ok
                  ? 'Scan interrupted. Keep still and try again.'
                  : `Scan stopped. ${lastAnalysis?.message ?? ''}`,
              })
              lastUi = now + 1500 // keep that message on screen briefly
              return
            }
          }

          if (analysis.message === candidate) candidateFrames++
          else {
            candidate = analysis.message
            candidateFrames = 1
          }
          if (candidateFrames >= STEADY_FRAMES || !shownMessage) shownMessage = candidate

          if (now - lastUi > 120 && analysis.message === shownMessage) {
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
      const skinLab = medianLab(scan.frames)
      const spread = scan.frames.reduce((sum, lab) => sum + deltaE(skinLab, lab), 0) / scan.frames.length
      setProgress(1)
      onCompleteRef.current({
        skinLab,
        spread,
        frames: scan.frames.length,
        snapshot: scan.snapshot || takeSnapshot(videoRef.current),
        faceCrop: scan.faceCrop || null,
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
      snapshot: null,
    }
    setScanning(true)
    setProgress(0)
  }

  const live = status.skinLab
  // The scan only runs once the paper is found.
  const ready = phase === 'live' && !scanning && status.ok && status.calibrated
  const paperChip = phase === 'live' ? status.paper : null
  const tip = phase === 'live' && !status.ok ? status.message : ''
  const lch = live ? labToLch(live) : null
  const statusText =
    phase === 'loading'
      ? 'Starting camera'
      : phase === 'error'
        ? 'Camera unavailable'
        : scanning
          ? 'Scanning. Hold still.'
          : status.ok
            ? status.message
            : 'Not ready yet. Follow the tip on the camera.'

  return (
    <div className="flex flex-col">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm bg-ink">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`h-[62%] w-[62%] rounded-[50%] border transition-colors ${
              ready || scanning ? 'border-paper' : 'border-paper/40'
            }`}
          />
        </div>

        {/* What to fix, live: the paper's state, then the one thing to do next. */}
        {(paperChip || tip) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-4">
            {paperChip &&
              (paperChip.found ? (
                <span className="flex items-center gap-2 rounded-sm bg-ok px-3 py-2 text-label text-paper uppercase">
                  <svg viewBox="0 0 16 16" className="size-[14px]" aria-hidden="true">
                    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  Paper found
                </span>
              ) : (
                <span
                  className={`rounded-sm px-3 py-2 text-label uppercase ${
                    paperChip.warn ? 'bg-clay text-paper' : 'bg-paper/90 text-ink'
                  }`}
                >
                  {paperChip.chip}
                </span>
              ))}
            {tip && (
              <p className="max-w-[300px] rounded-sm bg-ink/75 px-3 py-2 text-center text-small text-paper">{tip}</p>
            )}
          </div>
        )}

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

      <p className="mt-4 flex items-center gap-2 text-small">
        <span className={`size-[6px] shrink-0 rounded-full ${ready ? 'bg-ok' : 'bg-faint'}`} />
        <span className={ready ? 'text-ink' : 'text-muted'}>{statusText}</span>
      </p>

      <Button className="mt-5 w-full" onClick={startScan} disabled={!ready}>
        {scanning ? 'Scanning' : 'Scan my skin'}
      </Button>

      <div className="mt-4 flex items-center justify-between">
        <Button variant="quiet" onClick={onCancel}>
          Back
        </Button>
        <Button variant="quiet" onClick={() => setShowDetails((v) => !v)}>
          {showDetails ? 'Hide readings' : 'Show readings'}
        </Button>
      </div>

      {showDetails && (
        <Card className="mt-5 flex-row items-center gap-5">
          <div
            className="size-7 shrink-0 rounded-full bg-line"
            style={live ? { background: labToHex(live) } : undefined}
          />
          {lch ? (
            <dl className="grid flex-1 grid-cols-3 gap-x-4 gap-y-1 font-mono text-data">
              <dt className="text-faint">L*</dt>
              <dt className="text-faint">chroma</dt>
              <dt className="text-faint">hue</dt>
              <dd>{lch.l.toFixed(1)}</dd>
              <dd>{lch.c.toFixed(1)}</dd>
              <dd>{lch.h.toFixed(1)}</dd>
            </dl>
          ) : (
            <p className="text-small text-muted">No reading yet</p>
          )}
        </Card>
      )}
    </div>
  )
}

/** Draws the sampled skin areas on top of the video. */
function drawOverlay(ctx, w, h, analysis) {
  ctx.clearRect(0, 0, w, h)
  // Where the paper goes: a faint dashed guide until it's found, then a solid green box.
  const b = analysis.paperBox
  if (b) {
    ctx.save()
    if (analysis.calibrated) {
      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(120, 200, 140, 0.95)'
    } else {
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 5])
      ctx.strokeStyle = analysis.paper?.warn ? 'rgba(240, 190, 120, 0.95)' : 'rgba(245, 241, 236, 0.8)'
    }
    ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, Math.min(h - 2, b.y1) - b.y0)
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

/** Lowers exposure compensation by one step, if the camera supports it. iPhones don't. */
function lowerExposure(track) {
  const range = track?.getCapabilities?.().exposureCompensation
  if (!range) return
  const current = track.getSettings().exposureCompensation ?? 0
  const next = Math.max(range.min, current - (range.step || 0.33))
  if (next < current) {
    track.applyConstraints({ advanced: [{ exposureCompensation: next }] }).catch(() => {})
  }
}

/**
 * JPEG of just the face, not mirrored, with the face filling about 80% of the width.
 * Only taken from the live camera during a scan that passed the lighting checks, never
 * from an uploaded photo, so filters and edited images can't get in.
 */
function takeFaceCrop(video, landmarks) {
  if (!landmarks) return null
  const vw = video.videoWidth
  const vh = video.videoHeight
  const faceX = ((landmarks[234].x + landmarks[454].x) / 2) * vw
  const faceW = Math.abs(landmarks[454].x - landmarks[234].x) * vw
  const faceY = ((landmarks[10].y + landmarks[152].y) / 2) * vh
  let cw = faceW / 0.8
  let ch = cw * 1.3
  if (ch > vh) {
    ch = vh
    cw = ch / 1.3
  }
  cw = Math.min(cw, vw)
  const sx = Math.max(0, Math.min(vw - cw, faceX - cw / 2))
  const sy = Math.max(0, Math.min(vh - ch, faceY - ch / 2))
  const scale = Math.min(1, 800 / cw)
  const c = document.createElement('canvas')
  c.width = Math.round(cw * scale)
  c.height = Math.round(ch * scale)
  c.getContext('2d').drawImage(video, sx, sy, cw, ch, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.92)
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
