// What the Windows and iPhone players share with the TV's own player (PlayerActivity.java, Subs.java, Handover.java):
// how far a paused or stalled live picture has fallen behind, how long to wait before a dropped channel is asked for
// again, the game clocks to match for Sync, and which of a file's own subtitles is on at the start. Plain functions,
// no screen: tested in node by tests/hostkit-test.js.
import { trackLang, langName, titleLang, noLang, NAME_ISO1 } from './subs/lang.js';

// Live: whenever the picture isn't moving (a pause, a stall, a reconnect) it falls behind by that long, and every score
// waits for it. send(seconds) is called when the whole seconds change. set(moving) once a second or on a change.
export function lagClock(send, now = () => Date.now()) {
  let ms = 0, at = 0, sent = -1;
  const out = () => { const s = Math.floor((ms + (at ? now() - at : 0)) / 1000); if (s !== sent) { sent = s; send(s); } };
  return {
    set(moving) { if (moving && at) { ms += now() - at; at = 0; } else if (!moving && !at) at = now(); out(); },
    // another channel, or a clock just matched: from 0 again (sent with the next set)
    reset() { ms = 0; if (at) at = now(); sent = -1; },
    stop() { ms = 0; at = 0; sent = -1; },
    // the player jumped on by itself (an iPhone goes back to live after a long pause): that much less behind
    skip(sec) { ms = Math.max(0, ms - sec * 1000); },
  };
}

// The TV's waits: 2, 4, 8, 16, 16, 16 s, then it gives up (null). At the provider's stream limit 10, 20, 30 s and then
// every 30 s: the provider may still be counting this device's last stream.
export const retryWait = (n, limit = false) => (limit ? Math.min(3, n + 1) * 10e3 : n >= 6 ? null : 2000 * 2 ** Math.min(n, 3));

// An episode with nothing lined up after it: when the app is asked for the next one (Handover.java's tick). Soon after it
// starts, again while there is none (1 min later, then 2, 4, at most 5) and once more in the last 3 min. An ask with no
// answer in 30 s counts as none.
export function nextAsker(now = () => Date.now()) {
  let at = 0, wait = 0, late = false, open = false;
  return {
    asked() { at = now(); wait = wait ? Math.min(300e3, wait * 2) : 60e3; open = true; },
    answered() { open = false; },
    noAnswer: () => open && now() - at >= 30e3,
    due(left) {   // left: seconds to the episode's end
      if (!at) return true;
      if (open && now() - at < 30e3) return false;
      if (left > 0 && left <= 180 && !late) { late = true; return true; }
      return now() - at >= wait;
    },
  };
}

// Sync: the app's `clocks` answer { seenAt, list: [{ label, at }], current, replay, played } as rows to pick from. Clocks
// newer than the one set now stay behind a row of their own: they can be ahead of the picture.
export function clockRows(d, all = false) {
  const list = d?.list || [], cur = Math.max(0, Math.min(list.length - 1, +d?.current || 0));
  const rows = list.slice(all ? 0 : cur).map((c) => ({ v: String(c.at), l: c.label, sub: !d.replay && c === list[cur] ? 'Where it is set now' : '' }));
  if (!all && cur > 0) rows.unshift({ v: 'newer', l: 'Newer clocks', sub: 'They may be ahead of your picture' });
  return rows;
}
export const syncEvent = (d, at) => ({ type: 'sync', at: +at, seenAt: d.seenAt, ...(d.replay ? { played: d.played } : {}), said: false });

// The file's own subtitles go before anything found online (the owner's rule, 25 Dec 2026; the TV's OwnSub.java is the
// same): they were made for its sound. English first, then his languages in order, then a track that doesn't say its
// language; never a forced-only track (signs and foreign lines) while a full one is there.
// prefs: player.js subsSettings() { mode, langs, shown, sounds, dub }; tracks: [{ lang, title, forced }].
const isForced = (t) => !!t.forced || /\bforced\b/i.test(t.title || '');
const withSounds = (t) => /\b(sdh|hi|cc)\b|hearing/i.test(t.title || '');
const nameOf = (code) => trackLang(code) || langName(code) || (NAMES.has(code) ? code : '');   // (a code, or the app's own name)
const NAMES = new Set(Object.keys(NAME_ISO1));
const ownLang = (t) => (noLang(t.lang) ? titleLang(t.title) : nameOf(t.lang));
const wantsOf = (prefs) => [...new Set(['English', ...(prefs?.langs || []).map((l) => nameOf(l) || l)])];
// The full track to show, or null. only: just that language (a code or a name).
export function fileSub(prefs, tracks, only = '') {
  const full = tracks.filter((t) => !isForced(t));
  const best = (l) => l.find((t) => withSounds(t) === !!prefs?.sounds) || l[0] || null;
  for (const l of only ? [nameOf(only) || only] : wantsOf(prefs)) { const hit = best(full.filter((t) => ownLang(t) === l)); if (hit) return hit; }
  return only ? null : best(full.filter((t) => noLang(t.lang) && !titleLang(t.title)));
}
// Instead of a download the app or he picked: any of the file's own when the app chose it (pick.auto), that language's
// own when he chose the language, nothing when he took the download over the file's own (pick.over).
export const insteadOf = (pick, prefs, tracks) => (pick?.source !== 'opensubtitles' || pick.over ? null : pick.auto ? fileSub(prefs, tracks) : pick.lang ? fileSub(prefs, tracks, pick.lang) : null);
// A pick of the file's own: { id: 'track:<code>', lang }
export function pickedOwn(pick, prefs, tracks) {
  const code = String(pick?.id || '').replace(/^track:/, '');
  if (noLang(code)) return tracks.find((t) => noLang(t.lang) && !isForced(t)) || fileSub(prefs, tracks);
  const exact = tracks.filter((t) => t.lang === code);
  return exact.find((t) => !isForced(t)) || fileSub(prefs, tracks, code) || exact[0] || null;
}
// What is on at the start, before the app has an answer -> the track, or null for none.
export function ownSubtitle(prefs, tracks, audioLang = '') {
  if (!prefs || prefs.mode === 'off' || prefs.dub) return null;
  const sound = nameOf(audioLang);
  if (prefs.mode === 'foreign' && sound && (prefs.shown || []).some((l) => (nameOf(l) || l) === sound)) return tracks.find((t) => isForced(t) && ownLang(t) === sound) || null;
  return fileSub(prefs, tracks) || tracks.find((t) => isForced(t) && wantsOf(prefs).includes(ownLang(t))) || null;
}

// ---------- what is on now, for the channels a player lists ----------
// Asked for the ones not known yet, and again when the programme known has ended; each at most once a minute.
export function metaAsker(meta, ask, clock = () => Date.now()) {
  const at = new Map();
  return (ids) => {
    const now = clock();
    const want = ids.filter((id) => (!meta[id] || (meta[id].end && meta[id].end <= now)) && now - (at.get(id) ?? -Infinity) > 60e3);
    for (const id of want) at.set(id, now);
    if (want.length) ask(want);
    return want;
  };
}
