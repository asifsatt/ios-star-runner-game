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

export function buildCraft(id, up = {}) {
  const g = new THREE.Group(), body = std('#d81f2a'), trim = std('#f7efe0'), dark = std('#23323a', { roughness: .6 }), glass = std('#0e2a38', { roughness: .35 });
  const eng = [], jets = [], light = () => std('#9fb6bb', { side: THREE.DoubleSide });
  // The capsule, shared by every craft.
  const prof = [[0, -1.7], [.42, -1.7], [.6, -1.5], [.78, -.9], [.84, -.1], [.78, .7], [.58, 1.4], [.3, 1.85], [0, 2]].map(p => new THREE.Vector2(...p));
  const hull = new THREE.LatheGeometry([prof[0], prof[1], prof[3], prof[5], prof[6], prof[8]], 8); hull.rotateX(Math.PI / 2);
  const h = M(hull, body); h.scale.y = .82; g.add(h);
  const band = M(new THREE.TorusGeometry(.8, .07, 4, 8), trim, 0, 0, -.25); band.scale.y = .82; g.add(band);
  const nose = M(new THREE.ConeGeometry(.4, .5, 8), trim, 0, 0, 1.74); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1, .82); g.add(nose);
  const can = M(new THREE.IcosahedronGeometry(.52), glass, 0, .42, .5); can.scale.set(.86, .7, 1.5); g.add(can);
  const jet = (x, y, z, r) => {
    const n = M(new THREE.CylinderGeometry(r, r * .8, .5, 6, 1, true), dark, x, y, z); n.material.side = THREE.DoubleSide; n.rotation.x = Math.PI / 2; g.add(n);
    const d = M(new THREE.CircleGeometry(r * .8, 6), glow('#ffd9a0'), x, y, z - .12); d.rotation.y = Math.PI; g.add(d);
    const c = M(new THREE.ConeGeometry(r * .72, 2.4, 4, 1, true), new THREE.MeshBasicMaterial({ color: '#ff9a4a', transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, y, z - 1.4); c.rotation.x = -Math.PI / 2; g.add(c); jets.push(c);
    const f = flare('#ff8a3a', r * 5); f.position.set(x, y, z - .5); g.add(f); eng.push(f);
  };
  const guns = (x, y, z) => both(new THREE.CylinderGeometry(.07, .1, 1.1, 4).rotateX(Math.PI / 2), dark, x, y, z);
  if (id === 'pip') {
    jet(0, 0, -1.8, .44);
    g.add(both(new THREE.BoxGeometry(.2, .2, 2), dark, .56, -.62, 0));
    g.add(M(new THREE.CylinderGeometry(.08, .1, .8, 4).rotateX(Math.PI / 2), dark, 0, -.42, 1.5));
  }
  if (id === 'finch') {
    jet(0, 0, -1.8, .46);
    g.add(both(plate([[0, .5], [1.15, .05], [1.25, -.75], [0, -.95]], .1), trim, .66, .02, 0, .1)); g.add(guns(1.95, .12, .05));
  }
  if (id === 'kestrel') {
    jet(0, 0, -1.8, .5);
    g.add(both(plate([[0, .75], [2, -.95], [2.05, -1.6], [1.6, -1.5], [0, -.9]], .1), trim, .62, 0, 0, .16));
    g.add(both(plate([[0, 1.5], [.6, 1], [.7, .6], [0, .7]], .07), dark, .5, -.05, 0, -.1));
    const fin = M(plate([[0, -.6], [1, -1.6], [1.05, -2], [0, -1.6]], .09), body, .04, .5, 0); fin.rotation.z = Math.PI / 2; g.add(fin); g.add(guns(1.5, .13, -.1));
  }
  if (id === 'manta') {
    jet(.72, 0, -1.6, .42); jet(-.72, 0, -1.6, .42);
    g.add(both(plate([[0, 1.5], [.8, .95], [2.7, -.7], [2.95, -1.5], [2.2, -1.25], [1.1, -1.7], [0, -1.6]], .16, .08), body, .3, .02, 0, .07));
    g.add(both(plate([[1.1, .45], [2.5, -.75], [2.65, -1.2], [1.2, -.3]], .06, .02), trim, .3, .2, 0, .07));
    g.add(both(plate([[0, -.9], [.8, -1.6], [.8, -2], [0, -1.7]], .08), trim, 1.5, .1, 0, 1.2)); g.add(guns(1.5, .08, .5));
  }
  if (id === 'corona') {
    jet(0, 0, -1.8, .56);
    const pr = [[1.95, .55], [2.08, .2], [2.05, -.5], [1.96, -.8], [1.86, -.5], [1.84, .2], [1.95, .55]].map(p => new THREE.Vector2(...p));
    const ring = M(new THREE.LatheGeometry(pr, 10).rotateX(Math.PI / 2), body, 0, .95, -.4); ring.scale.setScalar(.9); g.add(ring);
    g.add(M(new THREE.TorusGeometry(2.09, .06, 4, 10), trim, 0, .95, -.35)); g.children.at(-1).scale.setScalar(.9);
    for (const a of [.5, Math.PI - .5, -.75, Math.PI + .75]) { const s = M(new THREE.BoxGeometry(1.3, .09, .7), trim, Math.cos(a) * 1.25, .55 + Math.sin(a) * 1.1, -.5); s.rotation.z = a; g.add(s); }
    g.add(guns(1.78, .95, .5));
  }
  // Upgrades bolt visible parts onto the capsule at levels 1, 3 and 5.
  const tier = k => Math.ceil((up[k] || 0) / 2), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const E = tier('engine'), G = tier('grip'), K = tier('cannon'), H = tier('hull'), B = tier('boost');
  if (E) { const r = .13 + .04 * E, x = .74, y = -.34; for (const sd of [1, -1]) { g.add(M(box(r * 2.4, r * 2.4, .7 + E * .2), trim, x * sd, y, -1.1)); jet(x * sd, y, -1.65 - E * .1, r); } }
  if (G) { g.add(both(plate([[0, .35], [.3 + .16 * G, -.25], [.3 + .16 * G, -.6], [0, -.5]], .07), body, .45, -.5, -.6, -.8)); if (G > 1) g.add(both(plate([[0, .25], [.4 + .12 * G, -.15], [.4 + .12 * G, -.35], [0, -.25]], .06), trim, .5, .05, 1.2, .15)); }
  if (K) for (let i = 0; i < K; i++) g.add(both(new THREE.CylinderGeometry(.05, .08, .9 + i * .15, 4).rotateX(Math.PI / 2), dark, .2 + i * .17, -.46 + i * .1, 1.25 - i * .12));
  const S = tier('seeker'), Q = tier('pulse');
  for (let i = 0; i < S; i++) g.add(both(new THREE.ConeGeometry(.1, .75, 4).rotateX(Math.PI / 2), std('#3fcf8e'), .98 + i * .06, .34 - i * .24, -.35 + i * .1));   // dart rack
  for (let i = 0; i < Q; i++) { const r = M(new THREE.TorusGeometry(.78 - i * .1, .07, 4, 8), std('#ffd21f'), 0, 0, -1 - i * .24); r.scale.y = .82; g.add(r); }   // pulse coils
  if (H) { g.add(both(box(.1, .42, 1.1 + H * .2), light(), .83, .05, .1)); if (H > 1) g.add(M(box(.3, .16, 1.3), light(), 0, .72, -.75)); if (H > 2) g.add(M(new THREE.CylinderGeometry(.5, .66, .35, 8, 1, true).rotateX(Math.PI / 2), light(), 0, 0, 1.3)); }
  if (B) for (const sd of B > 1 ? [1, -1] : [0]) { const l = B > 2 ? 1.5 : 1; g.add(M(new THREE.CylinderGeometry(.19, .19, l, 6).rotateX(Math.PI / 2), trim, sd * .3, .74, -1.05), M(new THREE.ConeGeometry(.19, .3, 6).rotateX(Math.PI / 2), dark, sd * .3, .74, -1.05 + l / 2 + .15)); }
  g.userData = { eng, jets }; return g;
}

export function buildDrone(kind) {
  const g = new THREE.Group(), shell = std('#2b2f3a', { flatShading: true }), light = std('#c9ccd2', { flatShading: true }), red = glow('#ff2f55');
  g.userData.spin = null;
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
  } else {
    const c = M(new THREE.CylinderGeometry(2.4, 2.9, 1.2, 9), shell); c.rotation.x = Math.PI / 2; g.add(c);
    const arms = new THREE.Group(); g.add(arms); g.userData.spin = arms; g.userData.axis = 'z';
    for (let i = 0; i < 6; i++) { const p = new THREE.Group(); p.add(M(new THREE.BoxGeometry(.7, 1.7, .6), light, 0, 3.1, 0), M(new THREE.OctahedronGeometry(.3), red, 0, 3.7, -.4)); p.rotation.z = i * 1.047; arms.add(p); }
    g.add(M(new THREE.IcosahedronGeometry(1.35), light, 0, 0, -.6), M(new THREE.OctahedronGeometry(.7), red, 0, 0, -1.4));
  }
  const f = flare('#ff2f55', kind === 'B' ? 6 : 2.4); f.position.z = kind === 'B' ? -1.8 : -1; g.add(f);
  g.userData.mats = [shell, light]; return g;
}
