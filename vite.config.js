import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  // MediaPipe ships its own wasm loader; don't let Vite pre-bundle it.
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
})
