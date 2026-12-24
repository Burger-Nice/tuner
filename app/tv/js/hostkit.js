// What the Windows and iPhone players share with the TV's own player (PlayerActivity.java, Subs.java, Handover.java):
// how far a paused or stalled live picture has fallen behind, how long to wait before a dropped channel is asked for
// again, the game clocks to match for Sync, and which of a file's own subtitles is on at the start. Plain functions,
// no screen: tested in node by tests/hostkit-test.js.
import { trackLang } from './subs/lang.js';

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

// Sync: the app's `clocks` answer { seenAt, list: [{ label, at }], current, replay, played } as rows to pick from. Clocks
// newer than the one set now stay behind a row of their own: they can be ahead of the picture.
export function clockRows(d, all = false) {
  const list = d?.list || [], cur = Math.max(0, Math.min(list.length - 1, +d?.current || 0));
  const rows = list.slice(all ? 0 : cur).map((c) => ({ v: String(c.at), l: c.label, sub: !d.replay && c === list[cur] ? 'Where it is set now' : '' }));
  if (!all && cur > 0) rows.unshift({ v: 'newer', l: 'Newer clocks', sub: 'They may be ahead of your picture' });
  return rows;
}
export const syncEvent = (d, at) => ({ type: 'sync', at: +at, seenAt: d.seenAt, ...(d.replay ? { played: d.played } : {}), said: false });

// The file's own subtitles at the start: English first, then his languages in order, never a forced-only track (signs and
// foreign lines) while a full one is there. prefs: player.js subsSettings() { mode, langs, shown, sounds, dub }.
// -> the track to turn on, or null for none.
const isForced = (t) => !!t.forced || /\bforced\b/i.test(t.title || '');
const withSounds = (t) => /\b(sdh|hi|cc)\b|hearing/i.test(t.title || '');
export function ownSubtitle(prefs, tracks, audioLang = '') {
  if (!prefs || prefs.mode === 'off' || prefs.dub) return null;
  const nm = (t) => trackLang(t.lang), sound = trackLang(audioLang);
  if (prefs.mode === 'foreign' && sound && (prefs.shown || []).includes(sound)) return tracks.find((t) => isForced(t) && nm(t) === sound) || null;
  const wants = [...new Set(['English', ...(prefs.langs || [])])];
  for (const l of wants) {
    const full = tracks.filter((t) => nm(t) === l && !isForced(t));
    if (full.length) return full.find((t) => withSounds(t) === !!prefs.sounds) || full[0];
  }
  return tracks.find((t) => isForced(t) && wants.includes(nm(t))) || null;
}
