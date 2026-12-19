// Generates web/apps.json from a local clone of clocteck/holocubic-apps.
// Only METADATA is emitted (app.info fields + file paths/sizes). No app code or assets are copied.
import fs from 'node:fs';
import path from 'node:path';

const clone = process.argv[2] || '../holocubic-apps';
const out = process.argv[3] || 'web/apps.json';
const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { apps: [] };
const prevStatus = new Map(prev.apps.map(a => [a.id, a.status]));
const prevNote = new Map(prev.apps.map(a => [a.id, a.note]));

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
    icon: info.icon || 'main.png',
    status: prevStatus.get(d) || 'untested',   // untested | ok | partial | unsupported
    note: prevNote.get(d) || '',
    files: walk(pkg).filter(f => f.p !== 'info.html'),
  });
}
fs.writeFileSync(out, JSON.stringify({
  source: 'https://github.com/clocteck/holocubic-apps',
  note: 'Metadata only. App code and assets are fetched at runtime from the original repository.',
  apps,
}, null, 1));
console.log(`wrote ${out}: ${apps.length} apps`);
