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
    const nextSections = ['historia', 'transparencia', 'lina', 'final', 'landing-footer'];
    for (const [chapter, next] of nextSections.entries()) {
      assert.equal(await desktop.locator(`[data-chapter="${chapter}"] .chapter-scroll-cue`).getAttribute('href'), `#${next}`);
    }
    await desktop.emulateMedia({ reducedMotion: 'no-preference' });
    const initialYaw = await desktop.locator('.cinematic-stage').getAttribute('data-globe-yaw');
    await desktop.waitForFunction(start => Math.abs(Number(document.querySelector('.cinematic-stage').dataset.globeYaw) - Number(start)) > 0.025,
      initialYaw, { timeout: 2500 });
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
    const releasedYaw = await desktop.locator('.cinematic-stage').getAttribute('data-globe-yaw');
    await desktop.waitForFunction(start => Math.abs(Number(document.querySelector('.cinematic-stage').dataset.globeYaw) - Number(start)) > 0.025,
      releasedYaw, { timeout: 2500 });
    await desktop.emulateMedia({ reducedMotion: 'reduce' });

    await desktop.reload();
    await desktop.locator('.cinematic-stage.scene-ready').waitFor();
    const tooltip = desktop.locator('.globe-hover-card');
    await openChapter(desktop, 1);
    assert.equal(await tooltip.isVisible(), false);
    await desktop.mouse.move(637, 657);
    await tooltip.getByText('São Paulo', { exact: true }).waitFor();
    assert.equal(await tooltip.locator('.globe-hover-code').textContent(), 'BRL · Real');
    assert.equal(await tooltip.locator('.globe-hover-desc').isVisible(), false);
    await desktop.mouse.move(1400, 200);
    await tooltip.waitFor({ state: 'hidden' });
    await desktop.keyboard.press('Tab');
    for (const [index, city, currency] of [[1, 'Nova York', 'USD'], [2, 'Lisboa', 'EUR'], [4, 'Zurique', 'CHF']]) {
      await desktop.locator(`[data-point="${index}"]`).focus();
      await tooltip.getByText(city, { exact: true }).waitFor();
      assert.match(await tooltip.locator('.globe-hover-code').textContent(), new RegExp(`^${currency} · `));
      assert.equal(await tooltip.locator('.globe-hover-desc').isVisible(), false);
    }
    await desktop.locator('[data-point="4"]').evaluate(button => button.blur());

    await desktop.locator('[data-chapter="1"] .chapter-scroll-cue').click();
    await desktop.waitForFunction(() => Math.abs(Number(document.querySelector('.cinematic-stage').dataset.renderProgress) - 2) < 0.08);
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
    await openChapter(mobile, 4);
    await mobile.locator('[data-chapter="4"] .chapter-scroll-cue').click();
    assert.equal(await mobile.locator('#landing-footer').evaluate(footer => footer.getBoundingClientRect().top < innerHeight), true);
  } finally {
    await Promise.all([desktop.close(), mobile.close()]);
  }
}
