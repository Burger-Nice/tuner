// How often a film sends its place to the Rapt account (AIRGLOW-V: every save was a push, 700 an hour, and the server's
// daily limit ran out), and a server that says slow down: nothing is lost, and it goes out by itself when it may.
// One PC (Chromium with stub.js) against the local Worker. Run: tests/tv/serve.sh; node tests/desktop/sync-rate.js
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const APP = process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html', OLD = 'http://127.0.0.1:8899', ACCT = 'http://127.0.0.1:8790';
let bad = 0;
const check = (name, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(66)} ${d}`); };
(async () => {
  require('child_process').spawnSync(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'tv', 'account-phone.mjs'), '--count'], { encoding: 'utf8' });   // (the owner exists)
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.on('pageerror', (e) => check('no page errors', false, e.message));
  let pushes = 0, refuse = false;
  await p.route(`${ACCT}/v1/sync`, (r) => { if (r.request().method() !== 'POST') return r.fallback(); if (refuse) { pushes++; return r.fulfill({ status: 429, json: { error: 'slow_down' }, headers: { 'access-control-allow-origin': '*' } }); } pushes++; return r.fallback(); });
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript(([H, ACCT]) => { window.TUNER_TEST = 1; for (const [k, v] of Object.entries({ acctHost: ACCT, nbaBase: `${H}/espn`, cinemetaBase: `${H}/addon/cinemeta` })) localStorage.setItem(`tuner.${k}`, JSON.stringify(v)); }, [OLD, ACCT]);
  await p.clock.install();
  await p.goto(APP);
  const run = async (s) => { for (let i = 0; i < s; i++) { await p.clock.runFor(1000); await new Promise((r) => setTimeout(r, 12)); } };
  const real = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f).catch(() => false)) return true; await run(1); await new Promise((r) => setTimeout(r, 100)); } return false; };
  await real(() => !!window.__desktopReady);
  await p.evaluate(async ([server]) => { const s = await import('/tv/js/session.js'); await s.signIn({ type: 'xtream', server, username: 'demo', password: 'demo', name: 'demo' }); }, [OLD]);
  await p.evaluate(() => window.__tunerTest.go('signin', { acct: 'in' }));
  await real(() => !!document.querySelector('#agEmail'));
  await p.fill('#agEmail', 'owner@example.com'); await p.fill('#agPw', 'correct horse battery'); await p.click('[data-act="agGo"]');
  await real(() => { const m = document.querySelector('[data-act="merge"]'); if (m && !m._t) { m._t = 1; m.click(); } return Object.keys(localStorage).some((k) => k.startsWith('tuner.acctMerged')); });
  const idle = () => real(async () => (await import('/tv/js/account/sync.js')).syncStatus().state === 'idle');
  await run(20); await idle();
  // half an hour of a film: a save every 6 s, as the player does
  const film = async (min) => { for (let i = 0; i < min * 10; i++) { await p.evaluate(async (i) => { const { busy } = await import('/tv/js/catalog.js'); busy.watching = () => true; const s = await import('/tv/js/state.js'); window.__t = (window.__t || 0) + 6; s.recordProgress({ kind: 'movie', id: '777', name: 'Film' }, window.__t, 6000, true); }, i); await run(6); } };
  pushes = 0; await film(30);
  check('half an hour of a film: a push every 5 minutes at most', pushes >= 3 && pushes <= 8, `${pushes} pushes`);
  await film(2); pushes = 0;
  await p.evaluate(async () => { const { busy } = await import('/tv/js/catalog.js'); busy.watching = () => false; (await import('/tv/js/state.js')).emit('player-closed'); });
  await run(8);
  check('and at once when it closes', pushes === 1, `${pushes}`);
  // the server says slow down
  refuse = true; pushes = 0;
  await p.evaluate(async () => { const s = await import('/tv/js/state.js'); s.toggleFav({ kind: 'live', id: 4242, name: 'Ch' }, true); s.recordProgress({ kind: 'movie', id: '778', name: 'Other' }, 900, 6000, true); });
  await run(10);
  const line = () => p.evaluate(async () => { const Y = await import('/tv/js/account/sync.js'); return Y.problemText(Y.syncStatus()); });
  check('refused: Account says so and when it tries again', /slow down · trying again in 2 min/.test(await line()), await line());
  await film(10);
  check('while refused it asks a few times, not at every save', pushes >= 2 && pushes <= 3, `${pushes} asked`);
  check('the wait grows', /in 1\d min/.test(await line()), await line());
  const kept = await p.evaluate(async () => { const { S } = await import('/tv/js/state.js'); return !!S.favs['live:4242'] && !!S.progress['movie:778']; });
  check('what changed meanwhile is still here', kept);
  refuse = false; await run(31 * 60); await idle();
  check('it goes out by itself once the server takes it', await idle() && await p.evaluate(async () => { const acct = await import('/tv/js/account/acct.js'); const K = await import('/tv/js/account/crypto.js'); let cur = 0, more = true; const names = []; while (more) { const r = await acct.authed('GET', `/v1/sync?since=${cur}&limit=200`); for (const x of r.records) if (!x.deleted && ['favs', 'progress'].includes(x.col)) names.push((await K.decryptRecord(acct.keys(), acct.me().id, x)).n); cur = r.seq; more = r.more; } return names.some((n) => n.endsWith('live:4242')) && names.some((n) => n.endsWith('movie:778')); }));
  await b.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
