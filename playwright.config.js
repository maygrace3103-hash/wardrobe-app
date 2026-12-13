import { defineConfig, devices } from '@playwright/test';

// Smoke-тест проверяет именно опубликованную версию. Локально адрес можно
// переопределить через SMOKE_BASE_URL; в CI его передаёт задача deploy.
const DEFAULT_BASE_URL = 'https://maygrace3103-hash.github.io/wardrobe-app/';

// Завершающий слэш нужен, чтобы относительный переход `./` в тесте попадал
// в подпуть /wardrobe-app/, а не в корень домена.
const baseURL = (process.env.SMOKE_BASE_URL || DEFAULT_BASE_URL).replace(
  /\/?$/,
  '/',
);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 25_000 },
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list']],
  use: {
    baseURL,
    // Трассировка сохраняет значения полей, поэтому для smoke-теста с реальным
    // паролем она отключена: в артефакты CI не должны попадать учётные данные.
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
