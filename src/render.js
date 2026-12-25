// Three.js view of a race, plus the hangar turntable.
import * as THREE from 'three';
import { STEP, R, ROAD, LAP, wrap, rng } from './track.js';
import { CONVERGE } from './sim.js';
import { buildCraft, buildDrone, flare, dotTexture } from './models.js';

const V = () => new THREE.Vector3(), C = h => new THREE.Color(h);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

const TRACK_VS = `
attribute vec4 a; attribute vec2 b; varying vec2 vB; varying vec4 vA; varying vec3 vW; varying float vD;
void main(){ vA=a; vB=b; vW=position; vec4 m=modelViewMatrix*vec4(position,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`;
const SIDES = 16, FACET = 12;            // facets round the bore, and facet length along it
const TRACK_FS = `
precision highp float; varying vec4 vA; varying vec3 vW; varying float vD; varying vec2 vB;
uniform float time,player,murk,ice; uniform int style; uniform vec3 base,panel,light,fog;
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*1.7+p.y); }
void main(){
  // One solid colour per facet. No textures and no gradients.
  // Facets 6 to 9 are the flat road, 6 more climb each wall.
  float au=abs(vA.x), rd=${ROAD.toFixed(3)}, q0=au<rd?au/rd*2.:2.+(au-rd)/max(vA.w-rd,.01)*6.;
  float side=vA.x<0.?7.-floor(min(q0,7.999)):8.+floor(min(q0,7.999)), row=mod(floor(vA.y/${FACET}.+.001),${LAP / FACET}.), curl=vA.z;
  float t=h2(vec2(side,row));
  // Broad two-tone hoops, each facet darker the higher it sits. The Crown Line is black glass with lit seams.
  float up=abs(side-7.5)/7.5, hoop=mod(floor(row/(style==1?3.:2.)),2.);
  vec3 col=mix(panel,light,hoop); col=mix(col,base,clamp(up*.95-.12+.07*mod(side,2.),0.,.88));
  if(style==3){ float fu=fract(max(q0,2.)), fv=fract(vA.y/24.), w=.03+vD*.00035;
    col=mix(base,panel,t); col=mix(col,light*(1.-.45*up),max(step(min(fu,1.-fu),w*.8),step(min(fv,1.-fv),w*.55))); }
  // Glass bores are only a frame: the panes are a separate see-through layer.
  if(vB.y>.5&&au>rd+.02){ float fu=fract(max(q0,2.)), fv=fract(vA.y/12.), w=.05+vD*.0006; if(min(fu,1.-fu)>w&&min(fv,1.-fv)>w*.7) discard; col=light*.9+.1; }
  // Asphalt: the road through a bore, and the whole of an open deck.
  float road=max(step(au,rd-.001),step(curl,.9));
  vec3 tar=mix(vec3(.018),vec3(.055),mod(row,2.))+.03*step(.8,t);
  tar=mix(tar,vec3(.16,.25,.32)+.07*mod(row,2.)+.1*step(.8,t),ice);
  float mid=vB.x>.4?(vB.x+vA.w)*.5:0.;
  tar=mix(tar,vec3(.42),step(abs(au-mid),.16)*step(.5,fract(vA.y/24.)));           // centre dashes
  tar=mix(tar,vec3(.3),step(abs(au-rd+.32),.13)*step(vB.x,.4));                                 // road edge lines
  if(murk>.0001&&vB.y<.5) col*=.4;
  col=mix(col,tar,road);
  if(curl<.9&&(vA.w-au<1.1||(vB.x>.4&&au-vB.x<.9))) col=mix(light,vec3(.03),mod(row,2.));                  // kerbs
  vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));
  col*=.8+.3*dot(n,normalize(vec3(.45,.8,.35)));
  if(!gl_FrontFacing) col=base*(.45+.2*mod(side+row,2.));
  float fg=1.-exp(-vD*vD*murk); fg=floor(fg*9.+.5)/9.; col=mix(col,fog,clamp(fg,0.,1.));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;
const SKY_FS = `
precision highp float; varying vec3 vP; uniform vec3 lo,hi,glow; uniform float time; uniform int style;
float tri(float x){ return abs(fract(x)-.5)*2.; }
void main(){ vec3 d=normalize(vP); float a=atan(d.x,d.z)/6.28318, y=d.y;
  vec3 c=mix(lo,hi,clamp(floor(smoothstep(-.1,.62,y)*8.)/7.,0.,1.));                    // stepped sky
  float r1=.05+.13*tri(a*9.)+.05*tri(a*23.+.3), r2=.02+.08*tri(a*14.+.4)+.03*tri(a*37.);  // two ridges
  float z=.3+.12*tri(a*6.+time*.01)+.05*tri(a*17.-time*.02);
  if(style!=1){ if(abs(y-z)<.045) c=mix(c,glow,.6); else if(abs(y-z-.07)<.02) c=mix(c,glow,.3); }  // folded ribbon
  vec3 mo=normalize(vec3(.35,.42,.85)), mx=normalize(cross(mo,vec3(0,1,0))), my=cross(mx,mo); vec2 m=vec2(dot(d,mx),dot(d,my));
  float ang=atan(m.y,m.x), seg=6.28318/9., se=floor(ang/seg), rr=cos(ang-(se+.5)*seg)*length(m);
  if(dot(d,mo)>0.&&rr<.17&&style!=2){ float sh=.62+.38*cos((se+.5)*seg-2.2); if(rr<.085) sh=.95; c=mix(lo,vec3(1.),.6)*sh; }
  if(y<r1) c=mix(lo,hi,.42); if(y<r2) c=mix(lo,hi,.2);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

function merge(list) {
  const pos = [], col = [], idx = [];
  for (const [g, c, y] of list) { const b = pos.length / 3, k = C(c), p = g.attributes.position; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), y, p.getY(i)); col.push(k.r, k.g, k.b); } for (const i of g.index.array) idx.push(b + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.cam = new THREE.PerspectiveCamera(75, 1, .3, 1500);
    this.res = Math.min(devicePixelRatio || 1, 2); this.slow = 0; this.shake = 0; this.quality = 1; this.t = 0;
    this.resize();
    // Hangar
    const h = this.hangar = new THREE.Scene(); h.background = C('#17606e'); h.fog = new THREE.Fog('#17606e', 14, 34);
    h.add(new THREE.HemisphereLight('#e8ffff', '#24484c', 2.1)); const d = new THREE.DirectionalLight('#fff4e0', 2.6); d.position.set(4, 7, 5); h.add(d);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, .35, 10), new THREE.MeshStandardMaterial({ color: '#2a7f8b', flatShading: true, roughness: .8 })); pad.position.y = -1.6; h.add(pad);
    const rg = new THREE.Mesh(new THREE.TorusGeometry(3.42, .08, 4, 10), new THREE.MeshBasicMaterial({ color: '#ff6a2b' })); rg.rotation.x = Math.PI / 2; rg.rotation.z = Math.PI / 10; pad.rotation.y = 0; rg.position.y = -1.42; h.add(rg);
    for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(9.5, .7, 4, 10), new THREE.MeshStandardMaterial({ color: i % 2 ? '#2b8792' : '#1f7481', roughness: .9, flatShading: true })); t.position.set(0, 2, 2 - i * 5); h.add(t); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#124f5b', roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -1.8; h.add(fl);
    this.tmp = { a: V(), b: V(), c: V(), d: V(), e: V(), m: new THREE.Matrix4(), q: new THREE.Quaternion() };
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.res); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  fov(base) { const a = this.cam.aspect; return a >= 1.2 ? base : Math.min(98, 2 * Math.atan(Math.tan(base * Math.PI / 360) * Math.min(1.75, 1.2 / a)) * 180 / Math.PI); }

  showHangar(id, up, color) { const key = id + color + JSON.stringify(up); if (this.hid === key) return; if (this.hm) this.hangar.remove(this.hm); this.hm = buildCraft(id, up, color); this.hid = key; this.hangar.add(this.hm); }
  drawHangar(dt, side) {
    this.t += dt; const c = this.cam, m = this.hm; if (!m) return;
    m.rotation.y = this.t * .5; m.position.y = Math.sin(this.t * 1.6) * .1; this.flame(m, .8);
    c.fov = c.aspect > 1.2 ? 42 : 74; c.position.set(0, 1.8, 10); c.up.set(0, 1, 0); c.lookAt(0, 0, 0);
    // Shift the picture so the craft sits in the space the panel leaves free.
    const w = innerWidth, h = innerHeight; if (c.aspect > 1.2) c.setViewOffset(w, h, w * side, h * .17, w, h); else c.setViewOffset(w, h, 0, h * .15, w, h);
    c.updateProjectionMatrix(); this.r.render(this.hangar, c); c.clearViewOffset();
  }
  flame(m, k) { for (const j of m.userData.jets) { j.scale.set(1, k * (.8 + Math.random() * .35), 1); j.position.z = j.userData.z ?? (j.userData.z = j.position.z); } for (const f of m.userData.eng) f.material.opacity = Math.min(1, .5 + k * .35); }

  load(race, craft, up, ghost, color) {
    this.free(); this.race = race; const st = race.stage, tr = race.track, p = st.pal;
    const sc = this.scene = new THREE.Scene(); sc.fog = new THREE.FogExp2(race.twist === 'dark' ? '#020306' : p.fog, race.twist === 'dark' ? .02 : .0027); const dark = race.twist === 'dark', dim = h => C(h).multiplyScalar(dark ? .12 : 1); this.style = st.line;
    sc.add(new THREE.HemisphereLight('#ffffff', '#5a5f66', 2.2)); const dl = new THREE.DirectionalLight('#fff', 1.8); dl.position.set(.4, 1, .5); sc.add(dl);
    this.u = { time: { value: 0 }, player: { value: 0 }, style: { value: st.line }, base: { value: C(p.base) }, panel: { value: C(p.panel) }, light: { value: C(p.light) }, fog: { value: C(dark ? '#020306' : p.fog) }, murk: { value: dark ? .0004 : .0000075 }, ice: { value: race.twist === 'ice' ? 1 : 0 } };
    this.trackMesh(sc, tr);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { lo: { value: dim(p.skyLo) }, hi: { value: dim(p.skyHi) }, glow: { value: dim(p.glow) }, time: this.u.time, style: this.u.style }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY_FS }));
    this.sky.renderOrder = -1; sc.add(this.sky);
    this.scenery(sc, tr, st, p); this.decals(sc, tr, race); this.hazards(sc, tr, race, p);

    this.craft = buildCraft(craft, up, color); sc.add(this.craft);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 8), new THREE.MeshBasicMaterial({ map: dotTexture(), color: '#000', transparent: true, opacity: .55, depthWrite: false })); sc.add(this.shadow);
    this.pulse = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 4, SIDES), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.pulse.visible = false; this.pulseT = 9; sc.add(this.pulse);
    this.pool = {}; this.live = new Map();
    const inst = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; sc.add(i); return i; };
    const add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const beam = r => new THREE.CylinderGeometry(r, r, 1, 6, 1).rotateX(Math.PI / 2);
    this.glow = inst(beam(.34), new THREE.MeshBasicMaterial({ color: '#1690ff', transparent: true, opacity: .8, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }), 40);
    this.shots = inst(beam(.15), new THREE.MeshBasicMaterial({ color: '#f2fbff', fog: false }), 40); this.shots.renderOrder = 2;
    this.spark = inst(new THREE.OctahedronGeometry(.62), new THREE.MeshBasicMaterial({ color: '#8fd8ff', transparent: true, opacity: .85, depthWrite: false, fog: false }), 20);
    this.darts = inst(new THREE.ConeGeometry(.34, 1.7, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5dffb0', fog: false }), 16);
    this.bolts = inst(new THREE.OctahedronGeometry(.75), new THREE.MeshBasicMaterial({ color: '#ff2f55', fog: false }), 40);
    this.halo = inst(new THREE.OctahedronGeometry(1.2), add('#ff2f55', .4), 40);
    this.bits = inst(new THREE.TetrahedronGeometry(.34), new THREE.MeshBasicMaterial({ color: '#fff' }), 260); this.bits.setColorAt(0, C('#fff')); this.parts = [];
    this.mines = inst(new THREE.CylinderGeometry(1.5, 2.4, 1, 7), new THREE.MeshBasicMaterial({ color: '#ff4a12', fog: false }), 30);
    // Burning slag and raider mines: a hot lump as wide as it hurts, a tall flame, and dashes on the road in front of it.
    this.fire = inst(new THREE.ConeGeometry(1.5, 3.4, 6).translate(0, 1.7, 0), new THREE.MeshBasicMaterial({ color: '#ffd23a', fog: false }), 30);
    this.core = inst(new THREE.ConeGeometry(.8, 2.1, 5).translate(0, 1.4, -.9), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), 30);
    this.warn = inst(new THREE.PlaneGeometry(3.8, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: .85, depthWrite: false, fog: false, side: THREE.DoubleSide }), 150);
    this.skips = inst(new THREE.CylinderGeometry(1, 1.3, .5, 8), new THREE.MeshBasicMaterial({ color: '#5dffb0', fog: false }), 12);
    this.marks = inst(new THREE.RingGeometry(1.9, 2.7, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2f55', fog: false, side: THREE.DoubleSide }), 12);
    this.ray = inst(beam(.5), new THREE.MeshBasicMaterial({ color: '#ff4fd8', transparent: true, opacity: .85, fog: false, depthWrite: false }), 16);
    this.pack = race.rivals.map((r, i) => { const m = paint(buildCraft(['finch', 'kestrel', 'manta', 'kestrel', 'finch'][i]), ['#2f7bff', '#ffb52e', '#35c46a', '#b04cff', '#e8ecef'][i]); sc.add(m); return m; });
    this.ghost = null; if (ghost) { this.ghost = buildCraft(craft); const gm = new THREE.MeshBasicMaterial({ color: '#a8f0ff', transparent: true, opacity: .26, depthWrite: false, fog: false }); this.ghost.traverse(o => { if (o.isSprite) o.visible = false; else if (o.isMesh) o.material = gm; }); this.ghost.visible = false; sc.add(this.ghost); this.trail = ghost; }
    // The shield itself: a bubble that flares round the ship when something gets through.
    this.bub = new THREE.Mesh(new THREE.IcosahedronGeometry(3.3, 1), new THREE.MeshBasicMaterial({ color: '#ff3b5c', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); this.bub.add(new THREE.LineSegments(new THREE.WireframeGeometry(this.bub.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, fog: false }))); this.bub.visible = false; this.bubT = 0; sc.add(this.bub);
    this.streak = inst(new THREE.BoxGeometry(.05, .05, 1), add(p.light, .5), 60);
    this.lines = Array.from({ length: 60 }, () => ({ s: Math.random() * 120, u: 0, h: 0, z: 1 }));
    this.camU = 0; this.camH = 0; this.roll = 0; this.r.compile(sc, this.cam);
  }
  free() {
    this.scene?.traverse(o => { o.geometry?.dispose(); if (o.material && o.material.map !== dotTexture()) { o.material.map?.dispose(); o.material.dispose?.(); } if (o.isInstancedMesh) o.dispose(); }); this.scene = null;
  }

  trackMesh(sc, tr) {
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: TRACK_VS, fragmentShader: TRACK_FS }), W = SIDES, ROWS = 21, F = FACET / STEP, p = V();
    const sheet = new THREE.MeshBasicMaterial({ color: tr.stage.pal.light, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false });
    this.chunks = []; this.rows = []; this.verts = new Map();
    for (let c = 0; c < tr.n - 1; c += ROWS) {
      // One row per facet, plus extra rows where a ramp or gap needs an exact edge.
      const end = Math.min(c + ROWS, tr.n - 1), at = [], pos = [], idx = [], rows = [], bt = [], pane = [];
      for (let i = c; i <= end; i++) if (i === c || i === end || i % F === 0 || tr.lift[i] > 0 || tr.solid[i] !== tr.solid[i - 1] || tr.solid[i] !== tr.solid[i + 1]) rows.push(i);
      for (const i of rows) if (i !== this.rows.at(-1)) this.rows.push(i);
      rows.forEach((i, r) => {
        for (let w = 0; w <= W; w++) {
          const u = tr.col(i, w), nx = rows[r + 1], o = r * (W + 1) + w; tr.place(i * STEP, u, tr.lift[i], p); pos.push(p.x, p.y, p.z); at.push(u, i * STEP, tr.curl[i], tr.half[i]); bt.push(tr.med[i], tr.glass[i]);
          if (nx !== undefined && ((w === 7 || w === 8) && Math.max(tr.med[i], tr.med[nx]) > .25)) continue;
          if (r < rows.length - 1 && w < W) { const b = o + W + 1; idx.push(o, o + 1, b, o + 1, b + 1, b); if (tr.glass[i] && tr.glass[nx] && (w < 6 || w > 9)) pane.push(o, o + 1, b, o + 1, b + 1, b); }
        }
      });
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(at, 4)); g.setAttribute('b', new THREE.Float32BufferAttribute(bt, 2)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.userData.s = c * STEP; sc.add(m); this.chunks.push(m);
      if (pane.length) { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(pane); q.computeBoundingSphere(); const x = new THREE.Mesh(q, sheet); x.renderOrder = 1; m.add(x); }
    }
  }

  // Bridges: a trussed or cable-hung span on tall piers, built from one set of instanced beams.
  bridges(sc, tr, st) {
    const beams = [], A = V(), B = V(), at = (s, u, h) => { const v = V(); tr.place(s, u, h, v); return v; }, bar = (a, b, w, c) => beams.push([a, b, w, c]);
    const steel = '#8b9299', dark = '#3b4046', hot = '#c8202a', hung = st.line > 1;
    for (const g of tr.bridges) {
      const n = Math.max(2, Math.round((g.b - g.a) / 16)), d = (g.b - g.a) / n;
      for (let i = 0; i <= n; i++) {
        const s = g.a + i * d, tower = i % 4 === 0 || i === n;
        for (const sd of [-1, 1]) {
          const w = q => (tr.scalar(q, {}).half + .7) * sd, top = q => hung ? 3 + 13 * ((q % 4) / 2 - 1) ** 2 : 5.5;
          if (tower) { bar(at(s, w(s), -70), at(s, w(s), 17), 1.5, dark); }
          else bar(at(s, w(s), -1), at(s, w(s), top(i)), hung ? .22 : .5, steel);
          if (i < n) {
            const e = s + d, t1 = (i + 1) % 4 === 0 || i + 1 === n ? 16 : top(i + 1), t0 = tower ? 16 : top(i);
            bar(at(s, w(s), -.9), at(e, w(e), -.9), 1.1, dark);
            if (hung) bar(at(s, w(s), t0), at(e, w(e), t1), .45, hot);
            else { bar(at(s, w(s), 5.5), at(e, w(e), 5.5), .6, hot); bar(at(s, w(s), i % 2 ? 5.5 : -.6), at(e, w(e), i % 2 ? -.6 : 5.5), .42, steel); }
          }
        }
        const h = tr.scalar(s, {}).half + .7;
        if (tower) { bar(at(s, -h, 16.4), at(s, h, 16.4), 1.6, hot); bar(at(s, -h, -34), at(s, h, -12), .8, dark); bar(at(s, h, -34), at(s, -h, -12), .8, dark); }
        bar(at(s, -h, -1.5), at(s, h, -1.5), .8, dark);
      }
    }
    if (!beams.length) return;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#fff', flatShading: true, roughness: .8 }), beams.length), M4 = new THREE.Matrix4(), Y = V().set(0, 1, 0), one = V().set(1, 1, 1);
    beams.forEach(([a, b, w, c], i) => { const L = a.distanceTo(b); M4.lookAt(b, a, Math.abs(b.y - a.y) > L * .9 ? A.set(0, 0, 1) : Y).scale(one.set(w, w, L)).setPosition(B.addVectors(a, b).multiplyScalar(.5)); m.setMatrixAt(i, M4); m.setColorAt(i, C(c)); });
    m.frustumCulled = false; sc.add(m);
  }

  // Forks: a lit gantry with a named board over each lane, a tall striped nose where the deck splits, coloured hoops down both lanes
  // and piers under the climbing one. Star lane in the star colour, speed lane in boost yellow, the same as the cards on screen.
  splits(sc, tr, st, p) {
    if (!tr.forks.length) return; const star = C(st.star), P = V(), n = V(), r = V(), f = V(), M4 = new THREE.Matrix4(), f0 = {};
    const grey = new THREE.MeshStandardMaterial({ color: '#8b9299', flatShading: true, roughness: .8 }), gem = new THREE.MeshBasicMaterial({ color: star, fog: false }), hot = new THREE.MeshBasicMaterial({ color: '#ffd21f', fog: false }), dark = new THREE.MeshStandardMaterial({ color: '#3b4046', flatShading: true });
    const put = (geo, mat, s, u, h, turn = 0) => { const m = new THREE.Mesh(geo, mat); tr.place(s, u, h, P, n, r, f); m.position.copy(P); f.crossVectors(n, r); m.quaternion.setFromRotationMatrix(M4.makeBasis(r.clone().negate(), n, f)); m.rotateZ(turn); sc.add(m); return m; };
    const sign = (word, color, sd) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 288; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 512, 288); x.fillStyle = x.strokeStyle = '#10181c'; x.lineWidth = 14; x.strokeRect(16, 16, 480, 256);
      x.font = 'italic 800 118px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(word, 256, 90);
      x.beginPath(); if (word === 'STARS') for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? 26 : 60; x.lineTo(256 - sd * 70 + Math.sin(a) * q, 206 - Math.cos(a) * q); } else for (const [u, v] of [[14, -60], [-34, 10], [-4, 10], [-16, 60], [36, -14], [6, -14]]) x.lineTo(256 - sd * 70 + u, 206 + v); x.fill();
      x.beginPath(); for (const [u, v] of [[0, -20], [50, -20], [50, -54], [112, 0], [50, 54], [50, 20], [0, 20]]) x.lineTo(256 + sd * (10 + u), 206 + v); x.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, fog: false, side: THREE.DoubleSide });
    };
    const board = new THREE.PlaneGeometry(15, 8.4).rotateY(Math.PI), post = new THREE.BoxGeometry(.5, 40, .5), arch = new THREE.TorusGeometry(8.6, .42, 4, 9, Math.PI), leg = new THREE.BoxGeometry(.9, 17, .9);
    gem.side = hot.side = THREE.DoubleSide; const boards = {};
    for (const k of tr.forks) {
      const s = k.a + 52; tr.scalar(s, f0);
      for (const sd of [-1, 1]) {
        const risk = sd === k.side, m = risk ? gem : hot;
        put(board, boards[risk + ':' + sd] ||= sign(risk ? 'STARS' : 'SPEED', risk ? st.star : '#ffd21f', sd), s, sd * 8.4, 13.2);
        put(leg, dark, s + .8, sd * (f0.half - .3), 8); put(new THREE.BoxGeometry(16, .7, .7), m, s + .3, sd * 8.4, 17.9); put(new THREE.BoxGeometry(16, .7, .7), m, s + .3, sd * 8.4, 8.5);
        for (let q = k.a + 112; q < k.b - 90; q += 24) { tr.scalar(q, f0); put(arch, m, q, tr.lane(f0, sd), 0); if (risk) for (const x of [-4, 4]) put(post, dark, q, tr.lane(f0, sd) + x, -20.4); }
      }
      for (let j = 0; j < 7; j++) put(new THREE.BoxGeometry(2.6, 1.3, 1.6), j % 2 ? dark : hot, k.a + 74, 0, .7 + j * 1.3);
    }
  }

  scenery(sc, tr, st, p) {
    this.bridges(sc, tr, st); this.splits(sc, tr, st, p);
    const rand = rng(31 * (st.i + 3)), geo = [new THREE.ConeGeometry(1, 2, 5, 1), new THREE.CylinderGeometry(.7, 1, 2, 5), new THREE.CylinderGeometry(.95, .45, 2, 6), new THREE.CylinderGeometry(.35, 1, 2, 4)][st.line];
    const N = 420, m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: .8 }), N), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pt = V(), rk = C(p.rock), bs = C(p.base), col = new THREE.Color(); let k = 0;
    const cs = []; for (let i = 0; i < tr.n; i += 5) cs.push([tr.P[i * 3], tr.P[i * 3 + 1], tr.P[i * 3 + 2]]);
    for (let tries = 0; k < N && tries < 6000; tries++) {
      const i = rand() * tr.n | 0; if (tr.curl[i] > .7 && rand() < .8) continue;
      const sd = rand() < .5 ? -1 : 1, d = 34 + rand() * rand() * 230, w = 5 + rand() * 15 + d * .06, hh = 30 + rand() * 70 + d * .25;
      const x = tr.P[i * 3] + tr.Rt[i * 3] * d * sd, z = tr.P[i * 3 + 2] + tr.Rt[i * 3 + 2] * d * sd, y = tr.P[i * 3 + 1] - 55 + rand() * 20;
      let ok = true; for (const c of cs) { const dx = c[0] - x, dz = c[2] - z; if (dx * dx + dz * dz < (w + 24) ** 2) { ok = false; break; } } if (!ok) continue;
      q.setFromEuler(e.set((rand() - .5) * .25, rand() * 6, (rand() - .5) * .25)); M4.compose(pt.set(x, y, z), q, new THREE.Vector3(w, hh, w)); m.setMatrixAt(k, M4); m.setColorAt(k++, col.copy(rk).lerp(bs, rand() * .6));
    }
    m.count = k; m.frustumCulled = false; sc.add(m);
    // Collars where a bore opens or closes.
    const col2 = new THREE.MeshStandardMaterial({ color: p.panel, roughness: .5, flatShading: true }), lamp = new THREE.MeshBasicMaterial({ color: p.light });
    for (let i = 2; i < tr.n - 1; i++) if ((tr.curl[i] > .97) !== (tr.curl[i - 1] > .97)) {
      const g = new THREE.Group(), z = 1 / tr.kk[i], box = tr.sq[i] > .5, sd = box ? 4 : SIDES, big = box ? z * 1.414 + 1 : z, a = new THREE.Mesh(new THREE.TorusGeometry(big + .9, .9, 4, sd), col2), b = new THREE.Mesh(new THREE.TorusGeometry(big + 1.7, .2, 4, sd), lamp); g.add(a, b); if (box) a.rotation.z = b.rotation.z = Math.PI / 4;
      const f = V(), n = V(), r = V(); tr.place(i * STEP, 0, tr.axis(i * STEP), g.position, n, r, f); g.quaternion.setFromRotationMatrix(M4.makeBasis(r.negate(), n, f)); sc.add(g);
    }
    // Finish arch
    const g = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ color: '#ff6a2b' }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(15, .8, 4, 12), i % 2 ? col2 : fm); t.position.z = i * 5; g.add(t); }
    const up = V(), f = V(), r = V(); tr.place(tr.length, 0, 0, g.position, up, r, f); g.quaternion.setFromRotationMatrix(M4.makeBasis(r.clone().negate(), up, f)); sc.add(g);
  }

  basis(tr, s, u, h, pos, m) { const { b, c, d } = this.tmp; const f = tr.place(s, u, h, pos, b, c, d); d.crossVectors(b, c); m.makeBasis(c.clone().negate(), b, d); return f; }

  // The exact point on the drawn, faceted track at (s, u), raised by h. Markings laid with this sit flush in the surface.
  surf(tr, s, u, h, out) {
    const rows = this.rows, x = Math.max(0, Math.min(tr.n - 1.001, s / STEP)); let lo = 0, hi = rows.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m] <= x) lo = m; else hi = m; }
    const a = rows[lo], b = rows[hi], t = (x - a) / (b - a), half = tr.half[a] + (tr.half[b] - tr.half[a]) * t;
    u = tr.curl[a] > .97 && tr.curl[b] > .97 ? wrap(u, half) : clamp(u, .05 - half, half - .05);
    const U = w => tr.col(a, w) * (1 - t) + tr.col(b, w) * t; let w = 0; while (w < 15 && U(w + 1) <= u) w++;
    const fx = clamp((u - U(w)) / (U(w + 1) - U(w)), 0, 1);
    const at = (i, w) => { const k = i * 17 + w; let p = this.verts.get(k); if (!p) { p = V(); tr.place(i * STEP, tr.col(i, w), tr.lift[i], p); this.verts.set(k, p); } return p; };
    const p01 = at(a, w + 1), p10 = at(b, w), o = fx + t <= 1 ? at(a, w) : at(b, w + 1), k = fx + t <= 1 ? [fx, t] : [1 - t, 1 - fx];
    const e1 = this.se1 ||= V(), e2 = this.se2 ||= V(), n = this.sn ||= V(), f = this.sf ||= V();
    e1.subVectors(p01, o); e2.subVectors(p10, o); out.copy(o).addScaledVector(e1, k[0]).addScaledVector(e2, k[1]);
    tr.place(s, u, 1, f); n.crossVectors(e1, e2).normalize(); if (n.dot(f.sub(out)) < 0) n.negate(); return out.addScaledVector(n, h);
  }

  decals(sc, tr, race) {
    const pos = V(), flush = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
    // Stars: inlaid in the floor. Each is cut into small triangles that bend with the facets under it,
    // and stretched along the road like painted markings so it still reads as a star at a low angle.
    const P = [], I = [], N = 4, tip = i => { const a = i * Math.PI / 5, q = i % 2 ? .69 : 1.5; return [Math.sin(a) * q * 1.08, Math.cos(a) * q * 1.9]; };
    for (const o of race.stars) {
      o.i0 = I.length;
      for (let i = 0; i < 10; i++) {
        const [ax, ay] = tip(i), [bx, by] = tip(i + 1), b0 = P.length / 3, id = (r, c) => b0 + r * (r + 1) / 2 + c;
        for (let r = 0; r <= N; r++) for (let c = 0; c <= r; c++) { const p = (r - c) / N, q = c / N; this.surf(tr, o.s + ay * p + by * q, o.u + ax * p + bx * q, .03, pos); P.push(pos.x, pos.y, pos.z); if (r < N) { I.push(id(r, c), id(r + 1, c), id(r + 1, c + 1)); if (c < r) I.push(id(r, c), id(r + 1, c + 1), id(r, c + 1)); } }
      }
      o.i1 = I.length;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
    this.starAll = g.index.array.slice(); const m = this.starMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: race.stage.star, side: THREE.DoubleSide, fog: false, ...flush })); m.frustumCulled = false; sc.add(m);
    // Fork paint: an edge line in each lane's colour from before the split, and chevrons down the speed lane.
    if (tr.forks.length) {
      const paint = { st: [[], []], go: [[], []] }, strip = (k, s0, s1, w, uf) => { const [Q, J] = paint[k], n = Math.max(2, Math.ceil((s1 - s0) / 3)), b0 = Q.length / 3; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, u = uf(s, i / n); for (const d of [-w, 0, w]) { this.surf(tr, s, u + d, .025, pos); Q.push(pos.x, pos.y, pos.z); } if (i < n) for (const c of [0, 1]) { const a = b0 + i * 3 + c; J.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } }, F = {};
      for (const k of tr.forks) for (const sd of [-1, 1]) {
        const c = sd === k.side ? 'st' : 'go';
        for (const e of [0, 1]) strip(c, k.a + 4, k.b - 60, .45, s => { tr.scalar(s, F); return sd * (e ? F.half - .8 : F.med + .8); });
        if (c === 'go') for (let s = k.a + 10; s < k.b - 80; s += 16) for (const d of [-1, 1]) strip(c, s, s + 6, .7, (q, t) => { tr.scalar(q, F); return tr.lane(F, sd) + d * 3.4 * (1 - t); });
      }
      for (const [k, c] of [['st', tr.stage.star], ['go', '#ffd21f']]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(paint[k][0], 3)); g.setIndex(paint[k][1]); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false, transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.frustumCulled = false; sc.add(m); }
    }
    // Orange dashes on the road lead up to every wall, so you know which side is blocked before you can see it.
    if (race.shutters.length) {
      const Q = [], J = [], run = tr.vmax * 1.6;
      for (const o of race.shutters) for (let d = 14; d < run; d += 14) {
        const c = o.s - d; if (c < 20 || tr.scalar(c, {}).lift > 0 || tr.scalar(c + 6, {}).lift > 0) continue; const far = tr.scalar(c, {}), k = tr.fork(c); if (o.fork && (far.med < 3 || !k) || !o.fork && k) continue;
        for (const x of [-2.4, 2.4]) { const b = Q.length / 3; for (const [z, w] of [[0, -.45], [0, .45], [3, -.45], [3, .45], [6, -.45], [6, .45]]) { this.surf(tr, c + z, o.u + x + w, .028, pos); Q.push(pos.x, pos.y, pos.z); } J.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(J); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff6a2b', side: THREE.DoubleSide, fog: false, ...flush })); m.frustumCulled = false; sc.add(m);
    }
    // Boost pads and kicker ramps follow the curve of the floor.
    const strip = (list, len, wid, rise, off, lift) => {
      const P = [], U = [], I = [], NX = lift ? 6 : 14, NZ = lift ? 4 : 12;
      for (const o of list) { const b = P.length / 3; for (let z = 0; z <= NZ; z++) for (let x = 0; x <= NX; x++) { const s = o.s + off + z / NZ * len; const u = o.u + (x / NX - .5) * wid; if (lift) tr.place(s, u, .32 + rise * z / NZ + (lift ? tr.scalar(Math.min(s, o.s + len - .05), {}).lift : 0), pos); else this.surf(tr, s, u, .03 + rise * z / NZ, pos); P.push(pos.x, pos.y, pos.z); U.push(x / NX, z / NZ); if (x < NX && z < NZ) { const a = b + z * (NX + 1) + x; I.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); } } }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); return q;
    };
    const mat = (a, b, sp) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.u.time, a: { value: C(a) }, b: { value: C(b) }, sp: { value: sp } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform vec3 a,b; uniform float time,sp; void main(){ float y=v.y*3.+abs(v.x-.5)*1.6-time*sp; vec3 c=mix(a,b,step(.5,fract(y))); float e=min(min(v.x,1.-v.x)*3.,min(v.y,1.-v.y)*6.); c=mix(b,c,step(.16,e)); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
    // Boost pads: a plain glowing yellow plate.
    const pad = new THREE.ShaderMaterial({ side: THREE.DoubleSide, ...flush, uniforms: { time: this.u.time }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float time; void main(){ float e=min(min(v.x,1.-v.x)*6.,min(v.y,1.-v.y)*12.); vec3 c=mix(vec3(1.,.42,.0),vec3(1.,.72+.1*sin(time*9.),.02),step(.35,e)); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
    const ramps = tr.toks.filter(o => o.edge).map(o => ({ s: o.edge, u: 0 })), sum = []; for (let x = -8; x <= 8; x += 8) for (let z = 0; z < 4; z++) sum.push(...ramps.map(o => ({ s: o.s - 32 + z * 8, u: x })));
    const lifted = strip(sum, 8, 7.4, 0, 0, true);
    for (const [geo, mt] of [[lifted, mat('#e8e8e8', '#e4371f', 2)], [strip(tr.pads, 12, 6, 0, -6), pad], [strip(tr.kicks, 14, 6.6, 2.2, -14), mat('#e8e8e8', '#e4371f', 0)]]) { const q = new THREE.Mesh(geo, mt); q.frustumCulled = false; sc.add(q); }
  }

  hazards(sc, tr, race, p) {
    const M4 = new THREE.Matrix4(), pos = V(), cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#ff6a2b'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#2a1a14'; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 32, 64); x.lineTo(i * 32 + 16, 64); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); } x.fillStyle = '#fff1df'; x.fillRect(0, 0, 128, 7); x.fillRect(0, 57, 128, 7);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    this.shut = race.shutters.map(o => { const m = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.4, .6), new THREE.MeshStandardMaterial({ map: tx, emissive: '#ff6a2b', emissiveIntensity: .15, roughness: .6 })); this.basis(tr, o.s, o.u, 2, pos, M4); m.quaternion.setFromRotationMatrix(M4); m.position.copy(pos); sc.add(m); return m; });
    this.rot = tr.rotors.map(o => {
      const g = new THREE.Group(), blade = new THREE.Group(); g.add(blade);
      const mat = new THREE.MeshStandardMaterial({ color: '#2b2f3a', flatShading: true, roughness: .5, side: THREE.DoubleSide }), hot = new THREE.MeshBasicMaterial({ color: '#ff2f55', side: THREE.DoubleSide });
      for (let i = 0; i < o.n; i++) { const a = -Math.PI / 2 + i * 6.2832 / o.n;  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(arcShape(1.4, R - .3, a, o.arc), { depth: .7, bevelEnabled: false, curveSegments: 5 }), mat); b.position.z = -.35; blade.add(b); const e = new THREE.Mesh(new THREE.RingGeometry(R - 1.1, R - .5, 5, 1, a, o.arc), hot); e.position.z = -.42; blade.add(e); for (const q of [a + .04, a + o.arc - .04]) { const l = new THREE.Mesh(new THREE.BoxGeometry(R - 2, .28, .82), hot); l.position.set(Math.cos(q) * (R / 2 + .5), Math.sin(q) * (R / 2 + .5), 0); l.rotation.z = q; blade.add(l); } }
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5), mat));
      const n = V(), r = V(), f = V(); tr.place(o.s, 0, tr.axis(o.s), g.position, n, r, f); g.quaternion.setFromRotationMatrix(M4.makeBasis(r, n, f.clone().negate())); g.userData.b = blade; sc.add(g); return g;
    });
  }

  events(ev) {
    const { race } = this, tr = race.track, p = V(), n = V();
    for (const e of ev) {
      if (e.t === 'lap') { const ix = this.starMesh.geometry.index; for (const o of race.stars) if (!o.got && o.s >= tr.arena.a) ix.array.set(this.starAll.subarray(o.i0, o.i1), o.i0); ix.clearUpdateRanges(); ix.needsUpdate = true; for (const l of this.lines) l.s -= LAP; this.parts = []; }
      if (e.t === 'star') { const o = race.stars.find(o => o.s === e.s && o.u === e.u), ix = this.starMesh.geometry.index; if (o) { ix.array.fill(0, o.i0, o.i1); ix.addUpdateRange(o.i0, o.i1 - o.i0); ix.needsUpdate = true; } this.burst(e.s, e.u, 5, race.stage.star, 7, .8); }
      if (e.t === 'boom') { this.burst(e.s, e.u, e.big === 2 ? 90 : e.big ? 22 : 16, e.big ? '#ffb03a' : '#ff6a2b', e.big === 2 ? 34 : 20, e.big === 2 ? 2.4 : 1.5); this.shake = Math.max(this.shake, e.big === 2 ? 1.4 : .35); const f = flare('#ffd9a0', e.big === 2 ? 34 : 13); tr.place(e.s, e.u, 1.4, f.position); f.userData.life = .3; this.scene.add(f); (this.flares ||= []).push(f); }
      if (e.t === 'hit') this.burst(e.s, e.u, 3, '#fff3c4', 12, .6);
      if (e.t === 'hurt') { this.shake = 1.3; this.bubT = .8; this.burst(race.p.s + 3, race.p.u, 30, { bolt: '#ff2f55', beam: '#ff4fd8' }[e.why] || '#ff6a2b', 20, 1.5); const f = flare('#ff8a7a', 14); tr.place(race.p.s + 4, race.p.u, 1.4, f.position); f.userData.life = .3; this.scene.add(f); (this.flares ||= []).push(f); }
      if (e.t === 'wreck') this.burst(race.p.s + 3, race.p.u, 50, '#ff6a2b', 24, 1.8);
      if (e.t === 'blast') { this.burst(e.s, e.u, 16, '#5dffb0', 20, 1.2); const f = flare('#5dffb0', 10); tr.place(e.s, e.u, 1.2, f.position); f.userData.life = .3; this.scene.add(f); (this.flares ||= []).push(f); }
      if (e.t === 'flee') this.burst(e.s, e.u, 40, '#c9ced4', 22, 1.8);
      if (e.t === 'thud') { this.burst(e.s, e.u, 14, '#b9a58c', 16, 1.3); this.shake = Math.max(this.shake, .4); }
      if (e.t === 'land') this.shake = Math.max(this.shake, .3);
      if (e.t === 'pulse') { this.pulseT = 0; this.shake = .6; }
    }
  }
  burst(s, u, n, c, v, z) {
    const p = V(), nr = V(), r = V(), f = V(); this.race.track.place(s, u, 1.2, p, nr, r, f);
    for (let i = 0; i < n && this.parts.length < 260; i++) this.parts.push({ p: p.clone(), v: V().addScaledVector(nr, Math.random() * v).addScaledVector(r, (Math.random() - .5) * v * 1.6).addScaledVector(f, this.race.p.v * .75 + (Math.random() - .5) * v), c: C(c), l: .5 + Math.random() * .4, z, a: Math.random() * 6 });
  }

  // Each laser is a long beam laid from its tail to its tip, so a pair visibly closes to one point.
  lasers(race, tr, p) {
    const { m, q } = this.tmp, A = this.la ||= V(), B = this.lb ||= V(), D = this.ld ||= V(), Z = this.lz ||= V().set(0, 0, 1), W = this.lw ||= V(); let n = 0, k = 0;
    for (const b of race.shots) {
      if (b.tgt !== undefined || b.mine || n >= 40) continue;
      const len = Math.min(26, b.s - p.s - 1.6); if (len < .5) continue;
      const gap = d => b.off * Math.max(0, 1 - d / CONVERGE), u2 = b.off ? b.u - gap(b.d) + gap(b.d - len) : b.u - (b.uv || 0) * len / 230;
      this.basis(tr, b.s, b.u, b.h, A, m); this.basis(tr, b.s - len, u2, b.h, B, m);
      D.subVectors(A, B); const L = D.length(), met = b.off && b.d >= CONVERGE; q.setFromUnitVectors(Z, D.normalize()); B.add(A).multiplyScalar(.5);
      const w = b.w ? b.w : met ? 1.5 : b.uv ? .7 : 1; m.compose(B, q, W.set(w, w, L)); this.shots.setMatrixAt(n, m); this.glow.setMatrixAt(n++, m);
      if (b.off > 0 && b.d > CONVERGE - 8 && b.d < CONVERGE + 26 && k < 20) { m.compose(A, q, W.setScalar(1.3 - Math.abs(b.d - CONVERGE) / 40)); this.spark.setMatrixAt(k++, m); }
    }
    for (const [im, c] of [[this.shots, n], [this.glow, n], [this.spark, k]]) { im.count = c; im.instanceMatrix.needsUpdate = true; }
  }

  draw(dt) {
    const { race, tmp } = this, tr = race.track, p = race.p, { a, m, q } = tmp; this.t += dt;
    this.u.time.value = this.t; this.u.player.value = p.s;
    for (const c of this.chunks) c.visible = c.userData.s > p.s - 120 && c.userData.s < p.s + 760;
    // Craft
    const f = tr.scalar(p.s, {});
    this.basis(tr, p.s, p.u, p.h + .95 + Math.sin(this.t * 5) * .05, a, m); const cr = this.craft;
    cr.position.copy(a); cr.quaternion.setFromRotationMatrix(m); this.roll += (p.steer * .55 + clamp(p.uv * .012, -.3, .3) - this.roll) * Math.min(1, dt * 9);
    cr.rotateZ(this.roll); cr.rotateY(-p.steer * .16); cr.rotateX(p.air ? clamp(-p.vh * .014, -.3, .3) : f.lift > .1 ? -.25 : 0);
    if (p.dead > 0) cr.rotateZ(p.dead * 9);
    cr.visible = !(p.inv > 0 && p.dead <= 0 && (this.t * 14 | 0) % 2) && !(p.dead > 0 && p.dead < 1.3);
    this.flame(cr, p.boost > 0 ? 1.9 : race.state === 'count' ? .4 : .9);
    this.shadow.visible = cr.visible; { this.basis(tr, p.s, p.u, f.lift + .34, a, m); this.shadow.position.copy(a); this.shadow.quaternion.setFromRotationMatrix(m); this.shadow.rotateX(-Math.PI / 2); const z = 2.6 * Math.max(.4, 1 - (p.h - f.lift) * .06); this.shadow.scale.set(z * 1.2, z, 1); }

    this.bubT -= dt; this.bub.visible = this.bubT > 0 && p.dead <= 0; if (this.bub.visible) { const k = this.bubT / .8; this.bub.position.copy(cr.position); this.bub.quaternion.copy(cr.quaternion); this.bub.scale.setScalar(1.25 - k * .25); this.bub.material.opacity = k * .5; this.bub.children[0].material.opacity = k; }

    // Drones
    const seen = new Set();
    for (const e of race.enemies) {
      let d = this.live.get(e); if (!d) { d = (this.pool[e.kind] ||= []).pop() || (e.kind === 'C' ? raider() : buildDrone(e.kind, e.type)); d.scale.setScalar({ B: 1.9, s: 2.1, C: 1.5, m: 1.15, p: 1.5 }[e.kind] || 1.9); this.live.set(e, d); this.scene.add(d); d.visible = true; } seen.add(e);
      this.basis(tr, e.s, e.u, e.h + Math.sin(e.t * 3) * .2, a, m); d.position.copy(a); d.quaternion.setFromRotationMatrix(m);
      if (d.userData.jets) this.flame(d, 1.5);
      if (e.kind === 'B') { const w = d.userData.weak, on = e.type === 2 ? e.open > 0 : e.open > 0; w.position.x = e.type === 1 ? -e.side * 1.63 : 0; w.scale.setScalar(on ? 1 + .18 * Math.sin(this.t * 14) : .5); w.material.color.set(on ? '#8dff3a' : '#5a6068'); const k = d.userData.mark; k.visible = on; k.position.x = w.position.x; k.scale.setScalar((e.type === 1 ? .7 : .9) + .12 * Math.sin(this.t * 9)); }
      const sp = d.userData.spin; if (sp) sp.rotation[d.userData.axis || 'z'] += dt * 3; for (const mt of d.userData.mats) mt.emissive.set(e.flash > 0 ? '#ffffff' : 'Bg'.includes(e.kind) && e.eng && e.cd < .5 && (this.t * 16 | 0) % 2 ? '#c01030' : '#000000');      // blinks red just before it fires
    }
    for (const [e, d] of this.live) if (!seen.has(e)) { this.scene.remove(d); this.pool[e.kind].push(d); this.live.delete(e); }
    race.shutters.forEach((o, i) => { const s = this.shut[i]; s.visible = o.hp > 0 && o.s > p.s - 20 && o.s < p.s + 700; if (s.visible && o.sway) { this.basis(tr, o.s, o.u, 2, a, m); s.position.copy(a); s.quaternion.setFromRotationMatrix(m); } s.material.emissiveIntensity = race.clock - (o.flash || -1) < .08 ? 1.6 : .15; });
    tr.rotors.forEach((o, i) => { const g = this.rot[i]; g.visible = o.s > p.s - 20 && o.s < p.s + 700; g.userData.b.rotation.z = o.ph + o.spd * race.clock; });

    const put = (im, list, sc) => { let n = 0; for (const b of list) { if (n >= im.instanceMatrix.count) break; this.basis(tr, b.s, b.u, b.h, a, m); m.setPosition(a); if (sc) m.scale(tmp.e.setScalar(sc)); im.setMatrixAt(n++, m); } im.count = n; im.instanceMatrix.needsUpdate = true; };
    { const F = this.lf ||= {}, at = (o, d, h) => ({ s: o.s - d, u: o.u, h: tr.scalar(Math.max(0, o.s - d), F).lift + h }), hot = race.mines.filter(o => !o.gone && o.s > p.s - 8);
      put(this.mines, hot.map(o => at(o, 0, .5))); put(this.fire, hot.map(o => at(o, 0, .5)), 1 + .16 * Math.sin(this.t * 23)); put(this.core, hot.map(o => at(o, 0, .5)), 1 + .16 * Math.sin(this.t * 31)); put(this.warn, hot.flatMap(o => [5, 9, 13, 17, 21].filter(d => o.s - d > p.s + 3).map(d => at(o, d, .12)))); } put(this.marks, race.enemies.filter(e => e.kind === 'm' && e.h > 1.3).map(e => ({ s: e.s, u: e.u, h: .3 })));
    // Rivals, the ghost of your best run, loose panels and the Crown Warden's beam.
    race.rivals.forEach((r, i) => { const g = this.pack[i]; g.visible = r.s > p.s - 25 && r.s < p.s + 420; if (!g.visible) return; this.basis(tr, r.s, r.u, r.h + .95, a, m); g.position.copy(a); g.quaternion.setFromRotationMatrix(m); if (r.stun > 0) g.rotateZ(Math.sin(this.t * 24) * .3); this.flame(g, r.stun > 0 ? .2 : 1); });
    if (this.ghost) { const L = this.trail, x = race.clock / .2, i = x | 0, A = L[i], B = L[i + 1]; this.ghost.visible = !!B && race.state === 'race' && A[0] > p.s - 12 && A[0] < p.s + 400 && Math.abs(A[0] - p.s) > 3; if (this.ghost.visible) { const t = x - i, h = tr.scalar(A[0], {}).half; this.basis(tr, A[0] + (B[0] - A[0]) * t, A[1] + wrap(B[1] - A[1], h) * t, A[2] + (B[2] - A[2]) * t + .95, a, m); this.ghost.position.copy(a); this.ghost.quaternion.setFromRotationMatrix(m); } }
    { const b = race.beam, e = race.boss; let n = 0; if (b && e && !e.dead) { const A = this.la ||= V(), B = this.lb ||= V(), D = this.ld ||= V(), W = this.lw ||= V(), Z = this.lz ||= V().set(0, 0, 1), w = b.on ? 1.7 + .4 * Math.sin(this.t * 40) : .2; for (; n < 14; n++) { const s = e.s - n * 5; this.basis(tr, s, b.u, 1.1, A, m); this.basis(tr, s - 5, b.u, 1.1, B, m); D.subVectors(A, B); const l = D.length(); q.setFromUnitVectors(Z, D.normalize()); m.compose(A.add(B).multiplyScalar(.5), q, W.set(w, w, l)); this.ray.setMatrixAt(n, m); } } this.ray.count = n; this.ray.instanceMatrix.needsUpdate = true; }
    this.lasers(race, tr, p); put(this.darts, race.shots.filter(b => b.tgt !== undefined)); put(this.skips, race.shots.filter(b => b.mine)); put(this.bolts, race.bolts, 1.2 + .25 * Math.sin(this.t * 30)); put(this.halo, race.bolts, 1.35);
    // Speed streaks
    const fast = clamp((p.v - 50) / 90, 0, 1); let n = 0;
    for (const l of this.lines) { l.u += (race.gust || 0) * dt * 1.6; if (l.s < p.s - 10 || l.s > p.s + 200) { l.s = p.s + 90 + Math.random() * 90; l.u = p.u + (Math.random() - .5) * 26; l.h = 1.5 + Math.random() * 5; l.z = 3 + Math.random() * 7; } this.basis(tr, l.s, l.u, l.h, a, m); m.setPosition(a); m.scale(tmp.e.set(1, 1, l.z * (.3 + fast * (p.boost > 0 ? 2.2 : 1)))); this.streak.setMatrixAt(n++, m); }
    this.streak.count = fast > .1 && !race.calm ? n : 0; const blow = Math.abs(race.gust || 0) / 60; this.streak.material.opacity = .12 + fast * .35 + blow; this.streak.instanceMatrix.needsUpdate = true;
    // Debris
    n = 0; for (const b of this.parts) { b.l -= dt; b.p.addScaledVector(b.v, dt); b.a += dt * 9; if (b.l > 0) { m.compose(b.p, q.setFromAxisAngle(tmp.b.set(.6, .5, .62), b.a), tmp.c.setScalar(b.z * Math.min(1, b.l * 2.5))); this.bits.setMatrixAt(n, m); this.bits.setColorAt(n++, b.c); } }
    this.parts = this.parts.filter(b => b.l > 0); this.bits.count = n; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true;
    for (const x of this.flares || []) { x.userData.life -= dt; x.material.opacity = Math.max(0, x.userData.life / .3); if (x.userData.life <= 0) x.parent?.remove(x); } if (this.flares) this.flares = this.flares.filter(x => x.userData.life > 0);
    this.pulseT += dt; this.pulse.visible = this.pulseT < .7; if (this.pulse.visible) { const k = this.pulseT / .7; const w = V(); tr.place(p.s + k * race.st.reach, 0, f.round ? tr.axis(p.s) : 3, this.pulse.position, null, null, w); this.pulse.lookAt(w.add(this.pulse.position)); this.pulse.scale.setScalar(f.round ? .93 / f.k : 5 + k * 14); this.pulse.material.opacity = 1 - k; }

    // Camera rides the wall with the craft and lags slightly so turns read.
    const cf = tr.scalar(Math.max(0, p.s - 9), {}), dU = f.round ? wrap(p.u - this.camU, f.half) : p.u - this.camU;
    this.camU += dU * Math.min(1, dt * 7); if (f.round) this.camU = wrap(this.camU, f.half); else this.camU = clamp(this.camU, -cf.half + 1, cf.half - 1);
    this.camH += (Math.max(0, p.h) * .75 - this.camH) * Math.min(1, dt * 7);
    const cam = this.cam, up = tmp.b, pos = tmp.c, look = tmp.d, tall = cam.aspect < 1;
    const back = (tall ? 9.8 : 8) + (p.boost > 0 ? 1.4 : 0); this.back = (this.back ?? back) + (back - (this.back ?? back)) * Math.min(1, dt * 4);
    tr.place(Math.max(0, p.s - this.back), this.camU, 3.2 + this.camH, pos, up); tr.place(p.s + 22, this.camU * .8, 1.5 + this.camH * .7, look);
    if (race.calm) this.shake = 0; this.shake *= Math.exp(-5 * dt); const k = this.shake * .5; pos.x += (Math.random() - .5) * k; pos.y += (Math.random() - .5) * k; pos.z += (Math.random() - .5) * k;
    cam.position.copy(pos); cam.up.copy(up); cam.lookAt(look);
    const want = this.fov(race.calm ? 76 : 70 + fast * 14 + (p.boost > 0 ? 14 : 0)); this.fv = (this.fv ?? want) + (want - (this.fv ?? want)) * Math.min(1, dt * 5); cam.fov = this.fv; cam.updateProjectionMatrix();
    this.sky.position.copy(pos); this.r.render(this.scene, cam);
  }
  // Drop resolution if a phone cannot hold the frame rate.
  adapt(dt) { this.slow = this.slow * .97 + (dt > .022 ? 1 : 0) * .03; if (this.slow > .6 && this.res > 1) { this.res = Math.max(1, this.res - .35); this.slow = 0; this.resize(); } }
}
// Repaints the red panels of a player craft for rivals and the raider.
export function paint(g, c, all) { const k = C(c), h = {}; g.traverse(o => { const m = o.material; if (!o.isMesh || !m.color) return; m.color.getHSL(h); if (h.s > .35 && !m.isMeshBasicMaterial || all && m.isMeshStandardMaterial && h.l > .25) m.color.copy(k); }); return g; }
export function raider() { const g = paint(buildCraft('kestrel', { cannon: 4, engine: 4 }), '#ff8a1f'); g.userData.mats = []; const f = flare('#ff8a1f', 5); f.position.z = -2; g.add(f); return g; }
function arcShape(r0, r1, a, arc) { const s = new THREE.Shape(); s.absarc(0, 0, r1, a, a + arc, false); s.absarc(0, 0, r0, a + arc, a, true); s.closePath(); return s; }
