// What every app does after a sign-in, and while signed in (design/ui-v1/accounts-v1/SPEC.md 2.3, 2.6, 4.5):
// the merge question once per device, then the sync on its schedule; the provider that came with the account.
import { S, store, on, emit } from '../state.js';
import * as acct from './acct.js';
import * as M from './merge.js';
import * as Y from './sync.js';
import { switchTo, openAnother, accountFacts } from '../session.js';
import { busy } from '../catalog.js';
import { noProvider } from '../noprov.js';

// ask(summary) -> Promise<'merge' | 'replace'>: the app's own question screen (02)
export async function afterSignIn(ask) {
  const id = acct.me()?.id;
  if (!id) return;
  try {
    if (!store.get(`acctMerged:${id}`, false)) await M.firstSync(ask);
    else await Y.syncNow();
  } finally { Y.start(); if (!store.get(`acctMerged:${id}`, false)) mergeLater(); }
}
// The first sign-in's merge didn't finish (the server didn't answer): this device's own add-ons, Saved and history
// aren't in the account's set yet, so the device would look empty. It is tried again (Merge: nothing is lost) every
// 2 minutes and at each start until it finishes.
let mergeT = 0;
function mergeLater(ms = 2 * 60e3) {
  clearTimeout(mergeT);
  mergeT = setTimeout(async () => {
    const id = acct.me()?.id;
    if (!id || store.get(`acctMerged:${id}`, false)) return;
    try { await M.firstSync(async () => 'merge'); emit('acct'); } catch (e) { console.warn('airglow: the merge is waiting', e?.code); mergeLater(); }
  }, ms);
}
// The account's provider to open on a device with none open (the active one first, then the first in the list)
export const accountProvider = () => S.accounts.find((a) => a.pid && a.id === store.get('active', null)) || S.accounts.find((a) => a.pid && !(a.type === 'm3u' && !a.url)) || null;
// At launch: a signed-in device syncs after Home is drawn (never before: the launch budget stays)
export function startLater(ms = 4000) { if (!acct.me()) return; if (!store.get(`acctMerged:${acct.me().id}`, false)) mergeLater(ms); setTimeout(() => Y.start(), ms); }
// The account's facts for the verifying rows and Account (02's background, 03)
export function accountLine() {
  const prov = S.accounts.filter((a) => a.pid).length, ads = ((x) => (Array.isArray(x) ? x.length : 0))(store.get(`u:${acct.me()?.id}:addons`, []));
  const saved = S.accounts.filter((a) => a.pid).reduce((n, a) => n + Object.keys(store.get(`a:${a.id}:favs`, {})).length, Object.keys(store.get('x:favs', {})).length);
  const parts = [`${prov} provider${prov === 1 ? '' : 's'}`];
  if (store.get(`u:${acct.me()?.id}:stremio`, null)) parts.push('Stremio');
  if (store.get('tmdbKey', '')) parts.push('TMDB');
  parts.push(`${ads} add-on${ads === 1 ? '' : 's'}`, `${saved} saved`);
  return parts.join(' · ');
}
// A pasted M3U (no link) can't travel: Account names it by provider (SPEC 3.1)
export const localOnly = () => S.accounts.filter((a) => a.type === 'm3u' && !a.url);
on('acct-out', () => emit('acct'));

// ---------- the provider follows the account ----------
// Which provider is open is each device's own, so a new one added on the TV only joined the list everywhere else, and
// the old one stayed open. Now a device goes over to a provider added on another device, takes a changed login into use
// at once, and leaves a provider that has ended for another that answers. Never while something plays; a provider that
// doesn't answer is never switched to.
const sameLogin = (a, b) => ['type', 'server', 'username', 'password', 'url'].every((k) => (a?.[k] || '') === (b?.[k] || ''));
let want = null, followT = 0, following = false;   // want: the pid added elsewhere, still to open
async function follow() {
  clearTimeout(followT);
  if (!S.user || following) return;
  if (busy.watching?.()) { followT = setTimeout(follow, 15e3); return; }
  following = true;
  const epoch = S.epoch, gone = () => S.epoch !== epoch;
  try {
    const here = S.accounts.find((a) => a.id === S.acc?.id), added = want && S.accounts.find((a) => a.pid === want);
    want = null;
    let to = null;
    if (added && added.id !== S.acc?.id) to = await switchTo(added, gone).then((d) => d && added, () => null);
    if (!to && !gone() && here && !sameLogin(here, S.acc)) to = await switchTo(here, gone).then((d) => d && here, () => null);
    if (!to && !gone() && (!S.acc || noProvider() || (S.offline && accountFacts().ended))) to = await openAnother();
    if (to) emit('provider-switched', to);
  } finally { following = false; if (want) follow(); }
}
on('acct-providers', (r) => { if (!r?.pulled) return; if (r.added.length) want = r.added[r.added.length - 1]; setTimeout(follow, 0); });
// The provider stopped answering: maybe it was changed on another device, so the account is asked now
on('offline', () => { if (!S.user) return; Y.schedule(0); follow(); });
