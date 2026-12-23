import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 844, height: 390 } });
await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(500);
const S = { drones: [1, 'finch', 'r.enemies.filter(e=>e.s-r.p.s>14&&e.s-r.p.s<50).length>1'], gunner: [7, 'kestrel', "r.bolts.length&&r.enemies.some(e=>e.kind=='g')&&r.shots.length"], rotor: [13, 'manta', 'r.track.rotors.some(o=>o.s-r.p.s>25&&o.s-r.p.s<32)'], shutter: [6, 'kestrel', 'r.shutters.some(o=>o.hp>0&&o.s-r.p.s>20&&o.s-r.p.s<30)'], boss: [14, 'manta', 'r.boss&&r.bolts.length>2&&r.boss.s-r.p.s<80'], stars: [10, 'corona', 'r.stars.filter(o=>!o.got&&o.s-r.p.s>5&&o.s-r.p.s<70&&Math.abs(o.u-r.p.u)<9).length>4&&r.clock>12'], ramp: [18, 'corona', 'r.track.toks.some(t=>t.edge&&t.edge-r.p.s>30&&t.edge-r.p.s<45)'], kick: [3, 'finch', 'r.track.kicks.some(o=>o.s-r.p.s>25&&o.s-r.p.s<40)'] };
for (const [n, [i, c, cond]] of Object.entries(S)) {
  const ok = await pg.evaluate(([i, c, cond]) => { __bl.save.craft = c; __bl.start(i); const f = new Function('r', 'return ' + cond), r = __bl.race; let k = 0; while (!f(r) && k++ < 9000) { const a = __bl.autopilot(r); if (r.boss) a.pulse = false; r.step(1 / 90, a); } r.ev.length = 0; const v = __bl.view; __bl.view.camU = r.p.u; for (let q = 0; q < 6; q++) v.draw(.12); document.querySelector('#msg').textContent = ''; const st = r.step; r.step = () => {}; return k < 9000; }, [i, c, cond]);
  if (!ok) console.log('no scene', n); await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: `${out}/x-${n}.png` });
}
await pg.evaluate(() => { __bl.save.bank = 900; __bl.show('hangar'); });
for (const n of ['finch', 'kestrel', 'manta', 'corona']) { await pg.click('#nextc'); if (n === 'finch') while (await pg.textContent('#hangar h2') !== 'Finch') await pg.click('#nextc'); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}/x-${n}.png`, clip: { x: 0, y: 0, width: 472, height: 390 } }); }
await b.close();
