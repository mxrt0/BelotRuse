import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/hubs': { target: 'http://localhost:5081', ws: true },
      '/api': { target: 'http://localhost:5081' },
    },
  },
})
