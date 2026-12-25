// Nothing kept in a Rapt account is lost between two devices (account/sync.js): a new device signing in, signing out and
// in again, a device that comes back after months, a favourite taken away and saved again. Two PCs (Chromium with
// stub.js) against their own local Worker (so 90 days can pass). Run: tests/tv/serve.sh first, then
// node tests/desktop/account-loss.js [1|2|3|4]   (one of the four cases; none: all)
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const APP = process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html', OLD = 'http://127.0.0.1:8899', PORT = 8795, ACCT = `http://127.0.0.1:${PORT}`;
let bad = 0;
const check = (name, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(66)} ${String(d).slice(0, 200)}`); };
async function pc(b, name) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(`${name}: ${e.message}`));
  // (the login: any password, so a changed one can be told apart)
  await p.route((u) => /^\/player_api\.php/.test(u.pathname) && !u.searchParams.get('action'), (r) => r.fulfill({ json: { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + 90 * 86400), max_connections: '2', active_cons: '0' }, server_info: {} }, headers: { 'access-control-allow-origin': '*' } }));
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript(([H, ACCT]) => { window.TUNER_TEST = 1; for (const [k, v] of Object.entries({ acctHost: ACCT, nbaBase: `${H}/espn`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v)); }, [OLD, ACCT]);
  await p.goto(APP);
  return p;
}
const until = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return v; };
const sync = (p) => p.evaluate(async () => { const Y = await import('/tv/js/account/sync.js'); await Y.syncNow(); await Y.syncNow(); return Y.syncStatus().state; });
const addProvider = (p, password, server = OLD) => p.evaluate(async ([server, password]) => { const s = await import('/tv/js/session.js'); await s.signIn({ type: 'xtream', server, username: 'demo', password, name: new URL(server).host }); }, [server, password]);
const accountIn = async (p) => {
  await p.evaluate(() => window.__tunerTest.go('signin', { acct: 'in' }));
  await p.fill('#agEmail', 'owner@example.com'); await p.fill('#agPw', 'correct horse battery'); await p.click('[data-act="agGo"]');
  if (await until(() => p.evaluate(() => (/already has things/.test(document.body.textContent) ? 'ask' : Object.keys(localStorage).some((k) => k.startsWith('tuner.acctMerged')) ? 'in' : ''))) === 'ask') await p.click('[data-act="merge"]');
  await until(() => p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('tuner.acctMerged'))));
  await sync(p);
};
const has = (p) => p.evaluate(async () => { const { S } = await import('/tv/js/state.js'); return `${Object.keys(S.favs).map((k) => k.replace('live:', '')).sort()} | ${Object.keys(S.progress).map((k) => k.replace('movie:', '')).sort()}`; });
const seed = (p, favs, films) => p.evaluate(async ([favs, films]) => { const s = await import('/tv/js/state.js'); for (const f of favs) s.toggleFav({ kind: 'live', id: f, name: `Ch ${f}` }, true); for (const k of films) s.recordProgress({ kind: 'movie', id: k, name: `M ${k}` }, 600, 6000, true); }, [favs, films]);
const drop = (p, fav, film) => p.evaluate(async ([fav, film]) => { const s = await import('/tv/js/state.js'), { S, store } = s; s.toggleFav({ kind: 'live', id: fav, name: `Ch ${fav}` }, false); if (film) { delete S.progress[`movie:${film}`]; store.set(`a:${S.acc.id}:progress`, S.progress); } }, [fav, film]);
const is = async (name, p, want) => check(name, await until(async () => (await has(p)) === want, 8000), await has(p));
const CASES = {
  // the provider's password changed after the favourites were saved: its record is newer than theirs
  1: async (fresh) => {
    const a = await fresh('A');
    await addProvider(a, 'one'); await accountIn(a); await seed(a, [101, 102, 103], ['11', '12', '13']); await sync(a);
    await addProvider(a, 'two'); await sync(a);
    const c = await fresh('B'); await accountIn(c); await sync(c);
    await is('a new device gets what the account has', c, '101,102,103 | 11,12,13');
    await sync(a);
    await is('and nothing is lost on the first one', a, '101,102,103 | 11,12,13');
  },
  2: async (fresh) => {
    const a = await fresh('A');
    await addProvider(a, 'one'); await accountIn(a); await seed(a, [101, 102, 103], ['11', '12']); await sync(a);
    const c = await fresh('B'); await accountIn(c); await sync(c);
    await a.evaluate(async () => (await import('/tv/js/account/acct.js')).signOut());
    await drop(c, 101, '11'); await seed(c, [200], []); await sync(c);
    await accountIn(a); await a.waitForTimeout(3000); await sync(a); await sync(c); await sync(a);
    await is('signed out and in again: what the other device removed stays removed', a, '102,103,200 | 12');
    await is('and doesn\'t come back on that one', c, '102,103,200 | 12');
  },
  3: async (fresh, purge) => {
    const a = await fresh('A');
    await addProvider(a, 'one'); await accountIn(a); await seed(a, [101, 102, 103], ['11', '12']); await sync(a);
    const c = await fresh('B'); await accountIn(c); await sync(c);
    await until(async () => (await has(c)) === '101,102,103 | 11,12');
    await c.waitForTimeout(1000);   // (what it knows of the account is written half a second after a sync)
    const url = c.url(); await c.goto(`${new URL(APP).origin}/version.txt`);   // (B is off)
    await drop(a, 101, '11'); await sync(a); await purge();
    await c.goto(url); await until(() => c.evaluate(() => !!window.__desktopReady)); await c.waitForTimeout(2500); await sync(c); await sync(a);
    await is('back after months: what was removed meanwhile goes there too', c, '102,103 | 12');
    await is('and isn\'t put back on the others', a, '102,103 | 12');
  },
  4: async (fresh, purge) => {
    const a = await fresh('A');
    await addProvider(a, 'one'); await accountIn(a); await seed(a, [101, 102, 103], ['11']); await sync(a);
    const c = await fresh('B'); await accountIn(c); await sync(c);
    await until(async () => (await has(c)) === '101,102,103 | 11');
    await drop(a, 101); await sync(a); await sync(c); await purge();
    await seed(a, [101], []); await sync(a); await sync(a); await sync(c);
    await is('removed, and saved again months later: saved', a, '101,102,103 | 11');
    await is('on every device', c, '101,102,103 | 11');
  },
};
(async () => {
  const { serve, localEnv } = await import('../../worker/test/server.js'), { housekeeping } = await import('../../worker/src/cron.js');
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  for (const n of process.argv[2] ? [process.argv[2]] : Object.keys(CASES)) {
    const env = localEnv({ file: ':memory:' }), srv = await serve(PORT, env), errs = [];
    await new Promise((r) => { require('child_process').spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'tv', 'account-phone.mjs'), '--count'], { env: { ...process.env, ACCT_URL: ACCT } }).on('exit', r); });   // (the owner exists)
    const pages = [];
    const fresh = async (name) => { const p = await pc(b, name); pages.push(p); await until(() => p.evaluate(() => !!window.__desktopReady)); return p; };
    // (90 days: the Worker forgets what was deleted)
    const purge = async () => { await env.DB.prepare('UPDATE records SET updated_at = 0 WHERE deleted = 1').bind().run(); await housekeeping(env); };
    await CASES[n](fresh, purge);
    for (const p of pages) { errs.push(...p.errs); await p.context().close(); }
    check(`no page errors (${n})`, !errs.length, errs.slice(0, 2).join(' / '));
    if (srv?.close) await new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); });
  }
  await b.close();
  console.log(bad ? `${bad} failed` : 'account-loss: ok');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
