// A finished game's highlights (design/ui-v1/highlights/SPEC.md), shared by the three apps: the NBA's own video of the
// game, opened in YouTube. Which video it is comes from our Worker (worker/src/highlights.js); when it doesn't know (yet),
// YouTube opens on a search for the game. Nothing here shows a video's title, and its length only when the score may show:
// a long one means overtime.
import { native } from './native.js';
import { show, behindReplay } from './games.js';
import { toast } from './ui.js';
import { canReplay } from './catchup.js';
import { host } from './account/acct.js';

const MIN = 60e3, H = 60 * MIN;
// A game's own video comes within hours of the final. Not later than 30 h after tip-off: the same teams can meet again two days later.
const FROM = 90 * MIN, TO = 30 * H, KEPT = 30 * 24 * H;
let failed = false;   // the last lookup had no answer
const known = new Map();   // game id -> { cut, longer }

export const forget = () => known.clear();   // (the tests)

export const hasHighlights = (g) => { const v = g && show(g).g; return !!v && v.state === 'post' && v.final !== false; };

// Nothing else to watch of it: no replay found, and the provider keeps no recordings. Then Highlights is the main button.
export const highlightsLead = (g) => hasHighlights(g) && !canReplay(g) && !behindReplay(g);

export function pickVideos(list, g) {
  const ok = (list || []).filter((x) => x && /^[\w-]{11}$/.test(x.id) && x.at >= g.date + FROM && x.at < g.date + TO).sort((a, b) => a.at - b.at);
  const same = ok.filter((x) => x.away === g.away.abbr && x.home === g.home.abbr);
  const of = same.length ? same : ok.filter((x) => x.away === g.home.abbr && x.home === g.away.abbr);   // (a neutral floor: named the other way round)
  return { cut: of.find((x) => !x.longer) || null, longer: of.find((x) => x.longer) || null };
}
async function find(g) {
  if (known.has(g.id)) return known.get(g.id);
  const none = { cut: null, longer: null };
  failed = false;
  if (Date.now() - g.date > KEPT || !host()) return none;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`${host()}/v1/highlights?from=${g.date + FROM}&to=${g.date + TO}`, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) { failed = true; return none; }
    const v = pickVideos((await r.json()).list, g);
    if (v.cut && (v.longer || Date.now() - g.date > TO)) known.set(g.id, v);   // (the longer cut can come later)
    return v;
  } catch { failed = true; return none; } finally { clearTimeout(t); }
}

export const videoUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
export function searchUrl(g) {
  const day = new Date(g.date).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`NBA ${g.away.name} at ${g.home.name} full game highlights ${day}`)}`;
}
// The TV: YouTube's own TV app, else whatever on the TV takes the link. Windows: the browser. The iPhone: iOS opens the
// YouTube app when it's there, else Safari.
async function openLink(url) {
  if (native?.openApp) {
    if (!native.info?.()?.openApp) { toast('Highlights come with the next Rapt update', 3500); return; }
    for (const uri of [`intent://${url.slice(8)}#Intent;scheme=https;package=com.google.android.youtube.tv;end`, url]) {
      try { if ((await native.openApp({ uri }))?.ok) return; } catch { /* the next one */ }
    }
    toast('YouTube isn’t on this TV', 3500);
  } else if (window.tuner?.openExternal) window.tuner.openExternal(url);
  else window.location.href = url;
}

const mins = (x) => `${Math.round(x.seconds / 60)} min`;
let busy = false;
// ui, each app's own: menu(rows) asks which of the two cuts; ask({ title, text, yes, no, onYes }) a question; here() is he
// still where he pressed it (nothing opens over another page)
export async function openHighlights(g, { menu, ask, here = () => true }) {
  if (!g || busy) return;
  busy = true;
  let slow = 0, told = false, moved = false;
  // he has gone on to something else meanwhile: moved the focus, went back, or pressed another button. A second press on
  // the same one (impatient, or a held OK) isn't that.
  const act = (e) => {
    if (e.type === 'keydown') { if (/^(Arrow|Escape|Backspace|GoBack)/.test(e.key)) moved = true; return; }
    const b = e.target.closest?.('button, a, .fx, [data-act]');
    if (b && !/Highlights/.test(b.textContent)) moved = true;
  };
  for (const k of ['keydown', 'pointerdown']) window.addEventListener(k, act, true);
  try {
    slow = setTimeout(() => { told = true; toast('Finding the highlights…', 6000); }, 700);
    const { cut, longer } = await find(g);
    clearTimeout(slow);
    if (told) toast('', 0);
    if (moved || !here()) return;
    const hid = show(g).hidden;
    if (!cut && !longer) {
      const go = () => openLink(searchUrl(g));
      // (a search's titles, pictures and lengths can give the result away)
      return hid ? ask({ title: failed ? 'Couldn’t look for the highlights' : 'No highlights found yet', text: 'You can search YouTube for them, but its results may show the score.', no: 'Not now', yes: 'Search YouTube', onYes: go }) : await go();
    }
    if (!cut || !longer) return await openLink(videoUrl((cut || longer).id));
    menu([
      { icon: 'play', label: `Highlights${hid ? '' : ` · ${mins(cut)}`}`, run: () => openLink(videoUrl(cut.id)) },
      { icon: 'play', label: `Extended highlights${hid ? '' : ` · ${mins(longer)}`}`, run: () => openLink(videoUrl(longer.id)) },
    ]);
  } finally {
    clearTimeout(slow); busy = false;
    for (const k of ['keydown', 'pointerdown']) window.removeEventListener(k, act, true);
  }
}
