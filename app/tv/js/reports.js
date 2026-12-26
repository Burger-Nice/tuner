// Error reports for the modules (design/ui-v1/error-reports/SPEC.md): note() leaves a short safe note that rides
// along with the next report, screen() tags reports with where he was, problem() reports something that failed without
// crashing (a channel that won't play, sync that keeps stopping…), sendNow() is Account's "Send a report now".
// report-boot.js has already started Sentry (or not: then every call here does nothing). report-scrub.js decides what
// may leave the device; the facts here are cut to a fixed schema there too.
import { native } from './native.js';
import { ic } from './util.js';

const S = () => (window.AirglowReports?.state.on() ? window.Sentry : null);
const X = window.AirglowScrub;

export const reportsAvailable = () => !!window.AirglowReports?.state.dsn;

export function note(word, facts) {
  const s = S(); if (!s || !X) return;
  s.addBreadcrumb({ category: 'note', message: word, data: X.noteFacts(facts), level: 'info' });
}

let lastScreen = null;
export function screen(name) {
  if (!name || name === lastScreen) return;
  lastScreen = name;
  window.AirglowReports?.setScreen(name);
  note('screen');
  const heapMb = performance?.memory?.usedJSHeapSize ? Math.round(performance.memory.usedJSHeapSize / 1048576) : undefined;
  native?.reports?.({ screen: String(name).slice(0, 40), heapMb });
}

// kind: one of report-scrub.js KINDS; key: one enum fact that splits the issue (e.g. the cause id); err: an exception
// to send with its stack (its message never leaves).
export function problem(kind, facts = {}, { key, err } = {}) {
  const s = S(); if (!s || !X?.KINDS.includes(kind)) return;
  const f = X.facts(kind, facts);
  const fingerprint = ['problem', kind, X.safeCode(key ?? '-')];
  if (err) s.captureException(err, { tags: { kind }, extra: { facts: f }, fingerprint });
  else s.captureMessage(kind, { level: 'warning', tags: { kind }, extra: { facts: f }, fingerprint });
}

// A player's on-screen reason for a failed stream, as safe facts (the iPhone and Windows players; the TV's comes from Java)
export function whyFacts(why) {
  const s = String(why || '');
  const http = /answered (\d{3})/.exec(s);
  return { http: http ? +http[1] : undefined, error: http ? 'http' : s === 'mkv' ? 'mkv' : /in \d+ seconds|didn't answer/i.test(s) ? 'timeout' : /no link/i.test(s) ? 'no-link' : /could not open/i.test(s) ? 'open' : /format/i.test(s) ? 'format' : /limit|connections/i.test(s) ? 'limit' : /stopped|ended/i.test(s) ? 'stopped' : 'other' };
}

// Account › App: "Send a report now". The notes go with it; the facts are what Account can see now. The row itself says
// what became of it (reportRow), where the press was: a message at the screen's edge was missed, and pressed for 13
// times. "Sent" only once Sentry has it; it stays for a minute, and pressing the row then sends no second one. A failure
// stays until he presses again or comes back to Account; the day's limit, for the day.
let rep = 'idle', repT = 0, repDraw = null, repDay = '', told = null;
const btn = (t) => `<span class="rp-btn">${t}</span>`, bad = (s, h = 'Not sent.') => ({ s: `${ic('warn', 'rp-bad')}<span><b>${h}</b> ${s}</span>`, v: btn('Try again'), say: `${h} ${s}` });
const REP = {
  idle: { s: '<span>Something wrong? <span class="rp-nb">Send this, then tell Claude</span></span>', v: btn('Send') },
  sending: { s: 'Keep Rapt open a moment', v: '<span class="rp-spin"></span>Sending…', say: 'Sending' },
  sent: { s: 'Now tell Claude what went wrong', v: `${ic('check')}Sent`, ok: true, say: 'Sent. Now tell Claude what went wrong' },
  offline: bad('Check the internet'),
  late: bad('It may still arrive', 'No answer yet.'),
  busy: bad('The report server is busy'),
  refused: bad('The report server refused it'),
  cap: { ...bad('Today’s limit is reached. Try again tomorrow'), v: '' },
  off: { s: 'Turn on Send error reports first', v: '', off: true },
};
export const reportRow = () => REP[S() ? rep : 'off'];
// (for screen readers: one place outside the page that is drawn again)
function tell(text) {
  if (!told && document.body) { told = document.body.appendChild(document.createElement('div')); told.setAttribute('role', 'status'); told.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'; }
  told.textContent = text;
}
const setRep = (v) => { rep = v; if (REP[v].say) tell(REP[v].say); repDraw?.(); };
function settle(v) {
  setRep(v); repDay = new Date().toISOString().slice(0, 10);
  if (v === 'sent') repT = setTimeout(() => setRep('idle'), 60e3);
}
// Account is opened: an earlier failure is over
export function freshReport() {
  if (['offline', 'late', 'busy', 'refused'].includes(rep) || (rep === 'cap' && repDay !== new Date().toISOString().slice(0, 10))) rep = 'idle';
  tell('');   // (there and empty before the first result, or a screen reader misses it)
}
export async function sendNow(facts, draw) {
  repDraw = draw;
  const s = S();
  if (!s) return 'off';
  if (rep === 'sending' || rep === 'sent' || (rep === 'cap' && repDay === new Date().toISOString().slice(0, 10))) return rep;
  clearTimeout(repT);
  setRep('sending');
  const got = navigator.onLine === false ? 'offline' : await new Promise((res) => {
    let id = null;
    const stop = s.getClient().on('afterSendEvent', (e, r) => {
      if (e.event_id !== id) return;
      const ok = r?.statusCode >= 200 && r.statusCode < 300;
      stop(); done(ok ? 'sent' : r?.statusCode === 429 || r?.statusCode >= 500 ? 'busy' : r?.statusCode ? 'refused' : 'offline');
      if (ok && rep !== 'sent') settle('sent');   // (or it came through after all, while he tried again)
    });
    const t = setTimeout(() => done('late'), 10000);
    const done = (x) => { clearTimeout(t); window.AirglowReports.onDrop = null; res(x); };
    window.AirglowReports.onDrop = (e, why) => { if (e === id) { stop(); done(why); } };   // (report-boot.js: it never left)
    id = s.captureMessage('manual', { level: 'info', tags: { kind: 'manual' }, extra: { facts: X.facts('manual', facts) }, fingerprint: ['problem', 'manual', String(Date.now())] });
  });
  if (rep !== 'sent') settle(got);
  return got;
}

// The switch (Account › App), per device; the native side follows at once when turned off, at the next start when on.
export function setReports(on) {
  window.AirglowReports?.setOn(on);
  native?.reports?.({ on });
}

// At every start, so the native flag can't drift from the setting (SPEC D5).
{ let off = false; try { off = !!JSON.parse(localStorage.getItem('tuner.settings') || '{}').reportsOff; } catch { /* a corrupt value: the default */ } native?.reports?.({ on: !off }); }
