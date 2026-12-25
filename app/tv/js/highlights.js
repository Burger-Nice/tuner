// A finished game's highlights (design/ui-v1/highlights/SPEC.md), shared by the three apps: the NBA's own video of the
// game, opened in YouTube. Which video it is comes from our Worker (worker/src/highlights.js); when it doesn't know (yet),
// YouTube opens on a search for the game. Nothing here shows a video's title, and its length only when the score may show:
// a long one means overtime.
import { native } from './native.js';
import { show } from './games.js';
import { toast } from './ui.js';
import { host } from './account/acct.js';

const MIN = 60e3, H = 60 * MIN;
// A game's own video comes within hours of the final. Not later than 30 h after tip-off: the same teams can meet again two days later.
const FROM = 90 * MIN, TO = 30 * H, KEPT = 30 * 24 * H;
const known = new Map();   // game id -> { cut, longer }

export const hasHighlights = (g) => { const v = g && show(g).g; return !!v && v.state === 'post' && v.final !== false; };

export function pickVideos(list, g) {
  const ok = (list || []).filter((x) => x && /^[\w-]{11}$/.test(x.id) && x.at >= g.date + FROM && x.at < g.date + TO).sort((a, b) => a.at - b.at);
  const same = ok.filter((x) => x.away === g.away.abbr && x.home === g.home.abbr);
  const of = same.length ? same : ok.filter((x) => x.away === g.home.abbr && x.home === g.away.abbr);   // (a neutral floor: named the other way round)
  return { cut: of.find((x) => !x.longer) || null, longer: of.find((x) => x.longer) || null };
}
async function find(g) {
  if (known.has(g.id)) return known.get(g.id);
  const none = { cut: null, longer: null };
  if (Date.now() - g.date > KEPT || !host()) return none;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`${host()}/v1/highlights?from=${g.date + FROM}&to=${g.date + TO}`, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) return none;
    const v = pickVideos((await r.json()).list, g);
    if (v.cut && (v.longer || Date.now() - g.date > TO)) known.set(g.id, v);   // (the longer cut can come later)
    return v;
  } catch { return none; } finally { clearTimeout(t); }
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
// choose(rows): the app's own menu, asked only when the NBA has put up both a short and a longer cut
export async function openHighlights(g, choose) {
  if (!g || busy) return;
  busy = true;
  try {
    const slow = setTimeout(() => toast('Finding the highlights…', 2000), 700);
    const { cut, longer } = await find(g);
    clearTimeout(slow);
    if (!cut || !longer) return await openLink(cut || longer ? videoUrl((cut || longer).id) : searchUrl(g));
    const hid = show(g).hidden;
    choose([
      { icon: 'play', label: `Highlights${hid ? '' : ` · ${mins(cut)}`}`, run: () => openLink(videoUrl(cut.id)) },
      { icon: 'film', label: `Longer highlights${hid ? '' : ` · ${mins(longer)}`}`, run: () => openLink(videoUrl(longer.id)) },
    ]);
  } finally { busy = false; }
}
