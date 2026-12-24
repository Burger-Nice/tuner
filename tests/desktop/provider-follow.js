// A provider or add-on changed on one device of a Rapt account reaches the others by itself (account/flow.js). Two PCs
// (Chromium with stub.js) on one account against the local Worker; "the other provider" is the fake one under its other
// name (localhost). Run: tests/tv/serve.sh first, then node tests/desktop/provider-follow.js
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const APP = process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html', OLD = 'http://127.0.0.1:8899', NEW = 'http://localhost:8899';
let bad = 0;
const check = (name, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(66)} ${String(d).slice(0, 200)}`); };
const dead = new Set();   // servers that don't answer
let days = 90;
async function pc(b, name) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(`${name}: ${e.message}`));
  // (the login: any password, so a changed one can be told apart)
  await p.route((u) => /^\/player_api\.php/.test(u.pathname) && !u.searchParams.get('action'), (r) => (dead.has(new URL(r.request().url()).origin) ? r.abort()
    : r.fulfill({ json: { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + days * 86400), max_connections: '2', active_cons: '0' }, server_info: {} }, headers: { 'access-control-allow-origin': '*' } })));
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript((H) => { window.TUNER_TEST = 1; for (const [k, v] of Object.entries({ acctHost: 'http://127.0.0.1:8790', nbaBase: `${H}/espn`, cinemetaBase: `${H}/addon/cinemeta`, stremioApi: `${H}/stremio-api` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v)); }, OLD);
  await p.goto(APP);
  return p;
}
const here = (p) => p.evaluate(async () => { const { S } = await import('/tv/js/state.js'); return S.acc && { server: S.acc.server, password: S.acc.password, n: S.accounts.length }; });
const until = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return v; };
const sync = (p) => p.evaluate(async () => { const Y = await import('/tv/js/account/sync.js'); await Y.syncNow(); await Y.syncNow(); return Y.syncStatus().state; });
const addProvider = (p, server, password) => p.evaluate(async ([server, password]) => { const s = await import('/tv/js/session.js'); await s.signIn({ type: 'xtream', server, username: 'demo', password, name: new URL(server).host }); }, [server, password]);
const accountIn = async (p) => {
  await p.evaluate(() => window.__tunerTest.go('signin', { acct: 'in' }));
  await p.fill('#agEmail', 'owner@example.com'); await p.fill('#agPw', 'correct horse battery'); await p.click('[data-act="agGo"]');
  if (await until(() => p.evaluate(() => (/already has things/.test(document.body.textContent) ? 'ask' : Object.keys(localStorage).some((k) => k.startsWith('tuner.acctMerged')) ? 'in' : ''))) === 'ask') await p.click('[data-act="merge"]');
  await until(() => p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('tuner.acctMerged'))));
  await sync(p);
};
(async () => {
  require('child_process').spawnSync(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'tv', 'account-phone.mjs'), '--count']);   // (the owner exists)
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const a = await pc(b, 'A'), c = await pc(b, 'B');
  await until(() => a.evaluate(() => !!window.__desktopReady)); await until(() => c.evaluate(() => !!window.__desktopReady));
  await addProvider(a, OLD, 'one'); await accountIn(a);
  await accountIn(c);
  check('a new PC opens the account\'s provider', await until(async () => (await here(c))?.server === OLD), JSON.stringify(await here(c)));

  await addProvider(a, NEW, 'one'); await sync(a);
  await sync(c);
  check('a provider added on A opens on B', await until(async () => (await here(c))?.server === NEW), JSON.stringify(await here(c)));
  check('B says so', await until(() => c.evaluate(() => /Now using localhost/.test(document.body.textContent))));

  await addProvider(a, NEW, 'two'); await sync(a); await sync(c);
  check('a password changed on A is in use on B', await until(async () => (await here(c))?.password === 'two'), JSON.stringify(await here(c)));

  await a.evaluate(async () => { const { store, S } = await import('/tv/js/state.js'); const k = `u:${S.user}:addons`; store.set(k, [...store.get(k, []), { key: 'x1', url: 'https://one.example/manifest.json', on: true, at: Date.now(), manifest: { id: 'one', name: 'One', resources: [], types: [], catalogs: [] }, from: 'link' }]); });
  await sync(a); await sync(c);
  const has = () => c.evaluate(async () => (await import('/tv/js/addons.js')).addons().some((x) => x.url === 'https://one.example/manifest.json'));
  check('an add-on added on A is on B', await until(has));
  await a.evaluate(async () => { const { store, S } = await import('/tv/js/state.js'); const k = `u:${S.user}:addons`; store.set(k, store.get(k, []).filter((x) => x.key !== 'x1')); });
  await sync(a); await sync(c);
  check('an add-on removed on A leaves B', await until(async () => !(await has())));

  const stremio = (p, v) => p.evaluate(async (v) => { const { store, S } = await import('/tv/js/state.js'); const k = `u:${S.user}:stremio`; if (v) store.set(k, v); return store.get(k, null); }, v);
  await stremio(a, { authKey: 'K-old', at: 1000, keep: true }); await sync(a); await sync(c);
  await stremio(a, { authKey: 'K-new', at: 2000, keep: true }); await sync(a);
  await stremio(c, { ...(await stremio(c)), signedOut: true });   // (B touches the old link later)
  await sync(c); await sync(a);
  check('a new Stremio sign-in on A wins over B\'s old one', (await stremio(c))?.authKey === 'K-new' && (await stremio(a))?.authKey === 'K-new', JSON.stringify(await stremio(c)));

  // while something plays: later
  await c.evaluate(async () => { const { busy } = await import('/tv/js/catalog.js'); window.__was = busy.watching; busy.watching = () => true; });
  await addProvider(a, OLD, 'three'); await a.evaluate(async () => { const s = await import('/tv/js/session.js'), { S } = await import('/tv/js/state.js'); await s.switchTo(S.accounts.find((x) => x.server.includes('localhost'))); });
  await addProvider(a, NEW, 'four'); await sync(a); await sync(c); await c.waitForTimeout(1500);
  check('nothing changes on B while it plays', (await here(c))?.password === 'two');
  await c.evaluate(async () => { (await import('/tv/js/catalog.js')).busy.watching = window.__was; });
  check('and it does once the player closes', await until(async () => (await here(c))?.password === 'four', 20000), JSON.stringify(await here(c)));

  // the laptop as it was: the new provider only in its list, the old one open, ended and silent
  await c.evaluate(async (OLD) => { const { store, S } = await import('/tv/js/state.js'); const o = S.accounts.find((x) => x.server === OLD); store.set('active', o.id); store.set('info:' + o.id, { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) - 33 * 86400) } }); }, OLD);
  dead.add(OLD); await c.reload();
  check('an ended, silent provider gives way to the other one', await until(async () => (await here(c))?.server === NEW, 25000), JSON.stringify(await here(c)));
  // ... but one that only doesn't answer stays
  await c.evaluate(async (OLD) => { const { store, S } = await import('/tv/js/state.js'); const o = S.accounts.find((x) => x.server === OLD); store.set('active', o.id); store.set('info:' + o.id, { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + 33 * 86400) } }); }, OLD);
  await c.reload(); await c.waitForTimeout(9000);
  check('a provider that only doesn\'t answer stays open', (await here(c))?.server === OLD, JSON.stringify(await here(c)));
  await c.evaluate(() => window.__tunerTest.go('account')); await c.click('[data-grp="provider"]');
  check('Account offers Switch provider', await until(() => c.evaluate(() => !!document.querySelector('[data-act="switchprov"]'))));
  await c.click('[data-act="switchprov"]'); await c.waitForTimeout(300);
  await c.evaluate(() => [...document.querySelectorAll('.fl button')].find((x) => /localhost/.test(x.textContent))?.click());
  check('and it switches', await until(async () => (await here(c))?.server === NEW));
  check('no page errors', !a.errs.length && !c.errs.length, [...a.errs, ...c.errs].join(' | '));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
