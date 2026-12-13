import { expect, test } from '@playwright/test';

// Учётные данные приходят только из окружения запуска. Значения никогда
// не попадают в код, отчёт или консольный вывод.
const email = process.env.SMOKE_TEST_EMAIL;
const password = process.env.SMOKE_TEST_PASSWORD;

test.describe('Smoke: опубликованный гардероб', () => {
  test.beforeAll(() => {
    if (!email || !password) {
      throw new Error(
        'Задайте SMOKE_TEST_EMAIL и SMOKE_TEST_PASSWORD в окружении запуска smoke-теста.',
      );
    }
  });

  test('вход, погодный виджет и вкладки капсулы и конструктора', async ({
    page,
  }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });

    // Экран входа.
    await expect(
      page.getByRole('heading', { name: 'Войдите в гардероб' }),
    ).toBeVisible();
    await expect(page.locator('#auth-login-email')).toBeVisible();
    await expect(page.locator('#auth-login-password')).toBeVisible();

    await page.locator('#auth-login-email').fill(email);
    await page.locator('#auth-login-password').fill(password);
    await page.getByRole('button', { name: 'Войти', exact: true }).click();

    // Гардероб грузится после Supabase Auth и чтения профиля/вещей.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Мой гардероб' }),
    ).toBeVisible({ timeout: 45_000 });

    // Погодный виджет Open-Meteo: кнопка выбора города и температура
    // появляются только после успешного ответа API.
    const weather = page.locator('section[aria-label^="Погода"]');
    await expect(weather).toBeVisible();
    await expect(
      weather.getByRole('button', { name: 'Выбрать город для прогноза' }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(weather.getByText(/\d+°/).first()).toBeVisible({
      timeout: 30_000,
    });

    // Вкладка «Капсула».
    await page.getByRole('tab', { name: 'Капсула' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Капсула' }),
    ).toBeVisible();

    // Вкладка «Конструктор».
    await page.getByRole('tab', { name: 'Конструктор' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Конструктор образов' }),
    ).toBeVisible();
  });
});
