#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { install } from '../src/node/hook.mjs';
import { answer } from '../src/node/ask.mjs';

const HELP = `because: run a JavaScript or TypeScript program, then ask it why

  because app.js [its arguments]        run it; if it crashes, say where the bad value came from
  because --why NaN app.js              why did it print NaN?
  because --why "Total: 0" app.js       the same for any text it printed
  because --at 12 app.js                what did line 12 do, and with which values? Or why did it never run?
  because --at lib/cart.js:12 app.js    the same for another file
  because --at 12:total app.js          only the expression or variable \`total\`
  because index.html                    serve a web page; hold Alt and click on anything in it

  --steps N    tell at most N steps (default 12)
  --when       also say which conditions and calls led there
  --deps       look inside node_modules too
  --json       answer as JSON
  --port N     for web pages: the port to use
  --quiet      do not show what the program prints

To use it with a test runner: node --import because/register --test
`;

const argv = process.argv.slice(2);
const opts = { asks: [], steps: 12 };
let i = 0;
for (; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--why' || a === '-w') opts.asks.push({ why: argv[++i] });
  else if (a.startsWith('--why=')) opts.asks.push({ why: a.slice(6) });
  else if (a === '--at') opts.asks.push({ at: argv[++i] });
  else if (a.startsWith('--at=')) opts.asks.push({ at: a.slice(5) });
  else if (a === '--steps') opts.steps = +argv[++i] || 12;
  else if (a === '--port') opts.port = +argv[++i] || 0;
  else if (a === '--when') opts.when = true;
  else if (a === '--deps') opts.deps = true;
  else if (a === '--json') opts.json = true;
  else if (a === '--quiet' || a === '-q') opts.quiet = true;
  else if (a === '--help' || a === '-h') { process.stdout.write(HELP); process.exit(0); } else if (a === '--version') { process.stdout.write(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version + '\n'); process.exit(0); } else if (a.startsWith('-')) { process.stderr.write(`because: unknown option ${a}\n\n${HELP}`); process.exit(2); } else break;
}
if (i >= argv.length) { process.stdout.write(HELP); process.exit(argv.length ? 2 : 0); }

const entry = path.resolve(argv[i]);
if (!fs.existsSync(entry)) { process.stderr.write(`because: there is no file ${argv[i]}\n`); process.exit(2); }
if (fs.statSync(entry).isDirectory() || /\.html?$/i.test(entry)) {
  const { serve } = await import('../src/node/serve.mjs');
  const dir = fs.statSync(entry).isDirectory();
  const { port } = await serve(dir ? entry : path.dirname(entry), { port: opts.port || 0, deps: opts.deps });
  process.stdout.write(`http://localhost:${port}/${dir ? '' : encodeURIComponent(path.basename(entry))}\n\nOpen this in a browser. Hold Alt and click on anything, or press "Ask why". Ctrl+C stops.\n`);
  await new Promise(() => { /* until it is stopped */ });
}
process.argv = [process.argv[0], entry, ...argv.slice(i + 1)];

if (opts.quiet) process.stdout.write = (x, e, cb) => { const f = typeof e === 'function' ? e : cb; if (f) f(); return true; };
const api = install({ deps: opts.deps });
let asked = false;
process.on('exit', () => {
  if (asked || !opts.asks.length) return;
  asked = true;
  for (const [f, why] of api.skipped) fs.writeSync(2, `because: could not follow ${api.name({ name: f })}: ${why}\n`);
  let ok = true;
  for (const a of opts.asks) { const r = answer(api, a, opts); ok = ok && r.found; writeAll(1, r.text); }
  if (!ok && !process.exitCode) process.exitCode = 1;
});
function writeAll(fd, text) { let b = Buffer.from(text); while (b.length) { try { b = b.subarray(fs.writeSync(fd, b)); } catch (e) { if (e.code !== 'EAGAIN') throw e; } } }
await import(pathToFileURL(entry).href);
