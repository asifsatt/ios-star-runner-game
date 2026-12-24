import { STAGES, LINES, CRAFT, UPGRADES, UP_COST, craftStats } from './data.js';
import { Race, autopilot } from './sim.js';
import { View } from './render.js';
import { Sound } from './audio.js';

const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const native = window.webkit?.messageHandlers?.boostrider;      // present only inside the iOS app
const haptic = k => { if (save.haptics) native?.postMessage({ type: 'haptic', kind: k }); };
const starSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path style="fill:var(--gem,#5fae00)" d="M12 2l3 6.600 7 .9-5.200 4.800 1.400 7.100L12 17.900 5.800 21.400l1.400-7.100L2 9.500l7-.9z"/></svg>';

// Saved progress. The key is the game's first name: keep it, or players lose their saves.
const SAVE_KEY = 'borelight';
const fresh = { v: 1, bank: 0, best: {}, open: 1, owned: ['pip'], craft: 'pip', up: { engine: 0, grip: 0, cannon: 0, seeker: 0, pulse: 0, hull: 0, boost: 0 }, music: true, sfx: true, haptics: true, auto: false, sens: 1 };
let save = structuredClone(fresh);
try { const raw = window.BOOSTRIDER_SAVE || localStorage.getItem(SAVE_KEY); if (raw) { const o = typeof raw === 'string' ? JSON.parse(raw) : raw; save = { ...fresh, ...o, up: { ...fresh.up, ...o.up } }; } } catch { }
function store() { const s = JSON.stringify(save); try { localStorage.setItem(SAVE_KEY, s); } catch { } native?.postMessage({ type: 'save', data: s }); }

const snd = new Sound(); snd.on.music = save.music; snd.on.sfx = save.sfx;
const view = new View($('#c'));
const craftOf = id => CRAFT.find(c => c.id === id), stats = () => craftStats(craftOf(save.craft), save.up);
let screen = 'title', race = null, demo = true, paused = false, sel = Math.min(save.open, STAGES.length) - 1, look = CRAFT.findIndex(c => c.id === save.craft), msgT = 0, overT = 0, flash = 0;

function show(id) {
  screen = id; $$('.screen').forEach(e => e.classList.toggle('on', e.id === id)); $('#hud').classList.toggle('on', id === 'race');
  $$('[data-bank]').forEach(e => { e.innerHTML = starSVG + save.bank; });
  if (id === 'title') attract(); if (id === 'map') drawMap(); if (id === 'hangar') drawHangar(); if (id === 'settings') drawSettings();
}
function attract() { if (demo && race?.state === 'race') return; demo = true; const pick = Math.random() * 20 | 0; race = new Race(STAGES[pick], craftStats(CRAFT[4], fresh.up)); race.count = 0; { const t = race.track.toks.find(t => t.type === 'T' && t.s > 300); for (let k = 0; k < 4000 && race.p.s < t.s + 120; k++) race.step(1 / 90, autopilot(race)); race.ev = []; } view.load(race, CRAFT[4].id); }

const shade = h => `color-mix(in srgb, ${h} 55%, #0a0c10)`;
function drawMap() {
  $('#net').innerHTML = LINES.map((l, li) => `<div class="ln" style="--c:${l.color}"><b>${l.name}</b>${STAGES.filter(s => s.line === li).map(s => `<button class="stn ${s.i >= save.open ? 'lock' : ''} ${s.boss ? 'boss' : ''} m${save.best[s.i]?.medal || 0} ${s.i === sel ? 'sel' : ''}" style="--c:${s.pal.panel};--c2:${s.pal.light};--gem:${s.star}" data-s="${s.i}" ${s.i >= save.open ? 'disabled' : ''}><i>${s.i + 1}</i>${s.name}</button>`).join('')}</div>`).join('');
  const s = STAGES[sel], b = save.best[sel], e = $('#info'); for (const [k, v] of [['--line', shade(s.pal.panel)], ['--c', s.pal.panel], ['--c2', s.pal.light], ['--gem', s.star]]) e.style.setProperty(k, v);
  $('#info h2').textContent = s.name; $('#info p').textContent = s.tip;
  $('#info small').textContent = `${Math.round(s.tunnel * 100)}% tunnel. ` + (b ? `Best ${b.time.toFixed(1)}s, ${['', 'bronze', 'silver', 'gold'][b.medal]}` : 'Not finished yet') + `. Flying ${craftOf(save.craft).name}.`;
}
$('#net').addEventListener('click', e => { const b = e.target.closest('.stn'); if (!b || b.disabled) return; ui(); if (sel === +b.dataset.s) return start(sel); sel = +b.dataset.s; drawMap(); });

function drawHangar() {
  const c = CRAFT[look], own = save.owned.includes(c.id), st = craftStats(c, save.up); view.showHangar(c.id, save.up);
  $('#hangar .nm h2').textContent = c.name; $('#hangar .nm p').textContent = `${c.kind}. ${c.note}` + (own ? '' : ` Free when you clear stage ${c.earn}.`);
  const b = $('#pick'); b.disabled = own ? save.craft === c.id : save.bank < c.cost; b.innerHTML = own ? (save.craft === c.id ? 'Flying this' : 'Fly this') : `<span class="stars">Buy ${starSVG}${c.cost}</span>`;
  const bar = (n, v) => `<div class="bar"><span>${n}</span><u><s style="width:${Math.min(100, v * 100)}%"></s></u></div>`;
  $('#hangar .r').innerHTML = bar('Speed', (st.speed - 70) / 52) + bar('Steering', (st.grip - .7) / .95) + bar('Glide', st.glide / .45 + .03) + bar('Firepower', st.rate * st.dmg / 21) + bar('Shield', st.shield / 9) +
    UPGRADES.map(u => { const n = save.up[u.id], cost = UP_COST[n]; return `<div class="up"><div><b>${u.name}</b><span>${u.what}</span></div><div class="pip">${[0, 1, 2, 3, 4].map(i => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div><button data-up="${u.id}" ${cost === undefined || save.bank < cost ? 'disabled' : ''} aria-label="Upgrade ${u.name}">${cost === undefined ? 'Max' : `<span class="stars">${starSVG}${cost}</span>`}</button></div>`; }).join('');
}
$('#hangar .r').addEventListener('click', e => { const b = e.target.closest('[data-up]'); if (!b || b.disabled) return; const k = b.dataset.up, cost = UP_COST[save.up[k]]; if (cost === undefined || save.bank < cost) return; save.bank -= cost; save.up[k]++; store(); snd.play({ t: 'buy' }); haptic('success'); show('hangar'); });
$('#pick').onclick = () => { const c = CRAFT[look]; if (!save.owned.includes(c.id)) { if (save.bank < c.cost) return; save.bank -= c.cost; save.owned.push(c.id); snd.play({ t: 'buy' }); haptic('success'); } else ui(); save.craft = c.id; store(); show('hangar'); };
const turn = d => { ui(); look = (look + d + CRAFT.length) % CRAFT.length; drawHangar(); }; $('#prev').onclick = () => turn(-1); $('#nextc').onclick = () => turn(1);

function drawSettings() {
  const T = [['music', 'Music'], ['sfx', 'Sound effects'], ['auto', 'Fire automatically']]; if (native) T.push(['haptics', 'Vibration']);
  $('#togs').innerHTML = T.map(([k, n]) => `<button class="tog" role="switch" aria-checked="${!!save[k]}" data-k="${k}">${n}<i></i></button>`).join(''); $('#sens').value = save.sens;
}
$('#togs').addEventListener('click', e => { const b = e.target.closest('.tog'); if (!b) return; const k = b.dataset.k; save[k] = !save[k]; snd.on.music = save.music; snd.on.sfx = save.sfx; snd.start(); snd.levels(); store(); drawSettings(); ui(); });
$('#sens').oninput = e => { save.sens = +e.target.value; store(); };
const ui = () => { snd.start(); snd.play({ t: 'ui' }); haptic('light'); };
$$('[data-go]').forEach(b => b.addEventListener('click', () => { ui(); show(b.dataset.go); }));

function start(i) {
  sel = i; demo = false; paused = false; overT = 0; race = new Race(STAGES[i], stats()); view.load(race, save.craft, save.up); snd.start(); snd.song(STAGES[i].line, i);
  document.documentElement.style.setProperty('--line', LINES[STAGES[i].line].color); $('#hud').style.setProperty('--gem', STAGES[i].star);
  Object.assign(inp, { steer: 0, fire: false, pulse: false }); touch.clear(); steerId = null; show('race'); say(STAGES[i].name, STAGES[i].tip, 2.6); hud(true);
}
$('#go').onclick = () => { ui(); start(sel); };
const setPause = on => { if (screen === 'race' && on && !demo) { paused = true; $('#pause').classList.add('on'); screen = 'pause'; } else if (screen === 'pause' && !on) { paused = false; show('race'); } };
$('#bpause').onclick = () => { ui(); setPause(true); }; $('#resume').onclick = () => { ui(); setPause(false); }; $('#restart').onclick = () => { ui(); start(sel); }; $('#quit').onclick = () => { ui(); leave('map'); };
function leave(to) { race = null; demo = true; paused = false; view.free(); show(to); }
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); }); window.boostriderPause = () => setPause(true);

function finish() {
  const q = race.result(), s = race.stage, old = save.best[s.i]; let prize = 0;
  if (q.won) { prize = [0, 10, 20, 40][q.medal] - [0, 10, 20, 40][old?.medal || 0]; prize = Math.max(0, prize); save.open = Math.max(save.open, Math.min(STAGES.length, s.i + 2)); save.best[s.i] = { time: Math.min(q.time, old?.time ?? 1e9), medal: Math.max(q.medal, old?.medal || 0) }; }
  const won = q.won ? CRAFT.filter(c => c.earn && c.earn <= s.i + 1 && !save.owned.includes(c.id)) : [];
  for (const c of won) { save.owned.push(c.id); save.craft = c.id; look = CRAFT.indexOf(c); }
  const sum = q.stars + q.bonus + prize; save.bank += sum; store();
  const last = s.i === STAGES.length - 1, canNext = q.won && !last, medal = ['', 'Bronze', 'Silver', 'Gold'][q.medal];
  const next = CRAFT.find(c => !save.owned.includes(c.id)), afford = next && save.bank >= next.cost;
  $('#over .panel').innerHTML = `<div class="medal">${q.won ? `<i style="background:${['', '#d99a6c', '#c9d3d8', '#ffd21f'][q.medal]}"></i>` : ''}<h2>${q.won ? (last ? 'End of the line' : `${medal} at ${s.name}`) : 'Out of time'}</h2></div>
  <div class="tally">${q.won ? `<span>Stage time</span><b>${q.time.toFixed(1)}s</b><span>Time left</span><b>${q.left.toFixed(1)}s</b>` : `<span>Distance to go</span><b>${Math.max(0, Math.round(race.track.length - race.p.s))}m</b>`}<span>Floor stars</span><b>${q.stars} of ${q.total}</b><span>From drones</span><b>${q.bonus}</b>${prize ? `<span>${medal} medal</span><b>${prize}</b>` : ''}<span><strong>Stars banked</strong></span><b>+${sum}</b></div>
  ${won.length ? `<p><strong>New craft: ${won.at(-1).name}.</strong> ${won.at(-1).kind}, yours for clearing stage ${won.at(-1).earn}. Your upgrades carry over.</p>` : !q.won ? '<p>You keep the stars. Spend them on the engine, or hold the outside wall through bends for more speed.</p>' : afford ? `<p>You can afford the ${next.name}. See the hangar.</p>` : next ? `<p>${next.cost - save.bank} more stars for the ${next.name}.</p>` : ''}
  <div class="row"><button class="hot" data-a="${canNext ? 'next' : 'again'}">${canNext ? 'Next stage' : 'Race again'}</button>${canNext ? '<button data-a="again" style="background:#cfe0dd">Again</button>' : ''}<button data-a="hangar" style="background:#cfe0dd">Hangar</button><button data-a="map" style="background:#cfe0dd">Map</button></div>`;
  screen = 'over'; $('#over').classList.add('on'); $('#hud').classList.remove('on');
}
$('#over').addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; ui(); if (a === 'next') start(sel + 1); else if (a === 'again') start(sel); else leave(a); });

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

function say(a, b, t = 1.1) { const m = $('#msg'); m.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; m.append(s); } msgT = t; }
let cellN = -1;
function hud(force) {
  const { p } = race, L = race.track.length, t = race.time; const ck = $('#clock'); ck.textContent = t.toFixed(1); ck.classList.toggle('low', t < 10);
  const k = Math.min(1, p.s / L); $('#track s').style.transform = `scaleX(${k})`; $('#track i').style.left = k * 100 + '%';
  const key = p.shield + race.st.shield * 20; if (key !== cellN || force) { cellN = key; $('#cells').innerHTML = Array.from({ length: race.st.shield }, (_, i) => `<i class="${i >= p.shield ? 'x' : p.shield === 1 ? 'last' : ''}"></i>`).join(''); }
  const n = race.gotStars + race.bonus; if (force || $('#hs').dataset.n != n) { $('#hs').dataset.n = n; $('#hs').innerHTML = `<span class="stars">${starSVG}${n}</span>`; }
  $('#spd').innerHTML = `${Math.round(p.v * 9)} <small>km/h${p.line > .6 ? ', on the line' : ''}</small>`;
  $('#puls').style.setProperty('--q', p.pulse * 100 + '%'); $('#puls').classList.toggle('full', p.pulse >= 1); $('#fire').classList.toggle('dn', inp.fire); $('#stick i').style.transform = `translateX(${(tSteer || kSteer) * 40}px)`;
  const b = race.boss, bb = $('#bossb'); bb.style.display = b && !b.dead && !b.gone ? 'block' : 'none'; if (b) { bb.firstElementChild.textContent = LINES[race.stage.line].boss; $('#bossb s').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`; }
  $('#flash').style.opacity = flash * .5;
}
function react(ev) {
  for (const e of ev) {
    snd.play(e);
    if (e.t === 'go') say('Go'); if (e.t === 'boost') haptic('medium'); if (e.t === 'star') haptic('soft');
    if (e.t === 'hurt') { flash = 1; haptic('heavy'); } if (e.t === 'wreck') { say('Wrecked'); haptic('error'); } if (e.t === 'fall') { say('Missed the gap', 'Hit a boost pad before the ramp.', 1.6); haptic('error'); }
    if (e.t === 'warn') say(LINES[race.stage.line].boss, 'Aim for the eye', 2); if (e.t === 'boss') say('Warden down', '40 stars', 1.8); if (e.t === 'boom' || e.t === 'land') haptic('medium');
    if (e.t === 'done') { say('Station reached', '', 3); haptic('success'); } if (e.t === 'fail') say('Out of time', '', 3);
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
  if (screen === 'hangar') { view.drawHangar(dt, innerWidth > innerHeight ? .2 : 0); snd.engine(0, 0, false); snd.tick(.2); return; }
  if (!race || !view.scene || screen === 'map') { snd.engine(0, 0, false); snd.tick(.2); return; }
  if (!paused) {
    if (!demo) read(dt); const n = Math.max(1, Math.ceil(dt * 90)), pulse = inp.pulse;
    for (let i = 0; i < n; i++) { if (demo) race.step(dt / n, autopilot(race)); else { race.step(dt / n, inp); inp.pulse = false; } } inp.pulse = pulse;
    const ev = race.ev; race.ev = []; view.events(ev); if (!demo) { react(ev); if ((msgT -= dt) <= 0) $('#msg').textContent = ''; flash *= Math.exp(-6 * dt); hud(); if ((race.state === 'done' || race.state === 'fail') && screen === 'race' && (overT += dt) > 1.7) finish(); }
    else if (race.state !== 'race') { race = null; attract(); }
    if (!demo) snd.engine(race.p.v, race.p.boost > 0, race.state === 'race'); view.draw(dt); if (raw < .2) view.adapt(raw);
  } else snd.engine(0, 0, false);
  snd.tick(demo ? .2 : 1);
}
addEventListener('resize', () => { view.resize(); });
window.__bl = { snd, get race() { return race; }, get view() { return view; }, get save() { return save; }, start, show, autopilot, inp };
show('title'); requestAnimationFrame(frame);
