// Stars and pads must lie on the drawn track: cast each vertex onto the track mesh and measure the gap. Also takes close-ups.
import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 844, height: 390 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
await pg.goto('file://' + process.cwd() + '/dist/index.html'); await pg.waitForTimeout(400); let bad = 0;
for (const i of [0, 5, 10, 13, 16]) {
  const r = await pg.evaluate(i => {
    __bl.start(i); const v = __bl.view, tr = __bl.race.track, P = v.starMesh.geometry.attributes.position, t0 = performance.now(), V3 = v.starMesh.position.constructor, A = new V3(), B = new V3(), D = new V3(), n = new V3(), p = new V3(); let max = 0, sum = 0, k = 0;
    const tris = v.chunks.map(c => ({ c: c.geometry.boundingSphere.center, r: c.geometry.boundingSphere.radius, p: c.geometry.attributes.position, i: c.geometry.index }));
    for (let q = 0; q < P.count; q += 97) { p.fromBufferAttribute(P, q); let d = 1e9; for (const t of tris) if (t.c.distanceTo(p) < t.r + 1) for (let j = 0; j < t.i.count; j += 3) { A.fromBufferAttribute(t.p, t.i.getX(j)); B.fromBufferAttribute(t.p, t.i.getX(j + 1)).sub(A); D.fromBufferAttribute(t.p, t.i.getX(j + 2)).sub(A); n.crossVectors(B, D).normalize(); p.sub(A); const h = Math.abs(p.dot(n)), bb = B.dot(B), dd = D.dot(D), bd = B.dot(D), pb = p.dot(B), pd = p.dot(D), z = bb * dd - bd * bd, x = (dd * pb - bd * pd) / z, y = (bb * pd - bd * pb) / z; p.add(A); if (x > -.02 && y > -.02 && x + y < 1.02) d = Math.min(d, h); } if (d < 1e8) { max = Math.max(max, d); sum += d; k++; } else window.__miss = (window.__miss || 0) + 1; }
    return { stage: i + 1, checked: k, max: +max.toFixed(3), mean: +(sum / k).toFixed(3), missed: window.__miss || 0 };
  }, i);
  if (r.max > .06 || r.checked < 50) bad++; console.log(JSON.stringify(r));
  const got = await pg.evaluate(() => { const r = __bl.race; let k = 0; while (!(r.clock > 2 && r.stars.some(o => !o.got && o.s - r.p.s > 6 && o.s - r.p.s < 22 && Math.abs(o.u) > 11 && Math.abs(o.u - r.p.u) < 14 && r.track.scalar(o.s, {}).round)) && k++ < 7000) r.step(1 / 90, __bl.autopilot(r)); const pre = r.stars.filter(o => o.got).length; r.step = () => {}; const v = __bl.view; v.camU = r.p.u; for (let q = 0; q < 6; q++) v.draw(.12); return pre; });
  await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#msg').textContent = ''); await pg.screenshot({ path: `${out}/st${i}.png` });
}
console.log('errors', errs.slice(0, 2)); await b.close(); if (bad || errs.length) process.exitCode = 1;
