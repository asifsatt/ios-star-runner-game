// 1. A driver who follows the star line gets every star in one run, in the slowest and the fastest craft. 2. Ships never rush the player.
import { STAGES, CRAFT, UPGRADES, craftStats, daily } from '../src/data.js'; import { Race, autopilot, PUSH } from '../src/sim.js'; import { slope, GRAV } from '../src/track.js';
const drive = r => { const p = r.p, st = r.st, f = r.track.scalar(p.s, {}), ice = r.twist === 'ice', L = s => r.track.line(s), v = p.v, want = L(p.s + v * .05), d = (L(p.s + v * .05 + 4) - L(p.s + v * .05 - 4)) / 8 * v, ang = slope(p.u, f.k), push = p.air ? 0 : -Math.max(-PUSH, Math.min(PUSH, f.bend * v * v)) * (f.curl > .4 ? Math.cos(ang) : .35) - GRAV * Math.sin(ang);
  return { steer: Math.max(-1, Math.min(1, (r.du(want, p.u, f) * 40 + (d - p.uv) * 11 + p.uv * (ice ? 2.1 : 3.6) - push - r.gust) / (132 * st.grip * (ice ? .68 : 1)))) }; };
let bad = 0; const lv = n => Object.fromEntries(UPGRADES.map(u => [u.id, n])), days = Array.from({ length: 20 }, (_, i) => daily(`2027-03-${String(i + 1).padStart(2, '0')}`));
for (const [c, n] of [[0, 0], [2, 2], [4, 5]]) { let got = 0, all = 0; const miss = [];
  for (const st of [...STAGES, ...days]) {
    const r = new Race(st, craftStats(CRAFT[c], lv(n))); r.limit = r.time = 9999; r.hurt = () => {}; r.track.waves.length = 0; r.shutters = []; r.track.rotors.length = 0; r.need = 0; r.rivals = []; const end = r.track.arena ? r.track.arena.a : 1e9; let k = 0, low = 0;
    while (['race', 'count'].includes(r.state) && r.p.s < end && k++ < 60000) { r.step(1 / 90, drive(r)); low = Math.min(low, r.p.h); r.ev.length = 0; }
    const L = r.stars.filter(o => o.s < end - 5); got += L.filter(o => o.got).length; all += L.length; for (const o of L) if (!o.got) miss.push(`${st.name}@${o.s | 0}${r.track.fork(o.s) ? ' fork' : ''}`); if (low < 0) miss.push(st.name + ' went below the road');
  }
  const ok = !miss.length; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', `${CRAFT[c].name} level ${n}: ${got} of ${all}`, miss.slice(0, 14).join(', '));
}
let fast = 0, seen = [], crash = 0; for (const st of STAGES) { const r = new Race(st, craftStats(CRAFT[Math.min(4, st.i / 4 | 0)], lv(st.i / 4 | 0))), first = new Map(), past = new Set(); let k = 0;
  while (['race', 'count'].includes(r.state) && k++ < 40000) { const a = autopilot(r); a.fire = a.pulse = false; const was = new Map(r.enemies.map(e => [e, e.s - r.p.s])), at = r.p.s; r.step(1 / 90, a); const jump = Math.abs(r.p.s - at) > 2.6; for (const e of r.enemies) if ('dwgrs'.includes(e.kind) && r.p.dead <= 0 && !past.has(e)) { const ds = e.s - r.p.s; if (ds < 100 && ds > 0) { first.set(e, first.get(e) ?? r.clock); if (was.has(e) && !jump && r.state === 'race') fast = Math.max(fast, (was.get(e) - ds) * 90); } if (ds <= 2 && first.has(e)) { seen.push(r.clock - first.get(e)); past.add(e); } } r.ev.length = 0; } }
seen.sort((a, b) => a - b); const low = seen[0] ?? 99; const fine = low > 2; if (!fine) bad++; console.log(fine ? 'ok  ' : 'FAIL', `ships that reach you were in range for at least ${low.toFixed(1)}s (middle ${(seen[seen.length >> 1] ?? 0).toFixed(1)}s), closing at most ${fast.toFixed(0)} m/s inside 100 m`);
process.exitCode = bad ? 1 : 0;
