// Engine and effects are synthesised. Music is a new looping track every three stages plus one for the menus; the
// generative score below only plays if a track cannot be loaded.
import { rng } from './track.js';
// Loop lengths in seconds, from music/prepare.py. Each file has LEAD seconds before the loop starts.
const LEAD = .3, START = { glacier: 16 },          // glacier opens on a quiet passage, so begin at the beat
   LOOP = /*LOOPS*/{}, TRACKS = ['glacier', 'foundry', 'synthwave', 'reef', 'crown', 'slampe', 'raceway'];   // a new one every three stages
async function bytes(name) {
  const el = document.getElementById('music-' + name);          // packed into the page (app and single-file version)
  if (el) { const s = atob(el.textContent.trim()), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; }
  const r = await fetch(`music/${name}.mp3`); if (!r.ok) throw Error(r.status); return r.arrayBuffer();
}
export class Sound {
  constructor() { this.on = { music: true, sfx: true }; }
  start() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume?.().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.c = new A(); c.resume?.().catch(() => {});
    const lim = c.createDynamicsCompressor(); lim.connect(c.destination);
    this.fx = c.createGain(); this.mu = c.createGain(); this.fx.connect(lim); this.mu.connect(lim); this.levels();
    const nb = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.eg = c.createGain(); this.eg.gain.value = 0; this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.eo = [0, 1].map(i => { const o = c.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; o.connect(this.ef); o.start(); return o; });
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wg = c.createGain(); this.wg.gain.value = 0; w.connect(this.wf).connect(this.wg).connect(this.fx); w.start();
    this.ef.connect(this.eg).connect(this.fx); this.next = 0; this.i = 0; this.song(0);
  }
  levels() { if (!this.c) return; this.fx.gain.value = this.on.sfx ? .55 : 0; this.mu.gain.value = this.on.music ? .3 : 0; }
  engine(v, boost, live) {
    if (!this.c) return; const t = this.c.currentTime, f = 44 + v * .72 + (boost ? 26 : 0);
    this.eo[0].frequency.setTargetAtTime(f, t, .08); this.eo[1].frequency.setTargetAtTime(f * 1.505, t, .08); this.ef.frequency.setTargetAtTime(220 + v * 6, t, .1);
    this.eg.gain.setTargetAtTime(live ? .1 : 0, t, .1); this.wf.frequency.setTargetAtTime(400 + v * 14, t, .1); this.wg.gain.setTargetAtTime(live ? v * .0011 * (boost ? 1.8 : 1) : 0, t, .1);
  }
  tone(f0, f1, d, type = 'square', g = .2, at = 0, out = this.fx) { const c = this.c, t = (at || c.currentTime), o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d + .02); }
  hiss(d, f, g, type = 'lowpass', at = 0, out = this.fx) { const c = this.c, t = at || c.currentTime, s = c.createBufferSource(), q = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; q.type = type; q.frequency.setValueAtTime(f, t); if (type === 'lowpass') q.frequency.exponentialRampToValueAtTime(60, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q).connect(a).connect(out); s.start(t, Math.random() * .5); s.stop(t + d + .02); }
  play(e) {
    if (!this.c || !this.on.sfx) return; const n = this.c.currentTime;
    switch (e.t) {
      case 'star': this.combo = n - (this.last || 0) < .6 ? Math.min(12, (this.combo || 0) + 1) : 0; this.last = n; this.tone(660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28][this.combo] / 12), 660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28][this.combo] / 12), .16, 'triangle', .3); break;
      case 'shot': if (e.w === 'scatter') { this.hiss(.12, 5200, .28); this.tone(1500, 160, .13, 'sawtooth', .09); break; }
        if (e.w === 'lance') { this.tone(1900, 70, .5, 'sawtooth', .16); this.tone(950, 40, .55, 'square', .09); break; }
        if (e.w === 'mine') { this.tone(260, 520, .14, 'triangle', .28); break; }
        this.tone(3600, 170, .17, 'sawtooth', .055); this.tone(2700, 130, .2, 'square', .035); this.tone(5200, 900, .05, 'sine', .06); break;
      case 'seek': this.tone(300, 1200, .2, 'triangle', .18); break;
      case 'hit': this.tone(340, 180, .06, 'square', .12); break;
      case 'boom': this.hiss(e.big === 2 ? 1.4 : .45, e.big === 2 ? 1800 : 2600, e.big === 2 ? .9 : .5); this.tone(150, 32, .35, 'sine', .5); break;
      case 'boost': this.hiss(.7, 5200, .3); this.tone(160, 720, .45, 'sawtooth', .12); break;
      case 'jump': this.tone(220, 520, .3, 'triangle', .22); break;
      case 'land': this.tone(120, 40, .18, 'sine', .5); break;
      case 'bolt': this.tone(520, 140, .22, 'sawtooth', .09); break;
      case 'pulse': this.tone(70, 900, .5, 'sawtooth', .2); this.hiss(.9, 6000, .4); break;
      case 'hurt': if (e.left === 1) for (const i of [0, 1, 2]) setTimeout(() => this.tone(880, 860, .12, 'square', .16), 250 + i * 190); this.hiss(.45, 1800, .8); this.tone(420, 50, .45, 'sawtooth', .26); this.tone(200, 60, .3, 'square', .2); break;
      case 'wreck': case 'fall': this.tone(420, 40, .9, 'sawtooth', .2); break;
      case 'blast': this.hiss(.4, 2200, .45); this.tone(130, 34, .3, 'sine', .45); break;
      case 'flee': this.tone(180, 1500, .8, 'sawtooth', .16); this.hiss(.8, 5200, .3); break;
      case 'thud': this.tone(110, 28, .3, 'sine', .6); this.hiss(.25, 900, .4); break;
      case 'charge': this.tone(120, 1400, 1.4, 'sawtooth', .09); break;
      case 'beam': this.tone(900, 240, 1.5, 'sawtooth', .13); this.hiss(1.4, 3000, .25); break;
      case 'bump': this.tone(210, 90, .12, 'square', .2); break;
      case 'chain': [0, 5, 12].forEach((k, i) => this.tone(660 * 2 ** ((k + e.n) / 12), 660 * 2 ** ((k + e.n) / 12), .14, 'square', .09, n + i * .05)); break;
      case 'drop': this.tone(420, 200, .2, 'triangle', .2); break;
      case 'mend': this.tone(520, 1040, .3, 'triangle', .3); break;
      case 'fork': this.tone(700, 700, .1, 'triangle', .25); this.tone(930, 930, .14, 'triangle', .25, n + .12); break;
      case 'warn': for (let i = 0; i < 4; i++) this.tone(i % 2 ? 392 : 523, i % 2 ? 392 : 523, .22, 'square', .12, n + i * .24); break;
      case 'tick': this.tone(440, 440, .14, 'triangle', .35); break;
      case 'low': this.tone(880, 880, .08, 'square', .12); break;
      case 'go': this.tone(880, 880, .4, 'triangle', .4); break;
      case 'done': [0, 4, 7, 12, 16].forEach((k, i) => this.tone(440 * 2 ** (k / 12), 440 * 2 ** (k / 12), .35, 'triangle', .3, n + i * .1)); break;
      case 'fail': [0, -3, -7].forEach((k, i) => this.tone(330 * 2 ** (k / 12), 330 * 2 ** (k / 12), .4, 'triangle', .3, n + i * .18)); break;
      case 'ui': this.tone(520, 640, .06, 'triangle', .2); break;
      case 'buy': [0, 7, 12].forEach((k, i) => this.tone(520 * 2 ** (k / 12), 520 * 2 ** (k / 12), .18, 'triangle', .25, n + i * .07)); break;
    }
  }
  // Fades to the named track. Only the current one stays decoded, to keep memory down.
  async track(name) {
    if (this.want === name) return; this.want = name; this.failed = false; const c = this.c, old = this.cur; this.cur = null;
    if (old) { old.g.gain.setTargetAtTime(0, c.currentTime, .25); old.n.stop(c.currentTime + 1.2); }
    try {
      const raw = await bytes(name); if (this.want !== name) return;
      const buf = await new Promise((ok, no) => { const p = c.decodeAudioData(raw, ok, no); p?.catch?.(no); }); if (this.want !== name) return;
      const n = c.createBufferSource(), g = c.createGain(); n.buffer = buf; n.loop = true; n.loopStart = LEAD; n.loopEnd = LEAD + LOOP[name];
      g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1.7, c.currentTime + .5); n.connect(g).connect(this.mu); n.start(0, LEAD + (START[name] || 0)); this.cur = { n, g, name };
    } catch { if (this.want === name) this.failed = true; }
  }
  song(line, stage = 0) {
    this.n = stage; this.boss = null;
    const r = rng(9001 + line * 77), scale = [[0, 2, 3, 7, 10], [0, 1, 5, 7, 8], [0, 2, 4, 7, 9], [0, 3, 5, 6, 10]][line];
    const pick = () => scale[r() * 5 | 0];
    this.s = { bpm: [126, 132, 120, 138][line], root: [45, 43, 48, 41][line], prog: [0, 0, scale[2] === 3 ? 3 : -2, scale[3] - 12 + 5 * (line % 2)], bass: Array.from({ length: 16 }, (_, i) => i % 4 === 0 ? 0 : r() < .45 ? pick() : null), arp: Array.from({ length: 32 }, (_, i) => r() < .55 ? pick() + 12 * (1 + (r() * 2 | 0)) : null), kick: Array.from({ length: 16 }, (_, i) => i % 4 === 0 || (i > 9 && r() < .2)), line };
  }
  tick(energy = 1) {
    if (!this.c || !this.on.music || this.c.state !== 'running') return;
    this.track(energy > .5 ? this.boss || TRACKS[this.n / 3 | 0] : 'menu'); if (!this.failed) return; const c = this.c, s = this.s, d = 60 / s.bpm / 4; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .14) {
      const i = this.i++, t = this.next, b = i % 16, bar = i / 16 | 0, tr = s.prog[(bar >> 1) % 4], hz = n => 440 * 2 ** ((n - 69) / 12); this.next += d;
      if (s.bass[b] !== null) this.tone(hz(s.root - 12 + tr + s.bass[b]), hz(s.root - 12 + tr + s.bass[b]) * .995, d * 1.7, 'sawtooth', .22, t, this.mu);
      const a = s.arp[i % 32]; if (a !== null && bar % 8 > 1) this.tone(hz(s.root + 12 + tr + a), hz(s.root + 12 + tr + a), d * 2.2, 'triangle', .2, t, this.mu);
      if (energy > .5) { if (s.kick[b]) this.tone(140, 38, .16, 'sine', .75, t, this.mu); if (b % 8 === 4) this.hiss(.14, 1800, .35, 'bandpass', t, this.mu); if (b % 2) this.hiss(.035, 8000, .16, 'highpass', t, this.mu); }
      if (b === 0 && bar % 2 === 0) for (const k of [0, 7, 12 + (s.line === 2 ? 4 : 3)]) this.tone(hz(s.root + 12 + tr + k), hz(s.root + 12 + tr + k), d * 26, 'sine', .07, t, this.mu);
    }
  }
}
