import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const port = 4179;
const server = process.env.LANDING_URL ? null : spawn('python3', ['-m','http.server',String(port),'--directory','dist'], { stdio:'ignore' });
const base = process.env.LANDING_URL || `http://127.0.0.1:${port}/`;
const out = resolve(process.env.LANDING_SCREENSHOT_DIR || 'artifacts/landing');
await mkdir(out,{recursive:true});
if(server) await new Promise(done=>setTimeout(done,600));
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const failures=[];
try {
  for(const [name,viewport] of [['desktop',{width:1440,height:900}],['tablet',{width:768,height:1024}],['mobile',{width:390,height:844}]]) {
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    const page=await context.newPage();
    page.on('pageerror',error=>failures.push(`${name}: ${error.message}`));
    await page.goto(base);
    const heading=page.getByRole('heading',{level:1});
    assert.equal((await heading.getAttribute('aria-label')),'Seu dinheiro sem fronteiras.');
    await page.locator('.cinematic-stage.scene-ready').waitFor({timeout:15000});
    await page.locator('.landing-lina-host .landing-lina-pose').first().evaluate(image=>image.decode());
    assert.equal(await page.locator('.cinematic-canvas canvas').count(),1);
    const positions=name==='tablet'?[0,2,4]:[0,1,2,3,4];
    for(const index of positions) {
      await page.evaluate(i=>window.scrollTo({top:document.querySelectorAll('.cinematic-chapter[data-chapter]')[i].offsetTop,behavior:'instant'}),index);
      await page.waitForFunction(i=>Math.abs(Number(document.querySelector('.cinematic-stage').dataset.renderProgress)-i)<.09,index,{timeout:10000});
      await page.waitForTimeout(200);
      if(index===3) assert.equal(await page.locator('.chapter-lina .landing-lina-stage').getAttribute('data-state'),'greeting');
      if(index===4) assert.equal(await page.locator('.chapter-final .landing-lina-stage').getAttribute('data-state'),'celebrating');
      await page.screenshot({path:`${out}/${name}-${Math.round(index*25)}.png`,animations:'disabled'});
    }
    // Reverse scroll must return the same shared scene to its opening state.
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>Number(document.querySelector('.cinematic-stage').dataset.renderProgress)<.09);
    if(name==='mobile') {
      const menu=page.getByRole('button',{name:/Abrir menu/i});
      await menu.click();
      assert.equal(await menu.getAttribute('aria-expanded'),'true');
      await menu.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
    }
    const frameRate=await page.evaluate(()=>new Promise(done=>{
      let frames=0,start=performance.now();
      const next=now=>{ frames++; if(now-start>=1000) done(Math.round(frames*1000/(now-start))); else requestAnimationFrame(next); };
      requestAnimationFrame(next);
    }));
    await page.getByRole('link',{name:/Explorar a conta global/i}).click();
    await page.getByRole('heading',{name:/login/i}).waitFor();
    await page.waitForTimeout(1200);
    if(name==='desktop') await page.screenshot({path:`${out}/login.png`});
    const timing=await page.evaluate(()=>({fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,dom:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd}));
    console.log(`${name}: FCP ${Math.round(timing.fcp??-1)} ms; DOM pronto ${Math.round(timing.dom??-1)} ms; rAF ${frameRate} quadros/s (Chrome local).`);
    await context.close();
    if(name==='desktop') {
      const routePage=await browser.newPage({viewport});
      await routePage.goto(base);
      await routePage.locator('#transparencia').evaluate(section=>section.scrollIntoView());
      await routePage.getByRole('link',{name:/Abrir simulador/i}).click();
      await routePage.getByRole('heading',{name:/login/i}).waitFor();
      await routePage.close();
    }
  }
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(base);
  assert.equal(await page.locator('.cinematic-canvas canvas').count(),0);
  assert.equal(await page.locator('.cinematic-fallback').count(),1);
  await page.screenshot({path:`${out}/fallback.png`});
  await page.close();
  if(process.env.LANDING_RECORD_VIDEO==='1') {
    const videoContext=await browser.newContext({viewport:{width:1280,height:800},recordVideo:{dir:out,size:{width:960,height:600}}});
    const videoPage=await videoContext.newPage();
    await videoPage.goto(base);
    await videoPage.locator('.cinematic-stage.scene-ready').waitFor();
    await videoPage.waitForTimeout(400);
    const end=await videoPage.locator('.chapter-final').evaluate(section=>section.offsetTop);
    for(let y=0;y<=end;y+=55) { await videoPage.evaluate(value=>window.scrollTo(0,value),y); await videoPage.waitForTimeout(35); }
    await videoPage.waitForTimeout(400);
    await videoPage.close();
    await videoContext.close();
    await copyFile(await videoPage.video().path(),`${out}/journey.webm`);
  }
  assert.deepEqual(failures,[]);
  console.log('Landing: capítulos 0–4, reversão, desktop, tablet, mobile, Lina, navegação e fallback validados.');
} finally { await browser.close(); server?.kill(); }
