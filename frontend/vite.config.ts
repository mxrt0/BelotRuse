import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { siteFiles, siteTags } from './scripts/site.ts'

// Canonical address, share image and sitemap need the public URL, which only the
// deployment knows (VITE_SITE_URL). Without it the build simply leaves them out.
function siteMeta(site: string): Plugin {
  return {
    name: 'belotruse-site-meta',
    transformIndexHtml: () => siteTags(site).map(attrs => ({ tag: attrs.rel ? 'link' : 'meta', attrs, injectTo: 'head' as const })),
    generateBundle() {
      for (const [fileName, source] of Object.entries(siteFiles(site)))
        this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), siteMeta(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL ?? '')],
  server: {
    proxy: {
      '/hubs': { target: 'http://localhost:5081', ws: true },
      '/api': { target: 'http://localhost:5081' },
      '/health': { target: 'http://localhost:5081' },
    },
  },
}))
