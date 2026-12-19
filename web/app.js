import { Runtime } from './runtime.js';

const q = new URLSearchParams(location.search);
const DEFAULT_SRC = 'https://raw.githubusercontent.com/clocteck/holocubic-apps/main/';
const SRC = q.get('src') || DEFAULT_SRC;
const $ = (s) => document.querySelector(s);
const K = { LEFT: 1, RIGHT: 2, UP: 3, DOWN: 4, HOME: 5 };
const E = { START: 1, SHORT: 2, LONG_START: 3, LONG_REPEAT: 4, LONG_END: 5 };

const data = await (await fetch('apps.json')).json();
$('#src-link').href = data.source;
const rt = new Runtime({
  canvas: $('#screen'), base: SRC, apps: data.apps,
  onExit: () => showList(), onLaunch: (id) => play(id),
});
window.__hc = { rt, diag: () => rt.diag, vfs: () => rt.vfs.stats };

const iconUrl = (a) => `${SRC.replace(/\/?$/, '/')}${encodeURIComponent(a.dir)}/package/${encodeURIComponent(a.icon)}`;
const label = { ok: '可玩', partial: '部分功能', unsupported: '尚未支援', untested: '未測試' };

function renderList() {
  const showAll = $('#show-all').checked;
  $('#apps').replaceChildren(...data.apps.filter(a => showAll || a.status === 'ok' || a.status === 'partial').map(a => {
    const b = document.createElement('button'); b.className = 'card';
    b.innerHTML = `<img loading="lazy" alt="" src="${iconUrl(a)}"><b></b><small></small><span class="badge ${a.status}">${label[a.status]}</span>`;
    b.querySelector('b').textContent = a.name_zh || a.name;
    b.querySelector('small').textContent = a.author ? `${a.name} · ${a.author}` : a.name;
    if (a.note) b.title = a.note;
    b.onclick = () => play(a.id);
    return b;
  }));
}
$('#show-all').onchange = renderList;

function showList() {
  rt.stop(); history.replaceState(null, '', location.pathname + (q.get('src') ? `?src=${encodeURIComponent(q.get('src'))}` : ''));
  $('#play-view').hidden = true; $('#list-view').hidden = false;
}
async function play(id, variant) {
  const a = data.apps.find(x => x.id === id); if (!a) return;
  const sel = $('#variant');
  if (a.variants?.length) {
    variant = variant || localStorage.getItem('hcw-variant-' + id) || a.variants[0].id;
    sel.replaceChildren(...a.variants.map(v => Object.assign(document.createElement('option'), { value: v.id, textContent: v.label, selected: v.id === variant })));
    sel.hidden = false; sel.onchange = () => { localStorage.setItem('hcw-variant-' + id, sel.value); play(id, sel.value); };
  } else sel.hidden = true;
  $('#list-view').hidden = true; $('#play-view').hidden = false;
  $('#title').textContent = a.name_zh || a.name; $('#err').hidden = true;
  const cr = $('#credit'); cr.textContent = '';
  cr.append(`原作：${a.author || 'ClocTeck'}${a.license ? ' · ' + a.license : ''}${a.credit ? ' · ' + a.credit : ''} · `);
  cr.append(Object.assign(document.createElement('a'), { href: `${data.source}/tree/main/${encodeURIComponent(a.dir)}`, textContent: '原始碼', target: '_blank', rel: 'noopener' }));
  const ld = $('#loading');
  ld.textContent = '載入中…';
  const poll = setInterval(() => { const e = rt.diag.errors; if (e.length) { $('#err').hidden = false; $('#err').textContent = e.slice(-3).join('\n'); } }, 700);
  await rt.launch(id, (d, n) => { ld.textContent = `載入中 ${d}/${n}`; }, variant);
  ld.textContent = '';
  setTimeout(() => clearInterval(poll), 60000);
}
$('#back').onclick = showList;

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
  if (tiltOn && !tiltSensor) { const r = stage.getBoundingClientRect(); rt.imu(((e.clientX - r.left) / r.width - 0.5) * 60, ((e.clientY - r.top) / r.height - 0.5) * 60); }
  if (!sw || sw.done) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.hypot(dx, dy) < 28) return;
  sw.done = true; tap(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? K.RIGHT : K.LEFT) : (dy > 0 ? K.DOWN : K.UP));
});
stage.addEventListener('pointerup', () => { if (sw && !sw.done) tap(K.HOME); sw = null; });

// ---- tilt: DeviceOrientation on phones; pointer position on desktop
let tiltOn = false, tiltSensor = false;
$('#tilt').onclick = async () => {
  tiltOn = !tiltOn; $('#tilt').classList.toggle('on', tiltOn);
  if (!tiltOn) return rt.imu(0, 0);
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* denied -> pointer fallback */ }
};
addEventListener('deviceorientation', (e) => {
  if (!tiltOn || e.gamma == null) return;
  tiltSensor = true; rt.imu(e.gamma, e.beta - 0);
});

renderList();
if (q.get('app')) play(q.get('app'), q.get('variant') || undefined);

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !q.get('src')) navigator.serviceWorker.register('sw.js').catch(() => {});
