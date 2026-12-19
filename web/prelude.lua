-- Runtime prelude: HoloCubic-compatible module shims implemented over a handful of JS primitives (__js_*).
-- Written from the public API docs; not derived from firmware source.
local J = {}
for _, k in ipairs{ "log", "report", "missing", "now", "tmr_start", "tmr_stop", "exit", "launch", "read", "write", "exists", "stat",
                    "listdir", "remove", "rename", "readb64", "mic_start", "mic_read", "mic_stop", "localtime", "epoch2cal", "http", "rand_seed" } do
  J[k] = _G["__js_" .. k]; _G["__js_" .. k] = nil
end
local APP = __APP; __APP = nil          -- { id, dir, entry, name }

local function safe(tag, fn, ...)
  local ok, err = xpcall(fn, debug.traceback, ...)
  if not ok then J.report(tag .. ": " .. tostring(err)) end
  return ok, err
end

-- ---------------------------------------------------------------- print / globals
function print(...)
  local t = table.pack(...)
  for i = 1, t.n do t[i] = tostring(t[i]) end
  J.log(table.concat(t, "\t", 1, t.n))
end
function millis() return math.floor(J.now()) end
function sleep(ms) return true end
function lv_lvgl_monitor_reset() end
function lv_lvgl_monitor_get() return 0, 0, 0, 0, 0 end

-- ---------------------------------------------------------------- json (sjson)
local json = {}
local esc = { ['"'] = '\\"', ["\\"] = "\\\\", ["\b"] = "\\b", ["\f"] = "\\f", ["\n"] = "\\n", ["\r"] = "\\r", ["\t"] = "\\t" }
local function enc(v, out)
  local t = type(v)
  if t == "nil" then out[#out + 1] = "null"
  elseif t == "boolean" then out[#out + 1] = tostring(v)
  elseif t == "number" then
    if v ~= v or v == math.huge or v == -math.huge then out[#out + 1] = "null"
    elseif math.type(v) == "integer" or v == math.floor(v) and math.abs(v) < 1e15 then out[#out + 1] = string.format("%d", v)
    else out[#out + 1] = string.format("%.14g", v) end
  elseif t == "string" then
    out[#out + 1] = '"' .. v:gsub('[%c"\\]', function(c) return esc[c] or string.format("\\u%04x", c:byte()) end) .. '"'
  elseif t == "table" then
    local n = #v
    if n > 0 or next(v) == nil then
      out[#out + 1] = "["
      for i = 1, n do if i > 1 then out[#out + 1] = "," end enc(v[i], out) end
      out[#out + 1] = "]"
    else
      out[#out + 1] = "{"
      local first = true
      for k, x in pairs(v) do
        if not first then out[#out + 1] = "," end
        first = false
        enc(tostring(k), out); out[#out + 1] = ":"; enc(x, out)
      end
      out[#out + 1] = "}"
    end
  else out[#out + 1] = "null" end
end
function json.encode(v) local o = {}; enc(v, o); return table.concat(o) end
function json.decode(s)
  local i = 1
  local function ws() i = s:find("%S", i) or #s + 1 end
  local val
  local function str()
    local out, j = {}, i + 1
    while true do
      local c = s:sub(j, j)
      if c == "" then error("unterminated string") end
      if c == '"' then i = j + 1; return table.concat(out) end
      if c == "\\" then
        local n = s:sub(j + 1, j + 1)
        if n == "u" then
          local cp = tonumber(s:sub(j + 2, j + 5), 16); j = j + 6
          if cp >= 0xD800 and cp < 0xDC00 and s:sub(j, j + 1) == "\\u" then
            local lo = tonumber(s:sub(j + 2, j + 5), 16); cp = 0x10000 + (cp - 0xD800) * 0x400 + (lo - 0xDC00); j = j + 6
          end
          out[#out + 1] = utf8.char(cp)
        else
          local map = { b = "\b", f = "\f", n = "\n", r = "\r", t = "\t" }
          out[#out + 1] = map[n] or n; j = j + 2
        end
      else out[#out + 1] = c; j = j + 1 end
    end
  end
  function val()
    ws()
    local c = s:sub(i, i)
    if c == "{" then
      local o = {}; i = i + 1; ws()
      if s:sub(i, i) == "}" then i = i + 1; return o end
      while true do
        ws(); local k = str(); ws()
        if s:sub(i, i) ~= ":" then error("expected ':' at " .. i) end
        i = i + 1; o[k] = val(); ws()
        local d = s:sub(i, i); i = i + 1
        if d == "}" then return o elseif d ~= "," then error("expected ',' at " .. i) end
      end
    elseif c == "[" then
      local a = {}; i = i + 1; ws()
      if s:sub(i, i) == "]" then i = i + 1; return a end
      while true do
        a[#a + 1] = val(); ws()
        local d = s:sub(i, i); i = i + 1
        if d == "]" then return a elseif d ~= "," then error("expected ',' at " .. i) end
      end
    elseif c == '"' then return str()
    elseif s:sub(i, i + 3) == "true" then i = i + 4; return true
    elseif s:sub(i, i + 4) == "false" then i = i + 5; return false
    elseif s:sub(i, i + 3) == "null" then i = i + 4; return nil
    else
      local num = s:match("^-?%d+%.?%d*[eE]?[+-]?%d*", i)
      if not num or num == "" then error("bad json at " .. i) end
      i = i + #num; return tonumber(num)
    end
  end
  return val()
end
sjson = { encode = json.encode, decode = json.decode }
local function jd(s) if s then return json.decode(s) end end

-- ---------------------------------------------------------------- ghost modules (unavailable hardware / services)
local ghost
local function zero() return 0 end
ghost = setmetatable({}, { __index = function() return ghost end, __call = function() return nil end,
  __tostring = function() return "" end, __len = zero, __concat = function(a, b) return tostring(a) .. tostring(b) end,
  __bor = zero, __band = zero, __bxor = zero, __shl = zero, __shr = zero, __bnot = zero,
  __add = zero, __sub = zero, __mul = zero, __div = zero, __mod = zero, __unm = zero, __idiv = zero, __pow = zero,
  __lt = function() return false end, __le = function() return false end })
for _, m in ipairs{ "net", "httpd", "websocket", "mqtt", "i2s", "audio", "ble", "ipc", "controller", "ram", "zlib", "np",
                    "viper", "device", "service_ui", "uart", "pad" } do
  if rawget(_G, m) == nil then _G[m] = ghost end
end
pad = setmetatable({ connected = false, buttons = 0, lx = 0, ly = 0, rx = 0, ry = 0 }, { __index = function() return 0 end, __call = function() return nil end })
local function noop() end
local function loose(t) return setmetatable(t, { __index = function() return ghost end }) end

-- ---------------------------------------------------------------- tmr
tmr = { ALARM_SINGLE = 0, ALARM_AUTO = 1, ALARM_SEMI = 2 }
local Timer = {}
Timer.__index = Timer
function tmr.create() return setmetatable({ ms = 1000, mode = 0 }, Timer) end
function Timer:register(ms, mode, fn) self.ms, self.mode, self.fn = ms, mode, fn; return true end
function Timer:start()
  if not self.fn then return false end
  self:stop()
  local me = self
  self.h = J.tmr_start(math.max(1, self.ms), self.mode == tmr.ALARM_AUTO, function()
    if me.mode ~= tmr.ALARM_AUTO then me.h = nil end
    safe("timer", me.fn, me)
  end)
  return true
end
function Timer:alarm(ms, mode, fn) self:register(ms, mode, fn); return self:start() end
function Timer:stop() if self.h then J.tmr_stop(self.h); self.h = nil; return true end return false end
function Timer:unregister() self:stop(); self.fn = nil end
function Timer:interval(ms) self.ms = ms end
function Timer:state() if self.h then return true, self.mode end return false end
function tmr.now() return math.floor(J.now() * 1000) end
function tmr.time() return math.floor(J.now() / 1000) end
tmr.delay = noop; tmr.wdclr = noop; tmr.softwd = noop

-- ---------------------------------------------------------------- time
time = loose{}
function time.get() local ms = J.now(); return os.time(), 0 end
function time.getlocal() return jd(J.localtime()) end
function time.epoch2cal(sec) return jd(J.epoch2cal(sec)) end
function time.ntpenabled() return true end

-- ---------------------------------------------------------------- binary transport (base64) + file
local B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local b64dec_t = {}
for i = 1, 64 do b64dec_t[B64:byte(i)] = i - 1 end
local function b64dec(s)
  local out, n = {}, 0
  local byte, char = string.byte, string.char
  local len = #s
  local i = 1
  while i + 3 <= len do
    local a, b, c, d = byte(s, i, i + 3)
    local v = (b64dec_t[a] << 18) | (b64dec_t[b] << 12) | ((b64dec_t[c] or 0) << 6) | (b64dec_t[d] or 0)
    n = n + 1
    if c == 61 then out[n] = char((v >> 16) & 255)
    elseif d == 61 then out[n] = char((v >> 16) & 255, (v >> 8) & 255)
    else out[n] = char((v >> 16) & 255, (v >> 8) & 255, v & 255) end
    i = i + 4
  end
  return table.concat(out)
end
local function b64enc(s)
  local out, n = {}, 0
  local byte, sub = string.byte, string.sub
  local len = #s
  for i = 1, len, 3 do
    local a, b, c = byte(s, i, i + 2)
    local v = (a << 16) | ((b or 0) << 8) | (c or 0)
    n = n + 1
    out[n] = sub(B64, ((v >> 18) & 63) + 1, ((v >> 18) & 63) + 1) .. sub(B64, ((v >> 12) & 63) + 1, ((v >> 12) & 63) + 1)
      .. (b and sub(B64, ((v >> 6) & 63) + 1, ((v >> 6) & 63) + 1) or "=") .. (c and sub(B64, (v & 63) + 1, (v & 63) + 1) or "=")
  end
  return table.concat(out)
end
local TEXT_EXT = { lua = 1, json = 1, txt = 1, cfg = 1, ini = 1, csv = 1, info = 1, md = 1, html = 1, js = 1, css = 1 }
local bincache, bincache_size = {}, 0
local function readfile(p)
  local ext = tostring(p):match("%.([%w]+)$")
  if ext and TEXT_EXT[ext:lower()] then return J.read(p) end
  local key = tostring(p):lower()
  local hit = bincache[key]
  if hit then return hit end
  local b = J.readb64(p)
  if b == nil then return nil end
  local data = b64dec(b)
  if bincache_size + #data > 8 * 1024 * 1024 then bincache, bincache_size = {}, 0 end
  bincache[key] = data; bincache_size = bincache_size + #data
  return data
end

function lv_canvas_blit_rgb565(id, x, y, w, h, data, opts)
  if type(data) ~= "string" then return false end
  opts = type(opts) == "table" and opts or {}
  local be = opts.byte_order == "be" or opts.byte_order == "big" or opts.byte_order == 1
  lv_canvas_blit_b64(id, x, y, w, h, b64enc(data), opts.offset or 0, opts.stride_bytes or opts.stride or 0, be, opts.swap_rb and true or false)
  return true
end

-- i2s: microphone input only (RX). 32-bit little-endian words with the signal in the high 16 bits, like the device.
i2s = setmetatable({ MODE_MASTER = 1, MODE_SLAVE = 2, MODE_TX = 4, MODE_RX = 8, CHANNEL_ONLY_LEFT = 1, CHANNEL_ONLY_RIGHT = 2,
  CHANNEL_RIGHT_LEFT = 0, FORMAT_I2S = 1 }, { __index = function() return ghost end })
function i2s.start(id, cfg)
  if type(cfg) == "table" and type(cfg.mode) == "number" and (cfg.mode & 8) ~= 0 then return J.mic_start() and true or false end
  return nil
end
function i2s.read(id, n, timeout)
  local b = J.mic_read(n or 2048)
  if b and #b > 0 then return b64dec(b) end
  return ""
end
function i2s.stop() J.mic_stop() end

-- ---------------------------------------------------------------- file
file = {}
function file.exists(p) return J.exists(p) and true or false end
function file.getcontents(p) return readfile(p) end
function file.putcontents(p, s) J.write(p, s); return true end
function file.stat(p) return jd(J.stat(p)) end
function file.listdir(d) return jd(J.listdir(d or "/sd")) or {} end
function file.list() local r = {}; for _, e in ipairs(file.listdir("/sd")) do r[e.name] = e.size end return r end
function file.mkdir() return true end
function file.rmdir() return true end
function file.remove(p) J.remove(p) end
function file.rename(a, b) return J.rename(a, b) and true or false end
function file.fsinfo() return 1000000000, 0, 1000000000 end
file.name = function(p) return tostring(p):match("[^/]*$") end
local FD = {}
FD.__index = FD
function file.open(path, mode)
  mode = mode or "r"
  local fd = setmetatable({ path = path, mode = mode, pos = 1 }, FD)
  if mode:sub(1, 1) == "w" then fd.data = ""; fd.dirty = true
  else
    local d = readfile(path)
    if d == nil then if mode:sub(1, 1) == "a" then d = "" else return nil end end
    fd.data = d
    if mode:sub(1, 1) == "a" then fd.pos = #d + 1 end
  end
  return fd
end
function FD:read(n)
  if self.pos > #self.data then return nil end
  local chunk
  if type(n) == "string" then
    local e = self.data:find(n, self.pos, true); chunk = self.data:sub(self.pos, e or #self.data)
  else chunk = self.data:sub(self.pos, self.pos + (n or 1024) - 1) end
  self.pos = self.pos + #chunk; return chunk
end
function FD:readline()
  if self.pos > #self.data then return nil end
  local e = self.data:find("\n", self.pos, true)
  local line = self.data:sub(self.pos, e or #self.data); self.pos = self.pos + #line; return line
end
function FD:write(s) self.data = self.data:sub(1, self.pos - 1) .. s .. self.data:sub(self.pos + #s); self.pos = self.pos + #s; self.dirty = true; return true end
function FD:writeline(s) return self:write(s .. "\n") end
function FD:seek(whence, off)
  off = off or 0
  if whence == "set" then self.pos = off + 1 elseif whence == "end" then self.pos = #self.data + off + 1 else self.pos = self.pos + off end
  return self.pos - 1
end
function FD:flush() if self.dirty then J.write(self.path, self.data); self.dirty = false end return true end
function FD:close() self:flush(); return true end

function dofile(p)
  local s = J.read(p)
  if not s then error("cannot open " .. tostring(p), 2) end
  local f, e = load(s, "@" .. p)
  if not f then error(e, 0) end
  return f()
end
function loadfile(p) local s = J.read(p); if not s then return nil, "cannot open " .. tostring(p) end return load(s, "@" .. p) end
local appdir = "/sd/apps/" .. APP.id .. "/"
table.insert(package.searchers, 2, function(name)
  local rel = name:gsub("%.", "/")
  for _, c in ipairs{ appdir .. rel .. ".lua", appdir .. "modules/" .. rel .. ".lua", appdir .. rel .. "/init.lua" } do
    local s = J.read(c)
    if s then local f, e = load(s, "@" .. c); if f then return f, c end error(e, 0) end
  end
  return "\n\tno app file for '" .. name .. "'"
end)

-- ---------------------------------------------------------------- key / app
key = { LEFT = 1, RIGHT = 2, UP = 3, DOWN = 4, HOME = 5, START = 1, SHORT = 2, LONG_START = 3, LONG_REPEAT = 4, LONG_END = 5, EXIT = 6 }
local key_by_code, key_all, appev = {}, nil, {}
function key.on(a, b)
  if type(a) == "function" then key_all = a else key_by_code[a] = b end
end
function key.off(code) if code == nil then key_by_code = {}; key_all = nil else key_by_code[code] = nil end end
function __key_event(code, evt)
  local ts = millis()
  if key_by_code[code] then safe("key", key_by_code[code], evt, ts) end
  if key_all then safe("key", key_all, code, evt, ts) end
  if appev.key then safe("app.on(key)", appev.key, "key", evt, code, ts) end
end
function __imu_event(roll, pitch)
  __imu = { roll, pitch }
  if appev.imu then safe("app.on(imu)", appev.imu, "imu", roll, pitch, 0, 0, 0, millis()) end
end
local imu_seq, accel = 0, nil
imu = {}
function __accel_event(x, y, z) accel = { x, y, z }; imu_seq = imu_seq + 1 end     -- in g, pushed by the page (DeviceMotion)
function imu.raw()
  if accel then
    return math.floor(accel[1] * 4096), math.floor(accel[2] * 4096), math.floor(accel[3] * 4096), 0, 0, 0, millis(), imu_seq
  end
  local r, p = math.rad((__imu or { 0, 0 })[1]), math.rad((__imu or { 0, 0 })[2])   -- no sensor: derive from the tilt pad
  imu_seq = imu_seq + 1
  return math.floor(math.sin(p) * 4096), math.floor(math.sin(r) * 4096), math.floor(math.cos(r) * math.cos(p) * 4096), 0, 0, 0, millis(), imu_seq
end

local exiting = false
app = loose{}
function app.exiting() return exiting end
function app.exit() exiting = true; J.exit(); return true end
function app.current()
  return { id = APP.id, name = APP.name, entry = "/sd/apps/" .. APP.id .. "/" .. APP.entry, dir = "/sd/apps/" .. APP.id, path = "/sd/apps/" .. APP.id }
end
function app.list() return {} end
function app.launch(id) J.launch(id); return true end
function app.rescan() return true end
function app.last_error() return nil end
function app.on(name, fn) appev[name] = fn end
function app.route_base() return "/apps/" .. APP.id end
function app.services() return {} end
function app.start_service() return true end
function app.set_home_exit() return true end
function app.set_webui() return true end

-- ---------------------------------------------------------------- sys / wifi / http
sys = loose{}
function sys.getvolume() return 60 end
function sys.getvolumestate() return 60, false end
function sys.usage() return { cpu = 0, heap = 0, psram = 0 } end
function sys.getbrightness() return 100 end
function sys.version() return "1.213" end   -- emulated firmware version

wifi = setmetatable({ STATION = 1, SOFTAP = 2, STATIONAP = 3, NULLMODE = 0 }, { __index = function() return ghost end })
wifi.sta = setmetatable({}, { __index = function() return noop end })
function wifi.sta.getip() return "192.168.1.2", "255.255.255.0", "192.168.1.1" end
function wifi.sta.status() return 5 end
function wifi.mode() return 1 end

http = loose{ DELAYACK = 1 }
local function hreq(method, url, opts, body, cb)
  opts = opts or {}
  local headers = opts.headers or ((opts.timeout == nil) and opts or {})
  J.http(method, url, json.encode(headers), body or "", opts.timeout or 20000, function(code, text)
    if cb then safe("http callback", cb, code, text, {}) end
  end)
end
function http.get(url, headers, cb) if type(headers) == "function" then cb, headers = headers, {} end hreq("GET", url, headers, nil, cb) end
function http.post(url, headers, body, cb) hreq("POST", url, headers, body, cb) end
function http.request(url, method, headers, body, cb) hreq(method or "GET", url, headers, body, cb) end

-- ---------------------------------------------------------------- animations (lv_anim_*)
local running = {}
local function clamp01(x) return x < 0 and 0 or (x > 1 and 1 or x) end
function lv_anim_path_linear(t) return t end
function lv_anim_path_step(t) return t >= 1 and 1 or 0 end
function lv_anim_path_ease_in(t) return t * t * t end
function lv_anim_path_ease_out(t) local u = 1 - t; return 1 - u * u * u end
function lv_anim_path_ease_in_out(t) if t < 0.5 then return 4 * t * t * t end local u = -2 * t + 2; return 1 - u * u * u / 2 end
function lv_anim_path_overshoot(t) local c1 = 1.70158; local c3 = c1 + 1; local u = t - 1; return 1 + c3 * u * u * u + c1 * u * u end
function lv_anim_path_bounce(t)
  local n1, d1 = 7.5625, 2.75
  if t < 1 / d1 then return n1 * t * t
  elseif t < 2 / d1 then t = t - 1.5 / d1; return n1 * t * t + 0.75
  elseif t < 2.5 / d1 then t = t - 2.25 / d1; return n1 * t * t + 0.9375
  else t = t - 2.625 / d1; return n1 * t * t + 0.984375 end
end
function lv_anim_t() return { time = 500, delay = 0, from = 0, to = 0, path = lv_anim_path_ease_in_out, repeat_count = 1, early = true } end
function lv_anim_init(a) a.time, a.delay, a.path, a.repeat_count = 500, 0, lv_anim_path_ease_in_out, 1 end
function lv_anim_reset(a) lv_anim_init(a) end
function lv_anim_set_var(a, v) a.var = v end
function lv_anim_set_exec_cb(a, f) a.exec = f end
function lv_anim_set_custom_exec_cb(a, f) a.custom = f end
function lv_anim_set_values(a, s, e) a.from, a.to = s, e end
function lv_anim_set_time(a, t) a.time = t end
function lv_anim_set_delay(a, t) a.delay = t end
function lv_anim_set_path_cb(a, f) a.path = f end
function lv_anim_set_playback_time(a, t) a.pb_time = t end
function lv_anim_set_playback_delay(a, t) a.pb_delay = t end
function lv_anim_set_repeat_count(a, n) a.repeat_count = n end
function lv_anim_set_repeat_delay(a, t) a.repeat_delay = t end
function lv_anim_set_early_apply(a, e) a.early = e end
function lv_anim_set_start_cb(a, f) a.start_cb = f end
function lv_anim_set_ready_cb(a, f) a.ready_cb = f end
function lv_anim_set_deleted_cb(a, f) a.deleted_cb = f end
function lv_anim_set_user_data(a, d) a.user = d end
function lv_anim_get_user_data(a) return a.user end
local function apply(r, v)
  if r.exec then r.exec(r.var, math.floor(v + 0.5)) end
  if r.custom then safe("anim", r.custom, r, math.floor(v + 0.5)) end
end
function lv_anim_start(a)
  local r = {}
  for k, v in pairs(a) do r[k] = v end
  r.src = a
  r.t0 = J.now() + (a.delay or 0); r.dir = 1; r.cycles = 0; r.started = false
  running[#running + 1] = r
  if a.early ~= false then apply(r, a.from) end
  return r
end
function lv_anim_del(obj, cb)
  local n = false
  for i = #running, 1, -1 do
    local r = running[i]
    if r.var == obj and (cb == nil or r.exec == cb) then table.remove(running, i); n = true end
  end
  return n
end
function lv_anim_del_all() running = {} end
function lv_anim_count_running() return #running end
function lv_anim_speed_to_time(speed, s, e) return math.floor(math.abs(e - s) * 1000 / math.max(1, speed)) end
function __tick(now)
  for i = #running, 1, -1 do
    local r = running[i]
    if r and now >= r.t0 then
      if not r.started then r.started = true; if r.start_cb then safe("anim start", r.start_cb, r) end end
      local dur = r.dir == 1 and r.time or (r.pb_time or r.time)
      local p = dur <= 0 and 1 or clamp01((now - r.t0) / dur)
      local e = r.path(p)
      local from, to = r.from, r.to
      if r.dir == -1 then from, to = to, from end
      apply(r, from + (to - from) * e)
      if p >= 1 then
        if r.dir == 1 and r.pb_time then r.dir = -1; r.t0 = now + (r.pb_delay or 0)
        else
          r.cycles = r.cycles + 1
          if r.repeat_count == 0xFFFF or r.cycles < r.repeat_count then r.dir = 1; r.t0 = now + (r.repeat_delay or 0)
          else
            for j = #running, 1, -1 do if running[j] == r then table.remove(running, j) end end
            if r.ready_cb then safe("anim ready", r.ready_cb, r) end
            if r.deleted_cb then safe("anim deleted", r.deleted_cb, r) end
          end
        end
      end
    end
  end
end

-- ---------------------------------------------------------------- unknown lv_* / LV_* names: record, never crash
setmetatable(_G, { __index = function(t, k)
  if type(k) == "string" then
    if k:sub(1, 3) == "lv_" then J.missing(k); local f = function() return nil end; rawset(t, k, f); return f end
    if k:sub(1, 3) == "LV_" then J.missing(k); rawset(t, k, 0); return 0 end
  end
  return nil
end })

function __run(path)
  local src = J.read(path)
  if not src then error("entry not found: " .. path) end
  local f, e = load(src, "@" .. path)
  if not f then error(e, 0) end
  return f()
end
