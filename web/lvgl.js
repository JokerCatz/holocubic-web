// Minimal LVGL-compatible scene graph + Canvas2D renderer for the HoloCubic Lua `lv_*` API.
// Written from the public API description (README_LVGL.md); implements the subset the apps use.
export const SCREEN_W = 320;
export const SCREEN_H = 240;

const ALIGN = {
  DEFAULT: 0, TOP_LEFT: 1, TOP_MID: 2, TOP_RIGHT: 3, BOTTOM_LEFT: 4, BOTTOM_MID: 5, BOTTOM_RIGHT: 6,
  LEFT_MID: 7, RIGHT_MID: 8, CENTER: 9, OUT_TOP_LEFT: 10, OUT_TOP_MID: 11, OUT_TOP_RIGHT: 12,
  OUT_BOTTOM_LEFT: 13, OUT_BOTTOM_MID: 14, OUT_BOTTOM_RIGHT: 15, OUT_LEFT_TOP: 16, OUT_LEFT_MID: 17,
  OUT_LEFT_BOTTOM: 18, OUT_RIGHT_TOP: 19, OUT_RIGHT_MID: 20, OUT_RIGHT_BOTTOM: 21,
};

export const CONSTANTS = {
  LV_PART_MAIN: 0, LV_STATE_DEFAULT: 0, LV_OPA_COVER: 255, LV_OPA_TRANSP: 0, LV_OPA_0: 0, LV_OPA_100: 255,
  LV_OPA_50: 127, LV_OPA_80: 204, LV_OPA_90: 229, LV_OPA_70: 178, LV_OPA_60: 153, LV_OPA_40: 102,
  LV_OPA_30: 76, LV_OPA_20: 51, LV_OPA_10: 25,
  LV_TEXT_ALIGN_AUTO: 0, LV_TEXT_ALIGN_LEFT: 1, LV_TEXT_ALIGN_CENTER: 2, LV_TEXT_ALIGN_RIGHT: 3,
  LV_IMG_CF_TRUE_COLOR: 4, LV_IMG_CF_TRUE_COLOR_ALPHA: 5, LV_IMG_CF_TRUE_COLOR_CHROMA_KEYED: 6,
  CANVAS_FMT_TRUE_COLOR: 4, LV_RADIUS_CIRCLE: 0x7FFF, LV_SIZE_CONTENT: 0x2001, LV_ANIM_REPEAT_INFINITE: 0xFFFF,
  LV_OBJ_FLAG_HIDDEN: 1, LV_OBJ_FLAG_CLICKABLE: 2, LV_OBJ_FLAG_SCROLLABLE: 16,
  LV_IMG_SIZE_MODE_VIRTUAL: 0, LV_IMG_SIZE_MODE_REAL: 1,
  LV_GRAD_DIR_NONE: 0, LV_GRAD_DIR_VER: 1, LV_GRAD_DIR_HOR: 2,
  LV_LABEL_LONG_WRAP: 0, LV_LABEL_LONG_DOT: 1, LV_LABEL_LONG_SCROLL: 2, LV_LABEL_LONG_SCROLL_CIRCULAR: 3, LV_LABEL_LONG_CLIP: 4,
  LV_DIR_NONE: 0, LV_DIR_LEFT: 1, LV_DIR_RIGHT: 2, LV_DIR_TOP: 4, LV_DIR_BOTTOM: 8, LV_DIR_ALL: 15,
  LV_SCROLLBAR_MODE_OFF: 0, LV_SCROLLBAR_MODE_ON: 1, LV_SCROLLBAR_MODE_ACTIVE: 2, LV_SCROLLBAR_MODE_AUTO: 3,
  ...Object.fromEntries(Object.entries(ALIGN).map(([k, v]) => ['LV_ALIGN_' + k, v])),
  ...Object.fromEntries([8, 10, 12, 14, 16, 20, 24, 28].map(n => ['LV_FONT_MONTSERRAT_' + n, n])),
};

const hex = (c) => {
  if (typeof c === 'number') return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  if (c && typeof c === 'object' && 'r' in c) return [c.r | 0, c.g | 0, c.b | 0];
  return [255, 255, 255];
};
const rgba = (c, opa = 255) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${Math.max(0, Math.min(255, opa)) / 255})`; };
const isNum = (v) => typeof v === 'number' && !Number.isNaN(v);

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = new Map();      // normalized path -> ImageBitmap
    this.missing = new Map();     // lv_* name -> count of unimplemented calls
    this.stats = { draws: 0, frames: 0, unknownImg: new Set() };
    this.reset();
  }

  reset() {
    this.nodes = new Map();
    this.nextId = 1;
    this.fonts = new Map();
    this.nextFont = 1000;
    this.snaps = new Map();
    this.nextSnap = 1;
    this.styles = new Map();      // shared lv_style_t
    this.nextStyle = 1;
    const root = this._mk('obj', null, 0);
    root.w = SCREEN_W; root.h = SCREEN_H;
    root.style = { bg_color: 0x000000, bg_opa: 255 };
    this.nodes.set(0, root);
    this.screen = 0;
  }

  _mk(type, parent, forcedId) {
    const id = forcedId ?? this.nextId++;
    const n = {
      id, type, parent, children: [], x: 0, y: 0, w: null, h: null, align: null, hidden: false,
      style: type === 'obj' ? { bg_color: 0xFFFFFF, bg_opa: 255 } : {},
      text: '', cv: null, src: null, zoom: 256, angle: 0,
    };
    this.nodes.set(id, n);
    if (parent != null) this.nodes.get(parent)?.children.push(n);
    return n;
  }
  get(id) { return this.nodes.get(id ?? 0); }

  setImages(map) { this.images = map; }
  resolveSrc(src) {
    if (typeof src !== 'string') return null;
    return src.replace(/^S:/, '/sd').toLowerCase();
  }

  // ---- layout helpers
  fontSize(n) {
    const f = n.style.text_font;
    return isNum(f) && f < 1000 ? f : 14;
  }
  textLines(text, size, maxW, bold) {
    const ctx = this.ctx;
    ctx.font = `${size}px sans-serif`;
    const out = [];
    for (const para of String(text).split('\n')) {
      if (!maxW) { out.push(para); continue; }
      let line = '';
      for (const ch of Array.from(para)) {
        if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
      }
      out.push(line);
    }
    return out;
  }
  dim(v, parentDim) { return isNum(v) && v >= 2000 && v <= 2100 ? parentDim * (v - 2000) / 100 : v; }
  size(n) {
    const p = n.parent != null ? this.nodes.get(n.parent) : null;
    if (p && ((isNum(n.w) && n.w >= 2000 && n.w <= 2100) || (isNum(n.h) && n.h >= 2000 && n.h <= 2100))) {
      const [pw, ph] = this.size(p); const ow = n.w, oh = n.h; n.w = this.dim(n.w, pw); n.h = this.dim(n.h, ph);
      const r = this.size(n); n.w = ow; n.h = oh; return r;
    }
    if (n.type === 'label') {
      const size = this.fontSize(n);
      const wset = isNum(n.w) && n.w !== CONSTANTS.LV_SIZE_CONTENT && n.w > 0;
      const lines = this.textLines(n.text, size, wset ? n.w : 0);
      this.ctx.font = `${size}px sans-serif`;
      const w = wset ? n.w : Math.max(0, ...lines.map(l => this.ctx.measureText(l).width));
      return [Math.ceil(w), Math.ceil(lines.length * (size * 1.2 + (n.style.text_line_space || 0)))];
    }
    if (n.type === 'canvas') return [n.cv.width, n.cv.height];
    if (n.type === 'img') {
      const im = n.src && this.images.get(this.resolveSrc(n.src));
      const bw = isNum(n.w) && n.w !== CONSTANTS.LV_SIZE_CONTENT ? n.w : (im ? im.width : 0);
      const bh = isNum(n.h) && n.h !== CONSTANTS.LV_SIZE_CONTENT ? n.h : (im ? im.height : 0);
      return [bw, bh];
    }
    const w = isNum(n.w) && n.w !== CONSTANTS.LV_SIZE_CONTENT ? n.w : 100;
    const h = isNum(n.h) && n.h !== CONSTANTS.LV_SIZE_CONTENT ? n.h : 50;
    return [w, h];
  }
  pos(n) {
    const p = n.parent != null ? this.nodes.get(n.parent) : null;
    if (!n.align || !p) return [n.x, n.y];
    const [w, h] = this.size(n);
    const [pw, ph] = this.size(p);
    const { a, ox, oy } = n.align;
    let x = 0, y = 0;
    switch (a) {
      case ALIGN.TOP_MID: x = (pw - w) / 2; break;
      case ALIGN.TOP_RIGHT: x = pw - w; break;
      case ALIGN.BOTTOM_LEFT: y = ph - h; break;
      case ALIGN.BOTTOM_MID: x = (pw - w) / 2; y = ph - h; break;
      case ALIGN.BOTTOM_RIGHT: x = pw - w; y = ph - h; break;
      case ALIGN.LEFT_MID: y = (ph - h) / 2; break;
      case ALIGN.RIGHT_MID: x = pw - w; y = (ph - h) / 2; break;
      case ALIGN.CENTER: x = (pw - w) / 2; y = (ph - h) / 2; break;
      default: break;
    }
    return [x + ox, y + oy];
  }

  // ---- rendering
  render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const scr = this.nodes.get(this.screen) || this.nodes.get(0);
    this.drawNode(ctx, scr, 0, 0, 1);
    this.stats.frames++;
  }
  drawNode(ctx, n, ox, oy, alpha) {
    if (n.hidden) return;
    const a = alpha * (isNum(n.style.opa) ? n.style.opa / 255 : 1);
    if (a <= 0) return;
    const [lx, ly] = n.id === this.screen || n.parent == null ? [0, 0] : this.pos(n);
    const x = ox + lx, y = oy + ly;
    const [w, h] = this.size(n);
    const z = n.style.transform_zoom, rot = n.style.transform_angle;
    const xf = (isNum(z) && z !== 256 && z > 0) || (isNum(rot) && rot !== 0);
    if (xf) { ctx.save(); const px = x + (n.style.transform_pivot_x || 0), py = y + (n.style.transform_pivot_y || 0);
      ctx.translate(px, py); if (rot) ctx.rotate((rot / 10) * Math.PI / 180); if (z) ctx.scale(z / 256, z / 256); ctx.translate(-px, -py); }
    ctx.globalAlpha = a;
    if (n.type === 'obj') this.drawBox(ctx, n, x, y, w, h);
    else if (n.type === 'canvas') ctx.drawImage(n.cv, x, y);
    else if (n.type === 'label') {
      if ((n.style.bg_opa ?? 0) > 0) this.drawBox(ctx, n, x, y, w, h);
      this.drawLabel(ctx, n, x, y, w);
    } else if (n.type === 'img') this.drawImg(ctx, n, x, y, w, h);
    ctx.globalAlpha = a;
    for (const c of n.children) this.drawNode(ctx, c, x, y, a);
    if (xf) ctx.restore();
    ctx.globalAlpha = 1;
  }
  rr(ctx, x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    if (r > 0) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  drawBox(ctx, n, x, y, w, h) {
    const s = n.style;
    const bgOpa = s.bg_opa ?? 255;
    const bw = s.border_width || 0;
    const r = s.radius || 0;
    if (s.shadow_width && (s.shadow_opa ?? 0) > 0) {
      ctx.save();
      ctx.shadowColor = rgba(s.shadow_color ?? 0, s.shadow_opa);
      ctx.shadowBlur = s.shadow_width; ctx.shadowOffsetX = s.shadow_ofs_x || 0; ctx.shadowOffsetY = s.shadow_ofs_y || 0;
      ctx.fillStyle = rgba(s.bg_color ?? 0xFFFFFF, 255);
      this.rr(ctx, x, y, w, h, r); ctx.fill();
      ctx.restore();
    }
    if (bgOpa > 0) {
      if (s.bg_grad_dir && s.bg_grad_color != null) {
        const g = s.bg_grad_dir === CONSTANTS.LV_GRAD_DIR_HOR ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, rgba(s.bg_color ?? 0, bgOpa)); g.addColorStop(1, rgba(s.bg_grad_color, bgOpa));
        ctx.fillStyle = g;
      } else ctx.fillStyle = rgba(s.bg_color ?? 0xFFFFFF, bgOpa);
      this.rr(ctx, x, y, w, h, r); ctx.fill();
    }
    if (bw > 0 && (s.border_opa ?? 255) > 0) {
      ctx.strokeStyle = rgba(s.border_color ?? 0, s.border_opa ?? 255);
      ctx.lineWidth = bw;
      this.rr(ctx, x + bw / 2, y + bw / 2, w - bw, h - bw, r); ctx.stroke();
    }
  }
  drawLabel(ctx, n, x, y, w) {
    const size = this.fontSize(n);
    const wset = isNum(n.w) && n.w !== CONSTANTS.LV_SIZE_CONTENT && n.w > 0;
    const lines = this.textLines(n.text, size, wset ? n.w : 0);
    ctx.font = `${size}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(n.style.text_color ?? 0xFFFFFF, n.style.text_opa ?? 255);
    const al = n.style.text_align ?? CONSTANTS.LV_TEXT_ALIGN_LEFT;
    lines.forEach((l, i) => {
      let tx = x;
      const lw = ctx.measureText(l).width;
      if (al === CONSTANTS.LV_TEXT_ALIGN_CENTER) tx = x + (w - lw) / 2;
      else if (al === CONSTANTS.LV_TEXT_ALIGN_RIGHT) tx = x + w - lw;
      ctx.fillText(l, tx, y + i * (size * 1.2 + (n.style.text_line_space || 0)));
    });
  }
  drawImg(ctx, n, x, y, w, h) {
    const im = n.src && this.images.get(this.resolveSrc(n.src));
    if (!im) return;
    ctx.save();
    const sc = n.zoom / 256;
    if (sc !== 1 || n.angle) {
      ctx.translate(x + im.width / 2, y + im.height / 2);
      ctx.rotate((n.angle / 10) * Math.PI / 180);
      ctx.scale(sc, sc);
      ctx.drawImage(im, -im.width / 2, -im.height / 2);
    } else ctx.drawImage(im, x, y);
    ctx.restore();
  }

  // ---- API table (name -> fn). Lua-visible; ids are plain numbers.
  api() {
    const S = this;
    const num = (v, d = 0) => (isNum(v) ? v : d);
    const A = {};
    const defStyle = (prop, key = prop) => {
      A['lv_obj_set_style_' + prop] = (id, v) => { const n = S.get(id); if (n) n.style[key] = v; };
    };
    // screen / object
    A.lv_scr_act = () => S.screen;
    A.lv_layer_top = () => S.screen;
    A.lv_scr_load = (id) => { if (S.nodes.has(id)) S.screen = id; };
    A.lv_scr_load_anim = (id) => { if (S.nodes.has(id)) S.screen = id; };
    A.lv_obj_create = (p) => {
      if (p == null) { const n = S._mk('obj', null); n.w = SCREEN_W; n.h = SCREEN_H; n.style = { bg_color: 0, bg_opa: 255 }; return n.id; }
      return S._mk('obj', p).id;
    };
    A.lv_btn_create = (p) => S._mk('obj', p ?? 0).id;
    A.lv_obj_set_layout = A.lv_refr_now = A.lv_obj_set_grid_dsc_array = A.lv_obj_set_flex_flow = A.lv_obj_set_flex_align = () => {};
    A.lv_clear = () => A.lv_obj_clean(S.screen);
    A.lv_pct = (v) => 2000 + v;
    A.lv_gif_create = (p) => S._mk('img', p ?? 0).id;
    A.lv_gif_set_src = (id, src) => { const n = S.get(id); if (n) n.src = typeof src === 'string' ? src : n.src; };
    A.lv_label_create = (p) => S._mk('label', p ?? 0).id;
    A.lv_img_create = (p) => S._mk('img', p ?? 0).id;
    A.lv_canvas_create = (p, w, h, fmt) => {
      const n = S._mk('canvas', p ?? 0);
      n.cv = document.createElement('canvas'); n.cv.width = Math.max(1, num(w, 1)); n.cv.height = Math.max(1, num(h, 1));
      n.cx = n.cv.getContext('2d'); n.fmt = fmt;
      if (fmt !== CONSTANTS.LV_IMG_CF_TRUE_COLOR_ALPHA && fmt !== CONSTANTS.LV_IMG_CF_TRUE_COLOR_CHROMA_KEYED) { n.cx.fillStyle = '#000'; n.cx.fillRect(0, 0, n.cv.width, n.cv.height); }
      return n.id;
    };
    A.lv_obj_set_pos = (id, x, y) => { const n = S.get(id); if (n) { n.x = num(x); n.y = num(y); n.align = null; } };
    A.lv_obj_set_x = (id, x) => { const n = S.get(id); if (n) { n.x = num(x); n.align = null; } };
    A.lv_obj_set_y = (id, y) => { const n = S.get(id); if (n) { n.y = num(y); n.align = null; } };
    A.lv_obj_set_size = (id, w, h) => { const n = S.get(id); if (n) { n.w = w; n.h = h; } };
    A.lv_obj_set_width = (id, w) => { const n = S.get(id); if (n) n.w = w; };
    A.lv_obj_set_height = (id, h) => { const n = S.get(id); if (n) n.h = h; };
    A.lv_obj_set_align = A.lv_obj_align = (id, a, ox, oy) => { const n = S.get(id); if (n) n.align = { a: num(a), ox: num(ox), oy: num(oy) }; };
    A.lv_obj_center = (id) => { const n = S.get(id); if (n) n.align = { a: ALIGN.CENTER, ox: 0, oy: 0 }; };
    A.lv_obj_align_to = (id, base, a, ox, oy) => { const n = S.get(id), b = S.get(base); if (!n || !b) return;
      const [bx, by] = S.pos(b), [bw, bh] = S.size(b), [w, h] = S.size(n);
      const map = { [ALIGN.OUT_BOTTOM_MID]: [bx + (bw - w) / 2, by + bh], [ALIGN.OUT_TOP_MID]: [bx + (bw - w) / 2, by - h],
        [ALIGN.CENTER]: [bx + (bw - w) / 2, by + (bh - h) / 2], [ALIGN.OUT_RIGHT_MID]: [bx + bw, by + (bh - h) / 2], [ALIGN.OUT_LEFT_MID]: [bx - w, by + (bh - h) / 2] };
      const p = map[a] || [bx, by]; n.x = p[0] + num(ox); n.y = p[1] + num(oy); n.align = null; };
    A.lv_obj_get_x = (id) => S.pos(S.get(id) || { x: 0, y: 0, align: null })[0];
    A.lv_obj_get_y = (id) => S.pos(S.get(id) || { x: 0, y: 0, align: null })[1];
    A.lv_obj_get_width = (id) => { const n = S.get(id); return n ? S.size(n)[0] : 0; };
    A.lv_obj_get_height = (id) => { const n = S.get(id); return n ? S.size(n)[1] : 0; };
    A.lv_obj_get_parent = (id) => S.get(id)?.parent ?? null;
    A.lv_obj_get_child_cnt = (id) => S.get(id)?.children.length ?? 0;
    A.lv_obj_get_child = (id, i) => { const c = S.get(id)?.children; if (!c) return null; const k = i < 0 ? c.length + i : i; return c[k]?.id ?? null; };
    A.lv_obj_set_parent = (id, np) => { const n = S.get(id), p = S.get(np); if (!n || !p) return; S.get(n.parent)?.children.splice(S.get(n.parent).children.indexOf(n), 1); n.parent = np; p.children.push(n); };
    A.lv_obj_move_foreground = (id) => { const n = S.get(id), p = n && S.get(n.parent); if (p) { p.children.splice(p.children.indexOf(n), 1); p.children.push(n); } };
    A.lv_obj_move_background = (id) => { const n = S.get(id), p = n && S.get(n.parent); if (p) { p.children.splice(p.children.indexOf(n), 1); p.children.unshift(n); } };
    const del = (n) => { for (const c of [...n.children]) del(c); S.nodes.delete(n.id); };
    A.lv_obj_del = A.lv_obj_del_async = (id) => { const n = S.get(id); if (!n || id === 0) return; const p = S.get(n.parent); if (p) p.children.splice(p.children.indexOf(n), 1); del(n); };
    A.lv_obj_clean = (id) => { const n = S.get(id); if (!n) return; for (const c of [...n.children]) del(c); n.children = []; };
    A.lv_obj_invalidate = () => {};
    A.lv_obj_add_flag = (id, f) => { const n = S.get(id); if (n && (f & 1)) n.hidden = true; };
    A.lv_obj_clear_flag = (id, f) => { const n = S.get(id); if (n && (f & 1)) n.hidden = false; };
    A.lv_obj_remove_style_all = (id) => { const n = S.get(id); if (n) n.style = { bg_opa: 0, border_width: 0 }; };
    A.lv_obj_set_scrollbar_mode = A.lv_obj_set_scroll_dir = A.lv_obj_add_event_cb = A.lv_obj_add_style = A.lv_obj_remove_style = () => {};
    // styles
    for (const p of ['bg_color', 'bg_opa', 'opa', 'radius', 'border_width', 'border_color', 'border_opa', 'text_color', 'text_opa',
      'text_font', 'text_align', 'shadow_width', 'shadow_spread', 'shadow_opa', 'shadow_color', 'shadow_ofs_x', 'shadow_ofs_y',
      'bg_grad_color', 'bg_grad_dir', 'bg_main_stop', 'bg_grad_stop', 'clip_corner', 'text_letter_space', 'text_line_space', 'transform_zoom', 'transform_angle', 'transform_pivot_x', 'transform_pivot_y']) defStyle(p);
    A.lv_obj_set_style_pad_all = A.lv_obj_set_style_pad_left = A.lv_obj_set_style_pad_right = A.lv_obj_set_style_pad_top =
      A.lv_obj_set_style_pad_bottom = A.lv_obj_set_style_outline_width = A.lv_obj_set_style_bg_img_src = () => {};
    A.lv_style_t = () => { const id = S.nextStyle++; S.styles.set(id, {}); return id; };
    A.lv_style_init = A.lv_style_reset = (id) => S.styles.set(id, {});
    for (const p of ['bg_color', 'bg_opa', 'border_width', 'border_color', 'radius', 'text_color', 'text_font', 'opa']) A['lv_style_set_' + p] = (id, v) => { const s = S.styles.get(id); if (s) s[p] = v; };
    A.lv_obj_add_style = (id, st) => { const n = S.get(id), s = S.styles.get(st); if (n && s) Object.assign(n.style, s); };
    // label
    A.lv_label_set_text = (id, t) => { const n = S.get(id); if (n) n.text = String(t ?? ''); };
    A.lv_label_set_long_mode = () => {};
    // image
    A.lv_img_set_src = (id, src) => { const n = S.get(id); if (n) n.src = typeof src === 'string' ? src : null; };
    A.lv_img_set_zoom = (id, z) => { const n = S.get(id); if (n) n.zoom = num(z, 256); };
    A.lv_img_set_angle = (id, a) => { const n = S.get(id); if (n) n.angle = num(a); };
    A.lv_img_set_pivot = A.lv_img_set_offset_x = A.lv_img_set_offset_y = A.lv_img_set_size_mode = A.lv_img_set_antialias = A.lv_img_free_handle = () => {};
    A.lv_font_load = (path) => { const id = S.nextFont++; S.fonts.set(id, path); return id; };
    A.lv_font_free = () => {};
    // canvas
    const C = (id) => { const n = S.get(id); return n && n.cx ? n : null; };
    A.lv_canvas_frame_begin = A.lv_canvas_begin = A.lv_canvas_frame_end = A.lv_canvas_end = A.lv_begin = A.lv_end = () => {};
    A.lv_canvas_fill_bg = A.lv_canvas_fill = (id, color, opa = 255) => { const n = C(id); if (!n) return; const c = n.cx; c.globalCompositeOperation = 'copy'; c.fillStyle = rgba(color, opa); c.fillRect(0, 0, n.cv.width, n.cv.height); c.globalCompositeOperation = 'source-over'; };
    A.lv_canvas_set_px_color = (id, x, y, color) => { const n = C(id); if (!n) return; n.cx.fillStyle = rgba(color); n.cx.fillRect(x, y, 1, 1); };
    A.lv_canvas_draw_rect = (id, x, y, w, h, dsc, opa) => {
      const n = C(id); if (!n) return; const c = n.cx; const d = typeof dsc === 'object' && dsc ? dsc : { bg_color: dsc, bg_opa: opa ?? 255 };
      const bo = d.bg_opa ?? 255; const r = Math.min(d.radius || 0, w / 2, h / 2);
      c.beginPath(); if (r > 0) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
      if (bo > 0) { c.fillStyle = rgba(d.bg_color ?? 0, bo); c.fill(); }
      if ((d.border_width || 0) > 0) { c.lineWidth = d.border_width; c.strokeStyle = rgba(d.border_color ?? 0, d.border_opa ?? 255); c.stroke(); }
    };
    A.lv_canvas_draw_line = (id, a, b, c2, d, e, f, g) => {
      const n = C(id); if (!n) return; const c = n.cx;
      let pts, color, opa = 255, width = 1;
      if (Array.isArray(a)) {                       // (cv, points[, cnt[, dsc]])
        pts = a; const dsc = [b, c2].find(v => v && typeof v === 'object') || {};
        if (isNum(b) && b >= 0) pts = a.slice(0, b * 2);   // b = point COUNT; callers reuse oversized buffers with stale tails
        color = dsc.color; opa = dsc.opa ?? 255; width = dsc.width ?? 1;
      } else { pts = [a, b, c2, d]; color = e; opa = f ?? 255; width = g ?? 1; }   // (cv,x1,y1,x2,y2,color[,opa[,width]])
      c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i + 1 < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.strokeStyle = rgba(color ?? 0xFFFFFF, opa); c.lineWidth = width; c.lineCap = 'round'; c.stroke();
    };
    A.lv_canvas_draw_polyline = (id, pts, cnt, color, opa, width) => A.lv_canvas_draw_line(id, pts, cnt, { color, opa, width });
    A.lv_canvas_draw_arc = (id, cx, cy, r, s, e, dsc, opa, width) => {
      const n = C(id); if (!n) return; const c = n.cx; const d = typeof dsc === 'object' && dsc ? dsc : { color: dsc, opa, width };
      c.beginPath(); c.arc(cx, cy, r, s * Math.PI / 180, e * Math.PI / 180); c.strokeStyle = rgba(d.color ?? 0xFFFFFF, d.opa ?? 255); c.lineWidth = d.width ?? 1; c.stroke();
    };
    A.lv_canvas_draw_text = (id, x, y, maxw, text, dsc) => {
      const n = C(id); if (!n) return; const c = n.cx; const d = dsc || {}; const size = d.font_size || (isNum(d.font_handle) && d.font_handle < 1000 ? d.font_handle : 14);
      c.font = `${size}px sans-serif`; c.textBaseline = 'top'; c.fillStyle = rgba(d.color ?? 0xFFFFFF, d.opa ?? 255);
      const lines = S.textLines(text, size, maxw && maxw > 0 ? maxw : 0);
      lines.forEach((l, i) => { const lw = c.measureText(l).width; let tx = x; if (d.align === CONSTANTS.LV_TEXT_ALIGN_CENTER) tx = x + ((maxw || lw) - lw) / 2; else if (d.align === CONSTANTS.LV_TEXT_ALIGN_RIGHT) tx = x + (maxw || lw) - lw; c.fillText(l, tx, y + i * size * 1.2); });
    };
    A.lv_canvas_draw_img = (id, x, y, src, dsc) => {
      const n = C(id); if (!n) return; let im = null;
      if (typeof src === 'string') { im = S.images.get(S.resolveSrc(src)); if (!im) S.stats.unknownImg.add(src); }
      else if (src && src.canvas_id != null) im = S.get(src.canvas_id)?.cv;
      else if (src && src.handle != null) im = S.snaps.get(src.handle);
      if (!im) return; n.cx.globalAlpha = (dsc?.opa ?? 255) / 255; n.cx.drawImage(im, x, y); n.cx.globalAlpha = 1;
    };
    A.lv_canvas_transform = (id, srcId, angle, zoom, x, y, px, py) => {
      const n = C(id), s = C(srcId); if (!n || !s) return; const c = n.cx; c.save();
      const sc = (zoom || 256) / 256, cx = px ?? s.cv.width / 2, cy = py ?? s.cv.height / 2;
      c.translate(x + cx * sc, y + cy * sc); c.rotate((angle / 10) * Math.PI / 180); c.scale(sc, sc); c.drawImage(s.cv, -cx, -cy); c.restore();
    };
    const blur = (id, area, r) => { const n = C(id); if (!n || !r) return; const a = area || { x1: 0, y1: 0, x2: n.cv.width - 1, y2: n.cv.height - 1 };
      const w = a.x2 - a.x1 + 1, h = a.y2 - a.y1 + 1; const t = document.createElement('canvas'); t.width = w; t.height = h; const tc = t.getContext('2d');
      tc.drawImage(n.cv, a.x1, a.y1, w, h, 0, 0, w, h); n.cx.save(); n.cx.filter = `blur(${r}px)`; n.cx.clearRect(a.x1, a.y1, w, h); n.cx.drawImage(t, a.x1, a.y1); n.cx.restore(); };
    A.lv_canvas_blur_hor = A.lv_canvas_blur_ver = blur;
    A.lv_snapshot_take = (id) => { const n = S.get(id); if (!n) return null; const [w, h] = S.size(n);
      const cv = document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, h);
      const cx = cv.getContext('2d'); const cp = n.parent, ch = n.hidden; n.parent = null; n.hidden = false; S.drawNode(cx, n, 0, 0, 1); n.parent = cp; n.hidden = ch;
      const sid = S.nextSnap++; S.snaps.set(sid, cv); return sid; };
    A.lv_img_load_bmp565 = (path) => { const im = S.images.get(S.resolveSrc(path)); if (!im) return undefined; const sid = S.nextSnap++; S.snaps.set(sid, im); return sid; };
    // RGB565 blit. Data arrives base64-encoded (see prelude). Chroma-keyed canvases treat 0x0000 as transparent.
    A.lv_canvas_blit_b64 = (id, x, y, w, h, b64, offset, stride, be, swap) => {
      const n = C(id); if (!n || !b64) return; const bin = atob(b64); const keyed = n.fmt === CONSTANTS.LV_IMG_CF_TRUE_COLOR_CHROMA_KEYED;
      const img = n.cx.createImageData(w, h); const d = img.data; const rowBytes = stride || w * 2;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = (offset || 0) + j * rowBytes + i * 2; if (o + 1 >= bin.length) continue;
        const a = bin.charCodeAt(o), b = bin.charCodeAt(o + 1); const v = be ? (a << 8) | b : a | (b << 8);
        let r = (v >> 11) & 31, g = (v >> 5) & 63, bl = v & 31; if (swap) [r, bl] = [bl, r];
        const q = (j * w + i) * 4; d[q] = (r << 3) | (r >> 2); d[q + 1] = (g << 2) | (g >> 4); d[q + 2] = (bl << 3) | (bl >> 2); d[q + 3] = keyed && v === 0 ? 0 : 255;
      }
      n.cx.putImageData(img, x, y);
    };
    A.lv_snapshot_free = (sid) => { S.snaps.delete(sid); };
    return A;
  }
}
