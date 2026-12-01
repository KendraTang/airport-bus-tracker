// Write the overview into each language's built page, so search engines and link previews see every trip without
// running scripts, and add a sitemap listing the pages as translations of each other. Runs after both builds in
// `npm run build`.

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Summary } from '../export/types.ts';

const SITE_URL = 'https://kendratang.github.io/airport-bus-tracker/';
const DIST = 'web/dist';
const SSR_DIST = 'web/dist-ssr';
// Each language's page, as built from web/index.html and web/en/index.html, with its hreflang.
const PAGES = [
  { lang: 'zh', hreflang: 'zh-TW', path: '' },
  { lang: 'en', hreflang: 'en', path: 'en/' },
] as const;

const { render } = (await import(pathToFileURL(resolve(SSR_DIST, 'prerender.js')).href)) as {
  render: (data: Record<string, unknown>, lang: string) => string;
};
// Only what the overview needs; the raw records are fetched when that page opens.
const data = Object.fromEntries(
  ['summary.json', 'overview.json'].map((name) => [name, JSON.parse(readFileSync(join(DIST, 'data', name), 'utf8')) as unknown]),
);
// `<` escaped so the JSON can never close the script element.
const json = JSON.stringify(data).replaceAll('<', '\\u003c');

for (const { lang, path } of PAGES) {
  const page = join(DIST, path, 'index.html');
  const template = readFileSync(page, 'utf8');
  if (!template.includes('<div id="root"></div>')) throw new Error(`${page}: no empty root to prerender into`);
  writeFileSync(
    page,
    template.replace(
      '<div id="root"></div>',
      `<div id="root">${render(data, lang)}</div>\n    <script type="application/json" id="site-data">${json}</script>`,
    ),
  );
  console.log(`prerendered ${page}`);
}

const { lastUpdatedAt } = data['summary.json'] as Summary;
const lastmod = lastUpdatedAt ? `\n    <lastmod>${lastUpdatedAt.slice(0, 10)}</lastmod>` : '';
const alternates = PAGES.map(({ hreflang, path }) => `\n    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${SITE_URL}${path}"/>`).join('');
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PAGES.map(({ path }) => `  <url>\n    <loc>${SITE_URL}${path}</loc>${lastmod}${alternates}\n  </url>`).join('\n')}
</urlset>
`,
);
console.log('wrote the sitemap');

rmSync(SSR_DIST, { recursive: true, force: true });
