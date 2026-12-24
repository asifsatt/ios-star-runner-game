// Screenshot helper: each craft firing, bridges and haulers.
import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 844, height: 390 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(400);
for (const [i, c, k, min, max] of [[0, 'pip', 0, 14, 28], [5, 'finch', 0, 40, 58], [9, 'kestrel', 1, 25, 45], [18, 'corona', 3, 40, 70]]) {
  const ok = await pg.evaluate(([i, c, k, min, max]) => { __bl.save.craft = c; __bl.save.up.cannon = k; __bl.start(i); const r = __bl.race; let n = 0; const good = () => r.clock > 3 && r.p.dead <= 0 && r.shots.some(b => b.off && b.d > min && b.d < max); while (!good() && n++ < 6000) r.step(1 / 90, __bl.autopilot(r)); r.ev.length = 0; r.step = () => {}; const v = __bl.view; v.camU = r.p.u; for (let q = 0; q < 6; q++) v.draw(.12); return n < 6000; }, [i, c, k, min, max]);
  await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: `${out}/l-${c}.png` }); if (!ok) console.log('no shot', c);
}
for (const [n, i, c, cond] of [['bridge1', 1, 'pip', 'r.track.bridges.some(g=>r.p.s>g.a-45&&r.p.s<g.a-30)'], ['bridge2', 16, 'manta', 'r.track.bridges.some(g=>r.p.s>g.a+20&&r.p.s<g.b-40)'], ['hauler1', 0, 'pip', "r.enemies.some(e=>e.kind=='s'&&!e.dead&&e.s-r.p.s<20&&e.s-r.p.s>10)"], ['hauler2', 11, 'kestrel', "r.enemies.filter(e=>e.kind=='s'&&!e.dead&&e.s-r.p.s<45&&e.s-r.p.s>8).length>1"]]) {
  const ok = await pg.evaluate(([i, c, cond]) => { __bl.save.craft = c; __bl.save.up.cannon = 0; __bl.start(i); const f = new Function('r', 'return ' + cond), r = __bl.race; let k = 0; while (!f(r) && k++ < 8000) { const a = __bl.autopilot(r); a.fire = false; a.pulse = false; r.p.shield = 9; r.step(1 / 90, a); } r.ev.length = 0; r.p.inv = 0; r.step = () => {}; const v = __bl.view; v.camU = r.p.u; for (let q = 0; q < 6; q++) v.draw(.12); return k < 8000; }, [i, c, cond]);
  await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: `${out}/${n}.png` }); if (!ok) console.log('no scene', n);
}
console.log('errors', errs); await b.close();
