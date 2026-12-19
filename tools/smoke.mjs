// Headless smoke test: open every app, run a few seconds, press keys, record errors + whether the screen draws/changes.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const url = process.env.URL || 'http://localhost:8137/';
const only = process.argv.slice(2);
const VARIANT = process.env.VARIANT || '';
const apps = JSON.parse(fs.readFileSync('web/apps.json', 'utf8')).apps.filter(a => !only.length || only.includes(a.id));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
const sample = () => {
  const c = document.querySelector('#screen'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let nz = 0, h = 0; const cols = new Set();
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; if (v) nz++; h = (h * 31 + v) | 0; if (cols.size < 64) cols.add(v); }
  return { nz: +(nz / (d.length / 4)).toFixed(3), h, colors: cols.size };
};
for (const a of apps) {
  const t0 = Date.now(); const page = await browser.newPage(); await page.setViewport({ width: 420, height: 900 });
  const pageErrors = []; page.on('pageerror', e => pageErrors.push(e.message));
  const r = { id: a.id };
  try {
    await page.goto(`${url}${process.env.NOSRC ? '' : '?src=/src/'}#/${encodeURIComponent(a.id.toLowerCase())}${VARIANT ? '/' + VARIANT : ''}`, { waitUntil: 'load', timeout: 20000 });
    await page.waitForFunction(() => window.__hc && window.__hc.rt.running, { timeout: 25000 });
    await new Promise(r => setTimeout(r, 2500));
    const s1 = await page.evaluate(sample);
    const shot = async (name) => { const u = await page.evaluate(() => document.querySelector('#screen').toDataURL('image/png')); fs.writeFileSync(`.local/shots/${name}.png`, Buffer.from(u.split(',')[1], 'base64')); };
    await shot(a.id + (VARIANT ? '.' + VARIANT : ''));
    if (process.env.LONG) {            // soak: random keys + tilt for N seconds, watch for errors / hangs
      const end = Date.now() + (+process.env.LONG) * 1000;
      while (Date.now() < end) {
        await page.evaluate(() => { const rt = window.__hc.rt; const k = [1, 2, 3, 4][Math.random() * 4 | 0]; rt.key(k, 1); rt.key(k, 2); if (Math.random() < 0.3) rt.key(5, 1), rt.key(5, 2); rt.imu((Math.random() - .5) * 60, (Math.random() - .5) * 60); });
        await new Promise(r => setTimeout(r, 120));
        if (await page.evaluate(() => document.querySelector('#play-view').hidden)) { await page.evaluate(() => window.__hc.rt.launch(window.__hc.rt.app.id)); }
      }
    }
    for (const k of [3, 2, 4, 1, 2]) await page.evaluate((k) => { const rt = window.__hc.rt; rt.key(k, 1); rt.key(k, 2); }, k);
    await new Promise(r => setTimeout(r, 1200));
    const s2 = await page.evaluate(sample);
    await shot(a.id + '.after');
    const diag = await page.evaluate(() => ({ ...window.__hc.diag(), vfs: window.__hc.vfs() }));
    await page.evaluate(() => { const rt = window.__hc.rt; rt.key(5, 1); rt.key(5, 2); });
    await new Promise(r => setTimeout(r, 400));
    r.homeExits = await page.evaluate(() => document.querySelector('#play-view').hidden);
    Object.assign(r, { nz: s2.nz, colors: s2.colors, changes: s1.h !== s2.h, frames: diag.frames, errors: diag.errors.slice(0, 4), missing: Object.keys(diag.missing), logs: diag.logs.slice(0, 3), failed: diag.vfs.failed.slice(0, 3), sync: diag.vfs.netSync, pageErrors });
  } catch (e) { r.fatal = e.message.split('\n')[0]; r.pageErrors = pageErrors; }
  r.ms = Date.now() - t0; results.push(r);
  const flag = r.fatal ? 'FATAL' : r.errors.length ? 'ERR  ' : r.nz < 0.002 ? 'BLANK' : 'ok   ';
  console.log(`${flag} ${a.id.padEnd(14)} home=${r.homeExits ? 'exit' : '-'} nz=${r.nz ?? '-'} col=${r.colors ?? '-'} chg=${r.changes ?? '-'} fr=${r.frames ?? '-'} miss=${(r.missing || []).length} ${r.fatal || (r.errors[0] || '').slice(0, 110)}`);
  await page.close();
}
fs.writeFileSync('.local/smoke.json', JSON.stringify(results, null, 1));
await browser.close();
