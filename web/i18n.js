// UI strings: English, Traditional Chinese, Simplified Chinese. Language = ?lang= > saved choice > browser languages > English.
const REPO = 'https://github.com/JokerCatz/holocubic-web';
const D = {
  en: {
    title: 'HoloCubic Web Player (unofficial)',
    sub: 'Unofficial browser emulator',
    showAll: 'Show unsupported apps',
    foot1: 'Apps (code and images) belong to <a href="https://clocteck.com/">ClocTeck</a> and their authors. They are loaded at runtime straight from <a href="https://github.com/clocteck/holocubic-apps">clocteck/holocubic-apps</a>; this site keeps no copies.',
    foot2: `Not affiliated with ClocTeck. Player source: <a href="${REPO}">JokerCatz/holocubic-web</a> (MIT).`,
    back: '‹ Back', share: 'Share', shareTip: 'Share link', copied: 'Copied ✓',
    sensors: '📱 Sensors', sensorsTip: "Use this phone's tilt and shake sensors",
    loading: 'Loading…', loadingN: 'Loading {d}/{n}',
    ok: 'Playable', partial: 'Partial', unsupported: 'Unsupported', untested: 'Untested',
    hint: 'Swipe = D-pad · Tap = HOME · Hold HOME = long press · Keys: arrows/WASD, Enter/Space, F tap · G shake · C clap',
    by: 'By {author}', noLicense: 'no license stated by the author', source: 'Source',
    simSummary: '🎛 Sensor simulator (works without phone sensors)',
    padBack: 'Lean back ↑', padFwd: 'Forward ↓', padL: 'L', padR: 'R',
    tap: '🐟 Tap', shake: '🫨 Shake', clap: '👏 Clap',
    realMic: '🎤 Real microphone', micOn: '🎤 Microphone on', micFail: '🎤 Unavailable',
    latch: 'Lock tilt', zero: 'Reset tilt', read: 'Fore/aft {r}° · Left/right {p}°',
    ver: 'Build {sha} · {date} UTC', verDev: 'Build dev (local)', lang: 'Language',
  },
  'zh-Hant': {
    title: 'HoloCubic 網頁播放器（非官方）',
    sub: '非官方網頁模擬器',
    showAll: '顯示尚未支援的應用',
    foot1: '應用內容（程式碼與圖片）版權屬 <a href="https://clocteck.com/">ClocTeck</a> 與各作者，執行時直接從 <a href="https://github.com/clocteck/holocubic-apps">clocteck/holocubic-apps</a> 載入，本站不保存副本。',
    foot2: `與 ClocTeck 無隸屬關係。播放器原始碼：<a href="${REPO}">JokerCatz/holocubic-web</a>（MIT）。`,
    back: '‹ 返回', share: '分享', shareTip: '分享連結', copied: '已複製 ✓',
    sensors: '📱 感測器', sensorsTip: '使用手機的傾斜與搖晃感測',
    loading: '載入中…', loadingN: '載入中 {d}/{n}',
    ok: '可玩', partial: '部分功能', unsupported: '尚未支援', untested: '未測試',
    hint: '滑動畫面＝方向鍵 · 點一下＝HOME · 長按 HOME＝長按 · 鍵盤：方向鍵/WASD、Enter/Space、F 輕敲 · G 搖晃 · C 拍手',
    by: '原作：{author}', noLicense: '原作未標示授權', source: '原始碼',
    simSummary: '🎛 感測器模擬（沒有手機感測器也能用）',
    padBack: '後傾 ↑', padFwd: '前傾 ↓', padL: '左', padR: '右',
    tap: '🐟 輕敲', shake: '🫨 搖晃', clap: '👏 拍手',
    realMic: '🎤 真實麥克風', micOn: '🎤 麥克風已開', micFail: '🎤 無法使用',
    latch: '鎖定傾斜', zero: '傾斜歸零', read: '前後 {r}° · 左右 {p}°',
    ver: '版本 {sha} · {date} UTC', verDev: '版本 dev（本機）', lang: '語言',
  },
  'zh-Hans': {
    title: 'HoloCubic 网页播放器（非官方）',
    sub: '非官方网页模拟器',
    showAll: '显示尚未支持的应用',
    foot1: '应用内容（代码与图片）版权属 <a href="https://clocteck.com/">ClocTeck</a> 与各作者，运行时直接从 <a href="https://github.com/clocteck/holocubic-apps">clocteck/holocubic-apps</a> 加载，本站不保存副本。',
    foot2: `与 ClocTeck 无隶属关系。播放器源代码：<a href="${REPO}">JokerCatz/holocubic-web</a>（MIT）。`,
    back: '‹ 返回', share: '分享', shareTip: '分享链接', copied: '已复制 ✓',
    sensors: '📱 传感器', sensorsTip: '使用手机的倾斜与摇晃感应',
    loading: '加载中…', loadingN: '加载中 {d}/{n}',
    ok: '可玩', partial: '部分功能', unsupported: '尚未支持', untested: '未测试',
    hint: '滑动画面＝方向键 · 点一下＝HOME · 长按 HOME＝长按 · 键盘：方向键/WASD、Enter/Space、F 轻敲 · G 摇晃 · C 拍手',
    by: '原作：{author}', noLicense: '原作未标示授权', source: '源代码',
    simSummary: '🎛 传感器模拟（没有手机传感器也能用）',
    padBack: '后倾 ↑', padFwd: '前倾 ↓', padL: '左', padR: '右',
    tap: '🐟 轻敲', shake: '🫨 摇晃', clap: '👏 拍手',
    realMic: '🎤 真实麦克风', micOn: '🎤 麦克风已开', micFail: '🎤 无法使用',
    latch: '锁定倾斜', zero: '倾斜归零', read: '前后 {r}° · 左右 {p}°',
    ver: '版本 {sha} · {date} UTC', verDev: '版本 dev（本机）', lang: '语言',
  },
};
export const LANGS = [['en', 'English'], ['zh-Hant', '繁體中文'], ['zh-Hans', '简体中文']];

function norm(c) {
  if (!c) return null;
  c = String(c).toLowerCase();
  if (c === 'en' || c.startsWith('en-')) return 'en';
  if (c === 'zh-hant' || /^zh-(tw|hk|mo|hant)/.test(c)) return 'zh-Hant';
  if (c === 'zh' || c === 'zh-hans' || /^zh-(cn|sg|hans)/.test(c)) return 'zh-Hans';
  return null;
}
export function detect() {
  let saved = null; try { saved = localStorage.getItem('hcw-lang'); } catch { /* storage unavailable */ }
  const asked = new URLSearchParams(location.search).get('lang');
  for (const c of [asked, saved, ...(navigator.languages?.length ? navigator.languages : [navigator.language])]) { const l = norm(c); if (l) return l; }
  return 'en';
}

let lang = detect();
export const getLang = () => lang;
export function setLang(l, remember = true) {
  lang = D[l] ? l : 'en';
  if (remember) try { localStorage.setItem('hcw-lang', lang); } catch { /* ignore */ }
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);   // strings above are ours, never user input
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const s of document.querySelectorAll('.lang-select')) {
    if (!s.options.length) for (const [v, name] of LANGS) s.add(new Option(name, v));
    s.value = lang;
  }
}
export function t(key, params) {
  let s = D[lang]?.[key] ?? D.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
// Pick a localized value from {en, 'zh-Hant', 'zh-Hans'} (or a plain string).
export function tr(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v[lang] || (lang === 'zh-Hans' ? v['zh-Hant'] : lang === 'zh-Hant' ? v['zh-Hans'] : '') || v.en || Object.values(v)[0] || '';
}
