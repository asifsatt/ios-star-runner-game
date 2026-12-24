// Autopilot plays every stage three ways: in the craft you would normally have by then, in the free craft you are given
// with no upgrades at all, and with a slow driver who never dodges. Prints how hard each stage is.
import { STAGES, CRAFT, craftStats, GOALS, daily } from '../src/data.js';
import { Race, autopilot } from '../src/sim.js';
const up = n => ({ engine: n, grip: n, cannon: n, hull: n, boost: n, seeker: n, pulse: n });
const free = i => CRAFT.reduce((b, c, k) => c.earn && c.earn <= i ? k : b, 0);
export const run = (st, craft, u, o = {}) => {
  const r = new Race(st, { ...craftStats(CRAFT[craft], up(u)), help: o.help || 0 }); r.lane = o.lane; let n = 0, h = { steer: 0 };
  while ((r.state === 'race' || r.state === 'count') && n < 60000) {
    if (!o.slow) h = autopilot(r); else if (n % 32 === 0) { const s = r.shutters, e = r.enemies; r.shutters = []; r.enemies = e.filter(x => 'BC'.includes(x.kind)); h = autopilot(r, .5); r.shutters = s; r.enemies = e; h.steer *= .8; h.fire = n % 128 < 64; h.pulse = false; }
    n++; r.step(1 / 90, h); if (process.env.FALLS) for (const e of r.ev) if (e.t === 'fall') console.log('   fall', st.name, e.hole ? 'hole' : 'gap', e.s | 0, r.track.toks.find(t => e.s < t.s + t.len)?.type); r.ev.length = 0;
  }
  return r;
};
const say = r => { const q = r.result(); return ((q.won ? ['', 'bronze', 'silver', 'gold'][q.medal] : 'LOST ' + r.why) + ` ${r.clock.toFixed(0)}s h${r.hits} f${r.falls}` + ({ race: ` left ${(r.time / r.limit * 100).toFixed(0)}%`, stars: ` ${r.gotStars}/${r.need}`, rivals: ` P${r.placed}`, chase: ` at ${((r.caught || 1) * 100).toFixed(0)}%`, survive: ` sh ${r.p.shield}`, boss: r.boss ? ` hp ${Math.max(0, r.boss.hp).toFixed(0)} fight ${(r.fight || r.boss.t).toFixed(0)}s laps ${r.laps || 0} sh${r.p.shield} t${r.time.toFixed(0)}` : ' no boss' })[r.goal]).padEnd(37); };
let T = 0, L = 0, bad = 0; const from = +(process.argv[2] ?? 0), to = +(process.argv[3] ?? 20);
for (const st of STAGES.slice(from, to)) {
  const lv = Math.min(5, st.i / 4 | 0), a = run(st, free(st.i), lv), z = run(st, free(st.i), 0), s = run(st, free(st.i), lv, { slow: 1 }), risk = run(st, free(st.i), lv, { lane: 'risk' }), t = a.track;
  const tun = t.toks.filter(x => x.type === 'T').reduce((a, x) => a + x.len, 0); T += tun; L += t.length;
  for (const a of [t.P, t.F, t.U]) if (a.some(x => !isFinite(x))) { bad++; console.log('NaN'); }
  if (a.state !== 'done' || risk.state !== 'done') bad++;
  console.log(`${st.i + 1}`.padStart(2), st.name.padEnd(17), GOALS[st.goal].name.padEnd(12), (st.twist || '-').padEnd(8), `${t.length}m ${(tun / t.length * 100).toFixed(0)}% *${a.score}+${a.bonus} | usual`, say(a), '| slow *' + (s.score + s.bonus) + ' risky', risk.score, risk.state, '| bare', say(z), '| slow', say(s));
  if (z.state !== 'done') console.log('     bare after three failed tries:', say(run(st, free(st.i), 0, { help: 3 })), '| slow:', say(run(st, free(st.i), lv, { slow: 1, help: 3 })));
}
for (let d = +(process.argv[4] ?? 1); d <= +(process.argv[5] ?? 0); d++) { const day = `2027-0${1 + (d / 28 | 0)}-${String(d % 28 + 1).padStart(2, '0')}`, st = daily(day), a = run(st, 1, 1), z = run(st, 0, 0, { help: 3 }); if (a.state !== 'done' || z.state !== 'done') bad++; console.log(day, st.goal.padEnd(8), st.twist.padEnd(8), a.track.length + 'm', say(a), '| bare, with help', say(z)); }
console.log('tunnel share', (T / L * 100 || 0).toFixed(1) + '%', 'problems', bad); process.exitCode = bad ? 1 : 0;
