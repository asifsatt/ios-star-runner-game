// Bundles the game into one offline HTML file, for the web and for the iOS app.
import { build } from 'esbuild'; import fs from 'fs';
const loops = JSON.parse(fs.readFileSync('music/loops.json', 'utf8'));
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minifySyntax: true, minifyWhitespace: true, format: 'iife', target: 'safari16.4', write: false, legalComments: 'inline', plugins: [{ name: 'loops', setup: b => b.onLoad({ filter: /audio\.js$/ }, a => ({ contents: fs.readFileSync(a.path, 'utf8').replace('/*LOOPS*/{}', JSON.stringify(loops)) })) }] })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const face = (w, i) => `@font-face{font-family:"Barlow Condensed";font-weight:${w};font-style:${i ? 'italic' : 'normal'};src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-${i ? 'italic' : 'normal'}.woff2`).toString('base64')}) format("woff2")}`;
const css = face(500) + face(700) + face(800, 1) + fs.readFileSync('src/style.css', 'utf8');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
// `lean` fetches music from a folder beside the page; the packed page carries it inside.
const packed = html.replace('</body>', () => Object.keys(loops).map(n => `<script type="text/plain" id="music-${n}">${fs.readFileSync(`music/${n}.mp3`).toString('base64')}</script>`).join('\n') + '\n</body>');
if (packed === html) throw Error('no </body> to pack music into');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/lean.html', html);
for (const d of ['dist', 'ios/BoostRider']) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(`${d}/${d === 'dist' ? 'index' : 'game'}.html`, packed); }
console.log('built', (html.length / 1024).toFixed(0) + ' KB, with music ' + (packed.length / 1048576).toFixed(1) + ' MB');
