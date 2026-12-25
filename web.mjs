// Makes the public web version: node build.mjs && node web.mjs <folder>. Adds Home Screen icon, full screen and offline play.
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto';
const out = process.argv[2] || 'site'; fs.mkdirSync(out, { recursive: true });
const put = (f, s) => fs.writeFileSync(path.join(out, f), s);
const head = `<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Boostwave"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#17606e">
<meta name="description" content="Boostwave: an arcade tunnel racer with 20 stages.">`;
const built = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
// Updates: look for a new version at launch and whenever the app comes back to the front, then reload once no race is on.
const update = `if ('serviceWorker' in navigator) { const sw = navigator.serviceWorker, had = !!sw.controller; let reg, due = false;
  const swap = () => { if (due && document.querySelector('#title.on,#map.on,#hangar.on,#settings.on')) { due = false; location.reload(); } };
  sw.addEventListener('controllerchange', () => { if (had) due = true; swap(); }); setInterval(swap, 1000);
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }).catch(() => {});
  const look = () => { if (!document.hidden && reg) reg.update().catch(() => {}); }; document.addEventListener('visibilitychange', look); addEventListener('pageshow', look); setInterval(look, 300000); }`;
const html = fs.readFileSync('dist/lean.html', 'utf8').replace(/<meta name="claude:search"[^>]*>\n?/, '').replace('<style>', () => head + '\n<style>')
  .replace('</body>', () => `<script>{ const v = document.createElement('small'); v.id = 'ver'; v.textContent = 'Version ${built}'; document.querySelector('#title').append(v); }
${update}</script></body>`);
fs.mkdirSync(path.join(out, 'music'), { recursive: true }); const tracks = fs.readdirSync('music').filter(f => f.endsWith('.mp3')); for (const f of tracks) fs.copyFileSync('music/' + f, path.join(out, 'music', f));
put('index.html', html); put('.nojekyll', '');
put('manifest.webmanifest', JSON.stringify({ name: 'Boostwave', short_name: 'Boostwave', start_url: './', scope: './', display: 'fullscreen', background_color: '#17606e', theme_color: '#17606e', icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }, null, 2));
const v = createHash('sha256').update(html).digest('hex').slice(0, 10);
put('sw.js', `// Fresh copy when online, saved copy when offline.
const C = 'boost-rider-${v}', F = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', ${tracks.map(f => `'music/${f}'`).join(', ')}];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => f.startsWith('music') ? f : new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('boost-rider-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return; const page = e.request.mode === 'navigate'; e.respondWith((page ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then(r => { if (r.status === 200) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./')))); });
`);
put('README.md', '# Boostwave\n\nAn original arcade tunnel racer with 20 stages. Built game files only.\n\n**Play: https://asifsatt.github.io/boost-rider/**\n\nUses three.js (MIT) and Barlow Condensed (SIL Open Font License). Music is CC0 from OpenGameArt: MintoDog, hatmix, ansimuz, congusbongus, Alex McCulloch, Fupi.\n');
