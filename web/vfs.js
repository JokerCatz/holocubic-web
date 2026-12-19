// Virtual SD card: /sd/apps/<id>/... is served from the ORIGINAL repository at runtime (nothing is bundled here).
// Writes go to an in-memory overlay persisted in localStorage.
const IMG = /\.(png|jpe?g|bmp|gif|webp)$/i;
const TEXT = /\.(lua|json|txt|cfg|ini|csv|info|md)$/i;
const BIN_PREFETCH = /\.(pak|bin)$/i;          // sprite packs / fonts-like blobs, prefetched when small
const MAX_TEXT = 400 * 1024;
const MAX_IMG = 3 * 1024 * 1024;

export function toB64(u) {
  let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

export class VFS {
  constructor(base) {
    this.base = base.endsWith('/') ? base : base + '/';
    this.app = null;
    this.cache = new Map();     // sd path -> string (text)
    this.overlay = new Map();   // sd path -> string (written by the app)
    this.removed = new Set();
    this.stats = { netSync: 0, netAsync: 0, bytes: 0, failed: [] };
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('hcw:')) this.overlay.set(k.slice(4), localStorage.getItem(k)); } } catch { /* storage unavailable */ }
  }

  mount(app) {
    this.app = app;
    this.root = `/sd/apps/${app.id}`.toLowerCase();
    this.rootActual = `/sd/apps/${app.id}`;
    this.manifest = new Map();      // lowercase path -> size
    this.actual = new Map();        // lowercase path -> real relative path in the repo
    for (const f of app.files) { const k = `${this.root}/${f.p}`.toLowerCase(); this.manifest.set(k, f.s); this.actual.set(k, f.p); }
    this.dirs = new Set();
    for (const p of this.manifest.keys()) { let d = p; while ((d = d.slice(0, d.lastIndexOf('/'))) && d.length >= this.root.length) this.dirs.add(d); }
    this.dirs.add(this.root);
    this.cache.clear(); this.bcache = new Map();
  }

  norm(p) {
    if (typeof p !== 'string') return '';
    p = p.replace(/^S:/, '/sd').replace(/\\/g, '/');
    if (!p.startsWith('/')) p = '/sd/' + p;
    const out = [];
    for (const seg of p.split('/')) { if (seg === '' || seg === '.') continue; if (seg === '..') out.pop(); else out.push(seg); }
    return ('/' + out.join('/')).toLowerCase();       // FAT on the SD card is case-insensitive
  }
  url(sdPath) {
    const rel = this.actual.get(sdPath) ?? sdPath.slice(this.root.length + 1);
    return this.base + encodeURIComponent(this.app.dir) + '/package/' + rel.split('/').map(encodeURIComponent).join('/');
  }

  // include: extra directories (relative to the package) that are normally lazy but wanted for this variant
  async prefetch(onProgress, include = []) {
    const imgs = new Map();
    const jobs = [];
    const lazy = (this.app.lazy || []).map(d => `${this.root}/${d}/`.toLowerCase());
    const want = include.map(d => `${this.root}/${d}/`.toLowerCase());
    for (const [p, size] of this.manifest) {
      if (lazy.some(l => p.startsWith(l)) && !want.some(w => p.startsWith(w))) continue;
      if (IMG.test(p) && size <= MAX_IMG) jobs.push({ p, kind: 'img' });
      else if (TEXT.test(p) && size <= MAX_TEXT) jobs.push({ p, kind: 'text' });
      else if (BIN_PREFETCH.test(p) && size <= MAX_TEXT) jobs.push({ p, kind: 'bin' });
    }
    let done = 0;
    const run = async (j) => {
      try {
        const r = await fetch(this.url(j.p));
        if (!r.ok) throw new Error(r.status);
        this.stats.netAsync++;
        if (j.kind === 'text') { const t = await r.text(); this.stats.bytes += t.length; this.cache.set(j.p, t); }
        else if (j.kind === 'bin') { const u = new Uint8Array(await r.arrayBuffer()); this.stats.bytes += u.length; this.bcache.set(j.p, toB64(u)); }
        else { const b = await r.blob(); this.stats.bytes += b.size; imgs.set(j.p, await createImageBitmap(b)); }
      } catch (e) { this.stats.failed.push(j.p + ': ' + e.message); }
      onProgress?.(++done, jobs.length);
    };
    const q = [...jobs];
    await Promise.all(Array.from({ length: 8 }, async () => { while (q.length) await run(q.shift()); }));
    return imgs;
  }

  // Binary-safe read: returns base64 (JS<->Lua strings are UTF-8, so raw bytes cannot cross the boundary directly).
  readB64(p) {
    p = this.norm(p);
    if (this.removed.has(p)) return undefined;
    if (this.overlay.has(p)) return toB64(new TextEncoder().encode(this.overlay.get(p)));
    if (this.bcache.has(p)) return this.bcache.get(p);
    if (!this.manifest.has(p)) return undefined;
    try {
      const x = new XMLHttpRequest(); x.open('GET', this.url(p), false); x.overrideMimeType('text/plain; charset=x-user-defined'); x.send();
      this.stats.netSync++;
      if (x.status !== 200) return undefined;
      const t = x.responseText, u = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i) & 255;
      const b = toB64(u); this.bcache.set(p, b); return b;
    } catch (e) { this.stats.failed.push(p + ': ' + e.message); return undefined; }
  }

  exists(p) { p = this.norm(p); return !this.removed.has(p) && (this.overlay.has(p) || this.manifest.has(p) || this.dirs.has(p) || p === '/sd' || p === '/sd/apps'); }
  isDir(p) { p = this.norm(p); return this.dirs.has(p) || p === '/sd' || p === '/sd/apps'; }
  stat(p) {
    p = this.norm(p); if (!this.exists(p)) return undefined;
    const dir = this.isDir(p);
    return JSON.stringify({ name: p.slice(p.lastIndexOf('/') + 1), size: dir ? 0 : (this.overlay.get(p)?.length ?? this.manifest.get(p) ?? 0), is_dir: dir, isdir: dir, mode: dir ? 'dir' : 'file' });
  }
  listdir(d) {
    d = this.norm(d || '/sd'); const out = new Map();
    const add = (p, size, dir, shown) => { if (!p.startsWith(d + '/')) return; const rest = p.slice(d.length + 1); const lc = rest.split('/')[0];
      if (!lc || this.removed.has(p)) return; const isDir = dir || rest.includes('/');
      const name = shown ? shown.slice(d.length + 1).split('/')[0] : lc; out.set(lc, { name, size: isDir ? 0 : size, is_dir: isDir, isdir: isDir }); };
    for (const [p, s] of this.manifest) add(p, s, false, `${this.rootActual}/${this.actual.get(p)}`);
    for (const [p, s] of this.overlay) add(p, s.length, false);
    if (d === '/sd') out.set('apps', { name: 'apps', size: 0, is_dir: true, isdir: true });
    if (d === '/sd/apps') out.set(this.app.id, { name: this.app.id, size: 0, is_dir: true, isdir: true });
    return JSON.stringify([...out.values()]);
  }
  read(p) {
    p = this.norm(p);
    if (this.removed.has(p)) return undefined;
    if (this.overlay.has(p)) return this.overlay.get(p);
    if (this.cache.has(p)) return this.cache.get(p);
    if (!this.manifest.has(p)) return undefined;
    try {                                     // lazy synchronous fetch for anything not prefetched
      const x = new XMLHttpRequest(); x.open('GET', this.url(p), false); x.send();
      this.stats.netSync++;
      if (x.status !== 200) return undefined;
      this.cache.set(p, x.responseText); return x.responseText;
    } catch (e) { this.stats.failed.push(p + ': ' + e.message); return undefined; }
  }
  write(p, s) {
    p = this.norm(p); this.removed.delete(p); this.overlay.set(p, s);
    try { localStorage.setItem('hcw:' + p, s); } catch { /* quota */ }
    return true;
  }
  remove(p) { p = this.norm(p); this.overlay.delete(p); this.removed.add(p); try { localStorage.removeItem('hcw:' + p); } catch { /* */ } return true; }
  rename(a, b) { const s = this.read(a); if (s === undefined) return false; this.write(b, s); this.remove(a); return true; }
}
