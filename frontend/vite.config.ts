import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:5000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/auth': { target: backend, changeOrigin: true, xfwd: true },
      '/api': { target: backend, changeOrigin: true },
      '/create_seed': { target: backend, changeOrigin: true },
      '/initialize_world_building': { target: backend, changeOrigin: true },
      '/initialize_world_building_stream': { target: backend, changeOrigin: true },
      '/analyze_stereotype': { target: backend, changeOrigin: true },
      '/docs': { target: backend, changeOrigin: true },
      '/redoc': { target: backend, changeOrigin: true },
      '/openapi.json': { target: backend, changeOrigin: true },
    },
  },
})
