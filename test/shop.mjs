// Can everything in the hangar be earned? Plays the courses in order, once each, buying the cheapest upgrade whenever it can.
import { STAGES, CRAFT, UPGRADES, UP_COST, craftStats } from '../src/data.js'; import { Race, autopilot } from '../src/sim.js';
let bad = 0; const none = () => Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
for (const u of UPGRADES) for (let n = 1; n <= UP_COST.length; n++) { const a = craftStats(CRAFT[0], { ...none(), [u.id]: n - 1 }), b = craftStats(CRAFT[0], { ...none(), [u.id]: n }); if (JSON.stringify(a) === JSON.stringify(b)) { bad++; console.log('FAIL', u.name, 'level', n, 'changes nothing'); } }
const total = UPGRADES.length * UP_COST.reduce((a, b) => a + b), ships = CRAFT.reduce((a, c) => a + c.cost, 0); console.log(`all upgrades cost ${total}, all ships ${ships} (or free by clearing stages)`);
for (const slow of [0, 1]) {
  let bank = 0, earned = 0, tries = 0, maxed = 0; const up = none(), log = [];
  for (const st of STAGES) for (let fails = 0; ; fails++) {
    const c = CRAFT.filter(c => !c.earn || c.earn <= st.i).at(-1), r = new Race(st, { ...craftStats(c, up), help: Math.max(0, Math.min(3, fails - 1)) }); let h = { steer: 0 }, n = 0; tries++;
    while (['race', 'count'].includes(r.state) && n < 60000) { if (!slow) h = autopilot(r); else if (n % 32 === 0) { const s = r.shutters, e = r.enemies; r.shutters = []; r.enemies = e.filter(x => 'BC'.includes(x.kind)); h = autopilot(r, .5); r.shutters = s; r.enemies = e; h.steer *= .8; h.fire = n % 128 < 64; h.pulse = false; } n++; r.step(1 / 90, h); r.ev.length = 0; }
    const q = r.result(), sum = q.stars + q.combo + q.bonus + [0, 10, 20, 40][q.medal]; bank += sum; earned += sum;
    for (;;) { const k = UPGRADES.map(u => u.id).filter(k => up[k] < UP_COST.length).sort((a, b) => up[a] - up[b])[0]; if (!k || bank < UP_COST[up[k]]) break; bank -= UP_COST[up[k]++]; }
    if (!maxed && Object.values(up).every(n => n === UP_COST.length)) maxed = st.i + 1;
    if (q.won) { log.push(Object.values(up).reduce((a, b) => a + b)); break; } if (fails > 6) { bad++; console.log('FAIL stuck on', st.name); break; }
  }
  if (!maxed) bad++; console.log(slow ? 'slow player:  ' : 'normal player:', `earned ${earned} in ${tries} races, everything maxed after course ${maxed || 'never'}, levels owned by course: ${log.join(' ')}`);
}
process.exitCode = bad ? 1 : 0;
