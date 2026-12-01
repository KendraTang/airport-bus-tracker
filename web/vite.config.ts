import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://kendratang.github.io/airport-bus-tracker/, with the English page under en/.
export default defineConfig({
  base: '/airport-bus-tracker/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        zh: new URL('index.html', import.meta.url).pathname,
        en: new URL('en/index.html', import.meta.url).pathname,
      },
    },
  },
});
