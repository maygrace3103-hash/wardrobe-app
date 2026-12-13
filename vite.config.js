import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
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
