// A long watch on the Android TV emulator (workflow input tests=hold): a channel stays in the full-screen player for six and
// a half minutes, then the remote zaps. Android's WebView freezes a page that has been hidden for a while (5 minutes in
// older engines, 1 minute in newer ones), and behind the player the app's page is hidden: frozen, it answers nothing the
// player asks (another copy, the next episode, the place in a film). This page writes down when it was awake.
window.TUNER_TEST = true;
(function () {
  const API = window.TEST_API || 'http://10.0.2.2:8899';
  const HOLD = 390000;
  const report = (step, data) => fetch(`${API}/_report`, { method: 'POST', body: JSON.stringify({ step, data }) }).catch(() => {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  const state = () => window.__tunerTest?.state();
  const until = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms && !fn();) await wait(250); return !!fn(); };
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
      await tap('[data-act="noacct"]'); await tap('[data-act="hubtv"]');
      await tap('[data-act="type"]');
      await until(() => $('#fServer'), 10000);
      $('#fServer').value = `${API}/get.php?username=demo&password=demo`;
      $('#fServer').dispatchEvent(new Event('focusout', { bubbles: true }));
      await tap('[data-act="signin"]', 2000);
      await until(() => $('[data-act="done"]') || state()?.screen === 'home', 30000);
      if ($('[data-act="done"]')) await tap('[data-act="done"]', 2000);
      const [{ catalog }, PL] = await Promise.all([import('./tv/js/catalog.js'), import('./tv/js/player.js')]);
      await until(() => catalog.live?.items?.length > 20, 30000);
      const list = catalog.live.items, from = list[9];

      const beats = [];   // [when, the channel the page thinks is on, hidden]
      await PL.playLive(from, list, 'All channels');
      await until(() => state()?.watching, 15000);
      const t0 = Date.now(), first = PL.ctx.cur?.index;
      setInterval(() => beats.push([Date.now() - t0, PL.ctx.cur ? PL.ctx.cur.index : null, document.hidden]), 1000);
      // both asked for now: a frozen page can't ask later. The zap after the long watch, then the app back in front.
      report('keys', { keys: ['DPAD_UP'], name: 'player-hold-zap', hold: HOLD, state: state() });
      report('keys', { keys: [], name: 'player-hold-close', adb: ['am', 'start', '-n', 'app.tuner.player/.MainActivity'], state: state() });
      await until(() => Date.now() - t0 > HOLD && !state()?.watching, HOLD + 240000);
      await wait(3000);
      const end = beats.findIndex((b) => b[1] == null);
      const during = end < 0 ? beats : beats.slice(0, end);
      let gap = 0, at = 0;
      for (let i = 1; i < beats.length; i++) if (beats[i][0] - beats[i - 1][0] > gap) { gap = beats[i][0] - beats[i - 1][0]; at = beats[i - 1][0]; }
      const zapped = during.find((b) => b[1] !== first);
      const shown = during.filter((b) => !b[2]).length;
      const say = { ua: navigator.userAgent, beats: beats.length, hiddenBeats: beats.filter((b) => b[2]).length, visibleBeats: shown, longestSilence: gap, silentFrom: at, zapHeardAt: zapped?.[0] ?? null };
      report('hold', say);
      check(`a long watch: the page behind the player stays awake (longest silence ${Math.round(gap / 1000)} s, from ${Math.round(at / 1000)} s)`, gap < 30000 && beats.length > 200, say);
      check('a long watch: the page was really hidden behind the player', say.hiddenBeats > 100, say);
      check('a long watch: the page hears the zap while the player is up', !!zapped, say);
      check('a long watch: the page is itself again afterwards', !document.hidden && !state()?.watching, say);
    } catch (e) { report('error', String(e?.stack || e)); check(`a long watch: the test ran (${String(e?.message || e)})`, false); }
    report('done', {});
  });
})();
