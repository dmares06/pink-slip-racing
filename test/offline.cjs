// Installs the built game, cuts the connection and races every place: npm run build && node test/offline.cjs. Needs Playwright.
const { chromium } = require('playwright'), { spawn } = require('child_process'), path = require('path'), fs = require('fs'), PORT = 8097, url = `http://localhost:${PORT}/`;
const serve = () => new Promise(r => { const s = spawn('node', [path.join(__dirname, 'serve.mjs'), PORT, '_site']); s.stdout.once('data', () => r(s)); });
(async () => {
  let srv = await serve(), bad = 0; const check = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) bad++; };
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const open = async () => { const p = await c.newPage(); p.on('pageerror', e => check('page error', false, e.message)); await p.goto(url + '?dev'); await p.waitForFunction('window.dev', null, { timeout: 90000 }); await p.evaluate(() => { dev.save.settings.quality = 'low'; dev.view.setQuality(); dev.view.render = () => {}; }); return p; };
  try {
    let p = await open(); await p.click('[data-act=tab][data-v=settings]'); await p.waitForSelector('[data-act=download]'); const cdp = await c.newCDPSession(p), m = await cdp.send('Page.getAppManifest'), inst = await cdp.send('Page.getInstallabilityErrors');
    check('manifest', !m.errors.length, JSON.stringify(m.errors)); check('installable', !inst.installabilityErrors.filter(e => e.errorId !== 'in-incognito').length, JSON.stringify(inst.installabilityErrors));
    await p.click('[data-act=download]'); await p.waitForFunction(() => /whole game is saved|stopped early/.test(document.querySelector('#offline').textContent), null, { timeout: 120000 }); check('downloaded', /whole game is saved/.test(await p.textContent('#offline'))); await p.screenshot({ path: 'test/shots/offline-settings.png' }); await p.close();
    srv.kill(); await new Promise(r => setTimeout(r, 300)); check('server is down', await fetch(url).then(() => false, () => true));
    p = await open(); check('opens offline', true); check('fonts offline', await p.evaluate(() => document.fonts.check('italic 900 20px "Barlow Condensed"') && [...document.fonts].some(f => f.status === 'loaded')));
    for (const loc of ['city', 'mountain', 'beach', 'desert', 'forest', 'harbor']) { await p.click(`[data-act=loc][data-v=${loc}]`); await p.evaluate(() => { for (const x of ['money']) dev.save[x] = 1e6; document.querySelector('[data-act=go]').click(); }); await p.waitForFunction('dev.mode==="race"||document.querySelector("[role=alertdialog]")', null, { timeout: 120000 }); check('race offline: ' + loc, await p.evaluate(() => dev.mode === 'race')); await p.click('#pauseBtn'); await p.click('[data-act=quit]'); }
    await p.close();
    // A new version: only the changed file is fetched, and it shows on the next opening.
    const f = '_site/index.html', sw = '_site/sw.js', html = fs.readFileSync(f, 'utf8'), old = fs.readFileSync(sw, 'utf8'); fs.writeFileSync(f, html.replace('<body', '<body data-new')); fs.writeFileSync(sw, old.replace(/"index.html":"\w+"/, '"index.html":"changed00000"')); srv = await serve();
    p = await open(); await p.waitForTimeout(3000); await p.close(); p = await open(); check('update arrives', await p.evaluate(() => 'new' in document.body.dataset)); await p.click('[data-act=tab][data-v=settings]'); await p.waitForFunction(() => /whole game is saved/.test(document.querySelector('#offline').textContent), null, { timeout: 20000 }).then(() => check('still saved after update', true), () => check('still saved after update', false));
    fs.writeFileSync(f, html); fs.writeFileSync(sw, old);
  } catch (e) { check('finished', false, e.message); }
  srv.kill(); await b.close(); process.exit(bad ? 1 : 0);
})();
