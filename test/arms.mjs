// Weapons, chases, the practice run and reduced motion: node test/arms.mjs [weapon ids]
import { STAGES, CRAFT, UPGRADES, WEAPONS, PRACTICE, craftStats } from '../src/data.js'; import { Race, autopilot } from '../src/sim.js';
let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
const only = process.argv.slice(2);
export function drive(st, lv, W, extra = {}) {
  const c = CRAFT.filter(c => !c.earn || c.earn <= st.i).at(-1), s = craftStats(c, Object.fromEntries(UPGRADES.map(u => [u.id, lv])));
  const r = new Race(st, { ...s, weapon: W.id, rate: s.rate * W.rate, dmg: s.dmg * W.dmg, ...extra }); let n = 0; const ev = [];
  while (['race', 'count'].includes(r.state) && n++ < 60000) { r.step(1 / 90, autopilot(r)); for (const e of r.ev) if (['tip', 'flee', 'warn', 'boss'].includes(e.t)) ev.push([e.t, e.id, r.time ?? 0, r.clock]); r.ev.length = 0; }
  return { r, ev, q: r.result(), t: r.clock };
}
for (const W of WEAPONS.filter(w => !only.length || only.includes(w.id))) {
  const out = STAGES.map(st => { const d = drive(st, Math.min(5, st.i / 4 | 0), W); return { st, ...d }; }), lost = out.filter(o => !o.q.won).map(o => o.st.i + 1);
  const span = o => { const a = o.ev.find(e => e[0] === 'warn'); return a ? Math.round(o.t - a[3]) : '?'; };
  console.log(W.name.padEnd(12), 'lost:', lost.join(' ') || 'none', '| boss s:', out.filter(o => o.st.goal === 'boss').map(span).join(' '), '| chase s:', out.filter(o => o.st.goal === 'chase').map(o => Math.round(o.t) + '/' + o.ev.filter(e => e[0] === 'flee').length).join(' '), '| kills', out.reduce((a, o) => a + (o.q.kills || 0), 0));
  ok(W.name + ' clears at least 18 of 20 first time', lost.length <= 2); ok(W.name + ': the raider breaks away twice on every chase won', out.filter(o => o.st.goal === 'chase' && o.q.won).every(o => o.ev.filter(e => e[0] === 'flee').length === 2));
}
if (!only.length || only.includes('laser')) {
  const p = drive(PRACTICE, 0, WEAPONS[0]), tips = p.ev.filter(e => e[0] === 'tip'); console.log('practice', Math.round(p.t), 's', tips.map(e => e[1] + '@' + Math.round(e[3])).join(' '));
  ok('practice finishes, in under a minute, with all seven tips', p.q.won && p.t < 60 && tips.length === 7); ok('tips never overlap', tips.every((e, i) => !i || e[3] - tips[i - 1][3] > 2));
  const same = STAGES.every(st => { const a = drive(st, 2, WEAPONS[0]), b = drive(st, 2, WEAPONS[0], { calm: true }); return a.q.won === b.q.won && a.r.track.length === b.r.track.length && Math.abs(a.t - b.t) < Math.max(12, a.t * .25); }); ok('reduced motion keeps every course the same length and result', same);
}
process.exitCode = bad ? 1 : 0;
