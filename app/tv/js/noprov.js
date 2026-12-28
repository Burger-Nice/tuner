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
  live: ['Live TV needs an IPTV provider', 'IPTV is TV over the internet, from a service you pay for. Add its login, and the channels and guide show up here.', 'NBA scores and news work without it. So do films, through Stremio.'],
  watch: 'To watch games here, add an IPTV provider',
  watchText: 'Once it is in, Rapt finds the channel with the game. Scores, stats and news work without one.',
  replay: 'The full game would come from a TV provider that keeps replays.',
  add: 'Add an IPTV provider',
  addTv: 'Add a provider',   // (where the button is narrow)
  addWatch: 'Add a provider to watch',   // (on a game, in place of Watch live)
  refusedBy: (name) => `${name || 'Your provider'} didn't accept this login.`,
  refused: 'Check the username and type the password again. If they are right, ask your provider whether the login has ended.',
  refusedLink: 'Check the link, or ask your provider for a new one.',
  meanwhile: 'NBA scores and news work without a provider.',
  toHome: ['Skip for now', 'Go to Home'],   // (nothing brought yet, something brought)
  hello: ['Good to have you here', 'Films, series, live TV and your NBA team in one place, from the services you connect. No ads from Rapt, ever.'],
  // (which kind of provider: a cable company's login is the first thing people try)
  prov: 'IPTV is TV over the internet, from a service you pay for. Its welcome email has a server, a username and a password, or one long link (M3U). A cable or satellite login won\'t work, and Rapt doesn\'t sell or recommend a service.',
  // (the setup page: nothing in yet, only a team, something to watch, all of it)
  hub: [['Bring what you have', 'Rapt has no channels or films of its own: it plays what you add. Nothing yet? Start with your NBA team.'], ['Good start', 'Add the rest now, or later in Account.', 'Scores are ready. To watch something, add live TV or films.'], ['Ready to watch', 'The rest can wait. Add it now, or later in Account.'], ['You\'re all set', 'You can change any of it in Account.']],
  hubTv: 'Channels and a guide, from a paid IPTV service.',
  hubFilms: 'Through a free Stremio account. Most add\u2060-\u2060ons also need a paid service.',
  setFilms: 'Set up films and series', setShort: 'Set up films',   // (short: where the button is narrow)
  hubFilmsNone: 'You have add-ons, but none that plays films yet.',
  hubTeam: 'Scores, stats and news. Its games come first on Home.', hubFree: 'Free',
  films: ['Films and series come through Stremio', 'Stremio is a free service. Its add\u2060-\u2060ons find films and series, and play them here in Rapt.', 'Most need a paid service too, such as Real\u2060-\u2060Debrid.', 'Stremio is a free service. Its add\u2060-\u2060ons play films and series here. Most also need a paid service.'],
  // someone new to Stremio: what to do there, step by step (where: its page for the step, opened in the browser)
  steps: [['Make a free Stremio account', 'On its site. You don\'t need its app.', 'https://www.stremio.com/register'],
    ['Get a paid service', 'It streams the films your add\u2060-\u2060ons find, such as Real\u2060-\u2060Debrid. Most add\u2060-\u2060ons need one.', ''],
    ['Install an add\u2060-\u2060on that plays films', 'Pick one whose set\u2060-\u2060up page takes your paid service. Few play films here without one.', 'https://web.stremio.com/#/addons'],
    ['Come back and sign in', 'Rapt checks that one of your add\u2060-\u2060ons can play films.', '']],
  openStep: ['Open Stremio\'s sign-up page', '', 'Open Stremio\'s add-ons page'],
  // (the two answers: used by the PC's and the phone's question)
  use: ['I use Stremio', 'Sign in and bring your add\u2060-\u2060ons'],
  noPw: 'Joined with Google or Facebook, or forgot it?',   // (Google, Apple and Facebook accounts have none)
  code: ['Sign in on Stremio\'s page', 'It opens in your browser. Sign in there any way you like, then come back here.', 'Waiting for you to sign in'],
  fresh: ['I\'m new to Stremio', 'What it takes, step by step'],
  filmsNone: ['None of your add\u2060-\u2060ons plays films yet', 'Choose one that does in Stremio, then check again.'],
  search: 'Channels need an IPTV provider.',
  searchText: 'Films and series come through Stremio, channels from an IPTV provider.',
  searchNone: ['Add films or channels to search them', 'Search NBA teams'],
  saved: ['Nothing saved yet', 'Set up films first. Films you save appear here.'],
  home: ['Finish setting up', 'Add films or live TV', 'Add films and series'],   // (Home's card with neither a provider nor an add-on that plays; under a game, which already asks for a provider, only films)
};

// (open: which step's button leads, 1 or 3; 4 is signing in; 0 for no buttons, on the TV)
const STEP_DO = ['Sign up', '', 'Browse', 'Sign in'];
export const stepsHtml = (open = 0) => `<ol class="st-steps">${WORDS.steps.map(([t, x, url], i) => `<li><i>${i + 1}</i><span class="col"><b>${t}</b><small>${x}</small></span>${open && STEP_DO[i] ? `<button class="${open === i + 1 ? 'pill noicon' : 'ghost'}" data-act="${url ? `step${i}` : 'stremio'}"${WORDS.openStep[i] ? ` aria-label="${WORDS.openStep[i]}"` : ''}>${STEP_DO[i]}</button>` : ''}</li>`).join('')}</ol>`;
// (which of the three are in; with only a team there is nothing to watch yet, and the page says so)
export const hubWords = (live, films, team) => { const [h, p, some] = WORDS.hub[live && films && team ? 3 : live || films ? 2 : team ? 1 : 0]; return [h, team && !live && !films ? some : p]; };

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
