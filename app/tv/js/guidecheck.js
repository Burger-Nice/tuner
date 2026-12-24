// Account > Check the guide, on all three apps: what the provider sends for one channel, as lines [name, value].
import { S } from './state.js';
import { catalog } from './catalog.js';
import { keptWords, NOT_KEPT } from './catchup.js';

export async function guideLines(ch, here = 'TV time') {
  const why = {}, now = Date.now(), t = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  let list = [], err = '';
  try { const k = S.acc?.epgShift || 0; list = (await S.src.epg(ch, why)).map((p) => ({ ...p, start: p.start + k, end: p.end + k })); } catch (e) { err = e.message; }
  const on = list.find((p) => p.start <= now && p.end > now);
  return [
    ['Channel', `${ch.name} · id ${ch.id}`],
    ['Short guide', err ? `Error: ${err}` : `${why.short ?? 0} entries`],
    ['Full table', why.table == null ? 'Not needed' : `${why.table} entries`],
    ['Clock offset', why.shift ? `${why.shift > 0 ? '+' : '−'}${Math.abs(why.shift) / 3600e3} h (fixed here)` : 'None'],
    ['On now', on ? `${on.title} · ${t(on.start)}–${t(on.end)}` : 'Nothing'],
    ['First entry', list[0] ? `${list[0].title} · ${t(list[0].start)}` : '—'],
    ['Last entry', list.length ? `${list[list.length - 1].title} · ${t(list[list.length - 1].end)}` : '—'],
    [here, `${t(now)} · provider time zone ${S.acc?.tz || 'not sent'}`],
    // catch-up (SPEC 12.1): does the provider keep this channel, and how many channels it keeps
    ['Replays', `${ch.archive ? keptWords(ch.archive) : NOT_KEPT} · ${(catalog.live?.items || []).filter((c) => c.archive > 0).length} channels have replays`],
  ];
}
