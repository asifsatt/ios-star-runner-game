// Pictures of every new thing in play, on real courses, plus the menus. Fails on any script or shader error.
import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
const jobs = [
  ['scatter', 1, 'r.shots.length>4', '', 'scatter'], ['lance', 1, 'r.shots.some(b=>b.w>2)', '', 'lance'], ['mine', 1, 'r.shots.some(b=>b.mine)', '', 'mine'],
  ['fork', 0, 'k=t.forks[0],r.p.s>k.a+20'], ['forkin', 0, 'k=t.forks[0],r.p.s>k.a+110', 'risk'], ['wide', 0, "k=t.toks.find(x=>x.shape==='w'),r.p.s>k.s+90"], ['glass', 0, "k=t.toks.filter(x=>x.shape==='g')[0],r.p.s>k.s+60"],
  ['square', 1, "k=t.toks.find(x=>x.shape==='q'),r.p.s>k.s+60"], ['tight', 1, "k=t.toks.find(x=>x.shape==='t'),r.p.s>k.s+60"], ['ice', 2, 'r.p.s>900&&r.f.curl<.5'], ['rivals', 3, 'r.clock>9'], ['cork', 3, "k=t.toks.find(x=>x.kind==='K'),r.p.s>k.s+170"],
  ['ramp', 4, "k=t.toks.find(x=>x.type==='J'),r.p.s>k.edge-60"], ['jump', 4, "k=t.toks.find(x=>x.type==='J'),r.p.s>k.edge+25"], ['loop', 4, "k=t.toks.find(x=>x.kind==='L'),r.p.s>k.s+70"], ['boss1', 4, 'r.boss&&r.boss.open>0&&r.boss.eng>1'], ['rock', 5, "r.enemies.some(e=>e.kind==='m'&&e.h>5&&e.h<16)&&r.f.curl<.3"], ['chase', 6, 'r.mines.length>0&&r.raider.s-r.p.s<60'], ['drop', 6, "k=t.toks.find(x=>x.kind==='D'),r.p.s>k.s+90"],
  ['boss2', 9, 'r.boss&&r.boss.eng>4&&r.mines.length>1'], ['dark', 12, 'r.clock>8'], ['boss3', 14, "r.boss&&r.boss.eng>1.5&&r.enemies.filter(e=>e.kind==='p').length>1"], ['wind', 15, 'Math.abs(r.gust)>20'], ['boss4', 19, 'r.beam&&r.beam.t>1.9'],
];
await Promise.all([0, 1, 2].map(async w => {
  const pg = await b.newPage({ viewport: { width: 760, height: 380 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => (m.type() === 'error' || m.text().includes('THREE')) && errs.push(m.text().slice(0, 600)));
  await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(300);
  for (let j = w; j < jobs.length; j += 3) {
    const [n, i, when, lane, gun] = jobs[j];
    const r = await pg.evaluate(([i, when, lane, gun]) => { __bl.save.gun = gun || 'laser'; __bl.save.paint = gun ? 'cobalt' : 'red'; __bl.start(i); const r = __bl.race, t = r.track; r.lane = lane; r.time = r.limit = 999; r.hurt = () => {}; const ok = new Function('r', 't', 'let k; return ' + when.replace(/^k=(.*?),(?=r\.)/, '(k=$1),') ); let q = 0; while (!ok(r, t) && q++ < 12000 && ['race', 'count'].includes(r.state)) r.step(1 / 90, __bl.autopilot(r)); const hit = ok(r, t); r.ev.length = 0; r.step = () => {}; const v = __bl.view; v.camU = r.p.u; for (let q = 0; q < 5; q++) v.draw(.12); return hit; }, [i, when, lane, gun]);
    if (!r) errs.push('never reached: ' + n); await pg.waitForTimeout(250); await pg.evaluate(() => { document.querySelector('#msg').textContent = ''; }); await pg.screenshot({ path: `${out}/f-${n}.png` });
  }
}));
for (const e of errs) console.log('FAIL', e); console.log('pictures', jobs.length, 'errors', errs.length); await b.close(); if (errs.length) process.exitCode = 1;
