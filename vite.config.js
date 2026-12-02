import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import path from 'node:path'
import { handleSkinToneRequest } from './server/youcam.js'

// In development, serve POST /api/skin-tone from Vite itself (on Vercel, api/skin-tone.js does it).
// The key is read from .env.local on the server side and never sent to the browser.
function skinToneApi(apiKey) {
  return {
    name: 'skin-tone-api',
    configureServer(server) {
      server.middlewares.use('/api/skin-tone', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          return res.end()
        }
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        let body = {}
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        } catch {
          // falls through to the handler's validation error
        }
        const { status, json } = await handleSkinToneRequest(body, apiKey)
        res.statusCode = status
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(json))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') // '' = load all vars, server-side only
  return {
    plugins: [react(), tailwindcss(), skinToneApi(env.YOUCAM_API_KEY)],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
    // MediaPipe ships its own wasm loader; don't let Vite pre-bundle it.
    optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  }
})
