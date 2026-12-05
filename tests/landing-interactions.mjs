import assert from 'node:assert/strict';

async function openChapter(page, chapter) {
  await page.locator(`[data-chapter="${chapter}"]`).evaluate(section => section.scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(chapter => Math.abs(Number(document.querySelector('.cinematic-stage').dataset.renderProgress) - chapter) < 0.08, chapter);
}

export async function assertLandingInteractions(browser, base) {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await desktop.goto(base);
    await desktop.locator('.cinematic-stage.scene-ready').waitFor();
    const title = await desktop.locator('#landing-title span').last().boundingBox();
    const x = title.x + 8;
    const y = title.y + title.height / 2;
    await desktop.mouse.move(x, y);
    await desktop.mouse.down();
    await desktop.mouse.move(x - 155, y + 10, { steps: 8 });
    await desktop.locator('.dragging-globe').waitFor();
    assert.equal(await desktop.evaluate(() => String(window.getSelection())), '');
    await desktop.mouse.up();
    await desktop.locator('.dragging-globe').waitFor({ state: 'detached' });

    await desktop.reload();
    await desktop.locator('.cinematic-stage.scene-ready').waitFor();
    const tooltip = desktop.locator('.globe-hover-card');
    await openChapter(desktop, 1);
    assert.equal(await tooltip.isVisible(), false);
    await desktop.mouse.move(637, 657);
    await tooltip.getByText('São Paulo', { exact: true }).waitFor();
    await desktop.mouse.move(1400, 200);
    await tooltip.waitFor({ state: 'hidden' });

    await openChapter(desktop, 2);
    const pillars = [[532, 600], [670, 595], [820, 576], [975, 554]];
    for (const [index, [x, y]] of pillars.entries()) {
      await desktop.mouse.move(x, y);
      await tooltip.getByText(String(index + 1).padStart(2, '0'), { exact: true }).waitFor();
    }

    await mobile.goto(base);
    await mobile.locator('.cinematic-stage.scene-ready').waitFor();
    const touchTooltip = mobile.locator('.globe-hover-card');
    await openChapter(mobile, 1);
    await mobile.touchscreen.tap(157, 517);
    await touchTooltip.getByText('São Paulo', { exact: true }).waitFor();
    await mobile.touchscreen.tap(200, 700);
    await touchTooltip.waitFor({ state: 'hidden' });
    await openChapter(mobile, 2);
    await mobile.touchscreen.tap(255, 474);
    await touchTooltip.getByText('03', { exact: true }).waitFor();
  } finally {
    await Promise.all([desktop.close(), mobile.close()]);
  }
}
