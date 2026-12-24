// Static game data: lines (worlds), stages, craft and upgrades.
// Stage recipe tokens, each length unit = 125m:
//   T tunnel   O open deck   H half-pipe   J<n> ramp + gap of size n
//   suffix l/r + 1..4 = bend and sharpness, u/d = climb/dive.
// `tunnel` is the exact share of the stage that is tunnel; open lengths are scaled to hit it.

export const LINES = [
  { name: 'Glacier Line', color: '#19a7b8', star: '#b8ff00', ink: '#ffffff', boss: 'Rime Warden',
    pal: { base: '#1b2b2e', panel: '#5d7f7d', light: '#8c5350', fog: '#1d3033', skyLo: '#4d7072', skyHi: '#0a1418', glow: '#8c5350', rock: '#4c6466' } },
  { name: 'Foundry Line', color: '#e4572e', star: '#00f0ff', ink: '#ffffff', boss: 'Slag Warden',
    pal: { base: '#26091a', panel: '#a3200f', light: '#8a5a42', fog: '#2b0d16', skyLo: '#8a2a14', skyHi: '#14060f', glow: '#c4522a', rock: '#4a1f1c' } },
  { name: 'Reef Line', color: '#c2417c', star: '#ff2fd0', ink: '#ffffff', boss: 'Polyp Warden',
    pal: { base: '#1d2a12', panel: '#567a3a', light: '#77785a', fog: '#1f2d16', skyLo: '#56733c', skyHi: '#0c140a', glow: '#a8a070', rock: '#42552e' } },
  { name: 'Crown Line', color: '#5b4bb5', star: '#2dff8a', ink: '#ffffff', boss: 'Crown Warden',
    pal: { base: '#07040d', panel: '#150a1e', light: '#c24fbf', fog: '#0a0612', skyLo: '#1c2a55', skyHi: '#030208', glow: '#4f9cff', rock: '#2a1c3c' } },
];

export const STAGES = [
  { name: 'First Light', tip: 'Drag to steer. Bends push you up the wall: ride it, that is the fast line.', tunnel: .56, drones: .35, mix: 'd', r: 'O3 T5 T5l1 T3 O4 T6r1 T4 O2 J1 O3 T6l2 T4 O3' },
  { name: 'Blue Vein', tip: 'Hold Fire to clear drones. Orange shutters break too.', tunnel: .64, drones: .6, mix: 'ddw', shut: .3, r: 'O2 T6r2 T4d T5l2 O3 T6 T5r2u O4r1 T7l2 O3' },
  { name: 'Icefall', tip: 'Hit the boost pad before a ramp to clear the gap.', tunnel: .52, drones: .5, mix: 'ddw', shut: .3, r: 'O3 J1 O3 T6l2d T4r1 O2 J2 O4 T6r2 H4l1 T5 J1 O3' },
  { name: 'The Corkscrew', tip: 'Stars fill the Pulse. Fire it when the bore gets crowded.', tunnel: .72, drones: .7, mix: 'dww', shut: .4, r: 'O2 T5l2 T5r3 T5l3 T5r3u O4 T6l2d T5r3 T5l2 O3' },
  { name: 'Rime Gate', tip: 'A Warden guards the end of every line. Wreck it for 40 stars.', tunnel: .6, drones: .6, mix: 'dwg', shut: .4, boss: 1, r: 'O3 T6r2 H4l2 T5l3 J2 O3 T6 T6r2 O4l1 T8l1 T6r1 O4' },

  { name: 'Ember Yard', tip: 'Rotor gates cannot be shot. Slip past the blade.', tunnel: .55, drones: .7, mix: 'dwg', shut: .5, rotor: .5, r: 'O4r1 T6l2 T4 O4l2 J2 O3 T7r2 T4 H4r1 T6l3 O3' },
  { name: 'Slag Run', tip: 'Rammers come straight at you. Shoot first or move.', tunnel: .6, drones: .8, mix: 'dwgr', shut: .5, rotor: .5, r: 'O2 T6d T6r3 O3 J3 O3 T6l3 T5r2u H5l2 T6 T4l2 O3' },
  { name: 'Hammerfall', tip: 'Wings hold you in the air longer. Glide helps on wide gaps.', tunnel: .5, drones: .7, mix: 'wgr', shut: .5, rotor: .4, r: 'O3 J2 O3 J2 O3 T7r3 T5l2 J3 O4 T6l3 T5 O3 J3 O3' },
  { name: 'Flue Eleven', tip: 'A long climb and a longer drop.', tunnel: .7, drones: .9, mix: 'dwwgr', shut: .6, rotor: .8, r: 'O2 T7u T5l3u T5r3 O4 T7d T6l3d T5r3 T5l2 O4' },
  { name: 'The Crucible', tip: 'Save a full Pulse for the Slag Warden.', tunnel: .6, drones: .8, mix: 'wgr', shut: .6, rotor: .6, boss: 1, r: 'O3 T6r3 J3 O3 T6l3 H5r2 T6 T5r2 J2 O3 T9l1 T7r1 O4' },

  { name: 'Tidewater', tip: 'Half-pipes let you swing wide for stars.', tunnel: .54, drones: .9, mix: 'dwgr', shut: .6, rotor: .5, r: 'O3 H5l2 T6r2 H5r3 T6l3 T5 J3 O4 T6r2 H4l1 T5 O3' },
  { name: 'Coral Throat', tip: 'Tight S-bends. Move early, before the wall does.', tunnel: .72, drones: .9, mix: 'wwgr', shut: .6, rotor: .7, r: 'O2 T4l3 T4r3 T4l4 T4r4 O3 T6d T5l4 T5r4 T4l3u T5 O3' },
  { name: 'Lantern Drop', tip: 'Three wide gaps in a row. Keep your speed.', tunnel: .5, drones: .8, mix: 'dwgr', shut: .6, rotor: .5, r: 'O3 T6d J3 O3 J4 O3 T6l3 T5r3d J3 O4 T7r3 T5 O3' },
  { name: 'Anemone', tip: 'Rotors everywhere. Watch the blade, not the drones.', tunnel: .66, drones: .8, mix: 'wgr', shut: .5, rotor: 1.3, r: 'O2 T7r2 T6l3 H4r2 T7 T6r4 O4l2 T7l3 T6r2 O3' },
  { name: 'The Undertow', tip: 'The Polyp Warden fires in threes. Stand in the gap.', tunnel: .6, drones: .9, mix: 'wgr', shut: .7, rotor: .8, boss: 1, r: 'O3 T6l4 J4 O3 T6r4d H5l3 T6u T5l3 J3 O3 T9r1 T8l1 O4' },

  { name: 'Ivory Steps', tip: 'Fast, bright and full of ramps.', tunnel: .52, drones: 1, mix: 'dwgr', shut: .7, rotor: .7, r: 'O3u J3 O3 T6r3u J3 O3 T7l3 O4r2 J4 O3 T6r4 T5l3 O3' },
  { name: 'Gilded Bore', tip: 'Almost all tunnel. Hold the line and it flies by.', tunnel: .74, drones: 1.1, mix: 'wwggr', shut: .7, rotor: .9, r: 'O2 T7l3 T6r4 T6l4 O3 T8r2 T5l4 T5r4 T6 T5l3 O3' },
  { name: 'Halo Break', tip: 'The widest gap on the network is ahead.', tunnel: .54, drones: 1, mix: 'wggr', shut: .8, rotor: .8, r: 'O3 T6r4 J4 O4 T6l4d H5r3 J5 O4 T6r3 T6l4 J4 O3' },
  { name: 'Terminal Velocity', tip: 'More boost pads than anywhere else. Good luck steering.', tunnel: .64, drones: 1.1, mix: 'wggrr', shut: .8, rotor: .9, pads: 2, r: 'O3 T7d T6l4 T6r4 O4l3 J4 O3 T7l4 T6r4 H5l3 T7r3 O3' },
  { name: 'Crown Station', tip: 'End of the line.', tunnel: .6, drones: 1.1, mix: 'wggrr', shut: .9, rotor: 1, boss: 1, r: 'O3 T6l4 T6r4 J4 O3 T7l4d H5r3 J5 O4 T7r4 T6l3 J3 O3 T10l1 T9r1 O4' },
].map((s, i) => ({ ...s, i, line: (i / 5) | 0, no: i % 5 + 1 }));

// `earn`: clearing this stage number awards the craft free. Stars buy it sooner.
export const CRAFT = [
  { id: 'pip', name: 'Pip', kind: 'Bare capsule', cost: 0, speed: 84, grip: 1, glide: 0, guns: 1, muzzle: 0.6, shield: 3, note: 'One seat, one engine, no wings. Everything else is bolted onto this.' },
  { id: 'finch', earn: 3, name: 'Finch', kind: 'Capsule with stub wings', cost: 80, speed: 88, grip: 1.08, glide: .16, guns: 2, muzzle: 2.1, shield: 3, note: 'First wings. A little lift over gaps and a laser on each tip.' },
  { id: 'kestrel', earn: 8, name: 'Kestrel', kind: 'Swept wings and tail', cost: 220, speed: 95, grip: 1.22, glide: .24, guns: 2, muzzle: 1.75, shield: 3, note: 'The sharpest handling of the five. Made for S-bends.' },
  { id: 'manta', earn: 13, name: 'Manta', kind: 'Broad delta, twin engines', cost: 450, speed: 99, grip: 1.06, glide: .42, guns: 3, muzzle: 1.9, shield: 5, note: 'Glides for ages and shrugs off hits. Slower to turn.' },
  { id: 'corona', earn: 18, name: 'Corona', kind: 'Ring wing', cost: 800, speed: 107, grip: 1.25, glide: .34, guns: 4, muzzle: 2.2, shield: 4, note: 'The capsule flies inside its own wing. Nothing is faster.' },
];

export const UPGRADES = [
  { id: 'engine', name: 'Engine', what: 'Top speed' },
  { id: 'grip', name: 'Thrusters', what: 'Steering' },
  { id: 'cannon', name: 'Twin lasers', what: 'Level 2 adds side beams, level 4 pierces' },
  { id: 'seeker', name: 'Seeker darts', what: 'Home in while you hold Fire' },
  { id: 'pulse', name: 'Pulse coil', what: 'Faster charge, longer reach' },
  { id: 'hull', name: 'Hull', what: 'Shield cells' },
  { id: 'boost', name: 'Booster', what: 'Boost length' },
];
export const UP_COST = [20, 40, 70, 110, 160];

export function craftStats(craft, up) {
  return {
    speed: craft.speed * (1 + .025 * up.engine), grip: craft.grip * (1 + .06 * up.grip), glide: craft.glide,
    guns: craft.guns, muzzle: craft.muzzle, rate: 4.5 + .7 * up.cannon, dmg: 1 + .2 * up.cannon + .15 * (craft.guns - 1),
    shield: craft.shield + Math.ceil(up.hull / 2) + (up.hull === 5 ? 1 : 0), boost: 1.3 + .25 * up.boost,
    fan: up.cannon >= 2, pierce: up.cannon >= 4,
    seek: Math.ceil((up.seeker || 0) / 2), seekCd: 3.2 - .35 * (up.seeker || 0), charge: 1 + .15 * (up.pulse || 0), reach: 260 + 25 * (up.pulse || 0),
  };
}
