import { STAGES, CRAFT, craftStats } from '../src/data.js';
import { Race, autopilot } from '../src/sim.js';
import { GAPS } from '../src/track.js';
const up = n => ({ engine: n, grip: n, cannon: n, hull: n, boost: n, seeker: n, pulse: n });
const run = (st, craft, u) => { const r = new Race(st, craftStats(CRAFT[craft], up(u))); let n = 0; while ((r.state === 'race' || r.state === 'count') && n++ < 40000) { r.step(1 / 90, autopilot(r)); r.ev.length = 0; } return r; };
let T = 0, L = 0, bad = 0;
for (const st of STAGES) {
  const pick = Math.min(4, Math.floor((st.i + 1) / 4)), lv = Math.min(5, Math.floor(st.i / 4));
  const r = run(st, pick, lv), pod = run(st, 0, 0), t = r.track;
  const tun = t.toks.filter(x => x.type === 'T').reduce((a, x) => a + x.len, 0); T += tun; L += t.length;
  const gaps = t.toks.filter(x => x.type === 'J').map(x => x.n).join('');
  for (const a of [t.P, t.F, t.U]) if (a.some(x => !isFinite(x))) { bad++; console.log('NaN'); }
  const q = r.result(), z = pod.result(); if (!q.won) bad++;
  console.log(`${st.i + 1}`.padStart(2), st.name.padEnd(18), `${t.length}m tun ${(tun / t.length * 100).toFixed(0)}% gaps ${gaps.padEnd(5)} stars ${r.gotStars}/${r.stars.length}+${r.bonus} pads ${t.pads.length} rot ${t.rotors.length} shut ${t.shutters.length} drones ${t.waves.length} | ${CRAFT[pick].name}+${lv} ${q.won ? 'WIN' : 'FAIL'} ${r.clock.toFixed(0)}/${r.limit}s m${q.medal} hits ${r.hits} falls ${r.falls} kills ${r.kills} | Pip+0 ${z.won ? 'win' : 'fail'} ${pod.clock.toFixed(0)}s falls ${pod.falls}`);
}
console.log('network tunnel share', (T / L * 100).toFixed(1) + '%', 'problems', bad); process.exit(bad ? 1 : 0);
