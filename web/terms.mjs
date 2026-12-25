// Runs the examples and writes down what the terminal shows, for the page: node web/terms.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../examples/', import.meta.url)), bin = fileURLToPath(new URL('../bin/because.mjs', import.meta.url));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TAG = { 1: '<b>', 2: '<span class="dim">', 31: '<span class="odd">', 36: '<span class="val">', 22: '</>', 39: '</>', 90: '<span class="dim">' };
function html(s) {
  const open = [];
  return esc(s).replace(/\x1b\[(\d+)m/g, (m, n) => { // eslint-disable-line no-control-regex
    const t = TAG[n];
    if (!t) return '';
    if (t !== '</>') { open.push(t.startsWith('<b') ? '</b>' : '</span>'); return t; }
    return open.pop() || '';
  });
}
export function shot(args) {
  const r = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, FORCE_COLOR: '1' } });
  const out = (r.stdout + r.stderr).replace(new RegExp(`file://${cwd}`, 'g'), '').replaceAll(`file://${cwd.slice(0, 24)}`, 'file:///home/you/').trimEnd();
  return `<span class="cmd">$ because ${args.map(esc).join(' ')}</span>\n${html(out)}`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('terms.json', import.meta.url), JSON.stringify({ term1: shot(['users.js']), term2: shot(['--why', 'NaN', 'report.js']) }, null, 1) + '\n');
