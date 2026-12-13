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

// В dev React Refresh вставляет inline-preamble, а HMR открывает WebSocket.
// Production-CSP из index.html это заблокировал бы, поэтому только для serve
// подменяем политику на совместимую с Vite, не ослабляя собранную версию.
const DEV_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co https://api.open-meteo.com https://geocoding-api.open-meteo.com https://fonts.googleapis.com https://fonts.gstatic.com ws://127.0.0.1:5173 ws://localhost:5173",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'none'",
].join('; ');

function devContentSecurityPolicy() {
  return {
    name: 'wardrobe-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(
        /<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/i,
        `<meta http-equiv="Content-Security-Policy" content="${DEV_CONTENT_SECURITY_POLICY}" />`,
      );
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss(), devContentSecurityPolicy()],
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
