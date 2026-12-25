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
