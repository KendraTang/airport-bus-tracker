// Write the overview into the built page, so search engines and link previews see every trip without running scripts,
// and add a sitemap. Runs after both builds in `npm run build`.

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Summary } from '../export/types.ts';

const SITE_URL = 'https://kendratang.github.io/airport-bus-tracker/';
const DIST = 'web/dist';
const SSR_DIST = 'web/dist-ssr';

const { render } = (await import(pathToFileURL(resolve(SSR_DIST, 'prerender.js')).href)) as {
  render: (data: Record<string, unknown>) => string;
};
// Only what the overview needs; the raw records are fetched when that page opens.
const data = Object.fromEntries(
  ['summary.json', 'overview.json'].map((name) => [name, JSON.parse(readFileSync(join(DIST, 'data', name), 'utf8')) as unknown]),
);

const page = join(DIST, 'index.html');
const template = readFileSync(page, 'utf8');
if (!template.includes('<div id="root"></div>')) throw new Error(`${page}: no empty root to prerender into`);
// `<` escaped so the JSON can never close the script element.
const json = JSON.stringify(data).replaceAll('<', '\\u003c');
writeFileSync(
  page,
  template.replace('<div id="root"></div>', `<div id="root">${render(data)}</div>\n    <script type="application/json" id="site-data">${json}</script>`),
);

const { lastUpdatedAt } = data['summary.json'] as Summary;
const lastmod = lastUpdatedAt ? `\n    <lastmod>${lastUpdatedAt.slice(0, 10)}</lastmod>` : '';
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}</loc>${lastmod}
  </url>
</urlset>
`,
);

rmSync(SSR_DIST, { recursive: true, force: true });
console.log(`prerendered ${page} and wrote the sitemap`);
