import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Must match "paths" in tsconfig.json, which only the type-checker reads.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Fail if the port is taken instead of moving to another one, because the
    // API's WEB_ORIGIN expects this port.
    strictPort: true,
    // The browser sees one origin, so the SameSite=Strict refresh cookie works.
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/testSetup.ts',
  },
});
