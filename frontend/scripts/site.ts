// Build-time pieces that need the site's public address (VITE_SITE_URL) or its name. Shared by vite.config.ts and the tests.
import { brand } from '../src/services/brand.ts'

/** "https://example.com" from a configured address, or "" when it is missing or not http(s). */
export function siteOrigin(value: string | undefined): string {
  try {
    const url = new URL((value ?? '').trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : ''
  } catch {
    return ''
  }
}

/** Tags for index.html's head: canonical address and the absolute share-image URL scrapers need. */
export function siteTags(value: string | undefined): Record<string, string>[] {
  const site = siteOrigin(value)
  if (!site) return []
  return [
    { rel: 'canonical', href: `${site}/` },
    { property: 'og:url', content: `${site}/` },
    { property: 'og:image', content: `${site}/og-image.png` },
    { name: 'twitter:image', content: `${site}/og-image.png` },
  ]
}

/** robots.txt always; sitemap.xml only when the address is known. The app's pages are hash routes, so the sitemap lists the home page and the pre-rendered pages passed in. */
export function siteFiles(value: string | undefined, pages: readonly string[] = []): Record<string, string> {
  const site = siteOrigin(value)
  const files: Record<string, string> = {
    'robots.txt': `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`,
  }
  if (site) {
    files['sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      `  <url><loc>${site}/</loc><changefreq>weekly</changefreq></url>\n` +
      pages.map(path => `  <url><loc>${site}${path}</loc><changefreq>monthly</changefreq></url>\n`).join('') +
      '</urlset>\n'
  }
  return files
}

/** index.html with the brand placeholders (%BRAND_NAME%, %BRAND_TITLE%) filled in. */
export function brandHtml(html: string): string {
  return html.replaceAll('%BRAND_NAME%', escapeAttr(brand.name)).replaceAll('%BRAND_TITLE%', escapeAttr(brand.title))
}

/** The installed-app manifest. PNG icons are what Android and iOS use for "add to home screen". */
export function webManifest(): string {
  return JSON.stringify({
    name: brand.name,
    short_name: brand.name,
    description: brand.appDescription,
    lang: 'bg',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0b1413',
    theme_color: '#0b1413',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  }, null, 2) + '\n'
}

/** What the English page says before the app runs. */
export const englishHead = {
  title: `${brand.name} — Belote, Poker and Santase online`,
  description: 'Free online Belote with friends, nothing to install, with Ruse or classic rules. Private tables with a link, quick games, bots, statistics and rankings. Also Texas Hold’em Poker and Santase (66) for two.',
  share: 'Create a table, invite your friends with a link and play right away. Free, nothing to install, on phone and computer.',
  imageAlt: `${brand.name} — four jacks and the words “Belote online with friends”`,
  short: 'Free online Belote with friends, with Ruse or classic rules, Texas Hold’em Poker and Santase.',
  browser: 'Any modern browser',
  noscript: 'Free Belote, Poker and Santase in your browser. To play, turn on JavaScript.',
}

/**
 * The English page (/en/), made from the finished index.html: its own texts, and the script with every English text of the app
 * in front of the app itself. Throws when index.html changes in a way that would leave something in Bulgarian.
 */
export function englishHtml(indexHtml: string, textsScript: string): string {
  let html = indexHtml
  const set = (pattern: RegExp, text: string) => {
    if (!pattern.test(html)) throw new Error(`index.html has no ${pattern}`)
    html = html.replace(pattern, (_match, before: string, after: string) => before + text + after)
  }
  const meta = (attribute: string, text: string) => set(new RegExp(`(<meta ${attribute} content=")[^"]*(")`), escapeAttr(text))
  set(/(<html lang=")bg(")/, 'en')
  set(/(<title>)[^<]*(<\/title>)/, escapeAttr(englishHead.title))
  meta('name="description"', englishHead.description)
  meta('property="og:locale"', 'en_GB')
  meta('property="og:title"', englishHead.title)
  meta('property="og:description"', englishHead.share)
  meta('property="og:image:alt"', englishHead.imageAlt)
  set(/("description": ")[^"]*(")/, englishHead.short)
  set(/("inLanguage": ")[^"]*(")/, 'en')
  set(/("operatingSystem": ")[^"]*(")/, englishHead.browser)
  set(/(<noscript>\s*<h1>)[^<]*(<\/h1>)/, escapeAttr(englishHead.title))
  set(/(<\/h1>\s*<p>)[^<]*(<\/p>\s*<\/noscript>)/, englishHead.noscript)
  // Not for search engines until everything is translated.
  set(/(<head>)()/, `\n    <meta name="robots" content="noindex" />\n    <script defer src="${textsScript}"></script>`)
  if (/[А-Яа-я]/.test(html)) throw new Error('The English page still has Bulgarian text.')
  return html
}

/** The script englishHtml loads. */
export function englishScript(texts: object): string {
  return `globalThis.kartarenaEnglish=${JSON.stringify(texts)}\n`
}

export interface StaticPage {
  /** Address path, ending with a slash; the file is written to <path>index.html. */
  path: string
  title: string
  description: string
}

function escapeAttr(value: string) { return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') }

/**
 * A complete HTML page for pre-rendered markup, sharing the app's stylesheet (taken from the built index.html)
 * but none of its JavaScript, so it loads fast and every word is in the HTML that crawlers fetch.
 */
export function staticPageHtml(indexHtml: string, page: StaticPage, body: string, siteUrl: string | undefined): string {
  const site = siteOrigin(siteUrl)
  const styles = indexHtml.match(/<link rel="stylesheet"[^>]*>/g) ?? []
  const absolute = site ? `${site}${page.path}` : ''
  const meta = [
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `<title>${escapeAttr(page.title)}</title>`,
    `<meta name="description" content="${escapeAttr(page.description)}" />`,
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=kartarena" />',
    '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '<meta name="theme-color" content="#0b1413" />',
    '<meta property="og:type" content="article" />',
    `<meta property="og:site_name" content="${escapeAttr(brand.name)}" />`,
    '<meta property="og:locale" content="bg_BG" />',
    `<meta property="og:title" content="${escapeAttr(page.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(page.description)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...(site ? [
      `<link rel="canonical" href="${absolute}" />`,
      `<meta property="og:url" content="${absolute}" />`,
      `<meta property="og:image" content="${site}/og-image.png" />`,
      `<meta name="twitter:image" content="${site}/og-image.png" />`,
    ] : []),
    ...styles,
  ]
  return `<!doctype html>\n<html lang="bg">\n  <head>\n    ${meta.join('\n    ')}\n  </head>\n  <body>\n    <div id="root">${body}</div>\n  </body>\n</html>\n`
}
