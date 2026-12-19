// Generates web/apps.json from a local clone of clocteck/holocubic-apps.
// Only METADATA is emitted (app.info fields + file paths/sizes). No app code or assets are copied.
import fs from 'node:fs';
import path from 'node:path';

const clone = process.argv[2] || '../holocubic-apps';
const out = process.argv[3] || 'web/apps.json';
const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { apps: [] };
const prevStatus = new Map(prev.apps.map(a => [a.id, a.status]));
const prevNote = new Map(prev.apps.map(a => [a.id, a.note]));
const overrides = fs.existsSync('tools/overrides.json') ? JSON.parse(fs.readFileSync('tools/overrides.json', 'utf8')) : {};

function parseInfo(text) {
  const o = {};
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) o[m[1]] = m[2];
  }
  return o;
}
function walk(dir, base = '') {
  let r = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) r = r.concat(walk(path.join(dir, e.name), rel));
    else r.push({ p: rel, s: fs.statSync(path.join(dir, e.name)).size });
  }
  return r;
}

function detectLicense(pkg, entry) {
  try {   // SPDX tag in the entry script wins, else sniff a LICENSE file header
    const head = fs.readFileSync(path.join(pkg, entry), 'utf8').slice(0, 400);
    const m = head.match(/SPDX-License-Identifier:\s*([A-Za-z0-9.+-]+)/); if (m) return m[1];
  } catch { /* no entry */ }
  for (const f of fs.readdirSync(pkg)) if (/^licen[sc]e/i.test(f) && fs.statSync(path.join(pkg, f)).isFile()) {
    const t = fs.readFileSync(path.join(pkg, f), 'utf8').slice(0, 600);
    if (/GNU GENERAL PUBLIC LICENSE/i.test(t)) return /Version 3/.test(t) ? 'GPL-3.0' : 'GPL';
    if (/MIT License/i.test(t)) return 'MIT';
    if (/Apache License/i.test(t)) return 'Apache-2.0';
    return 'see LICENSE';
  }
  return '';
}
const apps = [];
for (const d of fs.readdirSync(clone).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))) {
  const pkg = path.join(clone, d, 'package');
  const infoPath = path.join(pkg, 'app.info');
  if (!fs.existsSync(infoPath)) continue;
  const info = parseInfo(fs.readFileSync(infoPath, 'utf8'));
  if ((info.kind || 'app') !== 'app') continue;          // skip launcher / services
  apps.push({
    id: d,
    dir: d,
    name: info.name_en || info.name || d,
    name_zh: info.name_zh_tw || info.name_zh_hant || info.name_zh || info.name_zh_cn || '',
    author: info.author || '',
    version: info.version || '',
    category: info.category || '',
    description: info.description_en || info.description || '',
    description_zh: info.description_zh_tw || info.description_zh || '',
    entry: info.entry || 'main.lua',
    license: detectLicense(pkg, info.entry || 'main.lua'),
    icon: info.icon || 'main.png',
    status: prevStatus.get(d) || 'untested',   // untested | ok | partial | unsupported
    note: prevNote.get(d) || '',
    files: walk(pkg).filter(f => f.p !== 'info.html'),
    ...(overrides[d] || {}),
  });
}
fs.writeFileSync(out, JSON.stringify({
  source: 'https://github.com/clocteck/holocubic-apps',
  note: 'Metadata only. App code and assets are fetched at runtime from the original repository.',
  apps,
}, null, 1));
console.log(`wrote ${out}: ${apps.length} apps`);
