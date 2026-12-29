// Break mode on the Android TV emulator (workflow input tests=break): the ads quiet and small beside the stats, and the game
// back by itself, on a made-up broadcast. Apart from the long test, because it plays minutes of it.
window.TUNER_TEST = true;
(function () {
  const API = window.TEST_API || 'http://10.0.2.2:8899';
  const report = (step, data) => fetch(`${API}/_report`, { method: 'POST', body: JSON.stringify({ step, data }) }).catch(() => {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  const state = () => window.__tunerTest?.state();
  const until = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms && !fn();) await wait(250); return !!fn(); };
  const acked = async (name) => {
    for (let t = 0; t < 60000; t += 500) {
      try { if ((await (await fetch(`${API}/_reports`)).json()).some((r) => r.step === 'ack' && r.data?.name === name)) return; } catch {}
      await wait(500);
    }
  };
  const step = async (data, after) => { report(data.keys ? 'keys' : 'shot', { ...data, state: state() }); await acked(data.name); if (after) await wait(after); report('after', { name: data.name, state: state() }); };
  const shot = (name) => step({ name });
  const press = (keys, name, after = 0) => step({ keys, name }, after);
  const check = (name, ok, data) => report('check', { name, ok: !!ok, focus: '', ...data });
  window.addEventListener('error', (e) => report('error', String(e.message)));
  window.addEventListener('unhandledrejection', (e) => report('error', String(e.reason?.stack || e.reason)));

  window.addEventListener('load', async () => {
    try {
      localStorage.setItem('tuner.nbaBase', JSON.stringify(`${API}/espn`)); localStorage.setItem('tuner.nbaWebBase', JSON.stringify(`${API}/espnweb`)); localStorage.setItem('tuner.nbaContentBase', JSON.stringify(`${API}/espncontent`));
      localStorage.setItem('tuner.acctHost', JSON.stringify(API.replace(/:\d+$/, ':8790')));
      await until(() => $('[data-act="phone"]') && !$('#app').classList.contains('l-on'), 40000);
      await wait(800);
      report('boot', { ua: navigator.userAgent, state: state() });
      // sign in to the fake provider, by clicks on the page itself (no remote: the emulator's home screen can swallow a key)
      const tap = async (sel, ms = 700) => { await until(() => $(sel), 15000); $(sel)?.click(); await wait(ms); };
      localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM' })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }));   // (a fan of the Grizzlies: someone new has no team until they pick one)
      for (let k = 0; k < 4 && !$('#fServer'); k++) {   // (on a slow machine a tap can come before the page listens)
        for (const act of ['noacct', 'hubtv', 'type']) if ($(`[data-act="${act}"]`)) await tap(`[data-act="${act}"]`);
        await until(() => $('#fServer'), 5000);
      }
      $('#fServer').value = `${API}/get.php?username=demo&password=demo`;
      $('#fServer').dispatchEvent(new Event('focusout', { bubbles: true }));
      await tap('[data-act="signin"]', 2000);
      await until(() => $('[data-act="done"]') || state()?.screen === 'home', 30000);
      if ($('[data-act="done"]')) await tap('[data-act="done"]', 2000);
      const t0 = Date.now();
      // Break mode (design/ui-v1/break-mode/SPEC.md): every channel plays a clip with 55 s of game, 35 s of ads and 20 s of
      // game (tests/make-media.sh); the player learns the score bar, goes quiet and small in the ads, and comes back
      try {
        await until(() => window.__tunerTest && state()?.screen === 'home', 10000);
        const [GM, CA, PL] = await Promise.all(['games', 'catalog', 'player'].map((m) => import(`./tv/js/${m}.js`)));
        const ch = CA.catalog.live.byId.get('1000'), g = GM.gameById('401909850'), brk = (q) => fetch(`${API}/_break?${q}`);
        const ask = async (ok, ms) => {   // (until() takes no promises: its own loop)
          let b = null;
          for (const end = Date.now() + ms; Date.now() < end; await wait(400)) {
            window.__break = null; PL.playerCommand('break-state', '');
            await until(() => window.__break, 2000);
            b = window.__break || b;
            if (b && ok(b)) break;
          }
          return b;
        };
        const said = []; let last = null;   // (every word from the player, also the ones between two questions)
        Object.defineProperty(window, '__break', { configurable: true, get: () => last, set: (v) => { last = v; if (v && v.state !== 'asked') said.push(v); } });
        await brk('on=1');
        (await import('./tv/js/state.js')).saveSettings({ breakMode: 'quiet' });   // (as turned on in Account; a command would be lost while the player is still opening)
        await PL.playLive(ch, CA.catalog.live.items, 'All channels', { game: g.id });
        await until(() => state()?.watching, 10000);
        const known = await ask((b) => b.known, 60000);
        check('break mode: the score bar is learned from the picture', known?.known && !known.small && known.volume === 1, { b: JSON.stringify(known) });
        await brk(`on=1&stop=1&ago=${GM.delayFor(ch.id) + 5}`);
        const ads = await ask((b) => b.small && b.volume <= 0.11, 45000);
        check('break mode: in the ads the sound is down and the game small', ads?.small && ads.volume <= 0.11, { b: JSON.stringify(ads) });
        await wait(700); await shot('player-break');
        for (const [t, k] of [['other-team', ['DPAD_RIGHT']], ['team', ['DPAD_RIGHT']], ['plays', ['DPAD_RIGHT']]]) await press(k, `player-break-${t}`);
        const back = await ask((b) => !b.small && b.volume === 1, 50000);
        check('break mode: the game is whole and loud again when it is back', back && !back.small && back.volume === 1 && back.share > 0.5, { b: JSON.stringify(back) });
        await shot('player-break-over');
        // the clip starts over: in its next ads, Back is the way back to the game, and it stays back
        const again = await ask((b) => b.small, 100000);
        await brk(`on=1&stop=1&ago=${GM.delayFor(ch.id) + 5}`);   // (the fake game's plays move on with the clock: the timeout again)
        await press(['BACK'], 'player-break-waved');
        const waved = await ask(() => true, 3000);
        check('break mode: Back takes the game back, still in the player', again?.small && waved && !waved.small && waved.volume === 1 && state()?.watching, { b: JSON.stringify(waved) });
        await wait(1500);
        check('break mode: and the rest of that break is left alone', !(await ask(() => true, 3000))?.small);
        await press(['DPAD_RIGHT'], 'player-break-again');
        check('break mode: the panel key quiets the ads again', !!(await ask((b) => b.small && b.volume <= 0.11, 4000))?.small, { b: JSON.stringify([last, ...said.slice(-4)]) });
        PL.playerCommand('break-mode', 'off');
        await brk('on=0');
        for (let k = 0; k < 3 && state()?.watching; k++) await press(['BACK'], 'player-break-closed', 1500);
      } catch (e) { check('break mode', false, { error: String(e) }); await fetch(`${API}/_break?on=0`).catch(() => {}); }

    } catch (e) { report('error', String(e?.stack || e)); check(`break mode: the test ran (${String(e?.message || e)})`, false); }
    report('done', {});
  });
})();
