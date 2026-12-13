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
export function siteFiles(value: string | undefined): Record<string, string> {
  const site = siteOrigin(value)
  const files: Record<string, string> = {
    'robots.txt': `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`,
  }
  if (site) {
    files['sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      `  <url><loc>${site}/</loc><changefreq>weekly</changefreq></url>\n` +
      '</urlset>\n'
  }
  return files
}
