// Puts the page together: node build.mjs [path to esbuild]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { build } = await import(process.env.ESBUILD || 'esbuild');
const docs = path.join(here, 'docs'), web = path.join(here, 'web');
const read = f => fs.readFileSync(path.join(web, 'programs', f), 'utf8');

const programs = [
  { id: 'meadow', name: 'A meadow', file: 'meadow.js', kind: 'canvas', hint: 'Point at a petal, a star or the moon. It works the other way round too: point at a number in the code, and see what it had a part in.' },
  { id: 'receipt', name: 'A till with a bug', file: 'receipt.js', kind: 'text', hint: 'Click on the NaN.' },
  { id: 'bricks', name: 'A game with two bugs', file: 'bricks.js', kind: 'canvas', hint: 'Two things are wrong here: the score, and one brick that never breaks. Click on them.', use: 'Play with the arrow keys. Press Escape to ask again.' },
  { id: 'chart', name: 'A chart with a bug', file: 'chart.js', kind: 'canvas', hint: 'July has left the chart, and “Best month” is wrong. Click on the number, or drag the slider to see the chart being painted.' },
  { id: 'letter', name: 'A page with bugs', file: 'orders.html', kind: 'html', size: [640, 400], hint: 'Click on a word that looks wrong.' },
  { id: 'shop', name: 'A React app with a bug', file: 'shop.html', kind: 'html', size: [640, 400], hint: 'The sum is wrong. Click on it: the answer goes straight through React, to the line in the shop that is to blame.' },
  { id: 'yours', name: 'Your program', file: 'program.js', kind: 'canvas', hint: 'Change the code, and the program starts again.' },
].map(p => ({ ...p, code: read({ orders: 'letter.html', program: 'blank.js' }[p.file.split('.')[0]] || p.file) }));

fs.mkdirSync(docs, { recursive: true });
const common = { bundle: true, minify: true, logLevel: 'warning', target: 'es2022' };
await build({ ...common, entryPoints: [path.join(here, 'src/web/entry.js')], format: 'iife', globalName: 'Because', outfile: path.join(docs, 'because.js'), banner: { js: '"use strict";/* because, MIT; contains acorn, MIT, (C) Marijn Haverbeke and others */' } });
await build({ ...common, entryPoints: [path.join(here, 'src/web/page.js')], format: 'iife', outfile: path.join(docs, 'page.js'), loader: { '.css': 'text' }, banner: { js: '"use strict";/* because, MIT; contains acorn, MIT, (C) Marijn Haverbeke and others */' } });
await build({
  ...common, entryPoints: [path.join(web, 'app.js')], format: 'esm', outfile: path.join(docs, 'app.js'),
  plugins: [{ name: 'programs', setup(b) { b.onResolve({ filter: /\/programs\.js$/ }, () => ({ path: 'programs', namespace: 'p' })); b.onLoad({ filter: /.*/, namespace: 'p' }, () => ({ contents: `export const programs = ${JSON.stringify(programs)}`, loader: 'js' })); } }],
});
fs.copyFileSync(path.join(web, 'style.css'), path.join(docs, 'style.css'));
let html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const terms = path.join(web, 'terms.json');
if (fs.existsSync(terms)) for (const [id, t] of Object.entries(JSON.parse(fs.readFileSync(terms, 'utf8')))) html = html.replace(`id="${id}"></pre>`, `id="${id}">${t.replace(/\$/g, '$$$$')}</pre>`);
fs.writeFileSync(path.join(docs, 'index.html'), html);
for (const f of ['because.js', 'page.js', 'app.js', 'style.css']) console.log(f, (fs.statSync(path.join(docs, f)).size / 1024).toFixed(0) + ' kB');
