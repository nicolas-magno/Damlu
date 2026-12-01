import { chromium } from 'playwright-core';

const [before, after] = process.argv.slice(2);
if (!before || !after) throw Error('Uso: node tests/landing-performance.mjs URL_ANTES URL_DEPOIS');

const viewports = {
  desktop: {width: 1440, height: 900},
  tablet: {width: 768, height: 1024},
  mobile: {width: 390, height: 844}
};

async function isolate(page, url) {
  const {origin} = new URL(url);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
}

async function measureScene(context, url) {
  const page = await context.newPage();
  await isolate(page, url);
  await page.addInitScript(() => {
    const timings = {};
    window.landingTimings = timings;
    new MutationObserver(() => {
      const stage = document.querySelector('.cinematic-stage');
      if (stage?.classList.contains('scene-ready')) timings.scene = timings.scene ?? performance.now();
      if (stage?.dataset.lina3d === 'ready') timings.lina = timings.lina ?? performance.now();
    }).observe(document, {subtree: true, attributes: true, attributeFilter: ['class', 'data-lina3d']});
  });
  await page.goto(url);
  await page.locator('.cinematic-stage.scene-ready[data-lina3d="ready"]').waitFor({timeout: 35000});
  const result = await page.evaluate(() => new Promise(resolve => {
    const started = performance.now();
    let frames = 0;
    function sample(now) {
      frames++;
      if (now - started < 1500) {
        requestAnimationFrame(sample);
        return;
      }
      resolve({
        ...window.landingTimings,
        fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        fps: 1000 * frames / (now - started)
      });
    }
    requestAnimationFrame(sample);
  }));
  await page.close();
  return result;
}

async function measureLogin(context, url) {
  const page = await context.newPage();
  await isolate(page, url);
  await page.route('**/landing-scene.js', route => route.abort());
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  const cta = page.getByRole('link', {name: /Explorar a conta global/});
  await cta.click({trial: true});
  const ctaMs = await page.evaluate(() => performance.now());
  await cta.press('Enter');
  await page.getByRole('button', {name: 'Entrar com e-mail'}).click({trial: true});
  const loginMs = await page.evaluate(() => performance.now());
  await page.close();
  return {ctaMs, loginMs};
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
try {
  for (const [phase, url] of [['antes', before], ['depois', after]]) {
    for (const [layout, viewport] of Object.entries(viewports)) {
      const context = await browser.newContext({viewport, hasTouch: layout === 'mobile', deviceScaleFactor: 1});
      const scene = await measureScene(context, url);
      const login = await measureLogin(context, url);
      const metrics = Object.fromEntries(Object.entries({...scene, ...login}).map(([key, value]) => [key, Math.round(value)]));
      console.log(phase, layout, JSON.stringify(metrics));
      await context.close();
    }
  }
} finally {
  await browser.close();
}
