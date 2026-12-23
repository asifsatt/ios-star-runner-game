// Renders the app icon from the game's own capsule in a bore.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 1024, height: 1024 } });
await pg.goto('file://' + process.cwd() + '/dist/index.html');
await pg.evaluate(() => { __bl.save.craft = 'finch'; __bl.start(1); const r = __bl.race; let k = 0; while (k++ < 9000 && !(r.clock > 6 && r.track.scalar(r.p.s, {}).round && r.stars.filter(o => !o.got && o.s > r.p.s + 8 && o.s < r.p.s + 60).length > 3 && r.p.boost <= 0)) r.step(1 / 90, __bl.autopilot(r)); r.step = () => {}; r.ev = []; r.p.steer = .5; for (let i = 0; i < 9; i++) __bl.view.draw(.12); document.querySelector('#hud').style.visibility = 'hidden'; });
await pg.waitForTimeout(600); await pg.screenshot({ path: 'ios/StarLighter/Assets.xcassets/AppIcon.appiconset/icon.png', clip: { x: 212, y: 260, width: 600, height: 600 }, scale: 'css' }); await b.close();
