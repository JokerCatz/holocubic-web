// Runs one HoloCubic Lua app inside the browser (wasmoon = Lua 5.4 in WebAssembly).
import { Scene, CONSTANTS } from './lvgl.js';
import { VFS, toB64 } from './vfs.js';
import { Mic } from './mic.js';

export class Runtime {
  constructor({ canvas, base, apps, onExit, onLaunch, onLog }) {
    this.apps = apps; this.onExit = onExit; this.onLaunch = onLaunch; this.onLog = onLog;
    this.scene = new Scene(canvas);
    this.vfs = new VFS(base);
    this.factory = new globalThis.wasmoon.LuaFactory(new URL('./vendor/glue.wasm', import.meta.url).href);
    this.lua = null; this.running = false; this.token = 0; this.mic = new Mic();
    this.timers = new Map(); this.nextTimer = 1;
    this.resetDiag();
  }
  resetDiag() { this.diag = { errors: [], logs: [], missing: {}, frames: 0 }; this.scene.missing = this.diag.missing; }

  async launch(id, onProgress, variant) {
    this.stop();
    const app = this.apps.find(a => a.id === id);
    if (!app) throw new Error('unknown app ' + id);
    const token = ++this.token;
    this.resetDiag(); this.scene.reset();
    this.vfs.mount(app);
    this.vfs.stats = { netSync: 0, netAsync: 0, bytes: 0, failed: [] };
    const v = (app.variants || []).find(x => x.id === variant) || (app.variants || [])[0];
    for (const [f, text] of Object.entries(v?.files || {})) this.vfs.write(`/sd/apps/${app.id}/${f}`, text);   // per-variant settings seed (our own metadata)
    for (const f of v?.remove || []) this.vfs.remove(`/sd/apps/${app.id}/${f}`);
    this.scene.setImages(await this.vfs.prefetch(onProgress, v?.prefetch || []));
    if (token !== this.token) return;
    this.app = app;
    const lua = this.lua = await this.factory.createEngine();
    const set = (n, f) => lua.global.set('__js_' + n, f);
    const alive = () => token === this.token;
    for (const [k, v] of Object.entries(CONSTANTS)) lua.global.set(k, v);
    for (const [k, f] of Object.entries(this.scene.api())) lua.global.set(k, (...a) => { try { return f(...a); } catch (e) { this.err(`${k}: ${e.message}`); } });
    set('log', (s) => { if (this.diag.logs.length < 200) this.diag.logs.push(String(s)); this.onLog?.(String(s)); });
    set('report', (s) => this.err(s));
    set('missing', (n) => { this.diag.missing[n] = (this.diag.missing[n] || 0) + 1; });
    set('now', () => performance.now() - this.t0);
    set('exit', () => queueMicrotask(() => { if (alive()) this.onExit?.(); }));
    set('launch', (id2) => queueMicrotask(() => { if (alive()) this.onLaunch?.(id2); }));
    set('read', (p) => this.vfs.read(p));
    set('readb64', (p) => this.vfs.readB64(p));
    set('mic_start', () => true);                 // the I2S port always exists (virtual silence when no real mic)
    set('mic_read', (n) => toB64(this.mic.read(n)));
    set('mic_stop', () => {});
    set('write', (p, s) => this.vfs.write(p, s));
    set('exists', (p) => this.vfs.exists(p));
    set('stat', (p) => this.vfs.stat(p));
    set('listdir', (d) => this.vfs.listdir(d));
    set('remove', (p) => this.vfs.remove(p));
    set('rename', (a, b) => this.vfs.rename(a, b));
    set('rand_seed', () => {});
    set('localtime', () => JSON.stringify(this.cal(new Date())));
    set('epoch2cal', (s) => JSON.stringify(this.cal(new Date(s * 1000))));
    set('tmr_start', (ms, auto, fn) => {
      const h = this.nextTimer++;
      const fire = () => { if (!alive() || !this.timers.has(h)) return; if (!auto) this.timers.delete(h); try { fn(); } catch (e) { this.err('timer: ' + e.message); } if (auto && this.timers.has(h)) this.timers.set(h, setTimeout(fire, ms)); };
      this.timers.set(h, setTimeout(fire, ms)); return h;
    });
    set('tmr_stop', (h) => { clearTimeout(this.timers.get(h)); this.timers.delete(h); });
    set('http', (method, url, headersJson, body, timeout, cb) => {
      // Browsers forbid some headers and a non-simple one triggers a CORS preflight that most APIs reject: keep only safe ones.
      const init = { method, headers: {} };
      try { for (const [k, v] of Object.entries(JSON.parse(headersJson || '{}'))) if (['accept', 'accept-language', 'content-type'].includes(k.toLowerCase())) init.headers[k] = String(v); } catch { /* ignore */ }
      if (method !== 'GET' && body) init.body = body;
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), Math.min(timeout || 20000, 30000)); init.signal = ac.signal;
      fetch(url, init).then(async r => { const t = await r.text(); clearTimeout(to); if (alive()) cb(r.status, t); }).catch(() => { clearTimeout(to); if (alive()) cb(-1, ''); });
    });
    lua.global.set('__APP', { id: app.id, dir: app.dir, entry: app.entry, name: app.name });
    this.t0 = performance.now();
    try {
      await lua.doString(await (await fetch(new URL('./prelude.lua', import.meta.url))).text());
      if (v?.pre) await lua.doString(v.pre);          // variant hook: seeds the app's own settings via its own modules
      this.running = true;
      this.loop(token);
      await lua.doString(`__run("/sd/apps/${app.id}/${app.entry}")`);
    } catch (e) { this.err('entry: ' + (e.message || e)); }
  }

  cal(d) {
    const start = new Date(d.getFullYear(), 0, 0);
    return { year: d.getFullYear(), mon: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), min: d.getMinutes(), sec: d.getSeconds(),
      wday: d.getDay() + 1, yday: Math.floor((d - start) / 864e5), dst: 0 };
  }
  err(m) { if (this.diag.errors.length < 50) this.diag.errors.push(m); console.error('[lua]', m); }

  loop(token) {
    const step = () => {
      if (token !== this.token || !this.running) return;
      try { this.lua.global.get('__tick')?.(performance.now() - this.t0); } catch (e) { this.err('tick: ' + e.message); }
      this.scene.render(); this.diag.frames++;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  key(code, evt) { if (this.running) try { this.lua.global.get('__key_event')?.(code, evt); } catch (e) { this.err('key: ' + e.message); } }
  accel(x, y, z) { if (this.running) try { this.lua.global.get('__accel_event')?.(x, y, z); } catch (e) { this.err('accel: ' + e.message); } }
  // Tap the device: two short acceleration impulses, exactly what the original shake detector looks for.
  tap() {
    const seq = [[0, 1.7], [110, 1.0], [220, 1.7], [330, 1.0]];
    for (const [t, g] of seq) setTimeout(() => this.accel(0, 0, g), t);
  }
  shake() { for (let i = 0; i < 10; i++) setTimeout(() => this.accel(i % 2 ? 0.1 : 1.9, 0, 1), i * 90); setTimeout(() => this.accel(0, 0, 1), 950); }
  clap() { this.mic.clap(); }
  imu(roll, pitch) { if (this.running) try { this.lua.global.get('__imu_event')?.(roll, pitch); } catch (e) { this.err('imu: ' + e.message); } }

  stop() {
    this.token++; this.running = false;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    try { this.lua?.global.close(); } catch { /* already closed */ }
    this.lua = null;
  }
}
