import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const port = 4179;
const server = process.env.LANDING_URL ? null : spawn('python3', ['-m','http.server',String(port),'--directory','dist'], { stdio:'ignore' });
const base = process.env.LANDING_URL || `http://127.0.0.1:${port}/`;
const out = resolve(process.env.LANDING_SCREENSHOT_DIR || 'artifacts/landing');
await mkdir(out, { recursive: true });
if (server) await new Promise(resolve => setTimeout(resolve, 600));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const failures = [];
try {
  for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['tablet', { width: 768, height: 1024 }], ['mobile', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    page.on('pageerror', error => failures.push(`${name}: ${error.message}`));
    await page.goto(base);
    await page.getByRole('heading', { name: /Seu futuro não tem fronteiras/i }).waitFor();
    await page.locator('.scene-ready').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('canvas').count(), 1);
    await page.locator('.lina-visual img').evaluate(image => image.decode());
    assert.ok(await page.locator('.lina-visual img').evaluate(image => image.naturalWidth > 0));
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
    const timing = await page.evaluate(() => ({
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      dom: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd,
    }));
    console.log(`${name}: FCP ${Math.round(timing.fcp ?? -1)} ms; DOM pronto ${Math.round(timing.dom ?? -1)} ms (Chrome local).`);
    await page.getByRole('link', { name: /Conheça a Lina/i }).first().click();
    await page.waitForFunction(() => document.getElementById('lina')?.getBoundingClientRect().top < innerHeight);
    await page.getByRole('link', { name: /Começar a explorar/i }).click();
    await page.getByRole('heading', { name: /login/i }).waitFor();
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(base);
  assert.equal(await page.locator('.scene-fallback').count(), 1);
  assert.equal(await page.locator('.scene-canvas canvas').count(), 0);
  await page.screenshot({ path: `${out}/fallback.png` });
  await page.close();
  assert.deepEqual(failures, []);
  console.log('Landing: desktop, tablet, mobile, navegação e fallback validados.');
} finally { await browser.close(); server?.kill(); }
