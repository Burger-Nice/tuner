// A finished game's highlights (design/ui-v1/highlights/SPEC.md), shared by the three apps: the NBA's own video of the
// game, opened in YouTube. Which video it is comes from our Worker (worker/src/highlights.js); when it doesn't know (yet),
// YouTube opens on a search for the game. Nothing here shows a video's title, and its length only when the score may show:
// a long one means overtime.
import { native } from './native.js';
import { store, scoped, emit } from './state.js';
import { show, behindReplay } from './games.js';
import { toast } from './ui.js';
import { canReplay } from './catchup.js';
import { host, me } from './account/acct.js';

const MIN = 60e3, H = 60 * MIN;
// A game's own video comes within hours of the final. Not later than 30 h after tip-off: the same teams can meet again two days later.
const FROM = 90 * MIN, TO = 30 * H, KEPT = 30 * 24 * H;
const known = new Map();   // game id -> { cut, longer, until }

export const forget = () => { known.clear(); warmed.clear(); missed.clear(); done = { id: null, at: 0 }; };   // (the tests)

export const hasHighlights = (g) => { const v = g && show(g).g; return !!v && v.state === 'post' && v.final !== false; };

// Nothing else to watch of it: no replay found, and the provider keeps no recordings. Then Highlights is the main button.
// Asked wherever that button is drawn, so the video is looked up by then and the press opens it at once.
export const onlyHighlights = (g) => hasHighlights(g) && !canReplay(g) && !behindReplay(g);   // (the same, without looking it up: for many cards at once)
export const highlightsLead = (g) => { const yes = onlyHighlights(g); if (yes) warm(g); return yes; };
const knows = (g) => (known.get(g.id)?.until > Date.now() ? known.get(g.id) : null);
const warmed = new Map();   // game id -> when it was last looked up ahead of a press
function warm(g) {
  if (knows(g) || Date.now() - g.date > KEPT || Date.now() - (warmed.get(g.id) || 0) < 10 * MIN) return;
  warmed.set(g.id, Date.now());
  find(g).catch(() => {});
}
// Looked, and the NBA's video isn't there (yet): the pages say so before he presses, and look again while they are open.
const missed = new Map();   // game id -> when that was seen
function noted(g, none) {
  if (!none) { if (missed.delete(g.id)) emit('replays', g.id); return; }
  missed.set(g.id, Date.now());
  emit('replays', g.id);
  // (drawn again after ten minutes, a page that is open asks again)
  if (Date.now() - g.date < TO) setTimeout(() => { if (missed.has(g.id)) emit('replays', g.id); }, 10 * MIN + 1000);
}
export function highlightsNote(g) {
  const at = g && show(g).hidden ? missed.get(g.id) : 0;
  if (!at) return null;
  return Date.now() - g.date > TO ? { short: 'No video found', line: 'No NBA highlights found' }
    : { short: 'No video yet', line: 'Highlights not up yet', at: new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) };
}
// What the hidden game's page says beside its Highlights and Reveal buttons: a title and a sentence.
export function highlightsWords(g) {
  const n = highlightsNote(g);
  if (n) return n.at ? ['The highlights aren’t up yet', `Checked at ${n.at}. Rapt looks again every 10 minutes.`] : ['No NBA highlights found', 'A YouTube search may show the score.'];
  return highlightsOpened(g) ? ['Seen the highlights?', 'Reveal the score when you’re ready.'] : ['Watch the highlights first', 'Rapt shows the score when you say so.'];
}
// He has opened this hidden game's highlights (its own video, or a search for it): from then on Reveal is offered beside them (it still asks, and nothing
// shows by itself: opening a video isn't having watched it).
export const highlightsOpened = (g) => !!g && show(g).hidden && (store.get(scoped('hlOpened')) || []).includes(String(g.id));
function opened(g) {
  if (!show(g).hidden || highlightsOpened(g)) return;
  store.set(scoped('hlOpened'), [String(g.id), ...(store.get(scoped('hlOpened')) || [])].slice(0, 20));
  emit('replays', g.id);   // (the pages draw their buttons again)
}

export function pickVideos(list, g) {
  const ok = (list || []).filter((x) => x && /^[\w-]{11}$/.test(x.id) && x.at >= g.date + FROM && x.at < g.date + TO).sort((a, b) => a.at - b.at);
  const same = ok.filter((x) => x.away === g.away.abbr && x.home === g.home.abbr);
  const of = same.length ? same : ok.filter((x) => x.away === g.home.abbr && x.home === g.away.abbr);   // (a neutral floor: named the other way round)
  return { cut: of.find((x) => !x.longer) || null, longer: of.find((x) => x.longer) || null };
}
const asking = new Map();   // game id -> the lookup under way (a press joins the one made ahead)
function find(g) {
  if (knows(g)) return Promise.resolve(knows(g));
  if (!asking.has(g.id)) asking.set(g.id, lookUp(g).finally(() => asking.delete(g.id)));
  return asking.get(g.id);
}
async function lookUp(g) {
  const none = { cut: null, longer: null };
  if (Date.now() - g.date > KEPT || !host()) return none;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`${host()}/v1/highlights?from=${g.date + FROM}&to=${g.date + TO}`, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) return { ...none, failed: true };
    const d = await r.json(), v = pickVideos(d.list, g);
    // (nothing there, and the list hasn't been read for hours: that says nothing about this game)
    if (!v.cut && !v.longer && d.read != null && Date.now() - d.read > 2 * H) return { ...none, failed: true };
    noted(g, !v.cut && !v.longer);
    if (v.cut || v.longer) known.set(g.id, { ...v, until: (v.cut && v.longer) || Date.now() - g.date > TO ? Infinity : Date.now() + 10 * MIN });   // (the other cut can come later)
    return v;
  } catch { return { ...none, failed: true }; } finally { clearTimeout(t); }
}

// What the question before a reveal says, on all three apps. What he has seen follows his account to his other devices.
export const revealText = (many) => `${many ? 'Their' : 'Its'} score${many ? 's' : ''}, records and stories show from now on${me() ? ', on all your devices' : ''}.`;

export const videoUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
export function searchUrl(g) {
  const day = new Date(g.date).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`NBA ${g.away.name} at ${g.home.name} full game highlights ${day}`)}`;
}
// The TV: YouTube's own TV app, else whatever on the TV takes the link. Windows: the browser. The iPhone: iOS opens the
// YouTube app when it's there, else Safari.
async function openLink(url) {
  if (native?.openApp) {
    if (!native.info?.()?.openApp) { toast('Highlights come with the next Rapt update', 3500); return false; }
    for (const uri of [`intent://${url.slice(8)}#Intent;scheme=https;package=com.google.android.youtube.tv;end`, url]) {
      try { if ((await native.openApp({ uri }))?.ok) return true; } catch { /* the next one */ }
    }
    toast('YouTube isn’t on this TV', 3500);
    return false;
  }
  if (window.tuner?.openExternal) window.tuner.openExternal(url);
  else window.location.href = url;
  return true;
}

const mins = (x) => `${Math.round(x.seconds / 60)} min`;
let busy = false;
let done = { id: null, at: 0 };   // the last one opened: a double-click is one press
// The button he pressed says that Rapt is looking; from a menu or a card there is none, and a short message does. Back: puts its words back.
let pressed = null;
export const pressedNode = () => pressed;
window.addEventListener('click', (e) => { pressed = e.target.closest?.('button, .btn, .btn2, .hf-e, .d') || null; }, true);
function sayFinding() {
  let b = pressed?.isConnected && !pressed.matches('.lr') ? pressed : null;
  const box = b?.querySelector('.hf-pill') || b;   // (the TV's Home: the lit line's bright label)
  const t = b && [...box.childNodes].reverse().find((n) => n.nodeType === 3 && /^Highlights/.test(n.data));
  if (!t) { toast('Finding the highlights…', 6000); return () => toast('', 0); }
  b = box;
  const was = t.data, w = b.style.width, j = b.style.justifyContent;
  b.style.width = `${b.offsetWidth}px`; b.style.justifyContent = 'center'; t.data = 'Finding…';
  return () => { t.data = was; b.style.width = w; b.style.justifyContent = j; if (!b.getAttribute('style')) b.removeAttribute('style'); };
}
// ui, each app's own: menu(rows) asks which of the two cuts; ask({ title, text, yes, no, onYes, alt, onAlt, yesFirst, risky }) a question; here() is he
// still where he pressed it (nothing opens over another page)
export async function openHighlights(g, ui) {
  const { menu, ask, here = () => true } = ui;
  if (!g || busy || (done.id === g.id && Date.now() - done.at < 800)) return;
  busy = true;
  let slow = 0, told = null, moved = false;
  // he has gone on to something else meanwhile: moved the focus, went back, or pressed another button. A second press on
  // the same one (impatient, or a held OK) isn't that.
  const act = (e) => {
    if (e.type === 'keydown') { if (/^(Arrow|Escape|Backspace|GoBack)/.test(e.key)) moved = true; return; }
    if (mine?.contains(e.target)) return;
    const b = e.target.closest?.('button, a, .fx, [data-act]');
    if (b && !/Highlights|Finding…/.test(b.textContent)) moved = true;
  };
  const mine = pressed;
  for (const k of ['keydown', 'click']) window.addEventListener(k, act, true);
  try {
    slow = setTimeout(() => { told = sayFinding(); }, 700);
    const { cut, longer, failed } = await find(g);
    clearTimeout(slow);
    told?.();
    if (moved || !here()) return;
    const hid = show(g).hidden;
    if (!cut && !longer) {
      const go = () => openLink(searchUrl(g));
      // (a search's titles, pictures and lengths can give the result away)
      if (!hid) { if (!failed) toast('No NBA video of it yet: searching YouTube', 3500); return await go(); }
      const search = async () => { if (await go()) opened(g); };
      const s = { no: 'Not now', yes: 'Search YouTube', onYes: search, risky: true };
      if (failed) return ask({ ...s, title: 'Couldn’t look for the highlights', text: 'Rapt couldn’t reach its list of videos. A YouTube search may show the score.', yes: 'Try again', yesFirst: true, risky: false, onYes: () => { done.id = null; openHighlights(g, ui); }, alt: 'Search YouTube', onAlt: search });
      if (Date.now() - g.date > KEPT) return ask({ ...s, title: 'This game is over 30 days old', text: 'Rapt only knows the videos of the last 30 days. A YouTube search may show the score.' });
      if (Date.now() - g.date > TO) return ask({ ...s, title: 'No highlights found', text: 'Rapt has no NBA video of this game. A YouTube search may show the score.' });   // (none will come any more)
      if (Date.now() - g.date > 8 * H) return ask({ ...s, title: 'No highlights so far', text: 'Rapt hasn’t found the NBA’s video yet. Try again later. A YouTube search may show the score.' });
      return ask({ ...s, title: 'No highlights yet', text: 'They’re usually up a few hours after the game. A YouTube search may show the score.' });
    }
    const start = async (x) => { if (await openLink(videoUrl(x.id))) opened(g); };
    // (YouTube's own page is out of Rapt's hands: said once, the first time)
    const play = (x) => {
      if (!hid || store.get('hlTold')) return start(x);
      ask({ title: 'YouTube isn’t covered by your shield', text: 'Its page shows the video’s length (a long one can mean overtime), and other videos there may show scores.', no: 'Not now', yes: 'Open YouTube', yesFirst: true, onYes: () => { store.set('hlTold', true); start(x); } });
    };
    if (!cut || !longer) return await play(cut || longer);
    menu([
      { icon: 'play', label: `Highlights · ${hid ? 'the main plays' : mins(cut)}`, run: () => play(cut) },
      { icon: 'play', label: `Extended · ${hid ? 'more plays' : mins(longer)}`, run: () => play(longer) },
    ]);
  } finally {
    clearTimeout(slow); busy = false; if (!moved) done = { id: g.id, at: Date.now() };
    for (const k of ['keydown', 'click']) window.removeEventListener(k, act, true);
  }
}
