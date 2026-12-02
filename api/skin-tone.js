// Vercel serverless function: POST /api/skin-tone
// Set YOUCAM_API_KEY in the Vercel project's Environment Variables.
import { handleSkinToneRequest } from '../server/youcam.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  const { status, json } = await handleSkinToneRequest(req.body, process.env.YOUCAM_API_KEY)
  res.status(status).json(json)
}
