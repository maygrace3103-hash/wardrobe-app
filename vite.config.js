import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// GitHub Pages отдаёт проект по подпути /wardrobe-app/. В CI задаём
// VITE_BASE_PATH, а локально (dev/build/preview) оставляем корень.
const basePath = (
  process.env.VITE_BASE_PATH ||
  (process.env.GITHUB_ACTIONS ? '/wardrobe-app/' : '/')
).replace(/\/?$/, '/');

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss()],
  build: {
    // Один SPA-чанк с React, Radix и иконками обычно около 500 КБ; это нормальный
    // размер для локального демо. Supabase вынесен в отдельный vendor-чанк.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: {
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      // Инструменты среды создают временные каталоги внутри рабочей папки;
      // их наблюдение ломало dev-сервер (EBUSY на .tmp).
      ignored: ['**/.*.tmpdir/**', '**/*.tmp', '**/.pnpm-store/**', '**/dist/**'],
    },
  },
});
