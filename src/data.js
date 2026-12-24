// Static game data: lines (worlds), stages, craft and upgrades.
// Stage recipe tokens, each length unit = 125m:
//   T tunnel   O open deck   H half-pipe   J<n> ramp + gap of size n
//   F<n> fork (n x 80m)   C collapsing bridge   D<n> long drop (n x 80m)   L loop   K<n> corkscrew tunnel
//   suffix l/r + 1..4 = bend and sharpness, u/d = climb/dive, w/t/q/g = wide, tight, square or glass tunnel.
// `goal` is what you must do, `twist` is the rule that course bends (see GOALS and TWISTS).
// `tunnel` is the exact share of the stage that is tunnel; open lengths are scaled to hit it.

import { rng } from './track.js';

export const LINES = [
  { name: 'Glacier Line', color: '#19a7b8', ink: '#ffffff', boss: 'Rime Warden' },
  { name: 'Foundry Line', color: '#e4572e', ink: '#ffffff', boss: 'Slag Warden' },
  { name: 'Reef Line', color: '#c2417c', ink: '#ffffff', boss: 'Polyp Warden' },
  { name: 'Crown Line', color: '#5b4bb5', ink: '#ffffff', boss: 'Crown Warden' },
];

// One colour scheme per stage: [tunnel wall, tunnel ring (grid lines on the Crown Line), horizon, stars]. Stars are picked to clash.
const SCHEMES = [
  ['#5d7f7d', '#8c5350', '#4d7072', '#b8ff00'],   // First Light: slate and maroon
  ['#2f5f9e', '#8d9fb8', '#3a6296', '#ff5ad6'],   // Blue Vein: cobalt and silver
  ['#8ab2bd', '#3d6780', '#7ea4b2', '#ff2f6e'],   // Icefall: pale ice and deep water
  ['#4b4fa3', '#8a6aa0', '#474a8c', '#9dff1f'],   // The Corkscrew: indigo and lilac
  ['#2c8a76', '#b3a88c', '#3b8573', '#ff3fd0'],   // Rime Gate: jade and sand
  ['#a3200f', '#8a5a42', '#8a2a14', '#00f0ff'],   // Ember Yard: red and brown
  ['#bd5a16', '#4c4040', '#a04a18', '#35dcff'],   // Slag Run: burnt orange and iron
  ['#6d737a', '#9c2018', '#5f4648', '#7dff2f'],   // Hammerfall: steel and red
  ['#9c5c3a', '#2c6e6b', '#7c4a34', '#66ffcf'],   // Flue Eleven: copper and verdigris
  ['#8c0f2c', '#b87c2c', '#6e1428', '#3fe0ff'],   // The Crucible: crimson and brass
  ['#567a3a', '#77785a', '#56733c', '#ff2fd0'],   // Tidewater: green and olive
  ['#c6614f', '#6f3b5c', '#a85a50', '#3dffe0'],   // Coral Throat: coral and plum
  ['#5c3180', '#a3713e', '#4e2f6c', '#8dff2f'],   // Lantern Drop: violet and lamp brown
  ['#ab3f7a', '#3f6280', '#7c3a66', '#b8ff2f'],   // Anemone: pink and slate blue
  ['#1f4d70', '#3f8060', '#27506a', '#ff5fd0'],   // The Undertow: navy and kelp
  ['#19130c', '#e8d6a6', '#5a4632', '#3fd0ff'],   // Ivory Steps: ivory grid
  ['#150a1e', '#c24fbf', '#1c2a55', '#2dff8a'],   // Gilded Bore: magenta grid
  ['#06161a', '#2fc4d8', '#0f4a58', '#ff4fc0'],   // Halo Break: cyan grid
  ['#1c0708', '#e8402f', '#5c121a', '#4fffe0'],   // Terminal Velocity: red grid
  ['#0d0b22', '#7a7cff', '#3b2272', '#b8ff2f'],   // Crown Station: violet grid
];
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const scheme = ([panel, light, skyLo, star]) => ({ star, pal: { panel, light, skyLo, base: mix(panel, '#08060c', .74), fog: mix(skyLo, '#08060c', .66), skyHi: mix(skyLo, '#04050a', .88), glow: light, rock: mix(skyLo, '#15161c', .32) } });

export const STAGES = [
  { name: 'First Light', goal: 'race', twist: '', tip: 'Drag to steer. Bends push you up the wall: ride it, that is the fast line.', tunnel: .56, drones: .35, mix: 'd', r: 'O3 T5 T5l1w T3 O4 F4 T6r1 T4 O2 J1 O3 T6l2 T4g O3' },
  { name: 'Blue Vein', goal: 'race', twist: 'walls', tip: 'Hold Fire to clear drones. Orange shutters break too.', tunnel: .64, drones: .6, mix: 'ddw', shut: .3, r: 'O2 T6r2q T4d T5l2 O3 F4 T6t T5r2u O4r1 T7l2 O3' },
  { name: 'Icefall', goal: 'stars', twist: 'ice', tip: 'Follow the star line. Hit the boost pad before a ramp to clear the gap.', tunnel: .52, drones: .5, mix: 'ddw', shut: .3, r: 'O3 J1 O3 T6l2d T4r1g O2 J2 O4 T6r2 H4l1 F4 T5w J1 O3' },
  { name: 'The Corkscrew', goal: 'rivals', twist: 'surge', tip: 'Shoot a rival to slow it down.', tunnel: .72, drones: .7, mix: 'dww', shut: .4, r: 'O2 T5l2 K3 T5l3 T5r3u O4 K4 T6l2d F4 T5r3q T5l2 O3' },
  { name: 'Rime Gate', goal: 'boss', twist: 'wind', tip: 'The Rime Warden opens its eye when it fires. That is when to shoot.', tunnel: .6, drones: .6, mix: 'dwg', shut: .4, r: 'O3 T6r2 C4 T5l3 J2 O3 L1 T6 T6r2q O4l1 T6l1 O3' },

  { name: 'Ember Yard', goal: 'race', twist: 'meteors', tip: 'Rotor gates cannot be shot. Slip past the blade.', tunnel: .55, drones: .7, mix: 'dwg', shut: .5, rotor: .5, r: 'O4r1 T6l2w T4 O4l2 J2 O3 T7r2 F4 T4q H4r1 L1 T6l3 O3' },
  { name: 'Slag Run', goal: 'chase', twist: 'surge', tip: 'Stay behind the raider and keep firing.', tunnel: .6, drones: .8, mix: 'dwgr', shut: .5, rotor: .5, r: 'O2 T6d T6r3t O3 J3 O3 D4 T6l3w T5r2u H5l2 F4 T6 T4l2g O3' },
  { name: 'Hammerfall', goal: 'survive', twist: 'float', tip: 'No clock here. Thirty stars in a row mends a shield.', tunnel: .5, drones: .7, mix: 'wgr', shut: .5, rotor: .4, r: 'O3 J2 O3 J2 O3 T7r3q T5l2 J3 O4 C4 T6l3 L1 T5 O3 J3 O3' },
  { name: 'Flue Eleven', goal: 'stars', twist: 'wind', tip: 'A long climb and a longer drop.', tunnel: .7, drones: .9, mix: 'dwwgr', shut: .6, rotor: .8, r: 'O2 T7u T5l3u T5r3g O3 F4 T4l2 D5 T7d T6l3dt T5r3 K3 T5l2 O4' },
  { name: 'The Crucible', goal: 'boss', twist: 'meteors', tip: 'The Slag Warden is armoured in the middle. Hit the vent that glows.', tunnel: .6, drones: .8, mix: 'wgr', shut: .6, rotor: .6, r: 'O3 T6r3 J3 O3 T6l3w H5r2 C4 T6q T5r2 J2 O3 T6l2 O3' },

  { name: 'Tidewater', goal: 'rivals', twist: 'ice', tip: 'Half-pipes let you swing wide for stars.', tunnel: .54, drones: .9, mix: 'dwgr', shut: .6, rotor: .5, r: 'O3 H5l2 T6r2w F4 H5r3 T6l3 T5t J3 O4 L1 T6r2 H4l1 T5g O3' },
  { name: 'Coral Throat', goal: 'race', twist: 'walls', tip: 'Tight S-bends. Move early, before the wall does.', tunnel: .72, drones: .9, mix: 'wwgr', shut: .6, rotor: .7, r: 'O2 T4l3 T4r3t T4l4 T4r4 O3 F4 T6dw T5l4 K3 T5r4 T4l3u T5q O3' },
  { name: 'Lantern Drop', goal: 'chase', twist: 'dark', tip: 'Stars and pads still glow. Let them show you the way.', tunnel: .5, drones: .8, mix: 'dwgr', shut: .6, rotor: .5, r: 'O3 T6d J3 O3 J4 O3 D5 T6l3 T5r3dg J3 O4 F4 T7r3w T5 O3' },
  { name: 'Anemone', goal: 'survive', twist: 'walls', tip: 'Rotors everywhere. Watch the blade, not the drones.', tunnel: .66, drones: .8, mix: 'wgr', shut: .5, rotor: 1.3, r: 'O2 T7r2 T6l3q H4r2 C4 T7 T6r4t O4l2 L1 T7l3 T6r2w O3' },
  { name: 'The Undertow', goal: 'boss', twist: 'float', tip: "Shoot the Polyp Warden's pods first. They shield it.", tunnel: .6, drones: .9, mix: 'wgr', shut: .7, rotor: .8, r: 'O3 T6l4 J4 O3 D4 T6r4w F4 H5l3 T6u T5l3g J3 O3 T6r2 O3' },

  { name: 'Ivory Steps', goal: 'stars', twist: 'wind', tip: 'Fast, bright and full of ramps.', tunnel: .52, drones: 1, mix: 'dwgr', shut: .7, rotor: .7, r: 'O3u J3 O3 T6r3uq J3 O3 F4 T7l3 L1 O4r2 J4 O3 T6r4g T5l3 C4 O3' },
  { name: 'Gilded Bore', goal: 'rivals', twist: 'surge', tip: 'Almost all tunnel. Hold the line and it flies by.', tunnel: .74, drones: 1.1, mix: 'wwggr', shut: .7, rotor: .9, r: 'O2 T7l3q T6r4 K4 T6l4 O3 F4 T8r2w T5l4t T5r4 L1 T6 T5l3g O3' },
  { name: 'Halo Break', goal: 'chase', twist: 'float', tip: 'The widest gap on the network is ahead.', tunnel: .54, drones: 1, mix: 'wggr', shut: .8, rotor: .8, r: 'O3 T6r4 J4 O4 T6l4d C4 H5r3 J5 O4 L1 T6r3g F4 T6l4w J4 O3' },
  { name: 'Terminal Velocity', goal: 'race', twist: 'surge', tip: 'More boost pads than anywhere else. Good luck steering.', tunnel: .64, drones: 1.1, mix: 'wggrr', shut: .8, rotor: .9, pads: 2, r: 'O3 D5 T7d T6l4 T6r4t O4l3 J4 O3 F4 T7l4w K4 T6r4 H5l3 D4 T7r3q O3' },
  { name: 'Crown Station', goal: 'boss', twist: 'dark', tip: 'The Crown Warden charges before its beam. Hit the core then, and move.', tunnel: .6, drones: 1.1, mix: 'wggrr', shut: .9, rotor: 1, r: 'O3 T6l4 T6r4w J4 O3 F4 D5 T7l4d K3 H5r3 J5 O4 C4 T7r4q L1 T6l3g J3 O3 T6r2 O3' },
].map((s, i) => ({ ...s, i, line: (i / 5) | 0, no: i % 5 + 1, seed: i, song: i, boss: s.goal === 'boss' ? 1 : 0, ...scheme(SCHEMES[i]) }));

export const GOALS = {
  race: { name: 'Time attack', what: 'Reach the station before the clock runs out.' },
  stars: { name: 'Star rush', what: 'Collect enough floor stars before the station.' },
  rivals: { name: 'Rival race', what: 'Six ships. Finish in the top three.' },
  chase: { name: 'Chase', what: 'Shoot down the raider before it reaches the station.' },
  survive: { name: 'Survival', what: 'No clock. Reach the station before your shields are gone.' },
  practice: { name: 'Practice', what: 'No clock and no way to lose.' },
  boss: { name: 'Boss fight', what: 'Reach the Warden, then fight on an endless track until one of you is wrecked.' },
};
export const TWISTS = {
  '': { name: 'Clear run', what: '' },
  walls: { name: 'Moving walls', what: 'The shutters slide from side to side.' },
  ice: { name: 'Black ice', what: 'The road is slippery. Steer early.' },
  wind: { name: 'Crosswind', what: 'Gusts push you on open road. Tunnels are shelter.' },
  surge: { name: 'Power surge', what: 'Everything runs faster.' },
  meteors: { name: 'Rockfall', what: 'Boulders land on the open road ahead.' },
  float: { name: 'Low gravity', what: 'Jumps carry much further.' },
  dark: { name: 'Blackout', what: 'Only your headlight, the stars and the pads show the way.' },
};

export const STORY = [
  { title: 'The night the lines went dark', text: ['Under the ice of the moon Ysra, four tunnel lines carry heat to every town. A machine called Crown has run them for two hundred years.', 'Tonight Crown shut every gate and turned its Wardens on the crews. The towns have until morning before they freeze.', 'You are a junior mechanic at First Light. The only thing left on the rails is Pip, a bare repair capsule. The stars set in the road are emergency power cells. Collect them, build Pip up, and ride to Crown Station.'] },
  { title: 'Glacier Line is open', text: ['The Rime Warden is scrap, and warm air is moving again behind you.', 'Its memory holds one order, repeated all night: keep everyone out of the Foundry. Whatever Crown is hiding, it starts there.'] },
  { title: 'Foundry Line is open', text: ['The furnaces are not broken. Crown put them out on purpose.', 'A raider crew has been stripping the lines and blaming the machine. They left through the flooded tunnels of the Reef, with a piece of the moon\'s heart.'] },
  { title: 'Reef Line is open', text: ['You have the stolen piece back. It is a regulator, and without it the heart of Ysra is overheating.', 'Crown did not attack the towns. It closed the lines to keep the blast away from them. It no longer knows friend from thief, and it will not let you in.'] },
  { title: 'Morning on Ysra', text: ['The last Warden falls and you fit the regulator with your own two hands. The heart slows. The lights come on, line by line, all the way back to First Light.', 'Crown sends one message to every station: thank you, Boost Rider.', 'The lines still need someone quick. A new daily course opens every morning.'] },
];

// A half-minute lesson before the first race.
export const PRACTICE = { ...STAGES[0], name: 'Practice run', goal: 'practice', practice: 1, seed: 900, tunnel: .5, shut: 0, tip: '', r: 'O7 T5 T5l2 O3 J1 O3 F4 T5 O3' };

// A new course every day, the same for everyone: the date is the seed.
export function daily(day) {
  const r = rng([...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)); for (let i = 0; i < 5; i++) r();
  const pick = a => a[r() * a.length | 0], bore = () => 'T' + (4 + (r() * 4 | 0)) + pick(['', 'l2', 'r2', 'l3', 'r3']) + pick(['', '', 'u', 'd']) + pick(['', '', '', 'w', 't', 'q', 'g']);
  const big = ['F4', 'C4', 'L1', 'K3', 'D4', 'H5' + pick(['l2', 'r2'])].map(v => [r(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]), t = ['O3'];
  for (let i = 0; i < 3; i++) { t.push(bore(), big[i], bore()); if (i !== 1) t.push('O3', pick(['J1', 'J2', 'J3']), 'O3'); } t.push(bore(), 'O3');
  const base = STAGES[r() * 20 | 0], line = r() * 4 | 0;
  return { name: 'Daily course', tip: 'One course a day, the same for everyone.', daily: day, goal: pick(['race', 'stars', 'rivals', 'chase', 'survive']), twist: pick(['walls', 'ice', 'wind', 'surge', 'meteors', 'float', 'dark']), tunnel: .6, drones: .8, mix: 'dwgr', shut: .5, rotor: .5, r: t.join(' '), i: 7, seed: 100 + (r() * 1e6 | 0), line, no: 0, song: r() * 20 | 0, star: base.star, pal: base.pal };
}

// `earn`: clearing this stage number awards the craft free. Stars buy it sooner.
export const CRAFT = [
  { id: 'pip', name: 'Pip', kind: 'Bare capsule', cost: 0, speed: 84, grip: 1, glide: 0, guns: 1, muzzle: 0.6, shield: 3, note: 'One seat, one engine, no wings. Everything else is bolted onto this.' },
  { id: 'finch', earn: 3, name: 'Finch', kind: 'Capsule with stub wings', cost: 80, speed: 88, grip: 1.08, glide: .16, guns: 2, muzzle: 2.1, shield: 3, note: 'First wings. A little lift over gaps and a laser on each tip.' },
  { id: 'kestrel', earn: 8, name: 'Kestrel', kind: 'Swept wings and tail', cost: 300, speed: 95, grip: 1.22, glide: .24, guns: 2, muzzle: 1.75, shield: 3, note: 'The sharpest handling of the five. Made for S-bends.' },
  { id: 'manta', earn: 13, name: 'Manta', kind: 'Broad delta, twin engines', cost: 700, speed: 99, grip: 1.06, glide: .42, guns: 3, muzzle: 1.9, shield: 5, note: 'Glides for ages and shrugs off hits. Slower to turn.' },
  { id: 'corona', earn: 18, name: 'Corona', kind: 'Ring wing', cost: 1300, speed: 107, grip: 1.25, glide: .34, guns: 4, muzzle: 2.2, shield: 4, note: 'The capsule flies inside its own wing. Nothing is faster.' },
];

// Guns, bought once and swapped freely. `rate` and `dmg` multiply the craft's own.
export const WEAPONS = [
  { id: 'laser', name: 'Twin lasers', cost: 0, rate: 1, dmg: 1, what: 'Steady fire at any range.' },
  { id: 'scatter', name: 'Scatter', cost: 200, rate: .62, dmg: 2.1, what: 'Five short bolts in a fan. Get close.' },
  { id: 'lance', name: 'Lance', cost: 350, rate: .24, dmg: 4.6, what: 'Hold Fire to charge one heavy beam that goes through everything.' },
  { id: 'mine', name: 'Skip mines', cost: 500, rate: .34, dmg: 2.7, what: 'They skim down the road and blast whatever is nearby.' },
];
export const PAINTS = [['red', 'Signal red', '#c9141b'], ['cobalt', 'Cobalt', '#1f5fe0'], ['sun', 'Sunburst', '#f2a516'], ['leaf', 'Leaf', '#2fa84f'], ['violet', 'Violet', '#7d3fd6'], ['rose', 'Rose', '#e8558f'], ['ice', 'Ice white', '#dfe8ea'], ['night', 'Midnight', '#27313d']].map(([id, name, hex], i) => ({ id, name, hex, cost: i ? 120 : 0 }));

export const UPGRADES = [
  { id: 'engine', name: 'Engine', what: 'Top speed' },
  { id: 'grip', name: 'Thrusters', what: 'Steering' },
  { id: 'cannon', name: 'Gun power', what: 'Works on every weapon. Level 2 adds side beams, level 4 pierces' },
  { id: 'seeker', name: 'Seeker darts', what: 'Home in while you hold Fire' },
  { id: 'pulse', name: 'Pulse coil', what: 'Faster charge, longer reach' },
  { id: 'hull', name: 'Hull', what: 'One more shield cell per level' },
  { id: 'boost', name: 'Booster', what: 'Boost length' },
];
export const UP_COST = [30, 80, 170, 290, 430];

export function craftStats(craft, up) {
  return {
    speed: craft.speed * (1 + .025 * up.engine), grip: craft.grip * (1 + .06 * up.grip), glide: craft.glide,
    guns: craft.guns, muzzle: craft.muzzle, rate: 4.5 + .7 * up.cannon, dmg: 1 + .2 * up.cannon + .15 * (craft.guns - 1),
    shield: craft.shield + up.hull, boost: 1.3 + .25 * up.boost,
    fan: up.cannon >= 2, pierce: up.cannon >= 4,
    seek: Math.ceil((up.seeker || 0) / 2), seekCd: 3.2 - .35 * (up.seeker || 0), charge: 1 + .15 * (up.pulse || 0), reach: 260 + 25 * (up.pulse || 0),
  };
}
