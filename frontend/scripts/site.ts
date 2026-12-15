// Build-time pieces that need the site's public address (VITE_SITE_URL). Shared by vite.config.ts and the tests.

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

/** robots.txt always; sitemap.xml only when the address is known. Pages are hash routes, so the home page is the one entry. */
/** Extra addresses for the sitemap, such as the pre-rendered rules pages. */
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

export interface StaticPage {
  /** Address path, ending with a slash; the file is written to <path>index.html. */
  path: string
  title: string
  description: string
}

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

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
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=belot" />',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '<meta name="theme-color" content="#0b1413" />',
    '<meta property="og:type" content="article" />',
    '<meta property="og:site_name" content="BelotRuse" />',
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
