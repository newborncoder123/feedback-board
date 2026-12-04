import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser tests override these to run beside the dev servers.
const port = Number(process.env.WEB_PORT ?? 5173);
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:4001';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    // The browser talks to one origin; Vite forwards /api to the API server.
    proxy: { '/api': apiTarget },
  },
});
