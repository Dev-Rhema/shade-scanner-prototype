import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // MediaPipe ships its own wasm loader; don't let Vite pre-bundle it.
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
})
