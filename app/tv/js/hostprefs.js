// The TV's Account settings that the Windows and iPhone apps share (tv/js/screens/account.js has the TV's own): the
// rows, and what a click on one does. The app gives its own row(), sheet(), radio() and toast(), and what it can't do.
import { settings, saveSettings, store, scoped } from './state.js';
import { subSettings, saveSubSettings } from './subs.js';
import { MODES, SOUNDS } from './subs/prefs.js';
import { catalog, resetCatalogs } from './catalog.js';
import { forgetReplays } from './catchup.js';
import { guideLines } from './guidecheck.js';
import { esc } from './util.js';

const REPLAYS = { channel: ['Channel replay first', 'Quarter skips and the as-aired score'], video: ['Full-game video first', 'From Movies, when there is one'], ask: ['Ask each time', 'Lists the sources'] };
const SKIP = { button: 'Button', auto: 'By itself', off: 'Off' };
const LANGS = ['English', 'Icelandic', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Dutch', 'Swedish', 'Norwegian', 'Danish', 'Polish', 'Turkish', 'Arabic', 'Hindi'];

// each a function of the app's row(): the values are as they are now
export const prefRow = {
  skipintro: (row) => row({ icon: 'tipoff', t: 'Skip intro', s: 'The button, by itself, or off', v: SKIP[settings().skipIntro || 'button'], act: 'skipintro' }),
  replays: (row) => row({ icon: 'hist', t: 'Replays play', s: 'What Watch from tip-off plays', v: REPLAYS[settings().replaysPlay || 'channel'][0], act: 'replays' }),
  format: (row) => row({ icon: 'wifi', t: 'Stream format', s: 'Try the other one if a channel stutters', v: settings().liveFormat === 'ts' ? 'Transport stream' : 'HLS', act: 'format' }),
  langs: (row) => row({ icon: 'globe', t: 'Shown first', s: 'Movies and series in these come first', v: esc((settings().langs || ['English']).slice(0, 2).join(', ')), act: 'langs' }),
  submode: (row) => row({ icon: 'cc', t: 'Subtitles', v: { always: 'Always', foreign: 'Foreign sound only', off: 'Off' }[subSettings().mode], act: 'submode' }),
  subsounds: (row) => row({ icon: 'cc', t: 'Subtitles with sounds', s: 'Lines like [door slams] and who is speaking', v: SOUNDS[subSettings().sounds ? 'prefer' : 'leave'], act: 'subsounds' }),
  subonline: (row) => row({ icon: 'globe', t: 'Find subtitles online', s: 'OpenSubtitles, when a copy has none in your languages', tog: subSettings().online, act: 'subonline' }),
  who: (row) => row({ icon: 'user', t: 'Who is that? on pause', s: 'Names the actors in a paused film or episode. Worked out on this device', tog: settings().whoOnPause !== false, act: 'who' }),
  guidecheck: (row) => row({ icon: 'list', t: 'Check the guide', s: 'What your provider sends for the last channel you watched', act: 'guidecheck' }),
};

// -> true when the click was one of these
export function prefAct(a, { radio, sheet, toast, draw, here }) {
  const s = settings();
  if (a === 'skipintro') radio('Skip intro', [{ v: 'button', l: 'Button', sub: 'Shows Skip intro' }, { v: 'auto', l: 'By itself' }, { v: 'off', l: 'Off' }], s.skipIntro || 'button', (v) => { saveSettings({ skipIntro: v }); draw(); });
  else if (a === 'replays') radio('Replays play', Object.entries(REPLAYS).map(([v, [l, sub]]) => ({ v, l, sub })), s.replaysPlay || 'channel', (v) => { saveSettings({ replaysPlay: v }); forgetReplays(); draw(); });
  else if (a === 'format') radio('Stream format', [{ v: 'hls', l: 'HLS', sub: 'Most providers' }, { v: 'ts', l: 'Transport stream', sub: 'Steadier on some' }], s.liveFormat === 'ts' ? 'ts' : 'hls', (v) => { if (v === (s.liveFormat === 'ts' ? 'ts' : 'hls')) return; saveSettings({ liveFormat: v }); resetCatalogs(); draw(); });
  else if (a === 'langs') tickSheet(sheet, s.langs || ['English'], (langs) => { saveSettings({ langs }); saveSubSettings({}); resetCatalogs(); draw(); });
  else if (a === 'submode') radio('Subtitles', Object.entries(MODES).map(([v, l]) => ({ v, l })), subSettings().mode, (v) => { saveSubSettings({ subMode: v }); draw(); }, { sub: 'Off still lists them in the player' });
  else if (a === 'subsounds') radio('Subtitles with sounds', Object.entries(SOUNDS).map(([v, l]) => ({ v, l })), subSettings().sounds ? 'prefer' : 'leave', (v) => { saveSubSettings({ subSounds: v }); draw(); }, { sub: 'Leave out picks plain subtitles when there are both' });
  else if (a === 'subonline') { saveSubSettings({ subOnline: !subSettings().online }); draw(); }
  else if (a === 'who') { saveSettings({ whoOnPause: s.whoOnPause === false }); draw(); }
  else if (a === 'guidecheck') guideCheck(sheet, toast, here);
  else return false;
  return true;
}
// languages in the order they are ticked; done(list) when it closes with a change
function tickSheet(sheet, cur, done) {
  let langs = [...cur];
  const list = () => LANGS.map((l) => { const i = langs.indexOf(l); return `<button class="lr" data-act="${l}"><span class="col">${l}</span>${i >= 0 ? `<b>${i + 1}</b>` : ''}</button>`; }).join('');
  const ov = sheet(`<h3>Shown first</h3><div class="sub">In the order you tick them</div><div class="body">${list()}</div>`, {
    onClick: (l) => { if (!LANGS.includes(l)) return; langs = langs.includes(l) ? langs.filter((x) => x !== l) : [...langs, l]; if (!langs.length) langs = ['English']; ov.el.querySelector('.body').innerHTML = list(); },
    onClose: () => { if (langs.join() !== cur.join()) done(langs); },
  });
}
async function guideCheck(sheet, toast, here) {
  const ch = catalog.live?.byId.get(store.get(scoped('lastLive'), '')) || catalog.live?.items?.find((x) => !x._sep);
  if (!ch) { toast('Watch a channel first, then check again.'); return; }
  const ov = sheet(`<h3>Guide check</h3><div class="body"><p class="tx">Asking your provider about ${esc(ch.name)}…</p></div>`, { onClick: () => {} });
  const lines = await guideLines(ch, here);
  const body = ov.el.isConnected && ov.el.querySelector('.body');
  if (body) body.innerHTML = lines.map(([k, v]) => `<div class="lr info" style="height:auto"><span class="col"><small>${esc(k)}</small><span style="white-space:normal;overflow-wrap:anywhere">${esc(v)}</span></span></div>`).join('');
}
