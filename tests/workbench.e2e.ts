import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto('/');
  await expect(page.locator('#v-home')).toBeVisible();
});
test('all eight presets retain their numerical results and undo restores the preset', async ({
  page,
}) => {
  await page.click('#m-predict');
  const expected = [
    ['368 µW', '12.3 µW'],
    ['368 µW', '115 µW'],
    ['639 nW', '464 nW'],
    ['424 µW', '19.8 µW'],
    ['1.26 µW', '999 nW'],
    ['4.87 mW', '4.15 µW'],
    ['219 µW', '26.8 µW'],
    ['1 mW', '0 W'],
  ];
  for (const [index, [bl, ss]] of expected.entries()) {
    if (index) await page.selectOption('#preset', String(index));
    await expect(page.locator('#r-ss')).toHaveText(ss);
    await expect(page.locator('#r-bl')).toHaveText(bl);
  }
  await page.click('#undo');
  await expect(page.locator('#preset')).toHaveValue('6');
  await expect(page.locator('#r-tau')).toHaveText('2.21');
  await page.reload();
  await expect(page.locator('#preset')).toHaveValue('6');
  await expect(page.locator('#r-tau')).toHaveText('2.21');
});
test('invalid inputs never export stale results and a saved experiment reopens', async ({
  page,
}) => {
  await page.click('#m-predict');
  await expect(page.locator('#csv')).toBeEnabled();
  const download = page.waitForEvent('download');
  await page.click('#save-session');
  const path = await (await download).path();
  await page.fill('#f-power', 'invalid');
  await expect(page.locator('#copy')).toBeDisabled();
  await expect(page.locator('#csv')).toBeDisabled();
  await expect(page.locator('#save-session')).toBeDisabled();
  await expect(page.locator('#r-tot')).toHaveCount(0);
  await page.setInputFiles('#open-session', path);
  await expect(page.locator('#r-tot')).toHaveText('380 µW');
  await page.fill('#f-tau', '2');
  await page.fill('#f-tau', '0');
  await expect(page.locator('#r-ss')).toHaveText('0 W');
  await expect(page.locator('#csv')).toBeEnabled();
  await page.click('#p0-tab');
  await expect(page.locator('#plots table').first()).toBeVisible();
  const csv = page.waitForEvent('download');
  await page.click('#csv');
  expect(await readFile(await (await csv).path(), 'utf8')).toContain('Beer–Lambert');
});
test('retrieval covers a series, export, and an unavailable correction', async ({ page }) => {
  await page.click('#m-retrieve');
  await expect(page.locator('#ret-out')).toContainText('0.8258');
  await page.click('#demo');
  await expect(page.locator('#series-note')).toContainText('90 points');
  await expect(page.locator('#ret-plot svg').first()).toBeVisible();
  const csv = page.waitForEvent('download');
  await page.click('#csv');
  expect(await readFile(await (await csv).path(), 'utf8')).toContain('Extinction coefficient');
  await page.click('#clear');
  await expect(page.locator('#csv')).toBeDisabled();
  await page.fill('#f-T', '0.000001');
  await expect(page.locator('#ret-note')).toContainText('outside');
  await page.fill('#f-V0', '0');
  await expect(page.locator('#ret-out')).toHaveCount(0);
});
test('educational diagrams, generated source, references, and Python download', async ({
  page,
}) => {
  await page.click('#m-model');
  await expect(page.locator('#mo-title')).toContainText('The source');
  await page.click('#mo-next');
  await expect(page.locator('#mo-title')).not.toHaveText('The source');
  await page.click('#m-calc');
  await expect(page.locator('#c-js')).toContainText('function transfer');
  await expect(page.locator('#c-py')).toContainText('import numpy');
  const python = page.waitForEvent('download');
  await page.click('#c-save');
  expect((await python).suggestedFilename()).toBe('detector_flux.py');
  await page.click('#m-method');
  await expect(page.locator('#v-method')).toBeVisible();
  await page.click('#m-home');
  await page.locator('#v-home a.cite').first().click();
  await expect(page.locator('.refs li.on')).toBeVisible();
});
test('WebGL fallback leaves the form usable and mobile pages do not overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  for (const mode of ['home', 'predict', 'retrieve', 'model', 'calc', 'method']) {
    await page.click('#m-' + mode);
    if (mode === 'predict') {
      await expect(page.locator('#r-tau')).toHaveText('1');
      await expect(page.locator('#nogl')).toBeVisible();
      await page.getByRole('button', { name: 'Medium', exact: true }).click();
      await expect(page.locator('#f-tau')).toBeVisible();
    }
    if (mode === 'model') await expect(page.locator('#mo-title')).toBeVisible();
    if (mode === 'calc') await expect(page.locator('#c-py')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      mode,
    ).toBeLessThanOrEqual(390);
  }
});
test('layer worker accounts for every photon and rejects invalid layers', async ({ page }) => {
  await page.click('#m-layers');
  const output = page.locator('app-layers [aria-live]');
  await expect(output).toContainText('Photon balance');
  await page.getByRole('button', { name: 'Add layer' }).click();
  const depths = page.locator('app-layers input[formcontrolname=tau]');
  await expect(depths).toHaveCount(3);
  await depths.first().fill('-1');
  await expect(page.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
  for (const input of await depths.all()) await input.fill('0');
  await page.getByRole('button', { name: 'Run simulation' }).click();
  await expect(output).toContainText('20000 transmitted');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
