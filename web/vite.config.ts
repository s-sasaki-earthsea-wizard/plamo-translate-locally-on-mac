import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The translation API is the bundled serve.py (OpenAI-compatible) on
// 127.0.0.1:8721. Proxying /v1 (and /health for the status badge) keeps the
// browser on a single origin, so the server needs no --allowed-origins setting.
const API_TARGET = process.env.PLAMO_API_TARGET ?? 'http://127.0.0.1:8721'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/v1': { target: API_TARGET, changeOrigin: true },
      '/health': { target: API_TARGET, changeOrigin: true },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    proxy: {
      '/v1': { target: API_TARGET, changeOrigin: true },
      '/health': { target: API_TARGET, changeOrigin: true },
    },
  },
})
