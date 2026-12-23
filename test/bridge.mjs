// Stands in for the iOS shell: save handed in at start, saves and haptics sent out.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 844, height: 390 } });
await pg.addInitScript(() => { window.__out = []; window.webkit = { messageHandlers: { starlighter: { postMessage: m => __out.push(m) } } }; window.STARLIGHTER_SAVE = atob(btoa(JSON.stringify({ v: 1, bank: 500, open: 7, owned: ['pip', 'finch'], craft: 'finch', up: { engine: 2 } }))); });
await pg.goto('file://' + process.cwd() + '/ios/StarLighter/game.html'); await pg.waitForTimeout(400);
const r = await pg.evaluate(() => { const a = __bl.save.open === 7 && __bl.save.up.engine === 2 && __bl.save.up.hull === 0; __bl.show('hangar'); document.querySelector('[data-up=hull]').click(); const s = __out.find(m => m.type === 'save'), h = __out.some(m => m.type === 'haptic'); __bl.start(3); window.starlighterPause(); return [a, JSON.parse(s.data).up.hull === 1, h, document.querySelector('#pause').classList.contains('on')]; });
console.log('load, save, haptic, pause:', r); if (r.includes(false)) process.exitCode = 1;
const pic = async (id, up, n) => { await pg.evaluate(([id, up]) => { __bl.show('hangar'); __bl.view.showHangar(id, up); }, [id, up]); await pg.waitForTimeout(250); await pg.screenshot({ path: `${process.argv[2]}/${n}.png`, clip: { x: 0, y: 0, width: 472, height: 390 } }); };
for (const l of [0, 1, 3, 5]) await pic('pip', { engine: l, grip: l, cannon: l, hull: l, boost: l, seeker: l, pulse: l }, 'pip' + l);
await pg.evaluate(() => { __bl.save.owned = ['pip']; __bl.save.craft = 'pip'; __bl.start(2); const q = __bl.race; let k = 0; while (['race', 'count'].includes(q.state) && k++ < 20000) q.step(1 / 90, __bl.autopilot(q)); });
await pg.waitForSelector('#over.on', { timeout: 40000 }); await pg.screenshot({ path: process.argv[2] + '/earn.png' });
const e = await pg.evaluate(() => __bl.save.owned.includes('finch') && __bl.save.craft === 'finch'); console.log('stage 3 awards wings:', e); if (!e) process.exitCode = 1;
await pg.evaluate(() => { __bl.start(16); const q = __bl.race; let k = 0; while (k++ < 9000 && !(q.enemies.filter(e => e.s - q.p.s > 13 && e.s - q.p.s < 55).length > 1)) { const a = __bl.autopilot(q); a.fire = a.pulse = false; q.p.shield = 3; q.step(1 / 90, a); } q.step = () => {}; q.ev = []; for (let i = 0; i < 6; i++) __bl.view.draw(.12); });
await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: process.argv[2] + '/drone.png' }); await b.close();
