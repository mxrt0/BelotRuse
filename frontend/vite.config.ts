import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createServer, defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { precompress } from './scripts/compress.ts'
import { brandHtml, englishHtml, englishScript, siteFiles, siteTags, staticPageHtml, webManifest } from './scripts/site.ts'
import { rulesPages } from './src/services/rulesPages.ts'
import type { RulesGame } from './src/services/rulesPages.ts'

// Canonical address, share image and sitemap need the public URL, which only the
// deployment knows (VITE_SITE_URL). Without it the build simply leaves them out.
// After the bundle is written, the rules screens are rendered to plain HTML pages
// (/pravila/belot/, /pravila/poker/) that search engines can index. Then every text file
// gets .br and .gz copies, which the API sends to browsers that accept them.
function siteMeta(site: string): Plugin {
  let root = process.cwd()
  let outDir = 'dist'
  return {
    name: 'belotruse-site-meta',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
    },
    transformIndexHtml: {
      order: 'pre',
      handler: html => ({
        html: brandHtml(html),
        tags: siteTags(site).map(attrs => ({ tag: attrs.rel ? 'link' : 'meta', attrs, injectTo: 'head' as const })),
      }),
    },
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_request, response) => {
        response.setHeader('Content-Type', 'application/manifest+json')
        response.end(webManifest())
      })
      // The English page, as the build writes it.
      const english = '/en/texts.js'
      server.middlewares.use(async (request, response, next) => {
        const address = request.url?.split('?')[0]
        if (address !== '/en/' && address !== english) { next(); return }
        try {
          response.setHeader('Content-Type', address === english ? 'text/javascript' : 'text/html')
          response.end(address === english
            ? englishScript((await server.ssrLoadModule('/src/i18n/en/index.ts')).default)
            : englishHtml(await server.transformIndexHtml('/', await readFile(path.join(root, 'index.html'), 'utf8')), english))
        } catch (error) { next(error) }
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: webManifest() })
      for (const [fileName, source] of Object.entries(siteFiles(site, Object.values(rulesPages).map(page => page.path))))
        this.emitFile({ type: 'asset', fileName, source })
    },
    async closeBundle() {
      if (this.environment && this.environment.name !== 'client') return
      const server = await createServer({
        root, configFile: false, plugins: [react()], logLevel: 'error', appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false },
      })
      try {
        const { renderRules } = await server.ssrLoadModule('/src/prerender.tsx') as { renderRules: (game: RulesGame) => string }
        const indexHtml = await readFile(path.join(outDir, 'index.html'), 'utf8')
        const texts = englishScript((await server.ssrLoadModule('/src/i18n/en/index.ts')).default)
        const textsFile = `assets/en-${createHash('sha256').update(texts).digest('hex').slice(0, 10)}.js`
        await writeFile(path.join(outDir, textsFile), texts)
        await mkdir(path.join(outDir, 'en'), { recursive: true })
        await writeFile(path.join(outDir, 'en', 'index.html'), englishHtml(indexHtml, `/${textsFile}`))
        for (const [game, page] of Object.entries(rulesPages) as [RulesGame, typeof rulesPages[RulesGame]][]) {
          const folder = path.join(outDir, ...page.path.split('/').filter(Boolean))
          await mkdir(folder, { recursive: true })
          await writeFile(path.join(folder, 'index.html'), staticPageHtml(indexHtml, page, renderRules(game), site))
        }
      } finally {
        await server.close()
      }
      // Last, so the pre-rendered pages are compressed too.
      await precompress(outDir)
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
