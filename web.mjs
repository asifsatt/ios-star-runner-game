// Makes the public web version: node build.mjs && node web.mjs <folder>. Adds Home Screen icon, full screen and offline play.
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto';
const out = process.argv[2] || 'site'; fs.mkdirSync(out, { recursive: true });
const put = (f, s) => fs.writeFileSync(path.join(out, f), s);
const head = `<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Boost Rider"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#17606e">
<meta name="description" content="Boost Rider: an arcade tunnel racer with 20 stages.">`;
const html = fs.readFileSync('dist/lean.html', 'utf8').replace(/<meta name="claude:search"[^>]*>\n?/, '').replace('<style>', () => head + '\n<style>')
  .replace('</body>', () => `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});</script></body>`);
fs.mkdirSync(path.join(out, 'music'), { recursive: true }); const tracks = fs.readdirSync('music').filter(f => f.endsWith('.mp3')); for (const f of tracks) fs.copyFileSync('music/' + f, path.join(out, 'music', f));
put('index.html', html); put('.nojekyll', '');
put('manifest.webmanifest', JSON.stringify({ name: 'Boost Rider', short_name: 'Boost Rider', start_url: './', scope: './', display: 'fullscreen', background_color: '#17606e', theme_color: '#17606e', icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }, null, 2));
const v = createHash('sha256').update(html).digest('hex').slice(0, 10);
put('sw.js', `// Fresh copy when online, saved copy when offline.
const C = 'boost-rider-${v}', F = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', ${tracks.map(f => `'music/${f}'`).join(', ')}];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('boost-rider-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./')))); });
`);
put('README.md', '# Boost Rider\n\nAn original arcade tunnel racer with 20 stages. Built game files only.\n\n**Play: https://asifsatt.github.io/boost-rider/**\n\nUses three.js (MIT) and Barlow Condensed (SIL Open Font License). Music is CC0 from OpenGameArt: MintoDog, hatmix, ansimuz, congusbongus, Alex McCulloch, Fupi.\n');
