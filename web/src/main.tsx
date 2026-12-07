import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App, pageFromHash, preload } from './App.tsx';
import { langOfPage } from './text.ts';
import './styles.css';

const root = document.getElementById('root')!;
const siteData = document.getElementById('site-data');
if (siteData) {
  for (const [name, data] of Object.entries(JSON.parse(siteData.textContent!) as Record<string, unknown>)) preload(name, data);
}
const app = (
  <StrictMode>
    <App lang={langOfPage(document.documentElement.lang)} />
  </StrictMode>
);
// The built page comes with the overview towards the airport prerendered. On another page, or without prerendering
// (npm run dev), the app renders from scratch, replacing whatever the page holds.
if (siteData && pageFromHash() === 0) hydrateRoot(root, app);
else createRoot(root).render(app);
