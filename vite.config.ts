import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Относительные пути: сборка работает и в корне сайта, и в папке, как на GitHub Pages.
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    // Раскомментируй, чтобы открыть игру с телефона в той же сети Wi-Fi:
    // host: true,
  },
  build: {
    // Three.js сам по себе больше стандартного порога в 500 КБ, это нормально.
    chunkSizeWarningLimit: 1600,
  },
});
