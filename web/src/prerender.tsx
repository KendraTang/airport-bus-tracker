// Entry for prerendering the overview at build time; built with `vite build --ssr` and run by src/cli/prerender.ts.

import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App, preload } from './App.tsx';

// `data` maps each JSON file name to its content, as the app would fetch it.
export function render(data: Record<string, unknown>): string {
  for (const [name, value] of Object.entries(data)) preload(name, value);
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
