// Rapt without a TV provider (design/ui-v1/no-provider/SPEC.md): a session of its own, so Home, Movies, Series, the NBA
// pages, Saved and Continue watching work before there is a login (or without ever having one). Its things are kept under
// `x:` (state.js scoped()); the provider added later takes them over (carry()).
import { S, store } from './state.js';
import * as R from './account/rules.js';

const none = { cats: [], items: [] };
export const NONE = { id: 'none', type: 'none', name: '' };
export const noProvider = () => S.acc?.type === 'none';
// the same calls as Core.xtream() / Core.m3u(), with nothing behind them
export const source = () => ({
  type: 'none',
  login: async () => ({}), live: async () => ({ ...none }), movie: async () => ({ ...none }), series: async () => ({ ...none }),
  movieInfo: async () => ({}), seriesInfo: async () => ({ seasons: [] }), epg: async () => [], table: async () => [], catchup: () => null,
});

// (without a provider nothing can be watched live: the menus say what it takes instead)
export const watchWord = () => (noProvider() ? WORDS.addWatch : 'Watch live');
// ---------- the words, one place for the three apps ----------
export const WORDS = {
  live: ['Live TV needs a provider', 'Add the login your TV provider gave you, and its channels and guide show up here.'],
  watch: 'Games play from a TV provider',
  watchText: 'Add the login your TV provider gave you, and Rapt finds the channel with the game. Scores, stats and news work without one.',
  replay: 'The full game would come from a TV provider that keeps replays.',
  add: 'Add a provider',
  addTv: 'Add TV provider',   // (where the button is narrow)
  addWatch: 'Add a provider to watch',   // (on a game, in place of Watch live)
  refusedBy: (name) => `${name || 'Your provider'} didn't take this login.`,
  refused: 'Check the username and password. If they are right, ask your provider whether the login has ended.',
  toHome: ['Skip for now', 'Go to Home'],   // (nothing brought yet, something brought)
  hello: ['Good to have you here', 'Your films, series, live TV and NBA team in one place. No ads from Rapt, ever.'],
  hub: ['Bring what you have', 'Rapt has no channels or films of its own: it plays what you add. NBA scores and news work right away.', 'Good start. Add the rest now, or later in Account.', 'You\'re all set. You can change any of it in Account.'],
  hubTv: 'Channels and their guide, with your TV provider\'s login.',
  hubFilms: 'From add\u2060-\u2060ons in Stremio, a free app. Playing them often needs a paid service.',
  setFilms: 'Set up films',
  hubFilmsNone: 'You have add-ons, but none that plays films yet.',
  hubTeam: 'Your team\'s NBA games come first on Home.',
  films: ['Films and series come from your add-ons', 'Add\u2060-\u2060ons find films and series, and some play them. You choose them in Stremio, a free app. Sign in to it here and they come with you.', 'Add\u2060-\u2060ons that play films often need a paid service of your own, like Real\u2060-\u2060Debrid.'],
  search: 'Channels need a TV provider.',
  searchNone: ['Only NBA teams so far', 'Search NBA teams'],
  saved: ['Nothing saved yet', `Films and series come from your add\u2060-\u2060ons. Save one from its page and it waits here.`],
  home: ['Finish setting up', 'Add live TV or films'],   // (Home's card with neither a provider nor an add-on that plays)
};

// ---------- a provider takes over what was kept without one ----------
const NEWEST = new Set(['progress']), PER_KEY = new Set(['imdb', 'skipShows']), OWN = new Set(['stremio', 'playsFrom', 'finishes', 'homePage', 'hfLine']);
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const byUrl = (a, b, id) => [...a, ...b.filter((x) => !a.some((y) => id(y) === id(x)))];
export function joined(key, here, mine) {
  if (here == null) return mine;
  if (mine == null || OWN.has(key)) return here;
  if (key === 'addons') return byUrl(here, mine, (x) => x.url);
  if (key === 'downloading') return byUrl(here, mine, (x) => x.id);
  if (key === 'notInterested') return R.notInterested(here, mine);
  if (PER_KEY.has(key)) return R.perKey(here, mine);
  if (NEWEST.has(key)) { const out = { ...here }; for (const [k, v] of Object.entries(mine)) out[k] = R.newest(out[k], v); return out; }
  if (Array.isArray(here) && Array.isArray(mine)) return [...here, ...mine.filter((x) => !here.includes(x))];
  return isMap(here) && isMap(mine) ? { ...mine, ...here } : here;
}
const PRE = 'tuner.x:';
export const keysHere = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(PRE)).map((k) => k.slice(PRE.length)); } catch { return []; } };
// Signed in to a Rapt account, the person's own keys are the account's already (state.js PERSON): only the rest moves.
// Returns whether Saved or Continue watching moved (the account then drops the records kept without a provider).
export async function carry(accId, person) {
  // (the plays first: what follows runs in one go, so nothing is written under x: in between)
  if (!S.user) {
    const cache = window.Core.cache, mine = await cache.get('x:plays');
    if (mine?.length) { const to = `a:${accId}:plays`; await cache.set(to, R.plays([R.withIds((await cache.get(to)) || []), R.withIds(mine)]).slice(-2000)); await cache.set('x:plays', null); }
  }
  let moved = false;
  for (const k of keysHere()) {
    if (S.user && person.has(k)) continue;
    const mine = store.get(`x:${k}`, null), to = `a:${accId}:${k}`;
    if (mine != null && store.set(to, joined(k, store.get(to, null), mine)) === false) continue;   // (no room: it stays where it is)
    if (k === 'favs' || k === 'progress') moved = moved || (isMap(mine) && Object.keys(mine).length > 0);
    store.del(`x:${k}`);
  }
  return moved;
}
// Signing out of the Rapt account: what was kept without a provider was the account's, and leaves with it
export async function forgetNone() { for (const k of keysHere()) store.del(`x:${k}`); await window.Core.cache.set('x:plays', null); await window.Core.cache.set('x:homePage', null); }
