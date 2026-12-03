// The parts of tests/tv/rapt-home.js that run in Rapt (Home, its menu, its sheets, the states, game days, the launch and
// sounds). Called with the page already in Rapt, signed in, with home-common.js's owner-like history.
const HC = require('./home-common.js');

// The design's automatic checks (final/kit.js) that apply to the live page: one focused thing, nothing he reads outside
// the safe area (x 48–912, y 27–513) or under 17 px (the keycap is a mark), gold only on a time, red only for live.
const kitChecks = () => {
  const bad = [], z = parseFloat(document.body.style.zoom) || 1;
  const visRect = (el, r) => {
    let b = { l: r.left, t: r.top, r: r.right, btm: r.bottom };
    for (let o = el; o && o !== document.body; o = o.parentElement) {
      const cs = getComputedStyle(o);
      if (o.hidden || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null;
      if (cs.overflow !== 'visible' && o !== el) { const c = o.getBoundingClientRect(); b = { l: Math.max(b.l, c.left), t: Math.max(b.t, c.top), r: Math.min(b.r, c.right), btm: Math.min(b.btm, c.bottom) }; }
    }
    return b.r - b.l > 1 && b.btm - b.t > 1 ? b : null;
  };
  const roots = [document.querySelector('[data-screen="home"]:not([hidden])'), document.getElementById('topbar'), document.getElementById('overlays'), document.querySelector('#toast:not([hidden])')];
  for (const root of roots) {
    if (!root) continue;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.textContent.trim(); if (!t) continue;
      const e = n.parentElement; if (e.closest('.r-ini')) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) {
        const b = visRect(e, r); if (!b) continue;
        const [x, y, x2, y2] = [b.l / z, b.t / z, b.r / z, b.btm / z];
        // (a display title hangs 2-3 px left of the edge on purpose: final.css's margin-left:-3px, the letters' side bearing)
        const big = parseFloat(getComputedStyle(e).fontSize) >= 44 ? 4 : 0;
        if (x < 47.5 - big || x2 > 912.5 || y < 26.5 || y2 > 513.5) bad.push(`outside the safe area: "${t.slice(0, 24)}" ${x | 0},${y | 0}–${x2 | 0},${y2 | 0}`);
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < 17 && !e.closest('.r-key')) bad.push(`under 17 px: "${t.slice(0, 24)}" ${fs}px`);
        const col = getComputedStyle(e).color;
        if (/245, 177, 18/.test(col) && !/\d:\d\d/.test(t)) bad.push(`gold on something not a time: "${t.slice(0, 24)}"`);
        break;
      }
    }
  }
  const a = document.activeElement;
  if (a && a !== document.body) {
    const r = a.getBoundingClientRect();
    if (r.left / z < 44 || r.right / z > 916 || r.top / z < 23 || r.bottom / z > 517) bad.push(`the focused thing is outside the safe area: ${a.className} ${r.left / z | 0},${r.top / z | 0}–${r.right / z | 0},${r.bottom / z | 0}`);
  }
  // one focused thing: the focused element, and nothing else drawn filled as focus
  const filled = [...document.querySelectorAll('.rapt .r-pill, .rapt .r-mi, .rapt .r-li')].filter((x) => x !== a && getComputedStyle(x).backgroundColor === 'rgb(244, 242, 238)');
  if (filled.length) bad.push(`more than one focused thing: ${filled.map((x) => x.textContent.trim()).join(', ')}`);
  return bad;
};

module.exports = async (ctx, T) => {
  const { p, shot, key } = ctx;
  const { check, ev, S, act } = T;
  const home = () => ev(async () => (await import('/tv/js/router.js')).screenDef('home').state());
  const waitHome = async (min = 2, ms = 25000) => { for (let t = 0; t < ms; t += 400) { const h = await home().catch(() => null); if (h && h.shelves.length >= min && h.focused) return h; await p.waitForTimeout(400); } return home(); };
  const kit = async (label) => { const bad = await ev(kitChecks); check(`kit checks: ${label}`, !bad.length, bad.slice(0, 3).join(' ; ')); };
  const bgSrc = () => ev(() => [...document.querySelectorAll('[data-screen="home"] .r-bd')].find((x) => x.classList.contains('vis'))?.querySelector('img')?.getAttribute('src') || '');
  const block = () => S('[data-screen="home"] .r-block');
  const toHome = async () => { await ev(() => window.__tunerTest.go('home')); await p.waitForTimeout(700); };

  // ---------- Home draws ----------
  await toHome();
  let h = await waitHome(3);
  console.log('shelves:', h.shelves.map((s) => `${s.name} (${s.n})`).join(' · '));
  check('Rapt Home is Rapt\'s screen (the canvas, the block, one shelf)', await ev(() => !!document.querySelector('[data-screen="home"].rapt .r-art') && document.querySelectorAll('[data-screen="home"] .r-shelf').length === 1));
  check('the menu is Rapt\'s, Home current', await ev(() => document.querySelector('#topbar.r-bar .r-mi.on')?.textContent === 'Home'));
  check('the first shelf is Tonight (Classic Home\'s lineup), then Classic\'s rows', h.shelves[0]?.id === 'tonight' && h.shelves.length >= 4, h.shelves.map((s) => s.name).join(', '));
  check('the first shelf holds Continue watching (Severance)', await ev(() => !!document.querySelector('[data-screen="home"] .r-row [data-key^="c:episode:"]')));
  check('the rows include the engine\'s (a genre row) and Classic\'s live rows (Tonight in the NBA)', h.shelves.some((s) => /for you|comedy/i.test(s.name)) && h.shelves.some((s) => s.name === 'Tonight in the NBA'));
  check('Home opens on an item, the keycap shown', /^[gcnt]/.test(await act()) && await ev(() => getComputedStyle(document.querySelector('[data-screen="home"] .r-ok')).visibility === 'visible'));
  await kit('Home as it opens');
  await shot('rapt-home');

  // ---------- moving: across, the picture after the rest; between shelves; Back ----------
  // (to the first poster that is a title or something he is in)
  for (let i = 0; i < 4 && !/^c:/.test(await act()); i++) await key('ArrowRight', 1, 120);
  await p.waitForTimeout(900);
  const bg1 = await bgSrc(), b1 = await block();
  await key('ArrowRight', 1, 60);
  const quick = await bgSrc(), b2 = await block();
  await p.waitForTimeout(900);
  const bg2 = await bgSrc();
  check('Right: the title block follows at once', b1 !== b2, `${b1.slice(0, 40)} -> ${b2.slice(0, 40)}`);
  check('the picture waits for the rest, then follows', quick === bg1 && (bg2 !== bg1 || !bg2), `${bg1.slice(-30)} / ${quick.slice(-30)} / ${bg2.slice(-30)}`);
  check('the focused item is second from the left', await ev(() => { const a = document.activeElement, prev = a.previousElementSibling; return !prev || Math.abs(prev.getBoundingClientRect().left / (parseFloat(document.body.style.zoom) || 1) - 48) < 2; }));
  await key('ArrowDown', 1, 500);
  h = await home();
  check('Down: the next shelf, one at a time', h.cur === 1 && await ev(() => document.querySelectorAll('[data-screen="home"] .r-row').length === 1));
  check('the row map shows while moving between shelves', await ev(() => document.querySelector('[data-screen="home"] .r-map.vis .on')?.textContent || '') === h.shelves[1].name);
  check('below the first shelf the actions row is OK, one pill and "Hold OK · more"', await ev(() => { const r = document.querySelector('[data-screen="home"] .r-act'); return r.querySelectorAll('.r-pill').length === 1 && /Hold\s*OK\s*· more/.test(r.textContent) && !r.querySelector('.fx'); }));
  await kit('the second shelf');
  await shot('rapt-home-shelf2');
  await p.waitForTimeout(1800);
  check('the row map goes 1.5 s after the rest', await ev(() => !document.querySelector('[data-screen="home"] .r-map.vis')));
  await key('ArrowRight', 3, 150);
  await key('ArrowDown', 1, 400);
  await key('ArrowUp', 1, 400);
  check('Up: the shelf above, where he was on it', (await home()).cur === 1 && (await ev(() => +document.activeElement.dataset.i)) === 3);
  await key('Escape', 1, 400);
  check('Back below the first shelf: the first shelf', (await home()).cur === 0 && /\bfx\b/.test(await ev(() => document.activeElement.className)) && await ev(() => !!document.activeElement.closest('.r-row')));
  await key('ArrowUp', 1, 300);
  check('Up from the first shelf: the actions', await ev(() => !!document.activeElement.closest('.r-block') && document.activeElement.classList.contains('r-pill')));
  check('on an action the keycap goes', await ev(() => getComputedStyle(document.querySelector('[data-screen="home"] .r-ok')).visibility === 'hidden'));
  await kit('on the actions');
  await key('ArrowUp', 1, 300);
  check('Up from the actions: the menu', await ev(() => document.activeElement?.dataset.tab === 'home'));
  await key('ArrowDown', 1, 300);   // (back where he was: the actions)
  await key('Escape', 1, 400);
  check('Back on an action: the shelf', await ev(() => !!document.activeElement.closest('.r-row')));
  await key('Escape', 1, 400);
  check('Back on the first shelf: the menu', await ev(() => document.activeElement?.dataset.tab === 'home'));
  await key('ArrowDown', 1, 400);

  // ---------- the menu: every section and back ----------
  const walked = [];
  for (const [tab, scr] of [['series', 'series'], ['movie', 'movie'], ['nba', 'nba'], ['live', 'live'], ['search', 'search'], ['saved', 'saved'], ['account', 'account']]) {
    await toHome(); await key('Escape', 1, 300);   // (Back from a shelf: the menu)
    await ev((t) => document.querySelector(`#topbar [data-tab="${t}"]`).focus(), tab);
    await key('Enter', 1, 1200);
    const at = await T.screen();
    const bar = await ev(() => !!document.querySelector('#topbar.r-bar .r-mi.on') && document.querySelector('#topbar .r-mi.on').dataset.tab);
    // Back until Home (Classic's own screens take a Back or two of their own first: a lane, a section)
    let backs = 0;
    while (backs < 5 && (await T.screen()) !== 'home') { await key('Escape', 1, 600); backs++; }
    const back = `${await T.screen()}${backs}`;
    walked.push(`${tab}:${at}:${bar}:${back}`);
    if (tab === 'nba') await shot('rapt-menu-nba');
  }
  console.log('menu walk:', walked.join(' '));
  check('the menu opens every section (Classic\'s screen under Rapt\'s menu)', walked.every((w) => { const [t, at, bar] = w.split(':'); return at === t && bar === t; }), walked.join(' '));
  check('and Back comes Home from each', walked.every((w) => /:home\d$/.test(w)), walked.join(' '));
  check('Home is drawn again after the walk, on an item', !!(await waitHome(2)).focused && await ev(() => !!document.activeElement.closest('[data-screen="home"]')));

  // ---------- the item menu, and each action with undo ----------
  await toHome();
  h = await home();
  const rowAt = h.shelves.findIndex((s) => /for you/i.test(s.name));
  for (let i = 0; i < rowAt; i++) await key('ArrowDown', 1, 350);
  await key('ArrowRight', 1, 300);
  const before = await home();
  const title = await ev(() => document.querySelector('[data-screen="home"] .r-block h1').textContent);
  await HC.hold(p); await p.waitForTimeout(400);
  const menu = await ev(() => [...document.querySelectorAll('#overlays .r-menu-plate .r-li')].map((x) => x.textContent));
  check('Hold OK: the item\'s menu, ending with the row\'s two', /Save/.test(menu.join()) && menu.includes('Not interested') && menu.slice(-2).join() === 'Why this row?,Hide this row', menu.join(' | '));
  await kit('the item menu');
  await shot('rapt-item-menu');
  // Not interested, then Put it back
  for (let i = 0; i < 8 && (await ev(() => document.activeElement.textContent)) !== 'Not interested'; i++) await key('ArrowDown', 1, 120);
  await key('Enter', 1, 500);
  check('Not interested: the block says so, Put it back focused', /Not interested/.test(await block()) && (await ev(() => document.activeElement.dataset.a)) === 'putback', await block());
  check('the poster greys in its place', await ev(() => !!document.querySelector('[data-screen="home"] .r-row .r-gone')));
  await kit('Put it back');
  await shot('rapt-notinterested');
  await key('Enter', 1, 600);
  const notWanted = await ev(async () => { const S = await import('/tv/js/shelves.js'); return Object.keys(S.notInterested()).length; });
  check('Put it back: the title is back, nothing kept as not wanted', notWanted === 0 && (await ev(() => document.querySelector('[data-screen="home"] .r-block h1').textContent)) === title && !(await ev(() => document.querySelector('.r-gone'))), `${notWanted}`);
  // Not interested, let go: after 6 s the gap closes, focus at that place; the title is under Hidden
  await HC.hold(p); await p.waitForTimeout(300);
  for (let i = 0; i < 8 && (await ev(() => document.activeElement.textContent)) !== 'Not interested'; i++) await key('ArrowDown', 1, 120);
  await key('Enter', 1, 300);
  await p.waitForTimeout(6600);
  const after = await home();
  const sh = after.shelves.find((s) => s.id === before.shelves[rowAt].id);
  check('after 6 s the gap closes and focus stays at that place', sh && sh.n === before.shelves[rowAt].n - 1 && await ev(() => !!document.activeElement.closest('.r-row')), `${sh?.n} vs ${before.shelves[rowAt].n}`);
  check('Hidden is the last shelf, with the title', after.shelves[after.shelves.length - 1]?.id === 'hidden', after.shelves.map((s) => s.name).join(', '));
  // Hide this row, put back with Back
  await HC.hold(p); await p.waitForTimeout(300);
  for (let i = 0; i < 8 && (await ev(() => document.activeElement.textContent)) !== 'Hide this row'; i++) await key('ArrowDown', 1, 120);
  await key('Enter', 1, 500);
  check('Hide this row: the block says hidden, Put it back', /Hidden/.test(await block()) && (await ev(() => document.activeElement.dataset.a)) === 'putback', await block());
  await shot('rapt-rowhidden');
  await key('Escape', 1, 600);
  const hr = await ev(async () => Object.keys((await import('/tv/js/rows.js')).hiddenRows()).length);
  check('Back puts the row back', hr === 0 && (await home()).shelves.some((s) => s.id === before.shelves[rowAt].id), `${hr}`);
  // Why this row?
  await HC.hold(p); await p.waitForTimeout(300);
  for (let i = 0; i < 8 && (await ev(() => document.activeElement.textContent)) !== 'Why this row?'; i++) await key('ArrowDown', 1, 120);
  await key('Enter', 1, 900);
  const why = await S('#overlays .r-dlg2');
  check('Why this row?: its reason, Keep the row focused, Hide this row beside it', /%|watch|picked|like/i.test(why || '') && (await ev(() => document.activeElement.dataset.act)) === 'keep' && /Hide this row/.test(why || ''), why);
  await kit('Why this row?');
  await shot('rapt-why');
  await key('Enter', 1, 400);
  check('Keep the row closes it, the row stays', !(await ev(() => document.querySelector('#overlays .r-dlg2'))) && (await home()).shelves.some((s) => s.id === before.shelves[rowAt].id));
  // Save from the menu: the notice
  await HC.hold(p); await p.waitForTimeout(300);
  await key('Enter', 1, 1500);
  const note = await S('#toast');
  check('Save: the notice, Rapt\'s plate at the top right', /^(Saved|Removed) · /.test(note || '') && await ev(() => { const t = document.getElementById('toast'), r = t.getBoundingClientRect(), z = parseFloat(document.body.style.zoom) || 1; return t.classList.contains('r-notice') && r.right / z <= 913 && r.top / z >= 60; }), note);
  await kit('the notice');
  await shot('rapt-notice');
  // the Hidden shelf: Suggest it again
  await toHome();
  h = await home();
  for (let i = 0; i < h.shelves.length; i++) await key('ArrowDown', 1, 200);
  check('the Hidden shelf: OK on a title suggests it again', /Suggest it again/.test(await block()), await block());
  await key('Enter', 1, 600);
  check('and it is gone from Hidden', !(await home()).shelves.some((s) => s.id === 'hidden'), (await home()).shelves.map((s) => s.name).join(', '));
  await key('Escape', 1, 300);
  await fixChecks(ctx, T);

  // ---------- the states ----------
  const force = (k) => ev(async (k) => (await import('/tv/js/router.js')).screenDef('home').force(k), k);
  for (const k of ['loading', 'empty', 'offline', 'error']) {
    await force(k); await p.waitForTimeout(500);
    const b = await block();
    const want = { loading: /Getting your Home/, empty: /No films or series yet/, offline: /Your TV is offline/, error: /didn.t come/ }[k];
    check(`state: ${k}`, want.test(b), b);
    if (k !== 'loading') check(`state: ${k} opens on its first pill, no keycap`, await ev(() => document.activeElement.classList.contains('r-pill') && document.activeElement.classList.contains('first')));
    await kit(`state ${k}`);
    await shot(`rapt-state-${k}`);
  }
  await force(null); await p.waitForTimeout(500);
  // offline with what Rapt remembers: the fact says so
  await ev(async () => { const s = await import('/tv/js/state.js'); s.S.offline = true; s.emit('offline'); });
  await p.waitForTimeout(800);
  check('offline with Home kept: "Needs a connection to play"', /Needs a connection to play/.test(await block()), await block());
  await shot('rapt-offline-kept');
  await ev(async () => { const s = await import('/tv/js/state.js'); s.S.offline = false; s.emit('online'); });

  // ---------- game day: the game first; with "Your team first" off, not ----------
  await toHome(); await p.waitForTimeout(600);
  h = await home();
  check('game day: the game is the first item, and Home opens on it', /^g:/.test(h.shelves[0]?.keys?.[0]) && /^g:/.test(h.focused), h.focused);
  check('game day: OK is Watch (one press)', /^(Watch|Resume)/.test(await ev(() => document.querySelector('[data-screen="home"] .r-pill.first')?.textContent || '')), await ev(() => document.querySelector('[data-screen="home"] .r-pill.first')?.textContent));
  check('game day: scores show', await ev(() => document.querySelectorAll('[data-screen="home"] .r-duel b').length === 2));
  // (home-game.png: "Lakers at" over the first number, the home team's name over the second, each starting where its team's name does)
  const duel = await ev(() => { const d = document.querySelector('[data-screen="home"] .r-duel'), [a, b] = d.querySelectorAll('h1'), [x, y] = d.querySelectorAll('b'), L = (e) => e.getBoundingClientRect().left; return { a: a.textContent, b: b.textContent, dx: Math.abs(L(y) - L(b)), d1: Math.abs(L(x) - L(a)) }; });
  check('game day: each score under its own team\'s name', /\sat\s$/.test(duel.a) && !/^at\s/.test(duel.b) && duel.dx < 6 && duel.d1 < 8, JSON.stringify(duel));
  check('game day: his team\'s crest is the large one', await ev(() => /mem/i.test(document.querySelector('[data-screen="home"] .r-field.vis .r-crest')?.getAttribute('src') || '')));
  await kit('game day');
  await shot('rapt-gameday');
  await ev(async () => { const s = await import('/tv/js/state.js'); s.saveSettings({ heroGame: false }); });
  await ev(() => window.__tunerTest.go('live')); await p.waitForTimeout(400); await toHome(); await p.waitForTimeout(800);
  h = await home();
  check('"Your team first" off: no game in Tonight', !/^g:/.test(h.focused) && !(await ev(() => !!document.querySelector('[data-screen="home"] .r-row [data-key^="g:"]'))), h.focused);
  await ev(async () => { const s = await import('/tv/js/state.js'); s.saveSettings({ heroGame: true }); });

  // ---------- a first evening: Pick what you like ----------
  await HC({ p, key }, { history: false });
  await T.launched(); await toHome();
  h = await waitHome(1);
  check('a first evening: Tonight offers Pick what you like', (h.shelves[0]?.keys || []).includes('pick') || h.shelves[0]?.n > 3, h.shelves.map((x) => `${x.name}:${(x.keys || []).join('/')}`).join(' '));
  for (let i = 0; i < 8 && (await act()) !== 'pick'; i++) await key('ArrowRight', 1, 200);
  check('its block: Pick what you like', /Pick what you like/.test(await block()), await block());
  await key('Enter', 1, 900);
  check('OK opens the picker: eighteen genres, six across, focus on the first', await ev(() => document.querySelectorAll('#overlays .r-picker .r-g').length === 18 && document.activeElement.dataset.v === 'Comedy'));
  await p.waitForTimeout(3500);
  check('the lit genre’s first titles show under it', await ev(() => document.querySelectorAll('#overlays .r-pvrow .r-p').length > 0));
  await kit('the picker');
  await key('Enter', 1, 250); await key('ArrowRight', 1, 250); await key('Enter', 1, 250); await key('ArrowRight', 1, 250); await key('Enter', 1, 500);
  check('three picked: the line says so, focus goes to Start my rows', /3 of 3 picked/.test(await S('#overlays .r-pk-h')) && (await ev(() => document.activeElement.dataset.act)) === 'done', await S('#overlays .r-pk-h'));
  await shot('rapt-picker');
  await key('Enter', 1, 800);
  const picks = await ev(async () => (await import('/tv/js/rows.js')).picked());
  check('Start my rows: the picks are kept and the picker closes', picks.join() === 'Comedy,Drama,Crime' && !(await ev(() => document.querySelector('#overlays .r-picker'))), picks.join());
};

// The review of 3 Dec: focus after the undo's 6 s, P+ / P− after a Hide, Back in the menu, Put it back pressed twice,
// Suggest it again, the picker closed at once, the details lookups. Each of these failed on the code before the fixes.
async function fixChecks(ctx, T) {
  const { p, key } = ctx;
  const { check, ev, S, act } = T;
  const home = () => ev(async () => (await import('/tv/js/router.js')).screenDef('home').state());
  const inBar = () => ev(() => !!document.activeElement?.closest('#topbar'));
  const perr = [];
  p.on('pageerror', (e) => perr.push(e.message));
  const hiddenIds = () => ev(async () => Object.keys((await import('/tv/js/rows.js')).hiddenRows()));
  const unhide = async (id) => { await ev(async (id) => (await import('/tv/js/rows.js')).unhideRow(id), id); };
  const menuPick = async (label) => {
    await HC.hold(p); await p.waitForTimeout(400);
    for (let i = 0; i < 8 && (await ev(() => document.activeElement.textContent)) !== label; i++) await key('ArrowDown', 1, 120);
    await key('Enter', 1, 500);
  };
  // Home, on the first "for you" row's second poster
  const toRow = async () => {
    await ev(() => window.__tunerTest.go('home')); await p.waitForTimeout(700);
    let h = await home();
    for (let i = 0; i < 12 && h.cur > 0; i++) { await key('PageUp', 1, 300); h = await home(); }
    const at = h.shelves.findIndex((s) => /for you/i.test(s.name));
    for (let i = 0; i < at; i++) await key('ArrowDown', 1, 350);
    await key('ArrowLeft', 4, 100); await key('ArrowRight', 1, 400);
    h = await home();
    return { at, h, id: h.shelves[at].id };
  };

  // 1. the undo running out while he is in the menu leaves him there
  let { at, h, id } = await toRow();
  await menuPick('Hide this row');
  await key('ArrowUp', 1, 400);
  const up = await inBar();
  await p.waitForTimeout(6700);
  check('Put it back running out leaves focus where he is (the menu)', up && await inBar() && !(await home()).undo, `${up} ${await act()}`);
  await unhide(id);

  // 3. Back in the menu does what the key map says (Home: leaves the app), with a lower shelf current or an undo showing
  ({ at, h, id } = await toRow());
  await ev(async () => (await import('/tv/js/focus.js')).focus(document.querySelector('#topbar [data-tab="home"]')));
  await key('Escape', 1, 500);
  check('Back in the menu with a lower shelf current: no jump into the shelf', await inBar() && (await home()).cur === at, `${await act()} cur ${(await home()).cur}`);
  ({ at, h, id } = await toRow());
  await menuPick('Hide this row');
  await key('ArrowUp', 1, 400);
  await key('Escape', 1, 500);
  check('Back in the menu with Put it back showing: nothing put back, focus stays', await inBar() && (await home()).undo === 'row' && (await hiddenIds()).includes(id), `${await act()} ${(await home()).undo}`);
  await key('ArrowDown', 1, 400);
  if ((await act()) === 'putback') await key('Enter', 1, 600);
  if ((await hiddenIds()).includes(id)) await unhide(id);

  // 2. P+ right after Hide this row: the next shelf, none skipped
  ({ at, h, id } = await toRow());
  const nextId = h.shelves[at + 1]?.id;
  await menuPick('Hide this row');
  await key('PageDown', 1, 500);
  let s = await home();
  check('P+ after Hide this row: the next shelf, none skipped', !!nextId && s.shelves[s.cur]?.id === nextId && s.focused, `${s.shelves[s.cur]?.id} vs ${nextId}`);
  await unhide(id);

  // 4. Put it back pressed twice: the second press doesn't open the title it lands on
  ({ at, h, id } = await toRow());
  const t4 = h.focused;
  await menuPick('Not interested');
  await key('Enter', 2, 120);
  await p.waitForTimeout(1200);
  s = await home();
  check('Put it back pressed twice: put back, nothing opened or played', (await T.screen()) === 'home' && s.focused === t4 && !s.undo, `${await T.screen()} ${s.focused} vs ${t4}`);

  // 5. Not interested stays out of its row through a redraw; Suggest it again puts it back in its row at once,
  // even when the page has been built again without it
  ({ at, h, id } = await toRow());
  const t5 = h.focused;
  await menuPick('Not interested');
  await p.waitForTimeout(6700);
  await ev(() => window.__tunerTest.go('live')); await p.waitForTimeout(400);
  ({ at, h, id } = await toRow());
  check('Not interested: the title stays out of its row when Home is drawn again', !h.shelves[at].all.includes(t5), t5);
  await ev(async () => { await (await import('/tv/js/rows.js')).buildPage({ force: true }); });
  await p.waitForTimeout(800);
  s = await home();
  for (let i = s.cur; i < s.shelves.length - 1; i++) await key('ArrowDown', 1, 300);
  for (let i = 0; i < 12 && !/^ht:/.test(await act()); i++) await key('ArrowRight', 1, 150);
  const sug = await S('[data-screen="home"] .r-block');
  await key('Enter', 1, 700);
  s = await home();
  check('Suggest it again: the title is back in its row at once', /Suggest it again/.test(sug || '') && !!s.shelves.find((x) => x.id === id)?.all.includes(t5), `${t5} · ${sug}`);

  // 6. the picker closed within its 250 ms rest: no error
  const pe = perr.length;
  await ev(async () => { window.__pk = (await import('/tv/js/rapt/sheets.js')).pickSheet(); });
  await key('Escape', 1, 50);
  await p.waitForTimeout(700);
  const gone = await ev(() => ({ open: !!document.querySelector('#overlays .r-picker'), drawn: window.__pk.el.querySelector('.r-pv .r-name')?.innerHTML || '' }));
  check('the picker closed at once: its preview does nothing after, throws nothing', perr.length === pe && !gone.open && !gone.drawn, `${perr.slice(pe).join(' ; ')} ${gone.drawn}`);

  // 7. details lookups wait for focus to rest: holding Right along a shelf asks for nothing until it stops
  await ev(() => window.__tunerTest.go('home')); await p.waitForTimeout(700);
  s = await home();
  const far = s.shelves.map((x, i) => ({ x, i })).filter(({ x }) => x.n > 12 && x.all.slice(0, 12).every((k) => /^t:\w+:tt/.test(k))).pop();
  for (let i = 0; i < 20 && s.cur > 0; i++) { await key('PageUp', 1, 300); s = await home(); }
  for (let i = 0; i < (far?.i ?? 0); i++) await key('ArrowDown', 1, 350);
  await p.waitForTimeout(400);
  const l0 = (await home()).lookups;
  await key('ArrowRight', 8, 60);
  const l1 = (await home()).lookups;
  await p.waitForTimeout(1800);
  s = await home();
  check('holding Right: no details lookups until focus rests, then three at most', !!far && l1 === l0 && s.lookups > l0 && s.lookups - l0 <= 3, `${far?.x.name}: ${l0} -> ${l1} -> ${s.lookups} at ${s.cur} ${s.focused}`);
  check('the lookups map keeps only what is still asking', s.enriching === 0 && s.metas <= 100, `${s.enriching} ${s.metas}`);
  // (back to the first shelf's first item, where the rest of the test expects Home to be)
  for (let i = 0; i < 20 && s.cur > 0; i++) { await key('PageUp', 1, 300); s = await home(); }
  await key('ArrowLeft', 12, 80);
}
module.exports.kitChecks = kitChecks;
module.exports.fixChecks = fixChecks;
