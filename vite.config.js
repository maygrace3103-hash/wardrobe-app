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
  // Playwright smoke-тесты лежат в e2e/ и запускаются отдельной командой
  // `pnpm run test:smoke`; Vitest их не подхватывает.
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.{idea,git,cache,output,temp}/**',
      '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,playwright}.config.*',
      'e2e/**',
    ],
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
