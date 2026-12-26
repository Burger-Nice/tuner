// Accounts and signing in. A signed-in account opens straight away on what the device remembers; the login is checked
// in the background (a wrong password returns to sign-in, an unreachable server only shows a note).
import { S, PERSON, store, settings, saveSettings, startSession, endSession, emit } from './state.js';
import { resetCatalogs } from './catalog.js';
import { resetGuides } from './guide.js';
import { toast } from './ui.js';
import { wipeCollection } from './account/sync.js';
import { natural } from './account/rules.js';
import { NONE, source, carry, noProvider } from './noprov.js';

const { Core } = window;
const withText = (a) => (a.type === 'm3u' && !a.url ? { ...a, text: store.get('m3u:' + a.id, '') } : { ...a });
export const activeAccount = () => S.accounts.find((a) => a.id === store.get('active', null)) || null;

function begin(a, src, info) {
  resetCatalogs();
  resetGuides();
  startSession(a, src, info);
}

// Opens the last account at once if it was signed in before. Returns true when a session started.
export function resume() {
  const a = activeAccount();
  if (!a && store.get('noProvider', false)) { begin(NONE, source(), {}); return true; }
  if (!a) return false;
  if (!settings().setupDone) saveSettings({ setupDone: true });   // (had a provider before the setup page came: that page isn't for them)
  const acc = withText(a);
  if (a.type === 'm3u') {
    // A playlist opens on its saved lists; it's only downloaded again when those are refreshed.
    if (!acc.url && !acc.text) return false;
    begin(acc, Core.m3u(acc), store.get('info:' + a.id, null) || {});
    return true;
  }
  const known = store.get('info:' + a.id, null);
  if (!known) return false;
  acc.tz = known.server_info?.timezone || null;   // for guides that send times as text
  const src = Core.xtream(acc);
  begin(acc, src, known);
  src.login().then((d) => {
    if (S.acc?.id !== a.id) return;
    S.info = d; store.set('info:' + a.id, d);
    emit('info');
  }).catch((err) => {
    if (S.acc?.id !== a.id) return;
    if (/password|account is/i.test(err.message)) {
      // (refused: another provider of the Rapt account may have taken its place)
      openAnother().then((b) => { if (S.acc?.id !== a.id) return; if (b) emit('provider-switched', b); else { signOut(true); emit('signed-out', { text: err.message, acc: a }); } });   // (the session ends first: the screen that opens looks at it)
    }
    else { S.offline = true; emit('offline', err.message); }
  });
  return true;
}

// Goes on without a TV provider (noprov.js); one can be added any time, and takes over what was saved meanwhile.
export function useWithoutProvider() {
  // someone new: no team is theirs until they pick one (kept without a time: it isn't their choice, so an account's wins)
  if (!S.user && !S.accounts.length && !settings().setupDone && !settings().newHere && !store.get('settingsAt', {}).nbaTeam) {
    saveSettings({ newHere: true, nbaTeam: 'none' });
    const { nbaTeam, ...at } = store.get('settingsAt', {}); store.set('settingsAt', at);
  }
  store.del('active');
  store.set('noProvider', true);
  begin(NONE, source(), {});
}

// Signs in with a new or saved account; throws a readable error.
// `gone()` true means the person cancelled while it was connecting: nothing is saved or started.
export async function signIn(a, gone) {
  const s = a.type === 'xtream' ? Core.xtream(a) : Core.m3u(a);
  const d = await s.login();
  if (gone?.()) return null;
  a.tz = d?.server_info?.timezone || null;
  const same = S.accounts.find((x) => x.type === a.type && x.server === a.server && x.username === a.username && x.url === a.url && (a.url || x.name === a.name));
  a.id = a.id || same?.id || Math.random().toString(36).slice(2, 10);
  // Signed in to airglow: the provider joins the account under an id every device agrees on (its pid, assigned once;
  // the same login already in the account keeps that one). A pasted M3U with no link stays on this device.
  if (S.user && !(a.type === 'm3u' && !a.url)) a.pid = a.pid || same?.pid || S.accounts.find((x) => x.pid && natural(x) === natural(a))?.pid || crypto.getRandomValues(new Uint8Array(16)).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
  const { text, ...slim } = a;
  if (text && !store.set('m3u:' + a.id, text)) toast('This playlist is too large to remember. You will need to load it again next time.', 5000);
  S.accounts = [slim, ...S.accounts.filter((x) => x.id !== a.id)];
  store.set('accounts', S.accounts);
  store.set('active', a.id);
  store.set('info:' + a.id, d);
  // (what was saved without a provider comes along; in a Rapt account those records move with it, so their deletes are
  // meant, not held back)
  if (await carry(a.id, PERSON).catch(() => false) && S.user) { wipeCollection('favs'); wipeCollection('progress'); }
  store.del('noProvider');
  begin(a, s, d);
  return d;
}
export const switchTo = (a, gone) => signIn(withText(a), gone);
// Opens another of the Rapt account's providers, the newest first, when the one here no longer works. Returns it, or null.
export async function openAnother() {
  if (!S.user) return null;
  const from = S.acc?.id, epoch = S.epoch;
  for (const a of S.accounts.filter((x) => x.pid && x.id !== from && !(x.type === 'm3u' && !x.url)).reverse()) {
    try { if (await switchTo(a, () => S.epoch !== epoch)) return a; } catch { /* the next one */ }
    if (S.epoch !== epoch) return null;   // (signed in or out meanwhile)
  }
  return null;
}

export function signOut(keepAccount = true) {
  store.del('active');
  store.del('noProvider');
  endSession();
  if (!keepAccount) return;
}
// (signed in to airglow, Remove provider is a confirmed action: its Saved and progress go from the account as well, so
// those deletes are sent with `wipe` naming the two collections)
export function removeAccount(a) {
  if (a.pid && S.user) { wipeCollection('favs'); wipeCollection('progress'); wipeCollection('providers'); }
  S.accounts = S.accounts.filter((x) => x.id !== a.id);
  store.set('accounts', S.accounts);
  ['favs', 'favOrder', 'progress', 'recents', 'liveCat', 'lastLive', 'movieView', 'seriesView', 'delays', 'teamCh', 'ver'].forEach((k) => store.del(`a:${a.id}:${k}`));
  store.del('m3u:' + a.id);
  store.del('info:' + a.id);
}

// Account facts for the Account page and the provider row.
export function accountFacts() {
  const u = S.info?.user_info || {};
  const exp = +u.exp_date ? new Date(+u.exp_date * 1000) : null;
  const days = exp ? Math.ceil((exp - Date.now()) / 86400e3) : null;
  // (the facts are the provider's last answer: once its end date has passed, or it stops answering, "Active" is old news)
  const ended = !!exp && exp <= Date.now(), silent = S.acc?.type === 'xtream' && !!S.offline;
  return {
    status: noProvider() ? 'None' : S.acc?.type !== 'xtream' ? 'Playlist' : ended ? 'Ended' : silent ? 'Not answering' : String(u.status || 'Unknown'),
    active: !ended && !silent && (!u.status || /active/i.test(u.status)),
    exp, days, ended,
    cons: u.max_connections ? `${u.active_cons || 0} of ${u.max_connections} in use` : '',
    maxCons: +u.max_connections || 0,
  };
}

// Why nothing from the provider plays, in words for the player and the connection check: { title, text }. `err` is what
// login() threw; null when the provider answered and the account is good.
export function troubleOf(err) {
  const { exp, ended } = accountFacts();
  const day = exp ? exp.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const code = String(err?.code || '');
  if (code === 'account-expired' || (!err && ended)) return { title: 'Your subscription has ended', text: `${ended ? `It ended on ${day}. ` : ''}Renew it with your provider.` };
  if (!err) return null;
  if (code === 'wrong-login') return { title: 'Your provider refused your login', text: 'The username or password has changed. Sign in to the provider again in Account.' };
  if (code.startsWith('account-')) return { title: 'Your provider has closed your account', text: `${err.message} Ask your provider about it.` };
  const http = /^server-http-(\d+)$/.exec(code)?.[1];
  // (the end date is the one it gave when it last answered: it may have been renewed since)
  return { title: 'Your provider isn\'t answering', text: ended ? `Your subscription was due to end on ${day}. Check with your provider if it needs renewing.` : http ? `Its server only says error ${http}. Try again later, or ask your provider.` : 'Its server can\'t be reached from here. Try again later, or ask your provider.' };
}
export async function providerTrouble() {
  if (S.acc?.type !== 'xtream' || !S.src) return null;
  const epoch = S.epoch;
  try {
    const d = await Promise.race([S.src.login(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 8000))]);
    if (S.epoch !== epoch) return null;
    S.info = d;
    return troubleOf(null);
  } catch (e) { return S.epoch === epoch ? troubleOf(e) : null; }
}
