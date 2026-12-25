// Runs before the program that `because app.js` was asked about, in the program's own process.

import fs from 'node:fs';
import path from 'node:path';
import { install } from './hook.mjs';
import { answer } from './ask.mjs';

const opts = JSON.parse(process.env.BECAUSE_ASK || '{}');
delete process.env.BECAUSE_ASK;
// what the program starts itself should start as it always does
process.execArgv.splice(0, process.execArgv.length, ...(opts.flags || []));

if (opts.quiet) process.stdout.write = (x, e, cb) => { const f = typeof e === 'function' ? e : cb; if (f) f(); return true; };
const entry = process.argv[1] || '';
// a test runner prints the stack of an error itself, so that is where the story has to be
const tool = entry.includes(`${path.sep}node_modules${path.sep}`);
const api = install({ deps: opts.deps, entry, stacks: tool });
let asked = false;
if (opts.asks && opts.asks.length) process.on('exit', () => {
  if (asked) return;
  asked = true;
  for (const [f, why] of api.skipped) fs.writeSync(2, `because: could not follow ${api.name({ name: f })}: ${why}\n`);
  let ok = true;
  for (const a of opts.asks) { const r = answer(api, a, opts); ok = ok && r.found; writeAll(1, r.text); }
  if (!ok && !process.exitCode) process.exitCode = 1;
});
function writeAll(fd, text) { let b = Buffer.from(text); while (b.length) { try { b = b.subarray(fs.writeSync(fd, b)); } catch (e) { if (e.code !== 'EAGAIN') throw e; } } }
