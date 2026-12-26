// Rapt without a TV provider (design/ui-v1/no-provider/SPEC.md), played through on one app: the welcome, the setup page,
// every screen with nothing set up, Play asking for a provider, a restart, the username's letter, Stremio's add-ons and the one
// Rapt suggests, then a provider added later that takes over what was saved meanwhile.
// Run: tests/tv/serve.sh (and the iPhone build on 8779 for phone); node tests/no-provider.js tv|desktop|phone <outdir>
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const app = process.argv[2] || 'tv', out = process.argv[3] || `.tmp/no-provider-${app}`;
const H = 'http://127.0.0.1:8899', TV = app === 'tv', PC = app === 'desktop';
const URL_ = { tv: 'http://127.0.0.1:8777/tv.html', desktop: 'http://127.0.0.1:8777/desktop.html', phone: 'http://127.0.0.1:8779/index.html' }[app];
require('fs').mkdirSync(out, { recursive: true });
let fails = 0;
const check = (name, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(66)} ${ok ? '' : d}`); };
(async () => {
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const ctx = await b.newContext(TV ? { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 } : PC ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (PC) await p.addInitScript({ path: path.join(__dirname, 'desktop', 'stub.js') });
  await p.addInitScript((H) => {
    const set = (k, v) => localStorage.setItem(`tuner.${k}`, JSON.stringify(v));
    window.TUNER_TEST = 1;
    set('nbaBase', `${H}/espn`); set('nbaWebBase', `${H}/espnweb`); set('nbaContentBase', `${H}/espncontent`); set('cinemetaBase', `${H}/addon/cinemeta`); set('stremioApi', `${H}/stremio-api`); set('stremioLink', `${H}/stremio-link`); set('ratingsUrl', `${H}/ratings`); set('acctHost', 'http://127.0.0.1:8790');
  }, H);
  // (the add-on Rapt suggests, answered here: its own address isn't asked by a test)
  await ctx.route('https://*.baby-beamup.club/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { id: 'pw.ers.netflix-catalog', version: '1.0.0', name: 'Streaming Catalogs', description: 'Your favourite streaming services', resources: ['catalog'], types: ['movie', 'series'], catalogs: [{ type: 'movie', id: 'nfx', name: 'Netflix' }] } }));
  let n = 0;
  const ev = (f, a) => p.evaluate(f, a);
  const shot = async (name) => { await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` }); };
  const wait = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(120); } return false; };
  const vis = (sel) => ev((s) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length).pop(); return !!e; }, sel);
  const act = async (sel, ms = 350) => { const ok = await wait((s) => [...document.querySelectorAll(s)].some((x) => x.getClientRects().length), sel, 8000); if (!ok) { check(`there is a ${sel}`, false, await ev(() => document.body.innerText.slice(0, 200))); return; } await ev((s) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length).pop(); e.focus?.(); e.click(); }, sel); await p.waitForTimeout(ms); };
  const go = async (s, a) => { await ev(([x, y]) => window.__tunerTest.go(x, y), [s, a]); await p.waitForTimeout(700); };
  const screen = () => ev(() => window.__tunerTest.state().screen);
  const text = () => ev(() => [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && e.getClientRects().length).map((e) => e.textContent).join(' '));
  const letter = () => ev(() => [...document.querySelectorAll('.avatar')].filter((x) => x.getClientRects().length)[0]?.textContent.trim() || '');
  const up = () => wait((tv) => window.__tunerTest?.state && (!tv || !document.getElementById('app').classList.contains('l-on')) && document.querySelector('[data-act],.hf-e'), TV, 20000);
  const store = (k) => ev((x) => JSON.parse(localStorage.getItem(`tuner.${x}`) || 'null'), k);

  await p.goto(URL_); await up(); await p.waitForTimeout(500);
  check('it opens on the welcome', /Good to have you here/.test(await text())); await shot('welcome');
  await act('[data-act="noacct"]');
  check('Get started: the setup page', /(Bring what you have|Good start|Ready to watch)/.test(await text())); await shot('setup');
  await act('[data-act="hubtv"]');
  check('Live TV: the provider\'s login, with a Not now', await vis('[data-act="later"], [data-act="skipprov"]')); await shot('provider');
  await act('[data-act="later"], [data-act="skipprov"]');
  check('Not now: back on the setup page', /(Bring what you have|Good start|Ready to watch)/.test(await text()));
  check('no team is picked for them', !await vis('[data-act="hubteam"] .ok'));
  await act('[data-act="hubteam"]'); await act('[data-team="MEM"]'); await shot('team'); await act('[data-act="chosen"], [data-act="teamok"]');
  check('Your team is ticked', await vis('[data-act="hubteam"] .ok')); await shot('setup-team');
  await act('[data-act="done"]', 2500);
  check('Go to Home', await screen() === 'home'); await shot('home');
  check('the corner shows a person, not a letter', await letter() === '');

  // every screen, with nothing set up
  await go('live'); check('Live says what it needs', /Live TV needs an IPTV provider/.test(await text()) && await vis('[data-act="addprov"]')); await shot('live');
  await go('nba'); await p.waitForTimeout(1500);
  check('NBA: scores work and nothing says a channel is missing', !/No channel|Looking for the channel|Choose channel/.test(await text())); await shot('nba');
  await ev(async () => { const P = await import(new URL('tv/js/player.js', location.href)), G = await import(new URL('tv/js/games.js', location.href)); P.playGame(G.myGame() || G.nba.games?.[0]); });
  check('Watch live asks for a provider', await wait(() => /To watch games here, add an IPTV provider/.test(document.body.innerText))); await shot('watch');
  await act('[data-act="yes"]'); check('Add a provider: its login', await vis('[data-act="later"], [data-act="skipprov"]'));
  await act('[data-act="later"], [data-act="skipprov"]'); check('and Not now goes back to where it was', await screen() === 'nba', await screen());
  // (from a page opened on top of a tab too; and a finished game never speaks of replays a provider would keep)
  await ev(async (tv) => { const U = await import(new URL(tv ? 'tv/js/router.js' : window.tuner ? 'desktop/ui.js' : 'phone/ui.js', location.href)); U.push('team', { abbr: 'BOS' }); }, TV); await p.waitForTimeout(700);
  await ev(async () => { const { emit } = await import(new URL('tv/js/state.js', location.href)); emit('add-provider'); }); await act('[data-act="later"], [data-act="skipprov"]', 600);
  check('Not now goes back to a page opened on top as well', await screen() === 'team', await screen());
  check('no provider, no replays', await ev(async () => { const C = await import(new URL('tv/js/catchup.js', location.href)); return !C.keepsReplays(); }));
  if (TV) await go('movie'); else await go('lib', { seg: 'movie' });
  check('Movies says where films come from', /Films and series come through/.test(await text())); await shot('movies');
  await go('search'); await shot('search'); await go('saved').catch(() => {});
  await go('account'); if (TV) await act('[data-g="acct"]'); await shot('account');
  if (PC) await act('[data-grp="provider"]'); if (TV) await act('[data-g="provider"]');
  check('Account: Add a provider, no sign out of one', await vis('[data-act="add"], [data-act="addprov"]') && !await vis('[data-act="signout"]')); await shot('account-provider');

  // the username's letter
  if (PC) await act('[data-grp="acct"]'); if (TV) await act('[data-g="acct"]');
  await act('[data-act="username"], [data-act="agUser"]');
  await ev(() => { const f = document.querySelector('#unField, #agun'); f.value = '  ögmundur  '; f.dispatchEvent(new Event('input', { bubbles: true })); }); await shot('username');
  await act(TV ? '#overlays [data-act="go"]' : '[data-act="ok"]');
  await go('home'); check('the corner letter is the username\'s', await letter() === 'Ö', await letter());

  // someone new to Stremio: the steps, and back to the question
  if (TV) await go('first', { hub: true }); else await go('signin', { hub: true });
  await act('[data-act="hubfilms"]'); await shot('films'); await act('[data-act="new"]'); await shot('new-to-stremio');
  check('New to Stremio: four steps', await ev(() => [...document.querySelectorAll('.st-steps')].filter((x) => x.getClientRects().length).pop()?.children.length === 4));
  await act('[data-act="no"]'); check('and Back asks again', await vis('[data-act="new"]')); await act(TV ? '#overlays [data-act="new"]' : '[data-act="no"]'); if (TV) { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  if (PC) {   // (going to another page closes the steps: the question doesn't follow)
    await go('signin', { hub: true }); await act('[data-act="hubfilms"]'); await act('[data-act="new"]'); await go('account'); await p.waitForTimeout(400);
    check('the steps don\'t follow to another page', !await vis('[data-act="new"], .st-steps'));
  }
  if (!TV) {   // Cancel while Stremio signs in: nothing opens afterwards
    await go('signin', { hub: true }); await act('[data-act="hubfilms"]'); await act('[data-act="stremio"]'); await p.waitForTimeout(400);
    await p.route('**/stremio-api/**', async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue(); });
    await p.fill('#se', 'demo@example.com'); await p.fill('#sp', 'demo'); await act('[data-act="ok"]', 100); await act('[data-act="no"]', 100); await p.waitForTimeout(2600);
    check('Cancel while it signs in: nothing opens afterwards', !/Rapt suggests/.test(await text()));
    await p.unroute('**/stremio-api/**');
    await ev(async () => { const A = await import(new URL('tv/js/addons.js', location.href)); await A.stremioSignOut(false); }); await go('signin', { hub: true });
  }
  // Stremio: its add-ons, then the one Rapt suggests
  if (TV) await ev(async (H) => { const A = await import(new URL('tv/js/addons.js', location.href)); void H; await A.stremioLogin('demo@example.com', 'demo'); }, H).catch((e) => check('Stremio signs in', false, e.message));
  if (TV) {
    await go('first', { hub: true }); await act('[data-act="hubfilms"]'); await act('#overlays [data-act="stremio"]', 1500); await shot('stremio');
    await act('#overlays [data-act="add"]', 700);
  } else {
    // (an account with no password: Stremio's own page, opened in the browser)
    await fetch(`${H}/_stremio/reset`, { method: 'POST' });
    await ev(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; if (window.tuner) window.tuner.openExternal = (u) => { window.__opened.push(u); }; });
    await act('[data-act="hubfilms"]'); await act('[data-act="stremio"]'); await shot('stremio-sign-in'); await act('[data-act="code"]');
    check('no password: Stremio\'s own page', await wait(() => { const b = document.querySelector('[data-act="page"]'); return b && !b.disabled; })); await act('[data-act="page"]'); await shot('stremio-page');
    check('it opens in the browser', await ev(() => window.__opened.some((u) => /^https:\/\/link\.stremio\.com\/\w{4}$/.test(u))), await ev(() => window.__opened.join()));
    await fetch(`${H}/_stremio/approve`, { method: 'POST' });
  }
  check('Rapt suggests the add-on that is missing', await wait(() => /Rapt suggests Streaming Catalogs/.test(document.body.innerText))); await shot('suggest');
  await act('[data-act="yes"]', 1200);
  const ad = () => ev(async () => { const A = await import(new URL('tv/js/addons.js', location.href)), G = await import(new URL('tv/js/suggest.js', location.href)); return { ids: A.addons().map((a) => a.manifest.id), missing: G.missing().length, again: G.offer(() => {}, () => {}) }; });
  const a1 = await ad(); check('Add it: added, and not suggested again', a1.missing === 0 && !a1.again, JSON.stringify(a1));
  if (TV) check('the setup page ticks Films and series', await wait(() => !!document.querySelector('[data-act="hubfilms"] .ok')));
  if (TV) { await shot('setup-films'); await act('[data-act="done"]', 800); }

  // saved and part-watched, then a restart
  await ev(async () => { const S = await import(new URL('tv/js/state.js', location.href)); S.toggleFav({ kind: 'movie', id: 'tt0111161', name: 'The Shawshank Redemption' }); S.recordProgress({ kind: 'movie', id: 'tt0068646', name: 'The Godfather' }, 1200, 9000); });
  await p.waitForTimeout(800);
  await p.reload(); await up(); await p.waitForTimeout(1500);
  check('a restart opens Home', await screen() === 'home', await screen()); await shot('home-films');

  // a provider added later
  await ev(async () => { (await import(new URL('tv/js/state.js', location.href))).emit('add-provider'); }); await p.waitForTimeout(500);
  if (TV) { await act('[data-act="type"]'); await ev((H) => { document.querySelector('#fServer').value = H; document.querySelector('#fUser').value = 'demo'; document.querySelector('#fPass').value = 'demo'; }, H); await act('[data-act="signin"]'); }
  else { await p.fill('#siServer', H); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await act('#siGo'); }
  check('adding one goes to Home', await wait(() => window.__tunerTest.state().screen === 'home', 0, 20000), await screen());
  const acc = (await store('accounts'))[0].id, favs = await store(`a:${acc}:favs`), prog = await store(`a:${acc}:progress`), ads = await store(`a:${acc}:addons`);
  check('Saved, Continue watching and the add-ons came along', Object.keys(favs || {}).length === 1 && Object.keys(prog || {}).length === 1 && (ads || []).length === a1.ids.length, JSON.stringify([favs, prog, ads?.length]));
  check('nothing is left behind without a provider', !(await ev(() => Object.keys(localStorage).some((k) => k.startsWith('tuner.x:') || k === 'tuner.noProvider'))), await ev(() => Object.keys(localStorage).filter((k) => k.startsWith('tuner.x:')).join()));
  await go('live'); check('Live has its channels', await wait(() => /\d/.test(document.body.innerText) && !/needs an IPTV provider/.test(document.body.innerText)) && !await vis('[data-act="addprov"]')); await shot('live-after');
  await go('home'); check('the letter is still the username\'s', await letter() === 'Ö', await letter());
  // someone who had a provider before this version (nothing says the setup was done): nothing changes but the letter
  await go('live'); await ev(() => { const s = JSON.parse(localStorage.getItem('tuner.settings')); delete s.setupDone; delete s.teamPicked; localStorage.setItem('tuner.settings', JSON.stringify(s)); });
  await p.reload(); await up(); await p.waitForTimeout(1000);
  check('an update opens Home, not the setup page', await screen() === 'home', await screen());
  await go('live'); await ev(async () => { (await import(new URL('tv/js/state.js', location.href))).emit('add-provider'); }); await p.waitForTimeout(500);
  check('a second one says so', !TV || /Add another provider/.test(await text())); await act('[data-act="later"], [data-act="skipprov"]');
  check('Not now goes back to where it was asked for', await screen() === 'live', await screen());
  if (PC) { await go('home'); await ev(() => history.length); await p.keyboard.press('Escape'); await p.waitForTimeout(400); check('Back never opens the welcome again', !/Good to have you here|(Bring what you have|Good start|Ready to watch)/.test(await text())); }

  // the provider refuses its login: that login again, with why; and Rapt works on without it
  await ev(() => { const a = JSON.parse(localStorage.getItem('tuner.accounts')); a[0].password = 'changed'; localStorage.setItem('tuner.accounts', JSON.stringify(a)); });
  await p.reload();
  check('a refused login: the provider\'s page says why', await wait(() => /password/i.test([...document.querySelectorAll('[data-act="later"], [data-act="skipprov"]')].filter((x) => x.getClientRects().length).length ? document.body.innerText : '') && /didn't accept (your|this) login/i.test(document.body.innerText), 0, 15000), (await text()).slice(0, 200)); if (TV) await wait(() => !document.getElementById('app').classList.contains('l-on')); await shot('refused');
  await act('[data-act="later"], [data-act="skipprov"]', 1200);
  check('Not now: Home, without a provider', await screen() === 'home' && await ev(() => window.__tunerTest.state().acc === false), await screen());
  check('no errors on the page', !errs.length, errs.slice(0, 4).join(' | '));
  await b.close();
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
