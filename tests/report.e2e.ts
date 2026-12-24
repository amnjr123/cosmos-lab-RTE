import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto('/');
  await page.click('#m-report');
  await expect(page.getByRole('heading', { name: 'Detector power report' })).toBeVisible();
});

test('named comparisons survive parameter edits and reloads, and can be removed', async ({
  page,
}) => {
  const rows = page.locator('app-report tbody tr');
  const name = page.getByLabel('Setup name');
  const pin = page.getByRole('button', { name: 'Pin current setup' });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('380 µW');
  await name.fill('Original laser');
  await pin.click();
  await expect(rows).toHaveCount(2);
  await name.fill('Original laser');
  await pin.click();
  await expect(page.locator('app-report [role=status]')).toContainText('unique name');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit parameters' }).click();
  await page.fill('#f-tau', '0');
  await expect(page.locator('#r-ss')).toHaveText('0 W');
  await page.click('#m-report');
  await expect(rows.first()).toContainText('1 mW');
  await expect(rows.last()).toContainText('Original laser');
  await expect(rows.last()).toContainText('380 µW');
  await page.reload();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove Original laser' }).click();
  await expect(rows).toHaveCount(1);
  await page.reload();
  await expect(rows).toHaveCount(1);
});

test('print layout includes assumptions, uncertainty and inputs while hiding controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.evaluate(() => {
    window.print = () => (document.body.dataset['printed'] = 'true');
  });
  await page.getByRole('button', { name: 'Print / Save PDF' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'true');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header.top')).toBeHidden();
  await expect(page.locator('app-report button').first()).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Model and limits' })).toBeVisible();
  await expect(page.locator('app-report table')).toContainText('±');
  await expect(page.locator('app-report .parameters')).toContainText('520 nm');
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
});
