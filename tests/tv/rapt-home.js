// Rapt's Home and menu, and the look switch (design/brand-v7/rapt/BUILD-PLAN.md stage 2; final/home*, batch4/home-*,
// state-*, notice-full; batch1/KEYMAP.md). Driven with the remote's keys on the fake provider, add-ons and TMDB, with the
// owner-like history of home-common.js.
// Run: tests/tv/serve.sh, then node tests/tv/drive.js <out dir> rapt-home   (prints OK / FAIL per check; exit 1 on a FAIL)
const HC = require('./home-common.js');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(64)} ${String(detail).slice(0, 200)}`); return ok; };

module.exports = async (ctx) => {
  const { p, shot, key } = ctx;
  const ev = (f, a) => p.evaluate(f, a);
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  const S = (sel) => ev((sel) => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const screen = () => ev(() => window.__tunerTest.state().screen);
  const lookNow = () => ev(() => document.documentElement.dataset.look);
  const act = () => ev(() => { const a = document.activeElement; return a ? (a.dataset.key || a.dataset.tab || a.dataset.a || a.dataset.act || a.className) : ''; });
  const waitFor = async (f, a, ms = 15000) => { for (let t = 0; t < ms; t += 250) { if (await ev(f, a).catch(() => false)) return true; await p.waitForTimeout(250); } return false; };
  const launched = () => p.waitForFunction(() => !document.getElementById('app').classList.contains('l-on'), null, { timeout: 25000 });

  // The look row in Account > About: OK opens Classic / Rapt, picking the other asks, yes restarts in it
  const switchLook = async (to) => {
    await ev(() => window.__tunerTest.go('account')); await p.waitForTimeout(500);
    await ev(() => document.querySelector('[data-screen="account"] [data-g="about"]').click()); await p.waitForTimeout(400);
    await ev(() => document.querySelector('[data-screen="account"] [data-act="look"]').focus());
    await key('Enter', 1, 400);
    const menu = await ev(() => [...document.querySelectorAll('#overlays .menu .lr')].map((r) => r.textContent.trim()).join(' | '));
    const want = to === 'rapt' ? 'Rapt' : 'Classic';
    for (let i = 0; i < 3 && !(await ev(() => document.activeElement.textContent)).includes(want); i++) await key(to === 'rapt' ? 'ArrowDown' : 'ArrowUp', 1, 150);
    await key('Enter', 1, 400);
    const ask = await S('#overlays .menu');
    await shot(`switch-ask-${to}`);
    await key('ArrowRight', 1, 150); await key('Enter', 1, 100);   // (the confirm opens on Stay; Right is Switch)
    await p.waitForTimeout(800);
    await launched(); await p.waitForTimeout(1500);
    return { menu, ask };
  };

  // the launch each start plays (the Reel's layer and its classes, as it starts) and the sound files each look asks for
  await p.addInitScript(() => {
    window.__reel = [];
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('r-reel')) { window.__reel.push(n.className); new MutationObserver(() => window.__reel.push(n.className)).observe(n, { attributes: true, attributeFilter: ['class'] }); } })
      .observe(document, { childList: true, subtree: true });
  });
  let sounds = [];
  p.on('request', (r) => { if (/\/sounds\//.test(r.url())) sounds.push(r.url().replace(/^.*\/tv\/sounds\//, '')); });
  const launchSeen = () => ev(() => ({ reel: (window.__reel || []).join(' | '), classic: document.getElementById('l-launch')?.hidden === false, day: localStorage.getItem('tuner.reelDay') }));

  // ---------- 1. the look switch: Classic to Rapt and back ----------
  await p.goto('http://127.0.0.1:8777/tv.html');
  await require('./signin.js')({ p, key });
  await HC({ p, key }, {});
  await launched();
  check('starts in Classic', (await lookNow()) === 'classic');
  check('Account > About has the Look row, saying Classic', /^Look .*Classic$/.test(await (async () => { await ev(() => window.__tunerTest.go('account')); await p.waitForTimeout(400); await ev(() => document.querySelector('[data-screen="account"] [data-g="about"]').click()); await p.waitForTimeout(300); return S('[data-screen="account"] [data-act="look"]'); })()));
  check('Classic: its launch and sounds (launch-full, today’s set), nothing of Rapt’s', sounds.includes('launch-full.wav') && sounds.includes('focus.wav') && !sounds.some((x) => x.startsWith('rapt/')), sounds.join(' '));
  check('Classic: the Classic launch, no Reel', !(await launchSeen()).reel);
  sounds = [];
  const toR = await switchLook('rapt');
  check('the Look list offers Classic and Rapt', /Classic/.test(toR.menu) && /Rapt/.test(toR.menu), toR.menu);
  check('switching asks first, says what happens and how to come back', /starts again/.test(toR.ask || '') && /Account, About, Look/.test(toR.ask || ''), toR.ask);
  check('after Switch to Rapt the app has started again in Rapt', (await lookNow()) === 'rapt' && (await ev(() => window.__tunerTest.state().look)) === 'rapt');
  check('Rapt: its styles are loaded', await ev(() => [...document.styleSheets].some((s) => /rapt\/look\.css/.test(s.href || ''))));
  check('Rapt: still signed in, on Home', (await screen()) === 'home');
  let ls = await launchSeen();
  check('Rapt: the Reel launch, the full ident on the first start of the day', /rl-run/.test(ls.reel) && /rl-wiping/.test(ls.reel) && !!ls.day, ls.reel);
  check('Rapt: its sounds are the new set and the Reel at +12 dB (no Classic launch sound)', sounds.includes('rapt/focus.wav') && sounds.includes('rapt/reel-settle-up12.wav') && !sounds.includes('launch-full.wav') && !sounds.includes('focus.wav'), sounds.join(' '));
  check('Rapt: Classic’s lockup isn’t shown', await ev(() => document.getElementById('l-launch').hidden));
  sounds = [];
  await p.reload(); await launched(); await p.waitForTimeout(1500);
  ls = await launchSeen();
  check('Rapt: the next start the same day is the short start', /rl-short/.test(ls.reel) && !/rl-run/.test(ls.reel), ls.reel);
  check('Rapt: the short start plays the knock alone (reel-short)', sounds.includes('rapt/reel-short.wav') && !sounds.includes('rapt/reel-settle-up12.wav'), sounds.join(' '));
  globalThis.RAPT = { check, ev, S, act, screen, lookNow, waitFor, launched, switchLook };
  if (process.env.RAPT_PART !== 'switch') await require('./rapt-home-parts.js')(ctx, globalThis.RAPT).catch((e) => check('the parts ran to the end', false, e.stack));
  // ... and back to Classic
  sounds = [];
  const toC = await switchLook('classic');
  check('switching back asks in the same words', /Switch to Classic/.test(toC.ask || ''), toC.ask);
  check('after Switch to Classic the app is Classic again', (await lookNow()) === 'classic');
  check('Classic: no Rapt styles loaded', await ev(() => ![...document.styleSheets].some((s) => /tv\/rapt\//.test(s.href || ''))));
  check('Classic: its own top bar and Home', await ev(() => !!document.querySelector('#topbar .tab') && !document.querySelector('#topbar.rapt')));
  ls = await launchSeen();
  check('Classic again: its own launch and sounds', !ls.reel && sounds.includes('launch-full.wav') && !sounds.some((x) => x.startsWith('rapt/')), `${ls.reel} / ${sounds.join(' ')}`);

  check('no console errors', !errs.length, errs.slice(0, 4).join(' ; '));
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length} of ${results.length} checks passed`);
  if (bad.length) process.exitCode = 1;
};
