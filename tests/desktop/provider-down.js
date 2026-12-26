// What the Windows app says when the provider is the trouble: its server doesn't answer, answers an error, or the
// subscription has ended. In Chromium with tests/desktop/stub.js (its mpv made to fail), against the fake provider.
// Run: tests/tv/serve.sh first, then node tests/desktop/provider-down.js [outdir]
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const H = 'http://127.0.0.1:8899', APP = process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html';
const out = process.argv[2] ? path.resolve(process.argv[2]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(56)} ${String(detail).slice(0, 260)}`); };

async function run(b, name, { days, answer, pill, row, msg, checkLine }) {
  const p = await (await b.newContext({ viewport: { width: 1456, height: 780 } })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  let down = false;
  const login = { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + days * 86400), active_cons: '0', max_connections: '2' }, server_info: { timezone: 'Atlantic/Reykjavik' } };
  await p.route((u) => u.href.startsWith(`${H}/player_api.php`) && !u.searchParams.get('action'), (r) => {
    if (!down || answer === 'ok') return r.fulfill({ json: login, headers: { 'access-control-allow-origin': '*' } });
    return answer === 'none' ? r.abort() : r.fulfill({ status: answer, body: '', headers: { 'access-control-allow-origin': '*' } });
  });
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript((H) => {
    window.TUNER_TEST = 1;
    for (const [k, v] of Object.entries({ nbaBase: `${H}/espn`, nbaWebBase: `${H}/espnweb`, nbaContentBase: `${H}/espncontent`, cinemetaBase: `${H}/addon/cinemeta` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    const subs = new Set(), on = window.tuner.mpv.onEvent;   // every link fails, as mpv says it
    window.tuner.mpv.onEvent = (f) => { subs.add(f); return on(f); };
    window.tuner.mpv.load = async (id) => { setTimeout(() => subs.forEach((f) => f({ id, type: 'end-file', reason: 'error', error: 'mpv could not open the stream (loading failed).' })), 50); return { ok: true }; };
    window.tuner.mpv.probe = async () => ({ ok: false, line: '', error: 'Failed to open the link' });
  }, H);
  const text = (sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
  const until = async (f, ms = 12000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await p.waitForTimeout(150); } return v; };
  await p.goto(APP);
  await p.evaluate(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }))); await p.click('[data-act="noacct"]'); await p.click('[data-act="hubtv"]');
  await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo');
  await p.click('#siGo');
  await p.waitForFunction(() => window.__tunerTest?.state().acc, null, { timeout: 15000 });
  down = true;
  await p.reload();
  await p.waitForFunction(() => window.__desktopReady && window.__tunerTest, null, { timeout: 15000 });
  if (pill) check(`${name}: the bar says so`, await until(async () => pill.test(await text('.offl'))), await text('.offl'));
  await p.evaluate(() => window.__tunerTest.go('account'));
  await p.click('[data-grp="provider"]');
  check(`${name}: Account's provider row`, await until(async () => row.test(await text('.pg-account .ac-row'))) && !/-\d+ day/.test(await text('.pg-account')), await text('.pg-account .ac-row'));
  if (out) await p.screenshot({ path: `${out}/${name}-account.png` });
  await p.click('[data-act="conncheck"]');
  check(`${name}: Check the connection`, await until(async () => checkLine.test(await text('.ck-out')) && !/youtube/.test(await text('.ck-out'))), await text('.ck-out'));
  await p.click('.act2 [data-act="no"]');
  await p.evaluate(() => window.__tunerTest.go('live'));
  await p.waitForSelector('.gd-ch', { timeout: 15000 });
  await p.click('.gd-ch');
  check(`${name}: the player`, await until(async () => msg.test(await text('.pv-msg'))), await text('.pv-msg'));
  if (out) await p.screenshot({ path: `${out}/${name}-player.png` });
  check(`${name}: no page errors`, !errs.length, errs.join(' | '));
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  await Promise.all([
    run(b, 'silent-ended', { days: -32, answer: 'none', pill: /Subscription ended/, row: /Ended .*Renew.*Ended/, msg: /isn't answering.*was due to end on/, checkLine: /isn't answering.*was due to end on/ }),
    run(b, 'silent', { days: 90, answer: 'none', pill: /Provider not answering/, row: /Expires .*Not answering/, msg: /isn't answering.*can't be reached/, checkLine: /isn't answering/ }),
    run(b, 'http-error', { days: 90, answer: 503, pill: /Provider not answering/, row: /Not answering/, msg: /only says error 503/, checkLine: /error 503/ }),
    run(b, 'ended', { days: -2, answer: 'ok', row: /Ended .*Ended/, msg: /subscription has ended.*It ended on/, checkLine: /subscription has ended/ }),
    run(b, 'good', { days: 90, answer: 'ok', row: /Expires .*Active/, msg: /This stream stopped.*loading failed/, checkLine: /Account active until/ }),
  ]);
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
