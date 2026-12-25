// Real-input checks: touch, keyboard, pause, win flow, purchase, save.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await cx.newPage(), out = process.argv[2]; const errs = []; pg.on('pageerror', e => errs.push(e.message));
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) process.exitCode = 1; };
const ev = f => pg.evaluate(f);
await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(800); await pg.screenshot({ path: out + '/p-title.png' });
ok('starts with only the capsule', await ev(() => __bl.save.owned.join() === 'pip' && __bl.save.open === 1));
await pg.tap('#title .hot'); await pg.waitForTimeout(300); ok('first race opens the story', await pg.locator('#story.on').count() === 1); await pg.screenshot({ path: out + '/p-story.png' }); await pg.tap('#turn'); await pg.waitForTimeout(1200); ok('story leads into the practice run', await ev(() => !!__bl.race.stage.practice)); await pg.tap('#bpause'); await pg.waitForTimeout(200); await pg.tap('#quit'); await pg.waitForTimeout(400); await pg.screenshot({ path: out + '/p-map.png' });
ok('19 stages locked', await pg.locator('.stn.lock').count() === 19);
await pg.tap('#go'); await pg.waitForFunction(() => __bl.race.state === 'race', null, { timeout: 40000 });
const u0 = await ev(() => __bl.race.p.u), cdp = await cx.newCDPSession(pg);
const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
await T('touchStart', [{ x: 100, y: 600, id: 1 }]); await T('touchMove', [{ x: 170, y: 600, id: 1 }]); await pg.waitForFunction(u => __bl.race.p.u > u + 1.5, u0, { timeout: 15000 }).then(() => ok('drag right steers right', true), () => ok('drag right steers right', false));
await T('touchStart', [{ x: 170, y: 600, id: 1 }, { x: 330, y: 745, id: 2 }]); await pg.waitForTimeout(500);
ok('steer and fire together', await ev(() => __bl.inp.fire && __bl.inp.steer > .5)); await pg.screenshot({ path: out + '/p-race.png' });
await T('touchEnd', []); await pg.waitForTimeout(300); ok('release stops both', await ev(() => !__bl.inp.fire && Math.abs(__bl.inp.steer) < .1));
await pg.tap('#bpause'); const t1 = await ev(() => __bl.race.time); await pg.waitForTimeout(400); ok('pause freezes the clock', t1 === await ev(() => __bl.race.time)); await pg.tap('#resume');
await pg.keyboard.down('ArrowLeft'); await pg.waitForTimeout(700); ok('keyboard steers', await ev(() => __bl.inp.steer < -.5)); await pg.keyboard.up('ArrowLeft');
await ev(() => { const r = __bl.race; let k = 0; while (r.state === 'race' && k++ < 20000) r.step(1 / 90, __bl.autopilot(r)); });
await pg.waitForSelector('#over.on', { timeout: 40000 }); await pg.screenshot({ path: out + '/p-over.png' });
ok('win unlocks stage 2 and banks stars', await ev(() => __bl.save.open === 2 && __bl.save.bank > 80));
await pg.tap('[data-a=hangar]'); await pg.tap('#nextc'); await pg.waitForTimeout(400); await pg.tap('#pick'); await pg.waitForTimeout(300); ok('wings can be bought after stage 1', await ev(() => __bl.save.craft === 'finch')); await pg.screenshot({ path: out + '/p-hangar.png' });
const bank = await ev(() => __bl.save.bank); await pg.tap('[data-up=engine]'); ok('upgrade bought', await ev(() => __bl.save.up.engine) === (bank >= 30 ? 1 : 0));
ok('ghost of the winning run is kept', await ev(() => __bl.save.ghost[0].length > 1000));
ok('every upgrade can be bought to the top', await ev(() => { const s = __bl.save, keep = JSON.stringify([s.bank, s.up]); s.bank = 99999; __bl.show('hangar'); for (let i = 0; i < 40; i++) document.querySelector('[data-up]:not([disabled])')?.click(); const all = Object.values(s.up).every(n => n === 5) && 99999 - s.bank <= 7000; [s.bank, s.up] = JSON.parse(keep); return all; }));
ok('weapons, paint and reduced motion can be chosen and kept', await ev(async () => { const s = __bl.save, bank = s.bank; s.bank = 9999; __bl.show('hangar'); for (const q of ['[data-gun=lance]', '[data-gun=scatter]', '[data-paint=cobalt]']) document.querySelector(q).click(); const good = s.gun === 'scatter' && s.paint === 'cobalt' && s.bank === 9999 - 350 - 200 - 120; document.querySelector('[data-gun=lance]').click(); return good && s.gun === 'lance' && s.bank === 9999 - 670 && (s.bank = bank, true); })); await pg.waitForTimeout(500); await pg.evaluate(() => document.querySelector('.kit').scrollIntoView()); await pg.screenshot({ path: out + '/p-kit.png' });
ok('lance shows its charge', await ev(() => { __bl.start(0); return document.querySelector('#fire').classList.contains('lance') && __bl.race.st.weapon === 'lance'; }));
await ev(() => { __bl.start('practice'); }); await pg.waitForTimeout(2500); await pg.screenshot({ path: out + '/p-learn.png' });
ok('practice cannot be lost', await ev(() => { __bl.start('practice'); const r = __bl.race; let k = 0; while (['race', 'count'].includes(r.state) && k++ < 40000) r.step(1 / 90, { steer: k % 900 < 450 ? .6 : -.6 }); r.ev = r.ev.filter(e => e.t === 'done' || e.t === 'fail'); return r.state === 'done' || r.state; }) === true); await pg.waitForSelector('#over.on', { timeout: 40000 }); await pg.screenshot({ path: out + '/p-learnt.png' });
await ev(() => { document.querySelector('[data-gun=laser]').click(); __bl.save.calm = true; __bl.start(4); __bl.view.draw(.02); }); ok('reduced motion reaches the race', await ev(() => __bl.race.calm && __bl.view.shake === 0)); await ev(() => { __bl.save.calm = false; });
ok('everything drawn has a real position, and slag is seen in time and only in boss fights', await ev(() => {
  let bad = 0, seen = 0, late = 0, stray = 0; for (const i of [4, 6, 9, 12, 14, 19]) { __bl.start(i); const r = __bl.race; r.time = 999; let k = 0; const born = new Map();
    while (k++ < 9000 && r.state !== 'done' && r.state !== 'fail') { const a = __bl.autopilot(r); if (r.boss || r.raider) a.fire = a.pulse = false; r.p.shield = 5; r.step(1 / 90, a); r.ev.length = 0; if (r.mines.length && !r.boss) stray++;
      for (const m of r.mines) { if (!born.has(m)) born.set(m, r.clock); if (!m.timed && m.s < r.p.s + 1) { m.timed = 1; if (r.clock - born.get(m) < 1.9) late++; } }
      if (k % 150 === 0) { __bl.view.draw(.016); __bl.view.scene.traverse(o => { if (o.isInstancedMesh) for (let q = 0; q < o.count * 16; q++) if (!Number.isFinite(o.instanceMatrix.array[q])) { bad++; break; } }); if (r.mines.some(m => m.s > r.p.s)) seen += __bl.view.fire.count; } } }
  return !bad && !stray && seen > 5 && !late || `bad ${bad} seen ${seen} late ${late} stray ${stray}`; }) === true);
ok('a hit says what hit you and how many shields are left', await ev(async () => { __bl.start(4); const r = __bl.race; let k = 0; while (r.clock < 2 && k++ < 2000) r.step(1 / 90, { steer: 0 }); r.p.inv = 0; const n = r.p.shield; r.hurt('bolt'); await new Promise(f => setTimeout(f, 500)); return document.querySelector('#msg').textContent.includes(`${n - 1} shields left`) && document.querySelector('#shld').textContent.includes(`${n - 1} of ${r.st.shield}`); }));
const play = i => pg.evaluate(i => { __bl.start(i); const r = __bl.race; let k = 0; r.st.dmg = 9; while (['race', 'count'].includes(r.state) && k++ < 40000) r.step(1 / 90, __bl.autopilot(r)); r.ev = r.ev.filter(e => e.t === 'done' || e.t === 'fail'); return r.state; }, i);
const pic = async n => { await pg.waitForSelector('#over.on', { timeout: 40000 }); await pg.screenshot({ path: `${out}/p-${n}.png` }); };
ok('ghost appears on the next run', await ev(() => { __bl.start(0); const r = __bl.race; let k = 0; while (r.clock < 6 && k++ < 2000) r.step(1 / 90, { steer: 0, fire: false }); r.ev = []; __bl.view.draw(.01); return !!__bl.view.ghost; }));
ok('boss can be beaten', await play(4) === 'done'); await pic('boss'); await pg.tap('[data-a=tale]'); await pg.waitForTimeout(300); ok('beating a boss tells the next chapter', await ev(() => document.querySelector('#story h2').textContent === 'Glacier Line is open')); await pg.screenshot({ path: out + '/p-chapter.png' }); await pg.tap('#turn'); await pg.waitForTimeout(300); ok('then back to the map', await pg.locator('#map.on').count() === 1);
await ev(() => { __bl.show('title'); }); await pg.tap('#day'); await pg.waitForTimeout(500); ok('daily course starts', await ev(() => !!__bl.race.stage.daily)); await pg.screenshot({ path: out + '/p-daily.png' });
ok('daily course can be finished', await play('daily') === 'done'); await pic('dayover'); ok('daily best is kept', await ev(() => !!__bl.save.daily.best && !!__bl.save.daily.ghost));
await ev(() => { __bl.start(5); __bl.race.time = .01; }); await pic('fail'); await ev(() => { __bl.start(5); __bl.race.time = .01; }); await pic('fail2'); ok('help arrives after two failed tries', await ev(() => { __bl.start(5); return __bl.race.help === 1; })); await ev(() => __bl.show('map')); await pg.waitForTimeout(200); await pg.screenshot({ path: out + '/p-map2.png' });
await pg.reload(); await pg.waitForTimeout(400); ok('progress survives reload', await ev(() => __bl.save.craft === 'finch' && __bl.save.open === 6));
ok('no script errors ' + errs, !errs.length); await b.close();
