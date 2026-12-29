// The Android / Google TV bridge (Capacitor): the native Media3 player and the updater.
// In a desktop browser (development, tests) there is no bridge and `native` is null.

const CAP = window.Capacitor;
export const ANDROID = CAP?.getPlatform?.() === 'android';

function bridge() {
  if (!ANDROID || !CAP.registerPlugin) return null;
  const TP = CAP.registerPlugin('TunerPlayer');
  const AppPlugin = CAP.registerPlugin('App');
  let info = { version: '', code: 0, tv: true };
  const ready = TP.info().then((i) => (info = i)).catch(() => info);
  let ustatus = { state: 'idle' };
  const usubs = [];
  const uset = (st) => { ustatus = st; usubs.forEach((f) => f(st)); };
  let lastCheck = 0;
  const ucheck = async () => {
    if (ustatus.state === 'downloading') return;
    lastCheck = Date.now();
    uset({ state: 'checking' });
    try {
      const me = await ready;
      const r = await fetch('https://github.com/Burger-Nice/tuner/releases/latest/download/android.json', { cache: 'no-store' });
      const latest = await r.json();
      if (latest.speedUrl) TP.config({ speedUrl: String(latest.speedUrl) }).catch(() => {});   // where the diagnosis' speed test downloads from
      uset(+latest.code > +me.code ? { state: 'ready', version: latest.version, url: latest.url, notes: latest.notes || '' } : { state: 'current' });
    } catch {
      uset({ state: 'error', message: 'Could not reach GitHub.' });
    }
  };
  TP.addListener('update', (e) => uset({ ...ustatus, state: 'downloading', percent: e.percent }));
  let onCheck = null;   // Account > Check the connection: each link as it answers
  TP.addListener('check', (e) => onCheck?.(e.step, e.data));
  setTimeout(ucheck, 8000);
  setInterval(ucheck, 4 * 3600e3);
  // The TV keeps apps running in the background, so check again whenever the app comes back on screen.
  const resumeSubs = [];
  const evSubs = [];   // the player's event listeners (player.onEvent)
  AppPlugin.addListener('resume', () => {
    if (Date.now() - lastCheck > 10 * 60e3) setTimeout(ucheck, 1500);
    resumeSubs.forEach((f) => f());
  });
  return {
    platform: 'android',
    ready,
    info: () => info,
    version: async () => (await ready).version,
    updates: {
      status: () => ustatus,
      check: ucheck,
      install: async () => {
        if (!ustatus.url) return;
        const was = ustatus;
        uset({ ...was, state: 'downloading', percent: 0 });
        try { await TP.installUpdate({ url: was.url }); uset({ ...was, state: 'ready' }); } catch (e) { uset({ ...was, state: 'ready', note: e.message }); }
      },
      onStatus: (f) => usubs.push(f),
    },
    sfx: {
      load: (names) => TP.sfxLoad({ names }),
      play: (name, rate, gain) => { TP.sfxPlay({ name, rate, gain }).catch(() => {}); },
    },
    player: {
      play: (o) => TP.play(o),
      stop: () => TP.stop(),
      command: (args) => TP.command({ args }),
      // (one plugin listener for every module: an event the plugin kept while the page was gone (Capacitor's
      // retainUntilConsumed) is handed only to the listener added first, so player.js alone saw it and titlecopies.js
      // never got the hand-over's need: copy)
      onEvent: (f) => { evSubs.push(f); if (evSubs.length === 1) TP.addListener('event', (e) => { for (const g of evSubs) { try { g(e); } catch (er) { console.error(er); } } }); },
    },
    diag: {
      check: (o, f) => { onCheck = f; return TP.connectionCheck(o).finally(() => { if (onCheck === f) onCheck = null; }); },
      stop: () => { onCheck = null; return TP.connectionCheckStop().catch(() => {}); },
    },
    // Add-ons (design/ui-v1/addons/PORT-NATIVE.md): the page the TV serves on the home network while Send a link from
    // your phone is open, and the safe launcher for another app's link. Used only once info() says phonePage / openApp.
    phone: {
      start: (o) => TP.startPhonePage(o),
      stop: () => TP.stopPhonePage().catch(() => {}),
      network: () => TP.networkSettings().then((r) => r.ok).catch(() => false),   // (the TV's network settings)
      onEvent: (f) => TP.addListener('phone', f),
    },
    openApp: (o) => TP.openApp(o),
    // Error reports (design/ui-v1/error-reports/SPEC.md D5): on/off, the screen and JS heap for the native side's reports
    reports: (o) => (TP.reports ? TP.reports(o).catch(() => {}) : Promise.resolve()),
    lastCause: () => TP.info().then((i) => i.lastCause || null).catch(() => null),   // the player's last diagnosis, its id only
    lastPlay: () => TP.info().then((i) => i.lastPlay || {}).catch(() => ({})),   // what's playing: formats, how the sound goes out
    // airglow accounts (SPEC 5.7): the Keystore-wrapped store; null on an older build without it (memory only then)
    secret: {
      get: async (key) => { if (!(await ready).secret) throw new Error('no secret store'); return (await TP.secretGet({ key })).value ?? null; },
      set: async (key, value) => { if (!(await ready).secret) throw new Error('no secret store'); await TP.secretSet({ key, value }); },
      clear: (key) => TP.secretClear({ key }).catch(() => {}),
    },
    // the lights behind a Philips TV (scoreflash.js): { what: find | flash | show | keep } -> { state, text, facts }; once info() says lights
    lights: (o) => TP.lights(o),
    onBack: (f) => AppPlugin.addListener('backButton', f),
    onResume: (f) => resumeSubs.push(f),
    exit: () => AppPlugin.exitApp?.() ?? AppPlugin.minimizeApp(),
  };
}

// The iPhone app (app/phone/bridge.js) sets its own: the HTML player behind the same player protocol.
export const native = window.TUNER_NATIVE || bridge();
if (ANDROID && !native) console.error('airglow: the Android plugin bridge is missing, so the native player and updates are off.');
