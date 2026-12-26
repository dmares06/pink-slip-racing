// Shows the game at phone sizes: node test/phone.cjs [url]. Needs Playwright; writes test/shots/phone-*.png.
const { chromium } = require('playwright'), url = process.argv[2] || 'http://localhost:8080/';
const SIZES = { small: [667, 375], wide: [844, 390], tall: [390, 844] };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(Object.entries(SIZES).map(async ([name, [width, height]]) => {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => console.log(name, 'ERR', e.message));
    await p.goto(url + '?dev'); await p.waitForFunction('window.dev', null, { timeout: 90000 }); await p.evaluate(() => { dev.save.settings.quality = 'low'; dev.save.packs.turbo = 2; dev.view.setQuality(); });
    await p.waitForTimeout(1500); await p.screenshot({ path: `test/shots/phone-${name}-menu.png` });
    await p.click('[data-act=tab][data-v=settings]'); await p.waitForTimeout(500); await p.screenshot({ path: `test/shots/phone-${name}-settings.png` });
    await p.click('[data-act=tab][data-v=race]'); await p.evaluate(() => { document.querySelector('[data-act=go]').click(); }); await p.waitForFunction('dev.mode==="race"', null, { timeout: 120000 });
    await p.evaluate(() => { dev.hold(true); const R = dev.S.race; for (let t = 0; t < 7; t += 1 / 30) R.update(1 / 30, { throttle: 1, brake: 0, steer: 0 }); dev.hold(false); for (let i = 0; i < 3; i++) dev.step(1 / 30); dev.hold(true); });
    await p.screenshot({ path: `test/shots/phone-${name}-race.png` }); await p.evaluate(() => dev.hold(false)); await p.click('#pauseBtn'); await p.waitForTimeout(300); await p.screenshot({ path: `test/shots/phone-${name}-pause.png` });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log(name, 'ok', wide > 0 ? `overflow ${wide}` : ''); await c.close();
  }));
  await b.close();
})();
