// Talks to Perfect Corp's YouCam API (AI Facial Color Tones Analyzer, "skin-tone-analysis").
// Server-side only: the API key must never reach the browser.
// Docs: https://docs.perfectcorp.com/reference/ai_skin_tone_analysis

const BASE = 'https://yce-api-01.makeupar.com'
const POLL_INTERVAL_MS = 1000
const POLL_TIMEOUT_MS = 40000

async function call(path, apiKey, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...init.headers },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || (body.status && body.status !== 200)) {
    const code = body.error_code || body.error || res.status
    throw Object.assign(new Error(`YouCam ${path} failed: ${code}`), { status: res.status, body })
  }
  return body
}

/**
 * Runs skin tone analysis on a JPEG and returns { skinColor, faceQuality, colors }.
 * Each successful analysis uses 20 units from the YouCam account.
 */
export async function analyseSkinTone(jpeg, apiKey) {
  if (!apiKey) throw new Error('YOUCAM_API_KEY is not set')

  // 1. Ask for an upload address.
  const fileRes = await call('/s2s/v2.0/file', apiKey, {
    method: 'POST',
    body: JSON.stringify({ files: [{ content_type: 'image/jpg', file_name: 'scan.jpg', file_size: jpeg.length }] }),
  })
  const file = (fileRes.data?.files ?? fileRes.files)?.[0]
  const upload = file?.requests?.[0]
  if (!file?.file_id || !upload?.url) throw new Error('YouCam file API returned no upload URL')

  // 2. Upload the photo there. fetch sets Content-Length itself.
  const headers = Object.fromEntries(Object.entries(upload.headers || {}).filter(([k]) => k.toLowerCase() !== 'content-length'))
  const put = await fetch(upload.url, { method: upload.method || 'PUT', headers, body: jpeg })
  if (!put.ok) throw new Error(`YouCam upload failed: ${put.status}`)

  // 3. Start the analysis.
  const task = await call('/s2s/v2.0/task/skin-tone-analysis', apiKey, {
    method: 'POST',
    body: JSON.stringify({ src_file_id: file.file_id, face_angle_strictness_level: 'medium' }),
  })
  const taskId = task.data?.task_id
  if (!taskId) throw new Error('YouCam returned no task id')

  // 4. Poll until done. Polling is required, or the task times out (and still uses units).
  const started = Date.now()
  while (Date.now() - started < POLL_TIMEOUT_MS) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
    const status = await call(`/s2s/v2.0/task/skin-tone-analysis/${encodeURIComponent(taskId)}`, apiKey)
    const data = status.data || {}
    if (data.task_status === 'success') {
      const results = data.results || {}
      return { skinColor: results.color?.skin_color, faceQuality: results.face_quality ?? null, colors: results.color ?? null }
    }
    if (data.task_status === 'error') {
      throw Object.assign(new Error(data.error_message || data.error || 'YouCam analysis failed'), { code: data.error })
    }
  }
  throw new Error('YouCam analysis timed out')
}

/** Shared request handler: body { image: "data:image/jpeg;base64,..." } → analysis result. */
export async function handleSkinToneRequest(body, apiKey) {
  const match = /^data:image\/jpe?g;base64,(.+)$/.exec(body?.image || '')
  if (!match) return { status: 400, json: { error: 'Send { image } as a JPEG data URL.' } }
  const jpeg = Buffer.from(match[1], 'base64')
  if (jpeg.length > 9.5 * 1024 * 1024) return { status: 413, json: { error: 'Image too large.' } }
  try {
    return { status: 200, json: await analyseSkinTone(jpeg, apiKey) }
  } catch (err) {
    return { status: 502, json: { error: err.message, code: err.code ?? err.body?.error_code ?? null } }
  }
}
