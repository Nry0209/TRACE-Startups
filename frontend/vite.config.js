import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  // Share root /public folder so /public/logos/* works in both dev and production builds
  publicDir: path.resolve(__dirname, '../public'),
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/logos': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
