import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 844, height: 390 } }); const errs = [];
pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' || m.text().includes('THREE')) errs.push(m.text().slice(0, 900)); });
await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(2500); await pg.screenshot({ path: out + '/title.png' });
await pg.evaluate(() => { Object.assign(__bl.save, { bank: 312, open: 12, best: { 0: { time: 61.2, medal: 3 }, 1: { time: 70, medal: 2 }, 2: { time: 60, medal: 1 } } }); __bl.show('map'); }); await pg.waitForTimeout(200); await pg.screenshot({ path: out + '/map.png' });
await pg.evaluate(() => __bl.show('hangar')); await pg.waitForTimeout(700); await pg.screenshot({ path: out + '/hangar.png' });
for (const [n, i, adv] of [['s1', 0, 14], ['s2', 5, 20], ['s3', 10, 16], ['s4', 16, 18], ['jump', 2, 'jump'], ['boss', 4, 'boss']]) {
  await pg.evaluate(([i, adv]) => { __bl.start(i); const r = __bl.race; let k = 0; const ok = () => adv === 'jump' ? r.p.air && r.p.h > 3 && r.p.vh < 8 : adv === 'boss' ? r.boss && r.boss.t > 4 : r.clock > adv; while (!ok() && k++ < 9000) { r.step(1 / 90, __bl.autopilot(r)); } __bl.view.events(r.ev.splice(0)); }, [i, adv]);
  await pg.waitForTimeout(450); await pg.screenshot({ path: `${out}/${n}.png` });
}
console.log('errors', errs); await b.close();
