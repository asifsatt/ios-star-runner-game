// The boss arena must repeat without a visible seam: road, stars and pads one lap apart have to match exactly.
import { STAGES } from '../src/data.js'; import { Track, LAP, SEAM, STEP } from '../src/track.js';
for (const st of STAGES.filter(s => s.boss)) {
  const t = new Track(st), { a } = t.arena, from = (a + SEAM - 24) / STEP, to = (a + SEAM + 760) / STEP, L = LAP / STEP; let bad = 0;
  for (const k of ['bend', 'pitch', 'curl', 'half', 'kk', 'sq', 'lift', 'path', 'med', 'solid', 'glass']) for (let i = from; i < to; i++) if (Math.abs(t[k][i] - t[k][i + L]) > 1e-3) { console.log('FAIL', st.name, k, 'at', i * STEP - a, t[k][i], t[k][i + L]); bad++; break; }
  for (const k of ['stars', 'pads']) { const f = d => t[k].filter(o => o.s - d > a + SEAM - 24 && o.s - d < a + SEAM + 760).map(o => (o.s - d).toFixed(1) + ',' + o.u.toFixed(2)).join(); if (f(0) !== f(LAP) || !f(0)) { console.log('FAIL', st.name, k); bad++; } }
  const tunnel = t.toks.filter(x => x.arena).slice(0, 2).every(x => x.type === 'T'); if (!tunnel || a % 12) { console.log('FAIL seam not hidden'); bad++; }
  console.log(bad ? 'FAIL' : 'ok  ', st.name, 'arena at', a, 'of', t.length); if (bad) process.exitCode = 1;
}
