import { Runtime } from './runtime.js';
import { t, tr, setLang, getLang } from './i18n.js';

const q = new URLSearchParams(location.search);
const DEFAULT_SRC = 'https://raw.githubusercontent.com/clocteck/holocubic-apps/main/';
const SRC = q.get('src') || DEFAULT_SRC;
const $ = (s) => document.querySelector(s);
const K = { LEFT: 1, RIGHT: 2, UP: 3, DOWN: 4, HOME: 5 };
const E = { START: 1, SHORT: 2, LONG_START: 3, LONG_REPEAT: 4, LONG_END: 5 };

const data = await (await fetch('apps.json')).json();
const rt = new Runtime({
  canvas: $('#screen'), base: SRC, apps: data.apps,
  onExit: () => go(''), onLaunch: (id) => go(id),
});
window.__hc = { rt, diag: () => rt.diag, vfs: () => rt.vfs.stats };

const iconUrl = (a) => `${SRC.replace(/\/?$/, '/')}${encodeURIComponent(a.dir)}/package/${encodeURIComponent(a.icon)}`;

function renderList() {
  const showAll = $('#show-all').checked;
  $('#apps').replaceChildren(...data.apps.filter(a => showAll || a.status === 'ok' || a.status === 'partial').map(a => {
    const b = document.createElement('button'); b.className = 'card';
    b.innerHTML = `<img loading="lazy" alt="" src="${iconUrl(a)}"><b></b><small></small><span class="badge ${a.status}">${t(a.status)}</span>`;
    b.querySelector('b').textContent = tr(a.names);
    b.querySelector('small').textContent = a.author ? `${a.names.en} · ${a.author}` : a.names.en;
    if (a.note) b.title = tr(a.note);
    b.onclick = () => go(a.id);
    return b;
  }));
}
$('#show-all').onchange = renderList;

function showList() {
  rt.stop(); cur = ''; shown = null;
  $('#play-view').hidden = true; $('#list-view').hidden = false;
}

// ---- share links:  #/<app>  or  #/<app>/<variant>   (app id is case-insensitive)
let cur = '';
const findApp = (id) => data.apps.find(a => a.id.toLowerCase() === String(id).toLowerCase());
function parseHash() {
  const [id, variant] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return { id: id || '', variant: variant || '' };
}
function hashFor(id, variant) {
  const a = findApp(id);
  const v = a?.variants?.length && variant && variant !== a.variants[0].id ? '/' + encodeURIComponent(variant) : '';
  return a ? '#/' + encodeURIComponent(a.id) + v : '';
}
function go(id, variant) {            // user-initiated navigation: updates the URL (so Back works), router does the rest
  const h = hashFor(id, variant);
  if (h === (location.hash || '')) return route();
  if (h) location.hash = h; else history.pushState(null, '', location.pathname + location.search), route();
}
function route() {
  const { id, variant } = parseHash();
  const a = id && findApp(id);
  if (!a) return cur ? showList() : undefined;
  const v = a.variants?.some(x => x.id === variant) ? variant : '';
  const key = a.id + '/' + v;
  if (key === cur) return;
  cur = key; play(a.id, v || undefined);
}
addEventListener('hashchange', route);
$('#share').onclick = async () => {
  const url = location.href;
  try { if (navigator.share) await navigator.share({ title: document.title, url }); else { await navigator.clipboard.writeText(url); $('#share').textContent = t('copied'); setTimeout(() => ($('#share').textContent = t('share')), 1500); } } catch { /* cancelled */ }
};
let shown = null;     // the app currently on the play page (so a language change can re-render its texts)
function renderPlayMeta() {
  const a = shown?.app; if (!a) return;
  $('#title').textContent = tr(a.names);
  const sel = $('#variant');
  if (a.variants?.length) { for (const o of sel.options) o.textContent = tr(a.variants.find(v => v.id === o.value)?.label); }
  const cr = $('#credit'); cr.textContent = '';
  cr.append(`${t('by', { author: a.author || 'ClocTeck' })} · ${a.license || t('noLicense')}${a.credit ? ' · ' + tr(a.credit) : ''} · `);
  cr.append(Object.assign(document.createElement('a'), { href: `${data.source}/tree/main/${encodeURIComponent(a.dir)}`, textContent: t('source'), target: '_blank', rel: 'noopener' }));
}
async function play(id, variant) {
  const a = data.apps.find(x => x.id === id); if (!a) return;
  const sel = $('#variant');
  if (a.variants?.length) {
    variant = variant || a.variants[0].id;      // links are deterministic: no variant in the URL = the app's default
    sel.replaceChildren(...a.variants.map(v => Object.assign(document.createElement('option'), { value: v.id, selected: v.id === variant })));
    sel.hidden = false; sel.onchange = () => go(id, sel.value);
  } else sel.hidden = true;
  $('#list-view').hidden = true; $('#play-view').hidden = false;
  $('#sim').open = !!a.feed; setTilt(0, 0);
  $('#err').hidden = true;
  shown = { app: a }; renderPlayMeta();
  const ld = $('#loading');
  ld.textContent = t('loading');
  const poll = setInterval(() => { const e = rt.diag.errors; if (e.length) { $('#err').hidden = false; $('#err').textContent = e.slice(-3).join('\n'); } }, 700);
  await rt.launch(id, (d, n) => { ld.textContent = t('loadingN', { d, n }); }, variant);
  ld.textContent = '';
  setTimeout(() => clearInterval(poll), 60000);
}
$('#back').onclick = () => go('');

// ---- keys: on-screen pad, keyboard, swipe
const held = new Map();
function press(code) {
  if (held.has(code)) return;
  rt.key(code, E.START);
  const st = { long: false, t: setTimeout(() => { st.long = true; rt.key(code, E.LONG_START); st.r = setInterval(() => rt.key(code, E.LONG_REPEAT), 200); }, 800) };
  held.set(code, st);
}
function release(code) {
  const st = held.get(code); if (!st) return;
  clearTimeout(st.t); clearInterval(st.r); held.delete(code);
  rt.key(code, st.long ? E.LONG_END : E.SHORT);
}
function tap(code) { rt.key(code, E.START); rt.key(code, E.SHORT); }
document.querySelectorAll('.k').forEach(b => {
  const code = +b.dataset.k;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); press(code); });
  const up = (e) => { b.classList.remove('down'); release(code); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
});
const keymap = { ArrowLeft: 1, a: 1, ArrowRight: 2, d: 2, ArrowUp: 3, w: 3, ArrowDown: 4, s: 4, Enter: 5, ' ': 5, h: 5 };
addEventListener('keydown', (e) => { if ($('#play-view').hidden) return; if (e.key === 'Escape') return showList(); const c = keymap[e.key]; if (c && !e.repeat) { e.preventDefault(); press(c); } });
addEventListener('keyup', (e) => { const c = keymap[e.key]; if (c) release(c); });

const stage = $('#stage'); let sw = null;
stage.addEventListener('pointerdown', (e) => { sw = { x: e.clientX, y: e.clientY, done: false }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!sw || sw.done) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.hypot(dx, dy) < 28) return;
  sw.done = true; tap(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? K.RIGHT : K.LEFT) : (dy > 0 ? K.DOWN : K.UP));
});
stage.addEventListener('pointerup', () => { if (sw && !sw.done) tap(K.HOME); sw = null; });

// ---- sensors. Firmware semantics: roll = fore/aft angle (negative = leaning back), pitch = left/right angle.
let tiltOn = false, base = null;
$('#tilt').onclick = async () => {
  tiltOn = !tiltOn; $('#tilt').classList.toggle('on', tiltOn); base = null;
  if (!tiltOn) return setTilt(0, 0);
  try { for (const E of [DeviceOrientationEvent, DeviceMotionEvent]) if (typeof E !== 'undefined' && E.requestPermission) await E.requestPermission(); } catch { /* denied */ }
};
addEventListener('deviceorientation', (e) => {
  if (!tiltOn || e.gamma == null) return;
  if (!base) base = { g: e.gamma, b: e.beta };               // zero point = how you are holding the phone when you enabled it
  setTilt(e.beta - base.b, e.gamma - base.g);
});
addEventListener('devicemotion', (e) => {
  const a = e.accelerationIncludingGravity; if (!tiltOn || !a || a.x == null) return;
  rt.accel(a.x / 9.80665, a.y / 9.80665, a.z / 9.80665);
});

// ---- simulator panel (no phone sensors needed)
const tpad = $('#tiltpad'); let latch = false;
let curTilt = [0, 0];
setInterval(() => rt.imu(curTilt[0], curTilt[1]), 60);     // the device reports orientation continuously (~16 Hz); "hold for 2.5 s" logic depends on it
function setTilt(roll, pitch) {
  curTilt = [roll, pitch];
  const c = (v) => Math.max(-50, Math.min(50, v)) / 100 + 0.5;
  $('#tiltdot').style.left = c(pitch) * 100 + '%'; $('#tiltdot').style.top = c(roll) * 100 + '%';
  $('#s-read').textContent = t('read', { r: Math.round(roll), p: Math.round(pitch) });
}
const padMove = (e) => { const r = tpad.getBoundingClientRect(); setTilt((((e.clientY - r.top) / r.height) - 0.5) * 100, (((e.clientX - r.left) / r.width) - 0.5) * 100); };
tpad.addEventListener('pointerdown', (e) => { tpad.setPointerCapture(e.pointerId); padMove(e); });
tpad.addEventListener('pointermove', (e) => { if (e.buttons || e.pressure > 0) padMove(e); });
const padEnd = () => { if (!latch) setTilt(0, 0); };
tpad.addEventListener('pointerup', padEnd); tpad.addEventListener('pointercancel', padEnd);
$('#s-latch').onchange = (e) => { latch = e.target.checked; if (!latch) setTilt(0, 0); };
$('#s-zero').onclick = () => setTilt(0, 0);
$('#s-tap').onclick = () => rt.tap();
$('#s-shake').onclick = () => rt.shake();
$('#s-clap').onclick = () => rt.clap();
$('#mic').onclick = async () => {
  const b = $('#mic');
  if (rt.mic.ready) { rt.mic.disable(); b.classList.remove('on'); b.textContent = t('realMic'); return; }
  try { await rt.mic.enable(); b.classList.add('on'); b.textContent = t('micOn'); } catch { b.textContent = t('micFail'); setTimeout(() => (b.textContent = t('realMic')), 2500); }
};
addEventListener('keydown', (e) => {
  if ($('#play-view').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(); if (k === 'f') rt.tap(); else if (k === 'g') rt.shake(); else if (k === 'c') rt.clap();
});

// ---- build stamp (written by the deploy workflow) so you can tell which version you are looking at
let stamp = null;
const renderVer = () => { $('#ver').textContent = stamp ? t('ver', { sha: stamp.sha.slice(0, 7), date: stamp.date }) : t('verDev'); };
fetch('version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(v => { stamp = v; renderVer(); });

// ---- language: auto from the browser, switchable by hand (the choice is remembered)
function applyLang(l, remember) {
  setLang(l, remember);
  const mic = $('#mic'); if (!rt.mic.ready) mic.textContent = t('realMic');
  renderList(); renderPlayMeta(); renderVer(); setTilt(...curTilt);
}
for (const sel of document.querySelectorAll('.lang-select')) sel.onchange = () => applyLang(sel.value, true);
applyLang(getLang(), false);
if (location.hash.length > 2) route(); else if (q.get('app')) go(q.get('app'), q.get('variant') || undefined);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !q.get('src')) navigator.serviceWorker.register('sw.js').catch(() => {});
