// Bundles the game into one offline HTML file, for the web and for the iOS app.
import { build } from 'esbuild'; import fs from 'fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minifySyntax: true, minifyWhitespace: true, format: 'iife', target: 'safari16.4', write: false, legalComments: 'inline' })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const face = (w, i) => `@font-face{font-family:"Barlow Condensed";font-weight:${w};font-style:${i ? 'italic' : 'normal'};src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-${i ? 'italic' : 'normal'}.woff2`).toString('base64')}) format("woff2")}`;
const css = face(500) + face(700) + face(800, 1) + fs.readFileSync('src/style.css', 'utf8');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
for (const d of ['dist', 'ios/StarLighter']) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(`${d}/${d === 'dist' ? 'index' : 'game'}.html`, html); }
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
