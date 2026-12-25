#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
  --quiet      do not show what the program writes to standard output

To use it with a test runner: node --import because/register --test
`;

const argv = process.argv.slice(2);
const opts = { asks: [], steps: 12 };
const wrong = t => { process.stderr.write(`because: ${t}\n\nbecause --help lists what it can do.\n`); process.exit(2); };
// One option at position i; returns the position of the last thing it used, or -1 if this is no option.
function option(i) {
  const [a, given] = argv[i].startsWith('--') && argv[i].includes('=') ? [argv[i].slice(0, argv[i].indexOf('=')), argv[i].slice(argv[i].indexOf('=') + 1)] : [argv[i], undefined];
  const value = what => { if (given !== undefined) return given; if (i + 1 >= argv.length) wrong(`${a} needs ${what}`); return argv[++i]; };
  const number = (what, least) => { const t = value(what); if (!/^\d+$/.test(t) || +t < least) wrong(`${a} needs ${what}, not ${t}`); return +t; };
  if (a === '--why' || a === '-w') opts.asks.push({ why: value('a text that the program printed') });
  else if (a === '--at') { const at = value('a line number, FILE:LINE or LINE:NAME'); if (!/^(?:.*?\D.*?:)?\d+(?::.*)?$/.test(at)) wrong(`--at needs a line number, FILE:LINE or LINE:NAME, not ${at}`); opts.asks.push({ at }); } else if (a === '--steps') opts.steps = number('a number of steps', 1);
  else if (a === '--port') opts.port = number('a port number', 0);
  else if (a === '--when') opts.when = true;
  else if (a === '--deps') opts.deps = true;
  else if (a === '--json') opts.json = true;
  else if (a === '--quiet' || a === '-q') opts.quiet = true;
  else if (a === '--help' || a === '-h') { process.stdout.write(HELP); process.exit(0); } else if (a === '--version') { process.stdout.write(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version + '\n'); process.exit(0); } else return -1;
  return i;
}
let i = 0;
for (; i < argv.length && argv[i].startsWith('-'); i++) { const k = option(i); if (k < 0) wrong(`there is no option ${argv[i]}`); i = k; }
if (i >= argv.length) { if (argv.length) wrong('which program?'); process.stdout.write(HELP); process.exit(0); }

const entry = path.resolve(argv[i]);
if (!fs.existsSync(entry)) { process.stderr.write(`because: there is no file ${argv[i]}\n`); process.exit(2); }
if (fs.statSync(entry).isDirectory() || /\.html?$/i.test(entry)) {
  for (let k = i + 1; k < argv.length; k++) { const l = option(k); if (l < 0) wrong(`there is no option ${argv[k]}`); k = l; }
  const { serve } = await import('../src/node/serve.mjs');
  const dir = fs.statSync(entry).isDirectory();
  const { port } = await serve(dir ? entry : path.dirname(entry), { port: opts.port || 0, deps: opts.deps });
  process.stdout.write(`http://localhost:${port}/${dir ? '' : encodeURIComponent(path.basename(entry))}\n\nOpen this in a browser. Hold Alt and click on anything, or press "Ask why". Ctrl+C stops.\n`);
  await new Promise(() => { /* until it is stopped */ });
}
// The program gets a process of its own, so that it is the main module there, with the arguments it expects, and with a
// larger stack: rewritten calls need about nine times as much.
const flags = [...process.execArgv];
const kb = stackLimit();
if (kb) flags.push(`--stack-size=${kb}`);
flags.push('--require', fileURLToPath(new URL('../src/node/start.cjs', import.meta.url)));
const child = spawn(process.execPath, [...flags, entry, ...argv.slice(i + 1)], { stdio: 'inherit', env: { ...process.env, BECAUSE_ASK: JSON.stringify({ ...opts, flags: process.execArgv }) } });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { if (s !== 'SIGINT') child.kill(s); }); // Ctrl+C reaches both by itself
child.on('error', e => { process.stderr.write(`because: could not start Node: ${e.message}\n`); process.exit(1); });
child.on('exit', (code, signal) => { if (signal) { process.removeAllListeners(signal); process.kill(process.pid, signal); } else process.exit(code); });

// How much stack can be used without running into the limit of the operating system, in kB
function stackLimit() {
  if (process.platform === 'darwin') return 7000;
  if (process.platform !== 'linux') return 0;
  try {
    const soft = /^Max stack size\s+(\S+)/m.exec(fs.readFileSync('/proc/self/limits', 'utf8'))[1];
    const all = soft === 'unlimited' ? 64e6 : +soft;
    return all >= 4e6 ? Math.floor(Math.min(all, 64e6) / 1024) - 700 : 0;
  } catch { return 0; }
}
