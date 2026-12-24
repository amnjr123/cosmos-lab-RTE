import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto('/');
});

test('measurement fitting updates the curve, residuals and numerical download together', async ({
  page,
}) => {
  await page.click('#m-fit');
  await expect(page.locator('app-fit [role=status]')).toContainText('Simulated example');
  await expect(page.locator('app-fit svg path')).toHaveCount(2);
  await page.fill('#fit-data', '1,0.5\n2,0.25');
  await expect(page.locator('#fit-beta')).toContainText('0.6931');
  await page.getByRole('button', { name: 'Residuals' }).click();
  await expect(page.locator('app-fit svg')).toHaveAttribute('aria-label', /Residual/);
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save fit CSV' }).click();
  const csv = await readFile(await (await file).path(), 'utf8');
  expect(csv).toContain('supplied measurements');
  expect(csv).toContain('2,0.25,0.25,0');
  await page.fill('#fit-data', '1,0.5\n2,0');
  await expect(page.locator('app-fit [role=alert]')).toContainText('Line 2');
  await expect(page.locator('#fit-beta')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save fit CSV' })).toHaveCount(0);
  await page.setInputFiles('#fit-file', {
    name: 'readings.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('length;T\n0,0;1\n1,0;0,2'),
  });
  await expect(page.locator('#fit-beta')).toContainText('1.609');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
});

test('held curves survive edits and a sweep reacts to axis changes', async ({ page }) => {
  await page.click('#m-predict');
  await expect(page.locator('#csv')).toBeEnabled();
  await expect(page.locator('app-plots svg')).toHaveCount(4);
  await page.click('#p0-hold');
  await expect(page.locator('#p0-hold')).toHaveText('Release');
  await page.fill('#f-tau', '2');
  await expect(page.locator('#r-tau')).toHaveText('2');
  await expect(page.locator('#p0-c .key')).toContainText('Held curves');
  await expect(page.locator('#p0-c path[stroke-dasharray]')).toHaveCount(3);
  await page.selectOption('#p0-x', 'L');
  await expect(page.locator('#p0-c svg')).toHaveAttribute('aria-label', /Source to detector/);
  await expect(page.locator('#p0-hold')).toHaveText('Hold');
  await page.selectOption('#p0-y', 'trans');
  await expect(page.locator('#p0-c svg')).toHaveAttribute('aria-label', /Transmittance/);
  await page.locator('#p0-c svg').hover();
  await expect(page.locator('#p0-c .tip')).toContainText('Beer–Lambert');
  await page.selectOption('#p1-v', 'polar');
  await expect(page.locator('#p1-c svg circle').first()).toBeVisible();
  await page.click('#p1-tab');
  await expect(page.locator('#p1-c tbody tr')).toHaveCount(241);
  await expect(page.locator('#csv')).toBeEnabled();
});

test('3D bench controls and legend follow the clear-air preset', async ({ page }) => {
  const shaderErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('Shader Error'))
      shaderErrors.push(message.text());
  });
  await page.click('#m-predict');
  await expect(page.locator('#r-tau')).toHaveText('1');
  // CPU-only environments may disable WebGL. The fallback is covered separately.
  const support = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
  test.skip(!support, 'WebGL unavailable');
  await expect(page.locator('#t-detector')).toBeVisible();
  await page.locator('#gl').press('ArrowRight');
  await page.uncheck('#showP');
  await page.uncheck('#showD');
  await page.selectOption('#preset', '7');
  await expect(page.locator('#r-tau')).toHaveText('0');
  await expect(page.locator('#leg-in')).toBeHidden();
  await expect(page.locator('#leg-par')).toBeHidden();
  await expect(page.locator('#showP')).not.toBeChecked();
  expect(shaderErrors).toEqual([]);
});
