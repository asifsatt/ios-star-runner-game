// The Home Screen app must pick up a new version by itself, and never in the middle of a race. Usage: node test/update.mjs <site folder>
import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const dir = process.argv[2], ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) process.exitCode = 1; }; let ver = 'one';
const type = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f.endsWith('/')) f += 'index.html'; let b; try { b = fs.readFileSync(path.join(dir, f)); } catch { r.writeHead(404); return r.end(); }
  if (f.endsWith('index.html')) b = Buffer.from(b.toString().replace(/Version [^']*/, 'Version ' + ver)); if (f.endsWith('sw.js')) b = Buffer.from(b + '\n// ' + ver); r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain', 'cache-control': 'max-age=600' }); r.end(b); }).listen(0);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 390, height: 664 } })).newPage(), url = `http://localhost:${srv.address().port}/`;
const label = () => p.evaluate(() => document.querySelector('#ver').textContent), wake = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))), until = async (f, t = 15000) => { for (const e = Date.now() + t; Date.now() < e;) { if (await f().catch(() => false)) return true; await p.waitForTimeout(250); } return false; };
await p.goto(url); await until(() => p.evaluate(() => !!navigator.serviceWorker.controller)); await p.reload(); await p.waitForTimeout(500); ok('title shows the version', await label() === 'Version one');
await p.evaluate(() => { window.mark = 1; __bl.start(0); }); ver = 'two'; await wake(); await p.waitForTimeout(5000); ok('a race is not interrupted', await p.evaluate(() => window.mark === 1 && __bl.race.state !== 'fail'));
await p.evaluate(() => { document.querySelector('#quit').click(); }); ok('back at the menu, the new version loads by itself', await until(async () => await label() === 'Version two'));
await p.waitForTimeout(3000); ok('and it settles, with no reload loop', await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return performance.now() > 2500 && !!n; }));
await b.close(); srv.close();
