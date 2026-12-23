// Stands in for the iOS shell: save handed in at start, saves and haptics sent out.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 844, height: 390 } });
await pg.addInitScript(() => { window.__out = []; window.webkit = { messageHandlers: { borelight: { postMessage: m => __out.push(m) } } }; window.BORELIGHT_SAVE = atob(btoa(JSON.stringify({ v: 1, bank: 500, open: 7, owned: ['pip', 'finch'], craft: 'finch', up: { engine: 2 } }))); });
await pg.goto('file://' + process.cwd() + '/ios/Borelight/game.html'); await pg.waitForTimeout(400);
const r = await pg.evaluate(() => { const a = __bl.save.open === 7 && __bl.save.up.engine === 2 && __bl.save.up.hull === 0; __bl.show('hangar'); document.querySelector('[data-up=hull]').click(); const s = __out.find(m => m.type === 'save'), h = __out.some(m => m.type === 'haptic'); __bl.start(3); window.borelightPause(); return [a, JSON.parse(s.data).up.hull === 1, h, document.querySelector('#pause').classList.contains('on')]; });
console.log('load, save, haptic, pause:', r); if (r.includes(false)) process.exitCode = 1;
await pg.evaluate(() => { __bl.start(16); const q = __bl.race; let k = 0; while (k++ < 9000 && !(q.enemies.filter(e => e.s - q.p.s > 13 && e.s - q.p.s < 55).length > 1)) { const a = __bl.autopilot(q); a.fire = a.pulse = false; q.p.shield = 3; q.step(1 / 90, a); } q.step = () => {}; q.ev = []; for (let i = 0; i < 6; i++) __bl.view.draw(.12); });
await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: process.argv[2] + '/drone.png' }); await b.close();
