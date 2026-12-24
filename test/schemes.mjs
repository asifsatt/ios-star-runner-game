// Pictures of every stage's colour scheme, each inside a tunnel with stars ahead, plus the map.
import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
await Promise.all([0, 1, 2].map(async w => {
  const pg = await b.newPage({ viewport: { width: 640, height: 360 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(300);
  for (let i = w; i < 20; i += 3) {
    await pg.evaluate(i => { __bl.start(i); const r = __bl.race; let k = 0; const ok = () => r.clock > 5 && !r.p.air && r.p.dead <= 0 && r.track.scalar(r.p.s, {}).round && r.track.scalar(r.p.s + 90, {}).round && r.stars.filter(o => o.s > r.p.s + 8 && o.s < r.p.s + 70).length >= 4; while (!ok() && k++ < 7000) r.step(1 / 90, __bl.autopilot(r)); r.ev.length = 0; r.step = () => {}; const v = __bl.view; v.camU = r.p.u; for (let q = 0; q < 6; q++) v.draw(.12); }, i);
    await pg.waitForTimeout(200); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: `${out}/c${i}.png` });
  }
  if (!w) { await pg.setViewportSize({ width: 844, height: 390 }); await pg.evaluate(() => { __bl.save.open = 20; __bl.show('map'); }); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}/map.png` }); await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}/map-p.png` }); }
}));
console.log('errors', errs.slice(0, 3)); await b.close(); if (errs.length) process.exitCode = 1;
