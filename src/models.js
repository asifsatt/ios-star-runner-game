// Procedural craft and drone models. Nose points along +z.
import * as THREE from 'three';
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, metalness: 0, flatShading: true, ...o });
const glow = (color) => new THREE.MeshBasicMaterial({ color });
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

let dot;
export function dotTexture() {
  if (dot) return dot;
  // Hard-edged octagons rather than a soft blur.
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (const [r, a] of [[62, .16], [42, .3], [22, 1]]) { x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); for (let i = 0; i < 8; i++) { const t = (i + .5) * Math.PI / 4; x.lineTo(64 + Math.cos(t) * r, 64 + Math.sin(t) * r); } x.fill(); }
  return dot = new THREE.CanvasTexture(c);
}
export function flare(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); return s;
}
function plate(pts, depth, bevel = .05) {      // points in x (span) / z (length), extruded thin in y
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  g.rotateX(Math.PI / 2); return g;
}
function both(g, mat, x, y, z, tilt = 0) {
  const out = new THREE.Group();
  for (const sd of [1, -1]) { const w = new THREE.Group(), m = M(g, mat); w.add(m); w.scale.x = sd; w.position.set(x * sd, y, z); w.rotation.z = tilt * sd; out.add(w); }
  return out;
}

// Hull through square sections: [z, half width, top, bottom, corner cut].
function loft(secs) {
  const P = [], I = [], n = 8;
  for (const [z, w, a, b, c] of secs) for (const [x, y] of [[w - c, a], [w, a - c], [w, b + c], [w - c, b], [c - w, b], [-w, b + c], [-w, a - c], [c - w, a]]) P.push(x, y, z);
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < n; i++) { const p = s * n + i, q = s * n + (i + 1) % n; I.push(p, p + n, q, q, p + n, q + n); }
  for (let i = 1; i < n - 1; i++) { const e = (secs.length - 1) * n; I.push(0, i, i + 1, e, e + i + 1, e + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export function buildCraft(id, up = {}, color = '#c9141b') {
  const g = new THREE.Group(), body = std(color, { side: THREE.DoubleSide }), trim = std('#8d9298'), dark = std('#17191c', { roughness: .6 }), glass = std('#08090b', { roughness: .35 });
  const eng = [], jets = [], light = () => std('#9fb6bb', { side: THREE.DoubleSide });
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  // The capsule, shared by every craft: a flat, square-shouldered wedge with a forked nose.
  g.add(M(loft([[-1.75, 1, .2, -.22, .06], [-1.2, 1.2, .32, -.28, .1], [.1, 1.25, .3, -.3, .1], [1.1, 1.02, .12, -.26, .07], [1.35, .95, .07, -.25, .05]]), body));
  g.add(both(loft([[1.3, .34, .08, -.25, .05], [2.5, .15, -.1, -.2, .03]]), body, .61, 0, 0));
  g.add(M(box(.56, .12, .12), trim, 0, -.08, 1.38), M(box(2.55, .66, .12), trim, 0, .01, -.72));
  g.add(M(loft([[-.6, .3, .34, .1, .04], [-.1, .44, .55, .1, .12], [.5, .4, .43, .1, .1], [1.1, .24, .15, .05, .03]]), glass));
  // Livery: grey keel, black deck slats and a black stripe down each fork.
  g.add(M(loft([[-1.6, .8, -.2, -.42, .06], [.2, 1, -.24, -.46, .08], [1.25, .7, -.2, -.34, .04]]), trim));
  for (let i = 0; i < 3; i++) g.add(both(box(.5, .05, .1), dark, .74, .31, -.3 + i * .24));
  g.add(both(box(.1, .05, 1.1), dark, .61, .02, 1.75));
  const jet = (x, y, z, w, h) => {                        // slot engine, w and h are half sizes
    g.add(M(box(w * 2, h * 2, .34), dark, x, y, z));
    const d = M(new THREE.PlaneGeometry(w * 1.7, h * 1.4), glow('#ffd9a0'), x, y, z - .18); d.rotation.y = Math.PI; g.add(d);
    const c = M(new THREE.ConeGeometry(h * 1.1, 2.2, 4, 1, true, Math.PI / 4).scale(w / h, 1, 1), new THREE.MeshBasicMaterial({ color: '#ff9a4a', transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, y, z - 1.3); c.rotation.x = -Math.PI / 2; g.add(c); jets.push(c);
    const f = flare('#ff8a3a', (w + h) * 2.2); f.position.set(x, y, z - .5); g.add(f); eng.push(f);
  };
  const guns = (x, y, z) => both(box(.13, .13, 1.1), dark, x, y, z);
  if (id === 'manta') { jet(.55, 0, -1.85, .36, .15); jet(-.55, 0, -1.85, .36, .15); } else jet(0, 0, -1.85, id === 'pip' ? .6 : .72, .15);
  if (id === 'pip') {                                       // twin canted tail fins, side intakes and a spine
    g.add(guns(.6, -.3, 1.2), both(plate([[0, .55], [.62, -.35], [.66, -.95], [0, -.7]], .07), body, .86, .24, -.95, 1.0));
    g.add(both(plate([[.44, -.12], [.64, -.4], [.68, -.97], [.46, -.88]], .1), trim, .86, .26, -.95, 1.0));
    g.add(both(loft([[-1.1, .1, .16, -.2, .03], [.2, .15, .16, -.2, .04], [.75, .05, .02, -.14, .01]]), trim, 1.3, 0, 0), both(box(.18, .22, .06), dark, 1.31, -.02, .46));
    g.add(M(loft([[-1.5, .1, .4, .2, .02], [-.7, .16, .52, .2, .04], [-.4, .1, .5, .3, .02]]), dark));
  }
  if (id === 'finch') { g.add(both(plate([[0, .45], [.85, 0], [.95, -.8], [0, -.95]], .08), trim, 1.18, .04, 0, .04)); g.add(guns(2.1, .06, -.1)); }
  if (id === 'kestrel') {
    g.add(both(plate([[0, .8], [1.7, -.95], [1.75, -1.6], [1.3, -1.45], [0, -.95]], .08), trim, 1.16, .02, 0, .08));
    g.add(both(plate([[0, -.8], [.55, -1.45], [.6, -1.85], [0, -1.6]], .07), body, .95, .24, 0, 1.15)); g.add(guns(1.75, .08, -.1));
  }
  if (id === 'manta') {
    g.add(both(plate([[0, 1.15], [.7, .7], [2, -.7], [2.1, -1.5], [1.5, -1.3], [.8, -1.7], [0, -1.6]], .12, .06), body, 1.02, .02, 0, .05));
    g.add(both(plate([[.55, .45], [1.8, -.75], [1.85, -1.15], [.6, -.25]], .05, .02), trim, 1.02, .14, 0, .05));
    g.add(both(plate([[0, -.9], [.5, -1.5], [.5, -1.9], [0, -1.7]], .07), trim, 2, .16, 0, 1.2)); g.add(guns(1.9, .02, .3));
  }
  if (id === 'corona') {
    const pr = [[1.95, .55], [2.08, .2], [2.05, -.5], [1.96, -.8], [1.86, -.5], [1.84, .2], [1.95, .55]].map(p => new THREE.Vector2(...p));
    for (const o of [M(new THREE.LatheGeometry(pr, 8, Math.PI / 8).rotateX(Math.PI / 2), body, 0, .32, -.5), M(new THREE.TorusGeometry(2.09, .06, 4, 8).rotateZ(Math.PI / 8), trim, 0, .32, -.45)]) { o.scale.set(1.12, .56, 1); g.add(o); }
    g.add(both(box(1, .08, .7), trim, 1.7, .08, -.5), both(box(.08, .95, .6), trim, .62, .82, -.6)); g.add(guns(2.2, .32, .4));
  }
  // Upgrades bolt visible parts onto the capsule at levels 1, 3 and 5.
  const tier = k => Math.ceil((up[k] || 0) / 2);
  const E = tier('engine'), G = tier('grip'), K = tier('cannon'), H = tier('hull'), B = tier('boost'), Q = tier('pulse'), S = tier('seeker');
  if (E) { const w = .16 + .04 * E, l = .7 + E * .2; for (const sd of [1, -1]) { g.add(M(box(w * 2.2, .24, l), trim, .84 * sd, .42, -1.2)); jet(.84 * sd, .42, -1.3 - l / 2, w, .1); } }
  if (G) { g.add(both(plate([[0, .3], [.22 + .14 * G, -.3], [.22 + .14 * G, -.65], [0, -.5]], .06), body, 1.2, -.12, -1, -.6)); if (G > 1) g.add(both(plate([[0, .25], [.3 + .12 * G, -.2], [.3 + .12 * G, -.4], [0, -.25]], .05), trim, .9, -.1, 1.35, 0)); }
  for (let i = 0; i < K; i++) g.add(both(box(.09, .09, 1 + i * .15), dark, .1 + i * .17, -.3, 1.45 - i * .12));
  for (let i = 0; i < S; i++) g.add(both(new THREE.ConeGeometry(.09, .8, 4).rotateX(Math.PI / 2), std('#3fcf8e'), 1.08 - i * .2, .36, .1 + i * .06));   // dart rack
  for (let i = 0; i < Q; i++) g.add(M(box(2.5 - i * .1, .64 - i * .05, .07), std('#ffd21f'), 0, .01, -1.05 - i * .17));   // pulse coils
  if (H) { g.add(both(box(.08, .3, 1.1 + H * .2), light(), 1.28, -.02, .05)); if (H > 1) g.add(M(box(1.3, .06, .5), light(), 0, .36, -.95)); if (H > 2) g.add(both(box(.36, .3, .5), light(), .63, -.1, 1.75)); }
  if (B) for (const sd of B > 1 ? [1, -1] : [0]) { const l = B > 2 ? 1.3 : .9; g.add(M(box(.3, .2, l), trim, sd * .24, .48, -1.2), M(box(.22, .14, .14), dark, sd * .24, .48, -1.2 + l / 2 + .06)); }
  g.userData = { eng, jets }; return g;
}

export function buildDrone(kind, type = 0) {
  const g = new THREE.Group(), shell = std('#2b2f3a', { flatShading: true }), light = std('#c9ccd2', { flatShading: true }), red = glow('#ff2f55');
  g.userData.spin = null;
  if (kind === 'm') {               // Boulder
    const rock = std('#7d6f60', { flatShading: true }), dark = std('#4e463e', { flatShading: true }), a = M(new THREE.IcosahedronGeometry(2), rock), b = M(new THREE.IcosahedronGeometry(1.2), dark, 1.1, -.5, .4); a.scale.y = .85; const s = new THREE.Group(); s.add(a, b); g.add(s); g.userData.mats = [rock, dark]; return g;
  }
  if (kind === 'p') {               // Pod: grown by the Polyp Warden to shield itself
    const skin = std('#c2417c', { flatShading: true }), tip = glow('#7dffe0'), s = new THREE.Group(); s.add(M(new THREE.OctahedronGeometry(1), skin)); for (let i = 0; i < 4; i++) { const t = M(new THREE.ConeGeometry(.28, 1.1, 4), skin, Math.cos(i * 1.571) * .95, Math.sin(i * 1.571) * .95, 0); t.rotation.z = i * 1.571 - 1.571; s.add(t); } s.add(M(new THREE.OctahedronGeometry(.4), tip, 0, 0, -.8)); g.add(s); g.userData.spin = s; g.userData.mats = [skin]; return g;
  }
  if (kind === 'd') {
    const b = M(new THREE.OctahedronGeometry(.95), shell); b.scale.y = .72; g.add(b);
    const r = M(new THREE.TorusGeometry(1.35, .16, 4, 8), light); r.rotation.x = Math.PI / 2; g.add(r); g.userData.spin = r;
    g.add(M(new THREE.OctahedronGeometry(.36), red, 0, .1, -.8));
  } else if (kind === 'w') {
    const b = M(new THREE.OctahedronGeometry(1.05), light); b.scale.set(.8, .8, 1.35); g.add(b);
    g.add(both(plate([[0, .5], [1.3, 1], [1, -.3], [0, -.6]], .08), shell, .5, 0, 0, .45)); g.add(M(new THREE.OctahedronGeometry(.3), red, 0, .15, -1.15));
  } else if (kind === 'g') {
    const c = new THREE.Group(); g.add(c); g.userData.spin = c; g.userData.axis = 'z';
    for (let i = 0; i < 3; i++) { const p = new THREE.Group(); p.add(M(new THREE.BoxGeometry(.4, .4, 2.3), shell, 0, 1.15, -.2), M(new THREE.BoxGeometry(.22, .9, .5), light, 0, .7, .3), M(new THREE.OctahedronGeometry(.2), red, 0, 1.15, -1.4)); p.rotation.z = i * 2.094; c.add(p); }
    g.add(M(new THREE.IcosahedronGeometry(.72), light), M(new THREE.OctahedronGeometry(.36), red, 0, 0, -.55));
  } else if (kind === 'r') {
    const c = M(new THREE.ConeGeometry(.95, 2.8, 6), shell); c.rotation.x = -Math.PI / 2; g.add(c); g.userData.spin = c; g.userData.axis = 'y';
    g.add(M(new THREE.TorusGeometry(.95, .16, 6, 12), red, 0, 0, .9), M(new THREE.TorusGeometry(.5, .1, 6, 12), light, 0, 0, -.2));
  } else if (kind === 's') {        // Hauler: a blunt cargo barge seen from behind, engines toward the player
    const hull = std('#6c7177'), blk = std('#141518');
    g.add(M(loft([[-1.3, .72, .5, -.4, .14], [-.5, .85, .56, -.45, .16], [.9, .7, .34, -.36, .12], [1.7, .34, .06, -.24, .05]]), hull), M(new THREE.BoxGeometry(.62, .34, .8), blk, 0, .66, -.35), M(new THREE.BoxGeometry(1.2, .16, .3), blk, 0, .36, 1));
    for (const sd of [1, -1]) g.add(M(new THREE.BoxGeometry(.42, .62, 1.7), light, 1.08 * sd, -.02, -.4), M(new THREE.BoxGeometry(.3, .44, .08), red, 1.08 * sd, -.02, -1.28), M(new THREE.BoxGeometry(.1, .7, .5), hull, 1.08 * sd, .55, -.8));
    g.add(M(new THREE.BoxGeometry(.9, .14, .08), red, 0, -.05, -1.33)); g.userData.mats = [hull, light]; return g;
  } else {
    const c = M(new THREE.CylinderGeometry(2.4, 2.9, 1.2, 9), shell); c.rotation.x = Math.PI / 2; g.add(c);
    const arms = new THREE.Group(); g.add(arms); g.userData.spin = arms; g.userData.axis = 'z';
    for (let i = 0; i < 6; i++) { const p = new THREE.Group(); p.add(M(new THREE.BoxGeometry(.7, 1.7, .6), light, 0, 3.1, 0), M(new THREE.OctahedronGeometry(.3), red, 0, 3.7, -.4)); p.rotation.z = i * 1.047; arms.add(p); }
    // Each Warden has its own armour. The green core is the place to hit; it turns grey while it is shut.
    const trim = [std('#8fd6e8', { flatShading: true }), std('#d8622a', { flatShading: true }), std('#c2417c', { flatShading: true }), std('#d9b13a', { flatShading: true })][type]; light.color.copy(trim.color);
    if (type === 0) for (let i = 0; i < 9; i++) { const s = M(new THREE.ConeGeometry(.42, 2.2 + (i % 3) * .7, 4), trim, Math.cos(i * .698) * 2.7, Math.sin(i * .698) * 2.7, .3); s.rotation.z = i * .698 - 1.571; g.add(s); }
    if (type === 1) for (const sd of [-1, 1]) g.add(M(new THREE.BoxGeometry(1.7, 2.6, 1.8), shell, 1.63 * sd, 0, -.7), M(new THREE.CylinderGeometry(.5, .8, 2.4, 6), trim, 1.63 * sd, 2.2, .2));
    if (type === 2) for (let i = 0; i < 7; i++) { const t = M(new THREE.ConeGeometry(.5, 3.4, 5), trim, Math.cos(i * .898) * 1.9, Math.sin(i * .898) * 1.9, 1.2); t.rotation.z = i * .898 - 1.571; t.rotation.x = .5; g.add(t); }
    if (type === 3) { for (let i = -2; i <= 2; i++) g.add(M(new THREE.ConeGeometry(.55, 2.6 - Math.abs(i) * .4, 4), trim, i * 1.05, 3.4 - Math.abs(i) * .25, 0)); g.add(M(new THREE.BoxGeometry(5.6, .8, 1.2), trim, 0, 2.1, 0), M(new THREE.BoxGeometry(1, 3, 1), shell, -3.4, -.4, -.4), M(new THREE.BoxGeometry(1, 3, 1), shell, 3.4, -.4, -.4)); }
    const weak = M(new THREE.IcosahedronGeometry(type === 1 ? .85 : 1.15), glow('#8dff3a'), 0, 0, -1.75); g.add(M(new THREE.CylinderGeometry(1.5, 1.7, .5, 8).rotateX(Math.PI / 2), shell, 0, 0, -.9), weak); g.userData.weak = weak;
    // White brackets close round the core while it can be hurt, so the cue is a shape as well as a colour.
    const mark = new THREE.Group(), wh = glow('#ffffff'); for (let i = 0; i < 4; i++) { const c = new THREE.Group(); c.add(M(new THREE.BoxGeometry(.9, .2, .2), wh, 1.35, 1.7, 0), M(new THREE.BoxGeometry(.2, .9, .2), wh, 1.7, 1.35, 0)); c.rotation.z = i * Math.PI / 2; mark.add(c); } mark.position.z = -2.1; g.add(mark); g.userData.mark = mark;
  }
  const f = flare('#ff2f55', kind === 'B' ? 6 : 2.4); f.position.z = kind === 'B' ? -1.8 : -1; g.add(f);
  g.userData.mats = [shell, light]; return g;
}
