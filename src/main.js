import { STAGES, LINES, CRAFT, UPGRADES, UP_COST, craftStats, GOALS, TWISTS, STORY, WEAPONS, PAINTS, PRACTICE, daily } from './data.js';
import { Race, autopilot, FIELD } from './sim.js';
import { View } from './render.js';
import { Sound } from './audio.js';

const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const native = window.webkit?.messageHandlers?.boostwave;      // present only inside the iOS app
const haptic = k => { if (save.haptics) native?.postMessage({ type: 'haptic', kind: k }); };
const starSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path style="fill:var(--gem,#5fae00)" d="M12 2l3 6.600 7 .9-5.200 4.800 1.400 7.100L12 17.900 5.800 21.400l1.400-7.100L2 9.500l7-.9z"/></svg>';

// Saved progress. The key is the game's first name: keep it, or players lose their saves.
const SAVE_KEY = 'borelight';
const fresh = { v: 2, fails: {}, ghost: {}, daily: {}, seen: 0, rival: true, guns: ['laser'], gun: 'laser', paints: ['red'], paint: 'red', learnt: false, calm: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, bank: 0, best: {}, open: 1, owned: ['pip'], craft: 'pip', up: { engine: 0, grip: 0, cannon: 0, seeker: 0, pulse: 0, hull: 0, boost: 0 }, music: true, sfx: true, haptics: true, auto: false, sens: 1 };
let save = structuredClone(fresh);
try { const raw = window.BOOSTWAVE_SAVE || localStorage.getItem(SAVE_KEY); if (raw) { const o = typeof raw === 'string' ? JSON.parse(raw) : raw; save = { ...structuredClone(fresh), ...o, up: { ...fresh.up, ...o.up } };
  // The courses were rebuilt in version 2: medals and progress stay, old times and ghosts no longer compare.
  if (!(o.v >= 2)) { save.v = 2; save.ghost = {}; for (const b of Object.values(save.best)) b.time = null; } }  } catch { }
function store() { const s = JSON.stringify(save); try { localStorage.setItem(SAVE_KEY, s); } catch { } native?.postMessage({ type: 'save', data: s }); }

// A ghost is the craft's distance, position and height five times a second, packed as text.
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', put = (n, k) => { n = Math.max(0, Math.min(64 ** k - 1, Math.round(n))); let s = ''; while (k--) { s = A64[n % 64] + s; n = Math.floor(n / 64); } return s; };
const packGhost = rec => rec.map(([s, u, h]) => put(s * 8, 3) + put((u + 64) * 32, 2) + put((h + 9) * 2, 1)).join('');
const readGhost = t => { if (!t) return null; const n = i => A64.indexOf(t[i]), out = []; for (let i = 0; i + 5 < t.length; i += 6) out.push([(n(i) * 4096 + n(i + 1) * 64 + n(i + 2)) / 8, (n(i + 3) * 64 + n(i + 4)) / 32 - 64, n(i + 5) / 2 - 9]); return out; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nth = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
const helpFor = i => Math.max(0, Math.min(3, (save.fails[i] || 0) - 1));      // from the second failed try

const snd = new Sound(); snd.on.music = save.music; snd.on.sfx = save.sfx;
const view = new View($('#c'));
const craftOf = id => CRAFT.find(c => c.id === id), gunOf = () => WEAPONS.find(w => w.id === save.gun) || WEAPONS[0], hue = () => (PAINTS.find(p => p.id === save.paint) || PAINTS[0]).hex;
const arm = (st, w = gunOf()) => ({ ...st, weapon: w.id, rate: st.rate * w.rate, dmg: st.dmg * w.dmg, calm: save.calm }), stats = () => arm(craftStats(craftOf(save.craft), save.up));
let screen = 'title', race = null, demo = true, paused = false, sel = Math.min(save.open, STAGES.length) - 1, look = CRAFT.findIndex(c => c.id === save.craft), msgT = 0, overT = 0, flash = 0;

function show(id) {
  screen = id; $$('.screen').forEach(e => e.classList.toggle('on', e.id === id)); $('#hud').classList.toggle('on', id === 'race');
  $$('[data-bank]').forEach(e => { e.innerHTML = starSVG + save.bank; });
  if (id === 'title') attract(); if (id === 'map') drawMap(); if (id === 'hangar') drawHangar(); if (id === 'settings') drawSettings();
}
function attract() { if (demo && race?.state === 'race') return; demo = true; const pick = Math.random() * 20 | 0; race = new Race(STAGES[pick], { ...craftStats(CRAFT[4], fresh.up), calm: save.calm }); race.count = 0; { const t = race.track.toks.find(t => t.type === 'T' && t.s > 300); for (let k = 0; k < 4000 && race.p.s < t.s + 120; k++) race.step(1 / 90, autopilot(race)); race.ev = []; } view.load(race, CRAFT[4].id); }

const shade = h => `color-mix(in srgb, ${h} 55%, #0a0c10)`;
function drawMap() {
  $('#net').innerHTML = LINES.map((l, li) => `<div class="ln" style="--c:${l.color}"><b>${l.name}</b>${STAGES.filter(s => s.line === li).map(s => `<button class="stn ${s.i >= save.open ? 'lock' : ''} ${s.boss ? 'boss' : ''} m${save.best[s.i]?.medal || 0} ${s.i === sel ? 'sel' : ''}" style="--c:${s.pal.panel};--c2:${s.pal.light};--gem:${s.star}" data-s="${s.i}" ${s.i >= save.open ? 'disabled' : ''}><i>${s.i + 1}</i>${s.name}</button>`).join('')}</div>`).join('');
  const s = STAGES[sel], b = save.best[sel], e = $('#info'); for (const [k, v] of [['--line', shade(s.pal.panel)], ['--c', s.pal.panel], ['--c2', s.pal.light], ['--gem', s.star]]) e.style.setProperty(k, v);
  const g = GOALS[s.goal], t = TWISTS[s.twist], tags = $$('#info .tags b'); tags[0].textContent = g.name; tags[1].textContent = s.twist ? t.name : '';
  $('#info h2').textContent = s.name; $('#info p').textContent = `${g.what} ${t.what}`;
  $('#info small').textContent = (b ? `${b.time ? `Best ${b.time.toFixed(1)}s, ` : ''}${['', 'bronze', 'silver', 'gold'][b.medal]} medal` : 'Not finished yet') + `. Flying ${craftOf(save.craft).name}.${helpFor(sel) ? ' Extra help is on after your last tries.' : ''}`;
}
$('#net').addEventListener('click', e => { const b = e.target.closest('.stn'); if (!b || b.disabled) return; ui(); if (sel === +b.dataset.s) return start(sel); sel = +b.dataset.s; drawMap(); });

function drawHangar() {
  const c = CRAFT[look], own = save.owned.includes(c.id), st = arm(craftStats(c, save.up)); view.showHangar(c.id, save.up, hue());
  $('#hangar .nm h2').textContent = c.name; $('#hangar .nm p').textContent = `${c.kind}. ${c.note}` + (own ? '' : ` Free when you clear stage ${c.earn}.`);
  const b = $('#pick'); b.disabled = own ? save.craft === c.id : save.bank < c.cost; b.innerHTML = own ? (save.craft === c.id ? 'Flying this' : 'Fly this') : `<span class="stars">Buy ${starSVG}${c.cost}</span>`;
  const bar = (n, v) => `<div class="bar"><span>${n}</span><u><s style="width:${Math.min(100, v * 100)}%"></s></u></div>`;
  $('#hangar .r').innerHTML = bar('Speed', (st.speed - 70) / 52) + bar('Steering', (st.grip - .7) / .95) + bar('Glide', st.glide / .45 + .03) + bar('Firepower', st.rate * st.dmg / 21) + bar('Shield', st.shield / 10) +
    `<div class="kit"><b>Weapon</b><span>${gunOf().what}</span><div>${WEAPONS.map(w => { const has = save.guns.includes(w.id), on = save.gun === w.id; return `<button data-gun="${w.id}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${!has && save.bank < w.cost ? 'disabled' : ''}>${w.name}<small>${on ? 'Fitted' : has ? 'Fit' : `<span class="stars">${starSVG}${w.cost}</span>`}</small></button>`; }).join('')}</div></div>
    <div class="kit"><b>Paint</b><div class="hue">${PAINTS.map(w => { const has = save.paints.includes(w.id), on = save.paint === w.id; return `<button data-paint="${w.id}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${!has && save.bank < w.cost ? 'disabled' : ''}><i style="background:${w.hex}"></i>${w.name}<small>${on ? 'On' : has ? 'Use' : `<span class="stars">${starSVG}${w.cost}</span>`}</small></button>`; }).join('')}</div></div>` +
    UPGRADES.map(u => { const n = save.up[u.id], cost = UP_COST[n]; return `<div class="up"><div><b>${u.name}</b><span>${u.what}</span></div><div class="pip">${[0, 1, 2, 3, 4].map(i => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div><button data-up="${u.id}" ${cost === undefined || save.bank < cost ? 'disabled' : ''} aria-label="Upgrade ${u.name}">${cost === undefined ? 'Max' : `<span class="stars">${starSVG}${cost}</span>`}</button></div>`; }).join('');
}
const kit = (e, key, list, own, now) => { const b = e.target.closest(`[data-${key}]`); if (!b || b.disabled) return; const w = list.find(w => w.id === b.dataset[key]); if (!save[own].includes(w.id)) { if (save.bank < w.cost) return; save.bank -= w.cost; save[own].push(w.id); snd.play({ t: 'buy' }); haptic('success'); } else ui(); save[now] = w.id; store(); show('hangar'); };
$('#hangar .r').addEventListener('click', e => { kit(e, 'gun', WEAPONS, 'guns', 'gun'); kit(e, 'paint', PAINTS, 'paints', 'paint'); });
$('#hangar .r').addEventListener('click', e => { const b = e.target.closest('[data-up]'); if (!b || b.disabled) return; const k = b.dataset.up, cost = UP_COST[save.up[k]]; if (cost === undefined || save.bank < cost) return; save.bank -= cost; save.up[k]++; store(); snd.play({ t: 'buy' }); haptic('success'); show('hangar'); });
$('#pick').onclick = () => { const c = CRAFT[look]; if (!save.owned.includes(c.id)) { if (save.bank < c.cost) return; save.bank -= c.cost; save.owned.push(c.id); snd.play({ t: 'buy' }); haptic('success'); } else ui(); save.craft = c.id; store(); show('hangar'); };
const turn = d => { ui(); look = (look + d + CRAFT.length) % CRAFT.length; drawHangar(); }; $('#prev').onclick = () => turn(-1); $('#nextc').onclick = () => turn(1);

function drawSettings() {
  const T = [['music', 'Music'], ['sfx', 'Sound effects'], ['auto', 'Fire automatically'], ['rival', 'Show ghost of my best run'], ['calm', 'Reduced motion']]; if (native) T.push(['haptics', 'Vibration']);
  $('#togs').innerHTML = T.map(([k, n]) => `<button class="tog" role="switch" aria-checked="${!!save[k]}" data-k="${k}">${n}<i></i></button>`).join(''); $('#sens').value = save.sens;
}
$('#togs').addEventListener('click', e => { const b = e.target.closest('.tog'); if (!b) return; const k = b.dataset.k; save[k] = !save[k]; snd.on.music = save.music; snd.on.sfx = save.sfx; snd.start(); snd.levels(); store(); drawSettings(); ui(); });
$('#sens').oninput = e => { save.sens = +e.target.value; store(); };
const ui = () => { snd.start(); snd.play({ t: 'ui' }); haptic('light'); };
$$('[data-go]').forEach(b => b.addEventListener('click', () => { ui(); show(b.dataset.go); }));

// Story pages. `after` runs when the reader closes the last one.
let page = 0, pages = [], after = null;
function tell(list, then) { pages = list; page = 0; after = then; show('story'); drawStory(); }
function drawStory() { const k = pages[page], s = STORY[k]; $('#story small').textContent = k ? k === STORY.length - 1 ? 'The end' : `Chapter ${k + 1}` : 'Chapter 1'; $('#story h2').textContent = s.title; $('#story .page>div').replaceChildren(...s.text.map(t => { const p = document.createElement('p'); p.textContent = t; return p; })); $('#turn').textContent = page < pages.length - 1 ? 'Next' : 'Continue'; }
$('#turn').onclick = () => { ui(); if (++page < pages.length) drawStory(); else { const f = after; after = null; f(); } };
const cleared = () => [0, ...[4, 9, 14, 19].map((i, k) => save.best[i] ? k + 1 : 0).filter(Boolean)];
$('#play').onclick = () => { ui(); if (!save.seen) { save.seen = 1; store(); tell([0], () => start('practice')); } else show('map'); };
$('#learn').onclick = () => { ui(); start('practice'); };
$('#tale').onclick = () => { ui(); save.seen ||= 1; store(); tell(cleared(), () => show('title')); };
$('#day').onclick = () => { ui(); start('daily'); };

let run = 0;          // what is being raced: a stage index, or 'daily'
function start(i) {
  run = i; const st = i === 'daily' ? daily(today()) : i === 'practice' ? PRACTICE : STAGES[i]; if (typeof i === 'number') sel = i; if (i === 'daily' && save.daily.day !== st.daily) save.daily = { day: st.daily };
  demo = false; paused = false; overT = 0; race = new Race(st, { ...stats(), help: helpFor(i) }); view.load(race, save.craft, save.up, save.rival ? readGhost(i === 'daily' ? save.daily.ghost : save.ghost[i]) : null, hue()); $('#fire').classList.toggle('lance', save.gun === 'lance'); snd.start(); snd.song(st.line, st.song);
  document.documentElement.style.setProperty('--line', LINES[st.line].color); $('#hud').style.setProperty('--gem', st.star);
  Object.assign(inp, { steer: 0, fire: false, pulse: false }); touch.clear(); steerId = null; show('race'); const g = GOALS[st.goal], t = TWISTS[st.twist]; say(`${st.name}: ${g.name}`, st.goal === 'stars' ? `Collect ${race.need} stars before the station.` : g.what, 2.8); queue = [[st.twist ? t.name : 'Tip', st.twist ? t.what : st.tip, 2.6]]; if (st.twist && !st.daily) queue.push(['', st.tip, 2.6]); if (i === 'practice') { queue = []; say('Practice run', 'No clock and no way to lose.', 1.6); } hud(true);
}
$('#go').onclick = () => { ui(); start(sel); };
const setPause = on => { if (screen === 'race' && on && !demo) { paused = true; $('#pause').classList.add('on'); screen = 'pause'; } else if (screen === 'pause' && !on) { paused = false; show('race'); } };
$('#bpause').onclick = () => { ui(); setPause(true); }; $('#resume').onclick = () => { ui(); setPause(false); }; $('#restart').onclick = () => { ui(); start(run); }; $('#quit').onclick = () => { ui(); leave(run === 'daily' ? 'title' : 'map'); };
function leave(to) { race = null; demo = true; paused = false; view.free(); show(to); }
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); }); window.boostwavePause = () => setPause(true);

function finish() {
  if (run === 'practice') {
    const first = !save.learnt; if (first) { save.learnt = true; save.bank += 60; } store();
    $('#over .panel').innerHTML = `<h2>You are ready</h2><p>Every course has its own goal and its own twist. The map tells you both before you start.</p>${first ? '<div class="tally"><span><strong>Practice prize</strong></span><b>+60</b></div>' : ''}<div class="row"><button class="hot" data-a="map">Go to the map</button><button data-a="again" style="background:#cfe0dd">Again</button></div>`;
    screen = 'over'; $('#over').classList.add('on'); $('#hud').classList.remove('on'); chapter = 0; return;
  }
  const q = race.result(), s = race.stage, day = run === 'daily', old = day ? save.daily.best : save.best[s.i]; let prize = 0;
  if (q.won) {
    prize = Math.max(0, [0, 10, 20, 40][q.medal] - [0, 10, 20, 40][old?.medal || 0]); if (day && !old) prize += 60;
    const best = { time: Math.min(q.time, old?.time || 1e9), medal: Math.max(q.medal, old?.medal || 0) }, g = !(old?.time <= q.time) && race.rec.length < 1500 ? packGhost(race.rec) : null;
    if (day) { save.daily.best = best; if (g) save.daily.ghost = g; } else { save.open = Math.max(save.open, Math.min(STAGES.length, s.i + 2)); save.best[s.i] = best; if (g) save.ghost[s.i] = g; }
  }
  save.fails[run] = q.won ? 0 : (save.fails[run] || 0) + 1;
  const won = q.won && !day ? CRAFT.filter(c => c.earn && c.earn <= s.i + 1 && !save.owned.includes(c.id)) : [];
  for (const c of won) { save.owned.push(c.id); save.craft = c.id; look = CRAFT.indexOf(c); }
  const sum = q.stars + q.combo + q.bonus + prize; save.bank += sum;
  const tale = q.won && s.boss && !day && save.seen < s.line + 2 ? s.line + 1 : 0; if (tale) save.seen = tale + 1; store();
  const last = !day && s.i === STAGES.length - 1, canNext = q.won && !last && !day, medal = ['', 'Bronze', 'Silver', 'Gold'][q.medal];
  const next = CRAFT.find(c => !save.owned.includes(c.id)), afford = next && save.bank >= next.cost, line = (a, b) => `<span>${a}</span><b>${b}</b>`;
  const lost = { time: 'Out of time', stars: 'Not enough stars', place: `Finished ${nth(q.place)}`, away: 'The raider got away', wreck: 'Shields gone' }[q.why];
  const detail = { race: q.won ? line('Time left', q.left.toFixed(1) + 's') : line('Distance to go', Math.max(0, Math.round((race.track.arena?.a ?? race.track.length) - race.p.s)) + 'm'), stars: line('Stars needed', q.need), rivals: q.place ? line('Place', `${nth(q.place)} of ${FIELD}`) : '', chase: q.won ? '' : line('Raider armour left', Math.ceil(100 * Math.max(0, race.raider?.hp || 0) / (race.raider?.max || 1)) + '%'), survive: line('Hits and falls', race.hits + race.falls), boss: q.won ? line('Hits and falls', race.hits + race.falls) : race.boss ? line('Warden armour left', Math.ceil(100 * race.boss.hp / race.boss.max) + '%') : '' }[q.goal];
  const hint = { time: 'Spend stars on the engine, or hold the outside wall through bends for more speed.', stars: 'Follow the line of stars, and take the star lane at forks.', place: 'Shoot rivals to slow them, and hit every boost pad.', away: 'Line up behind the raider and keep firing. The Cannon upgrade helps most.', wreck: s.boss ? 'Only the green part takes full damage. In a boss fight, 20 stars in a row mends a shield.' : 'Collect 30 stars in a row to mend a shield.' }[q.why];
  const help = helpFor(run);
  $('#over .panel').innerHTML = `<div class="medal">${q.won ? `<i style="background:${['', '#d99a6c', '#c9d3d8', '#ffd21f'][q.medal]}"></i>` : ''}<h2>${q.won ? day ? `${medal} on today's course` : `${medal} at ${s.name}` : lost}</h2></div>
  <div class="tally">${q.won ? line('Time', q.time.toFixed(1) + 's') : ''}${detail}${line('Floor stars', q.total ? `${q.stars} of ${q.total}` : q.stars)}${q.combo ? line(`Combo bonus, best ${q.best} in a row`, q.combo) : ''}${line('From targets', q.bonus)}${prize ? line(day && !old ? 'Medal and daily prize' : `${medal} medal`, prize) : ''}<span><strong>Stars banked</strong></span><b>+${sum}</b></div>
  ${won.length ? `<p><strong>New craft: ${won.at(-1).name}.</strong> ${won.at(-1).kind}, yours for clearing stage ${won.at(-1).earn}. Your upgrades carry over.</p>` : !q.won ? `<p>You keep the stars. ${hint}${help ? ' The next try is a little easier.' : ''}</p>` : afford ? `<p>You can afford the ${next.name}. See the hangar.</p>` : next ? `<p>${next.cost - save.bank} more stars for the ${next.name}.</p>` : ''}
  <div class="row"><button class="hot" data-a="${tale ? 'tale' : canNext ? 'next' : 'again'}">${tale ? 'Continue' : canNext ? 'Next stage' : 'Race again'}</button>${canNext && !tale ? '<button data-a="again" style="background:#cfe0dd">Again</button>' : ''}<button data-a="hangar" style="background:#cfe0dd">Hangar</button><button data-a="${day ? 'title' : 'map'}" style="background:#cfe0dd">${day ? 'Menu' : 'Map'}</button></div>`;
  screen = 'over'; $('#over').classList.add('on'); $('#hud').classList.remove('on'); chapter = tale;
}
let chapter = 0;
$('#over').addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; ui(); if (a === 'tale') { sel = Math.min(STAGES.length - 1, sel + 1); leave('map'); tell([chapter], () => show('map')); } else if (a === 'next') start(sel + 1); else if (a === 'again') start(run); else leave(a); });

// Input: relative drag on the left, buttons on the right, plus keys and gamepad.
const inp = { steer: 0, fire: false, pulse: false }, keys = new Set(), touch = new Map(); let steerId = null, sx = 0, tSteer = 0, wantPulse = false;
const hit = (el, x, y, pad = 14) => { const r = el.getBoundingClientRect(); return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; };
addEventListener('pointerdown', e => {
  snd.start(); if (screen !== 'race' || e.target.closest('button')) return; document.body.classList.remove('keys');
  if (hit($('#puls'), e.clientX, e.clientY, 6)) { wantPulse = true; return; }
  if (e.clientX > innerWidth * .55) { touch.set(e.pointerId, 1); return; }
  steerId = e.pointerId; sx = e.clientX; tSteer = 0; const st = $('#stick'); st.style.cssText = `left:${e.clientX - 64}px;top:${e.clientY - 27}px;bottom:auto`;
});
addEventListener('pointermove', e => { if (e.pointerId !== steerId) return; const span = 58 / save.sens; let d = e.clientX - sx; if (Math.abs(d) > span) { sx = e.clientX - Math.sign(d) * span; d = Math.sign(d) * span; } tSteer = d / span; });
const up = e => { touch.delete(e.pointerId); if (e.pointerId === steerId) { steerId = null; tSteer = 0; $('#stick').style.cssText = ''; } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
document.addEventListener('touchmove', e => { if (screen === 'race') e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (['p', 'P', 'Escape'].includes(e.key)) { setPause(screen === 'race'); return; } if (screen !== 'race') return;
  if (/^Arrow| /.test(e.key)) e.preventDefault(); document.body.classList.add('keys'); snd.start(); keys.add(e.key.toLowerCase()); if (e.key === 'Shift' || e.key === 'x') wantPulse = true;
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); setPause(true); });
let kSteer = 0;
function read(dt) {
  const k = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0); kSteer += (k - kSteer) * Math.min(1, dt * 12);
  let g = 0, gf = false; for (const p of navigator.getGamepads?.() || []) if (p) { if (Math.abs(p.axes[0]) > .12) g = p.axes[0]; gf ||= p.buttons[0]?.pressed || p.buttons[7]?.pressed; if (p.buttons[1]?.pressed || p.buttons[2]?.pressed) wantPulse = true; }
  inp.steer = tSteer || g || kSteer; inp.fire = touch.size > 0 || keys.has(' ') || gf || save.auto; inp.pulse = wantPulse; wantPulse = false;
}

function say(a, b, t = 1.1, bad = false) { const m = $('#msg'); m.textContent = a; m.classList.toggle('sub', !a); m.classList.toggle('bad', bad); if (b) { const s = document.createElement('small'); s.textContent = b; m.append(s); } msgT = t; }
let struck = false, cellN = -1, queue = [], comboN = '';
function hud(force) {
  const { p } = race, L = race.track.length, t = race.time; const ck = $('#clock'); const left = Math.max(0, Math.round(L - p.s)), G = race.goal, fight = race.boss && !race.beat;
  ck.textContent = G === 'rivals' ? nth(race.place) : race.timed && !race.boss ? t.toFixed(1) : race.boss ? race.boss.t.toFixed(0) + 's' : left + 'm'; ck.classList.toggle('low', race.timed && !race.boss ? t < 10 : G === 'rivals' ? race.place > 3 : G === 'chase' && left < 900);
  const am = $('#aim'), at = G === 'stars' ? `${race.gotStars} of ${race.need} stars` : G === 'rivals' ? `of ${FIELD}, top 3 to pass` : G === 'chase' ? 'left to catch it' : G === 'survive' || G === 'practice' ? 'to the station' : fight ? 'Destroy the Warden' : G === 'boss' && !race.boss ? 'to reach the Warden' : ''; if (am.textContent !== at) am.textContent = at; am.classList.toggle('ok', G === 'stars' && race.gotStars >= race.need);
  const cb = race.chain >= 5 ? race.mult + '/' + race.chain : ''; if (cb !== comboN || force) { comboN = cb; $('#combo').innerHTML = cb ? `x${race.mult}<small>${race.chain} in a row</small>` : ''; }
  const gu = race.gust, ge = $('#gust'); ge.style.opacity = Math.min(1, Math.max(0, Math.abs(gu) - 6) / 14); ge.textContent = gu > 0 ? '\u203a\u203a\u203a' : '\u2039\u2039\u2039';
  const k = Math.min(1, p.s / (race.track.arena?.a ?? L)); $('#track s').style.transform = `scaleX(${k})`; $('#track i').style.left = k * 100 + '%';
  const key = Math.max(0, p.shield) + race.st.shield * 20; if (key !== cellN || force) { cellN = key; const n = Math.max(0, p.shield), all = race.st.shield, sh = $('#shld'); $('#cells').innerHTML = Array.from({ length: all }, (_, i) => `<i class="${i >= n ? 'x' : ''}${i === n && struck ? ' gone' : ''}"></i>`).join(''); sh.firstElementChild.innerHTML = `<span>Shield</span><span>${n} of ${all}</span>`; sh.className = (n <= 1 ? 'low' : n <= all / 2 ? 'mid' : '') + (struck ? ' hit' : ''); if (struck) setTimeout(() => sh.classList.remove('hit'), 460); struck = false; }
  const n = race.score + race.bonus; if (force || $('#hs').dataset.n != n) { $('#hs').dataset.n = n; $('#hs').innerHTML = `<span class="stars">${starSVG}${n}</span>`; }
  $('#spd').innerHTML = `${Math.round(p.v * 9)} <small>km/h${p.line > .6 ? ', on the line' : ''}</small>`;
  // Fork cards: which lane is which, and the one you are heading into.
  const fk = race.track.forks.find(k => p.s > k.a - 300 && p.s < k.a + 100); $('#forks').classList.toggle('on', !!fk);
  if (fk) for (const [q, sd] of [['#fl', -1], ['#fr', 1]]) { const el = $(q), star = sd === fk.side, c = star ? 'st' : 'go'; if (el.dataset.k !== c) { el.dataset.k = c; el.innerHTML = `<u>${sd < 0 ? '&#9664;' : '&#9654;'}</u><b>${star ? 'Stars' : 'Speed'}</b>`; } el.style.background = star ? race.stage.star : ''; el.classList.toggle('sel', p.u * sd > 1.5); }
  $('#puls').style.setProperty('--q', p.pulse * 100 + '%'); $('#puls').classList.toggle('full', p.pulse >= 1); $('#fire').classList.toggle('dn', inp.fire); if (p.heat !== undefined) $('#fire').style.setProperty('--q', (p.heat || 0) * 100 + '%'); $('#stick i').style.transform = `translateX(${(tSteer || kSteer) * 40}px)`;
  const b = race.boss || race.raider, bb = $('#bossb'); bb.style.display = b && !b.dead && !b.gone ? 'block' : 'none'; if (b) { bb.firstElementChild.textContent = race.boss ? LINES[race.stage.line].boss : 'Raider'; $('#bossb s').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`; }
  $('#flash').style.opacity = Math.max(flash * (save.calm ? .35 : 1), p.shield === 1 && p.dead <= 0 && race.state === 'race' ? .28 : 0);
}
const TIPS = id => { const keys = document.body.classList.contains('keys') || !matchMedia('(pointer:coarse)').matches; return {
  steer: ['Steer', keys ? 'Use the arrow keys, or A and D.' : 'Drag left and right on the left half of the screen.'],
  star: ['Follow the stars', 'They buy upgrades. Take 20 in a row and each one counts double.'],
  fire: ['Shoot', keys ? 'Hold Space to fire at the drones ahead.' : 'Hold Fire to shoot the drones ahead.'],
  wall: ['Ride the wall', 'Bends push you up the side. That is the fast line.'],
  jump: ['Ramp ahead', 'Hit the yellow boost pad to fly further.'],
  fork: ['Pick a lane', 'One side has all the stars. The other has boost pads.'],
  pulse: ['Pulse is ready', keys ? 'Press Shift to blast everything close ahead.' : 'Tap Pulse to blast everything close ahead.'],
}[id]; };
const HITS = w => ({ bolt: race.boss ? ['Hit by an ice bolt', 'Hit', 'Hit by a spine', 'Hit by a crown bolt'][race.stage.line] : 'You were shot', slag: race.boss ? 'Hit by burning slag' : 'Hit a mine', beam: 'Hit by the beam', warden: 'You hit the Warden', wall: 'You hit a wall', blade: 'Hit by the blade', rock: 'Hit a boulder', ship: 'You hit a ship' }[w] || 'Hit');
function react(ev) {
  for (const e of ev) {
    snd.play(e);
    if (e.t === 'go') say('Go'); if (e.t === 'boost') haptic('medium'); if (e.t === 'star') haptic('soft');
    if (e.t === 'hurt') { flash = 1; struck = true; haptic('heavy'); if (e.left) say(HITS(e.why), e.left === 1 ? (race.boss || race.goal === 'survive' ? 'Last shield. One more hit and you are out.' : 'Last shield') : `${e.left} shields left`, 1.3, true); } if (e.t === 'wreck') { say('Wrecked'); haptic('error'); }
    if (e.t === 'tip') { queue = []; say(...TIPS(e.id), 3); }
    if (e.t === 'flee') say('It broke away', 'Catch it again. Boost pads help.', 2);
    if (e.t === 'warn') { queue = []; snd.boss = race.stage.line === 3 ? 'crownboss' : 'boss'; say(LINES[race.stage.line].boss, ['Shoot when the green eye opens.', 'Its vents glow green in turn. Hit the lit one.', 'Break all three pods, then hit the core.', 'Hit the green core while it charges, then dodge the beam.'][race.stage.line], 3); } if (e.t === 'boss') snd.boss = null; if (e.t === 'boss') say('Warden down', '40 stars', 2.4); if (e.t === 'boom' || e.t === 'land') haptic('medium');
    if (e.t === 'fork' && run !== 'practice') { queue = []; say('Fork ahead', '', 1.1); }
    if (e.t === 'chain') say(`Stars x${e.n}`, '', .9); if (e.t === 'mend') say('Shield mended', '', 1);
    if (e.t === 'done') { queue = []; say(race.goal === 'chase' ? 'Raider down' : race.goal === 'boss' ? 'Line open' : race.goal === 'rivals' ? `${nth(race.placed)} place` : 'Station reached', '', 3); haptic('success'); } if (e.t === 'fail') { queue = []; say({ time: 'Out of time', stars: 'Not enough stars', place: `${nth(race.placed)} place`, away: 'It got away', wreck: 'Shields gone' }[race.why], '', 3); }
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
  if (screen === 'hangar') { view.drawHangar(dt, innerWidth > innerHeight ? .2 : 0); snd.engine(0, 0, false); snd.tick(.2); return; }
  if (!race || !view.scene || screen === 'map' || screen === 'story' && !demo) { snd.engine(0, 0, false); snd.tick(.2); return; }
  if (!paused) {
    if (!demo) read(dt); const n = Math.max(1, Math.ceil(dt * 90)), pulse = inp.pulse;
    for (let i = 0; i < n; i++) { if (demo) race.step(dt / n, autopilot(race)); else { race.step(dt / n, inp); inp.pulse = false; } } inp.pulse = pulse;
    const ev = race.ev; race.ev = []; view.events(ev); if (!demo) { react(ev); if ((msgT -= dt) <= 0) { if (queue.length && race.state === 'race') say(...queue.shift()); else $('#msg').textContent = ''; } flash *= Math.exp(-2.6 * dt); hud(); if ((race.state === 'done' || race.state === 'fail') && screen === 'race' && (overT += dt) > 1.7) finish(); }
    else if (race.state !== 'race') { race = null; attract(); }
    if (!demo) snd.engine(race.p.v, race.p.boost > 0, race.state === 'race'); view.draw(dt); if (raw < .2) view.adapt(raw);
  } else snd.engine(0, 0, false);
  snd.tick(demo ? .2 : 1);
}
addEventListener('resize', () => { view.resize(); });
window.__bl = { snd, get race() { return race; }, get view() { return view; }, get save() { return save; }, start, show, autopilot, inp };
show('title'); requestAnimationFrame(frame);
