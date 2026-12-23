const { chromium } = require('playwright'); (async () => { const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const jobs = []; for (let i = 2; i < process.argv.length; i += 2) jobs.push([process.argv[i], process.argv[i + 1]]);
const worker = async () => { while (jobs.length) { const [u, n] = jobs.shift(), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('console', m => !/Driver|readback/.test(m.text()) && m.type() !== 'log' && console.log(n, m.type(), m.text().slice(0, 500))); p.on('pageerror', e => console.log(n, 'ERR', e.stack.slice(0, 600)));
await p.goto('http://localhost:8099/' + u); await p.waitForFunction('window.done', null, { timeout: 50000 }).catch(() => console.log(n, 'timeout')); await p.screenshot({ path: 'test/shots/' + n + '.png' }); await p.close(); } };
await Promise.all([worker(), worker(), worker()]); await b.close(); })();
