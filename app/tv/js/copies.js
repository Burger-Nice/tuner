// The one copy ranking, the one Play wait and the IMDb match levels for the whole app: design/ui-v1/copies/RANKING.md.
// The part between the markers IS its reference code (design/ui-v1/copies/copies.js) as ES exports, refreshed with
// `node scripts/port-copies.js`; tests/copies-test.js runs the reference's own cases against this module. Don't edit
// it here: change the reference (RANKING.md wins over both). The app's own helpers follow the END marker.
// ---------- BEGIN reference: design/ui-v1/copies/copies.js (node scripts/port-copies.js) ----------
// The reference code for design/ui-v1/copies/RANKING.md: the one copy ranking, the one Play wait and the IMDb match
// levels, shared by design/ui-v1/subtitles and design/ui-v1/addons. Plain functions with no app imports, so the
// engineer can port them into app/tv/js and copies-test.js can prove them. If this file and RANKING.md ever differ,
// RANKING.md is the rule and this file is the bug.
// Started from design/ui-v1/addons/tools/copies.js (readName is unchanged); rank(), waitPlan(), matchLevel() and isDub()
// follow RANKING.md v1.0 (subtitles review 2, M3).

// ---------- RANKING.md 6: what a stream's name, description and file name claim (whole tokens only) ----------
// The file extension goes first, then the text is split on anything that isn't a letter or a digit, so ".ts" files,
// "DTS", "DVDRip", "HDRip", "webcam" and the "sd" inside words can't be misread.
const TOK = (s) => ` ${String(s || '').toLowerCase().replace(/\.(mkv|mp4|m4v|avi|ts|m2ts|webm|mov)\b/g, ' ').replace(/[^a-z0-9+]+/g, ' ')} `;
const has = (t, words) => words.some((w) => t.includes(` ${w} `));
// The sound languages a release name or an add-on's title names: words and ISO codes (only codes that rarely appear in
// a film's own title), and the flags add-ons such as Torrentio print ("🇬🇧 / 🇮🇹"). An unnamed copy gets the film's
// original language later (addons.js). A name naming English and others is Multi (it holds an English track).
const LANG_WORDS = [
  ['English', ['eng', 'english']], ['Italian', ['ita', 'italian']], ['French', ['fre', 'french', 'vff', 'vf', 'vfq', 'truefrench']],
  ['German', ['ger', 'german', 'deutsch']], ['Spanish', ['spa', 'spanish', 'latino', 'castellano', 'esp']],
  ['Russian', ['rus', 'russian']], ['Hindi', ['hin', 'hindi']], ['Tamil', ['tamil']], ['Telugu', ['telugu']],
  ['Portuguese', ['portuguese', 'dublado', 'ptbr', 'pt br']], ['Polish', ['pol', 'polish', 'lektor', 'dubbing pl']],
  ['Turkish', ['tur', 'turkish']], ['Korean', ['kor', 'korean']], ['Japanese', ['jpn', 'japanese']],
  ['Chinese', ['chi', 'chinese', 'mandarin', 'cantonese']], ['Czech', ['cze', 'czech']], ['Hungarian', ['hun', 'hungarian']],
  ['Ukrainian', ['ukr', 'ukrainian']], ['Arabic', ['arabic']], ['Dutch', ['dut', 'dutch']], ['Icelandic', ['isl', 'icelandic', 'islensku', 'íslensku']],
  ['Swedish', ['swedish']], ['Danish', ['danish']], ['Norwegian', ['norwegian']], ['Finnish', ['finnish']], ['Greek', ['greek']],
  ['Thai', ['thai']], ['Vietnamese', ['vietnamese']], ['Indonesian', ['indonesian']], ['Romanian', ['romanian']], ['Hebrew', ['hebrew']],
];
const FLAG_LANG = { GB: 'English', US: 'English', IT: 'Italian', FR: 'French', DE: 'German', ES: 'Spanish', MX: 'Spanish', RU: 'Russian',
  IN: 'Hindi', BR: 'Portuguese', PT: 'Portuguese', PL: 'Polish', TR: 'Turkish', KR: 'Korean', JP: 'Japanese', CN: 'Chinese', TW: 'Chinese',
  CZ: 'Czech', HU: 'Hungarian', UA: 'Ukrainian', SA: 'Arabic', NL: 'Dutch', IS: 'Icelandic', SE: 'Swedish', DK: 'Danish', NO: 'Norwegian',
  FI: 'Finnish', GR: 'Greek', TH: 'Thai', VN: 'Vietnamese', ID: 'Indonesian', RO: 'Romanian', IL: 'Hebrew' };
function soundLangs(t, raw) {
  const out = new Set();
  for (const [l, ws] of LANG_WORDS) if (has(t, ws)) out.add(l);
  for (const m of raw.matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)) {
    const cc = String.fromCharCode(m[1].codePointAt(0) - 0x1F1E6 + 65, m[2].codePointAt(0) - 0x1F1E6 + 65);
    if (FLAG_LANG[cc]) out.add(FLAG_LANG[cc]);
  }
  return [...out];
}
// RANKING.md 2.2: a link that only starts a download at the debrid service (it plays a short "downloading" clip). Add-ons
// say so in the stream's name: "[RD download]", "[TB ⏳]", "[RD⬇️]", "UNCACHED", "☁️" (the marks AIOStreams reads from the
// others). In the description only the word counts: there ⬇️ and ⏳ can stand for a speed or a length.
function downloadOnly(stream) {
  const name = String(stream.name || ''), more = String(stream.description || stream.title || '');
  return /⏳|⬇|\bdownload(ing)?\b/i.test(name) || (name.includes('☁') && !name.includes('⚡')) || /\b(un|not[ -]|non-?)cached\b/i.test(`${name} ${more}`);
}
export function readName(stream) {
  const raw = [stream.name, stream.description || stream.title, stream.behaviorHints?.filename].filter(Boolean).join(' ');
  const t = TOK(raw);
  const c = {};
  c.res = has(t, ['2160p', '4k', 'uhd']) ? '4K' : has(t, ['1080p', '1080i', 'fhd']) ? '1080p' : has(t, ['720p']) ? '720p' : has(t, ['480p', '576p', 'sd']) ? 'SD' : '';
  c.dv = has(t, ['dv', 'dovi', 'dolby vision']) || / dolby vision /.test(t);
  c.hdr = has(t, ['hdr10+', 'hdr10plus']) ? 'HDR10+' : has(t, ['hdr10', 'hdr']) ? 'HDR10' : has(t, ['hlg']) ? 'HLG' : '';
  c.kind = has(t, ['cam', 'hdcam', 'camrip', 'ts', 'hdts', 'telesync', 'tc', 'telecine']) ? 'cinema'
    : has(t, ['remux', 'bluray', 'blu ray', 'bdrip', 'brrip', 'bdremux']) || / blu ray /.test(t) ? 'bluray'
    : has(t, ['web', 'webdl', 'web dl', 'webrip']) || / web dl /.test(t) ? 'web'
    : has(t, ['hdtv', 'pdtv', 'dsr']) ? 'tv' : has(t, ['dvdrip', 'dvd']) ? 'dvd' : '';
  c.remux = has(t, ['remux', 'bdremux']);
  // more of what the name says, for the Copies list (the ranking doesn't use these)
  c.codec = has(t, ['x265', 'h265', 'hevc', 'h 265']) ? 'HEVC' : has(t, ['av1']) ? 'AV1' : has(t, ['x264', 'h264', 'avc', 'h 264']) ? 'H.264' : '';
  c.audio = has(t, ['atmos']) ? 'Atmos' : has(t, ['truehd']) ? 'TrueHD' : / dts hd ma | dts hd | dtshd /.test(t) || has(t, ['dts x', 'dtsx']) ? 'DTS-HD' : has(t, ['dts']) ? 'DTS'
    : /(^| )(ddp|eac3|dd\+|ddp5|ddp7|ddp2)( |\d)/.test(t) || has(t, ['dd+']) ? 'Dolby Digital+' : /(^| )(dd|ac3|dd5)( |\d)/.test(t) ? 'Dolby Digital' : has(t, ['aac']) ? 'AAC' : has(t, ['opus']) ? 'Opus' : '';
  c.ch = ((m) => (m ? `${m[1]}.${m[2]}` : ''))(String(raw).match(/(?:^|[^0-9])([257])\.([01])(?![0-9])(?!\s?[GM]i?B)/i));
  const fileName = String(stream.behaviorHints?.filename || String(stream.description || stream.title || '').split('\n')[0] || '');
  c.group = ((m) => (m && !/^(mkv|mp4|web|dl|rip|hdr|dv|x26[45]|h26[45]|hevc|avc|aac|ac3|eac3|atmos|remux|bluray|2160p|1080p|720p)$/i.test(m[1]) ? m[1] : ''))(fileName.replace(/\.(mkv|mp4|m4v|avi|ts|webm|mov)$/i, '').match(/-([A-Za-z0-9]{2,14})(?:\[[^\]]*\])?$/));
  const sz = stream.behaviorHints?.videoSize || ((m) => (m ? parseFloat(m[1]) * (/g/i.test(m[2]) ? 1e9 : 1e6) : 0))(String(raw).match(/(\d+(?:\.\d+)?)\s?(GB|MB)\b/i));
  c.size = sz || 0;
  c.langs = soundLangs(t, String(raw));
  c.lang = has(t, ['multi', 'dual']) || c.langs.length > 1 ? 'Multi' : c.langs[0] || '';
  c.dub = /með íslensku tali|islensku tali|\bisl(\.|\s)?tal\b|\bdubbed\b|\bdub\b/i.test(String(raw));   // RANKING.md 5: a name that says "dubbed"
  c.notReady = downloadOnly(stream);
  return c;
}

// ---------- RANKING.md 2: the one ranking ----------
// A copy: { id, source:'provider'|<add-on name>, order (add-on order, provider 0), lang, claim: readName(),
//   checked: { res, hdr, dv, dvProfile, mbps, plays, lang, len (s), subsInFile:[langs], ch (channels) } | null,
//   match:'sure'|'likely'|'unsure' (add-on copies), failed, notReady, pinned, size }
// ctx: { langs (Shown first, in order), speedMbps (Diag's last measured), dv7 (TV plays profile 7), runtime (s, IMDb),
//   playsNow(copy) -> true|false|undefined (decided now, from the stored formats and the audio route; RANKING.md 2 key 3) }
const CLASS = { '4K': 4, '1080p': 3, '720p': 2, SD: 1, '': 0 };
const KIND = { bluray: 3, web: 2, '': 1, tv: 0, dvd: 0, cinema: 0 };          // RANKING.md key 8: unknown above TV and DVD
// RANKING.md 2 key 10 and band b: the picture's bitrate. Checked: measured. Unchecked: estimated from size x 8 / IMDb
// runtime (add-ons review 2, S1), so the speed band and the bitrate key reach add-on copies before they have played.
function mbpsOf(c, ctx) {
  const k = c.checked; if (k && k.mbps) return { v: k.mbps, est: false };
  const size = c.size || c.claim.size || 0, rt = ctx.runtime || 0;
  return size && rt ? { v: (size * 8) / rt / 1e6, est: true } : { v: 0, est: true };
}
// Diag's last measured speed counts only when it is under 7 days old (add-ons review 2, S1); with none, there is no cap
const speedOf = (ctx) => (ctx.speedMbps && (!ctx.speedAgeDays || ctx.speedAgeDays <= 7) ? ctx.speedMbps : 0);
function facts(c, ctx) {
  const k = c.checked, m = mbpsOf(c, ctx), sp = speedOf(ctx);
  let cls = CLASS[(k && k.res) || c.claim.res || ''];
  if (k && k.mbps && ((cls === 4 && k.mbps < 8) || (cls === 3 && k.mbps < 2.5))) cls -= 1;   // a starved copy drops a class (measured only)
  const tooFast = !!(m.v && sp && m.v > 0.7 * sp);
  // range: Dolby Vision (the TV plays its profile) > HDR10 (HDR10+ counts as HDR10) > HLG > none.
  // A name claiming DV on a Blu-ray or remux counts as HDR10 until the check reads the profile (usually profile 7).
  const range = k ? (k.dv && (k.dvProfile !== 7 || ctx.dv7) ? 3 : k.hdr === 'HDR10' || k.hdr === 'HDR10+' ? 2 : k.hdr === 'HLG' ? 1 : 0)
    : (c.claim.dv && !(c.claim.kind === 'bluray' || c.claim.remux) ? 3 : c.claim.dv || c.claim.hdr ? 2 : 0);
  // sound: 7.1 > 5.1 > stereo; Atmos counts only when parsed (k.atmos)
  const sound = k ? (k.atmos ? 3 : k.ch >= 8 ? 2 : k.ch >= 6 ? 1 : 0) : 0;
  return { tooFast, cls, range, kind: KIND[c.claim.kind || ''], checked: !!k, mbps: m.v, sound, size: c.size || c.claim.size || 0 };
}
const langOf = (c) => (c.checked && c.checked.lang) || c.lang || c.claim.lang || '';
// key 4: the index in Shown first; Multi or unknown after his languages and before others
function langRank(c, langs) {
  let l = langOf(c);
  if (l === 'Multi' && (c.claim.langs || []).includes('English')) l = 'English';
  const i = langs.indexOf(l); return i >= 0 ? i : !l || l === 'Multi' ? langs.length : langs.length + 1;
}
// The automatic pick always wants English first (the owner's rule), then his other Shown-first languages in order
export const withEnglish = (langs) => ['English', ...(langs || []).filter((l) => l !== 'English')];
// key 3: plays on this TV, decided now. Unknown (unchecked) counts as playing.
const plays = (c, ctx) => { const v = ctx.playsNow ? ctx.playsNow(c) : c.checked ? c.checked.plays : undefined; return v === false ? false : true; };
// key 5: the main cut. ONE tolerance for "the same cut", everywhere: 5% (a PAL copy of the same cut runs 4% short).
// The main cut = within 5% of IMDb's runtime, else the most common checked length.
export const CUT = 0.05;
// a 25 fps (PAL) copy runs 4.1% short: its length is scaled by 25/23.976 before any cut comparison (review 3, S2)
const palLen = (c) => { const k = c.checked; if (!k || !k.len) return 0; return k.fps && Math.abs(k.fps - 25) < 0.1 ? k.len * (25 / 23.976) : k.len; };
function mainCut(copies, ctx) {
  // with no IMDb runtime: the most common checked length; a tie goes to the provider copy's length, then the longer
  const cs = copies.filter((c) => palLen(c));
  let ref = ctx.runtime || 0;
  if (!ref && cs.length) ref = cs.map((c) => [palLen(c), cs.filter((d) => Math.abs(palLen(d) - palLen(c)) / palLen(c) <= CUT).length, c.source === 'provider' ? 1 : 0])
    .sort((a, b) => b[1] - a[1] || b[2] - a[2] || b[0] - a[0])[0][0];
  return (c) => { const l = palLen(c); return !l || !ref || Math.abs(l - ref) / ref <= CUT; };
}
export const cutLabel = (len, ref, fps) => { const l = fps && Math.abs(fps - 25) < 0.1 ? len * (25 / 23.976) : len; return !l || !ref || Math.abs(l - ref) / ref <= CUT ? '' : l > ref ? 'Longer cut' : 'Shorter cut'; };
// band (key 2): a fits; b faster than 0.7 x the measured speed; c add-on copy whose match isn't Sure; d cinema recording;
// e failed this session; f only a download (never opened first while anything else might play)
const band = (c, f) => (c.notReady ? 5 : c.failed ? 4 : c.claim.kind === 'cinema' ? 3 : c.source !== 'provider' && c.match !== 'sure' ? 2 : f.tooFast ? 1 : 0);
export function rank(copies, ctx = {}) {
  const langs = withEnglish(ctx.langs);
  const inMain = mainCut(copies, ctx);
  const key = (c) => {
    const f = facts(c, ctx);
    const pin = c.pinned && !c.failed && !c.notReady && plays(c, ctx) ? 0 : 1;   // key 1: a pin that hasn't failed, is ready and plays now
    const subs = c.checked && (c.checked.subsInFile || []).some((l) => langs.includes(l)) ? 0 : 1;
    return [pin, band(c, f), plays(c, ctx) ? 0 : 1, langRank(c, langs), inMain(c) ? 0 : 1, -f.cls, c.source === 'provider' && !f.checked ? 1 : 0, -f.kind, -f.range, -f.mbps, -f.sound, subs, c.source === 'provider' ? 0 : 1, c.order || 0, -f.size];
  };
  return [...copies].sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
}
// RANKING.md 2.1: what the Copies menu says about a pin that Play passes over
export function pinNote(copies, ctx = {}) {
  const p = copies.find((c) => c.pinned); if (!p) return '';
  if (p.failed) return 'Your pick didn\'t play this time';
  if (p.notReady) return 'Your pick isn\'t downloaded yet';
  if (!plays(p, ctx)) return 'Your pick has no sound on this TV right now';
  return '';
}

// ---------- RANKING.md 3: the one wait before Play ----------
// It never waits for a copy check, on any account. It waits (one 4 s budget from the press) only for stream add-ons
// that haven't answered, while the best copy in hand is below 4K. An unchecked copy's class is its name's claim, so a
// provider copy named "4K" (really 1080p) ends the wait: accepted (RANKING.md 3.2).
// ctx: { best (the top copy now), asking: [add-ons still asking, not info-only, not marked Not answering],
//        uncheckedBetter (provider copies whose names claim better), maxCons, langBest ('4K' if any copy in his top
//        language could be 4K) }
export function waitPlan({ best, asking = [], uncheckedBetter = [], maxCons = 1 } = {}) {
  void uncheckedBetter; void maxCons;                                       // never a reason to wait (RANKING.md 3.1)
  const bestCls = best && !best.notReady ? ((best.checked && best.checked.res) || best.claim.res || '') : '';
  if (!asking.length || bestCls === '4K') return { wait: false, budgetMs: 0, for: [] };
  return { wait: true, budgetMs: 4000, for: asking.map((a) => a.name || a) };
}

// ---------- RANKING.md 4: the IMDb match levels (Sure / Likely / Unsure) ----------
// cand: ratings-file rows with this key (counted per key), year: the provider's or 0, tmdb/moviedb: ids when known,
// len: the provider copy's checked length (min), runtime: Cinemeta's (min), picked: his answer, kind: movie|series|episode
export function matchLevel({ cand = [], year = 0, tmdb, moviedb, tvdb, tvdbMeta, len, runtime, picked, kind = 'movie', epLens = [], search }) {
  if (picked) return 'sure';
  if (tmdb && moviedb && +tmdb === +moviedb) return 'sure';
  if (kind === 'series' && tvdb && tvdbMeta && +tvdb === +tvdbMeta) return 'sure';
  // not in the ratings file, but Cinemeta's search accepted one result (RANKING.md 4.1 step 4; review 3, S1):
  // search = 'year' (a year-matched result) is Likely, Sure once the length agrees; search = 'exact' (no year, a single
  // exact name) is Likely only with a length that agrees, else Unsure
  if (!cand.length && search) {
    const agrees = len && runtime ? Math.abs(len - runtime) / runtime <= 0.08 : null;
    if (agrees === false) return 'unsure';
    if (search === 'year') return agrees ? 'sure' : 'likely';
    if (search === 'exact') return agrees ? 'likely' : 'unsure';
  }
  // "2+ rows" means 2+ rows within ± 1 year of the provider's year; with no year, any 2+ rows (one rule for both designs)
  const near = year ? cand.filter((r) => Math.abs(r.year - year) <= 1) : kind !== 'movie' ? cand : [];
  if (near.length !== 1) return 'unsure';                                     // none, or 2+; no year on a film is never enough
  if (kind === 'movie' && len && runtime) return Math.abs(len - runtime) / runtime <= 0.08 ? 'sure' : 'unsure';
  // a series: Cinemeta gives ONE runtime for the whole series, so one long or short episode decides nothing. Sure when
  // most (2 or more of the first 3) checked episodes are within 8% of it; otherwise it stays Likely (never Unsure by length)
  if (kind === 'series' && runtime && epLens.length >= 2) { const ok = epLens.slice(0, 3).filter((l) => Math.abs(l - runtime) / runtime <= 0.08).length; if (ok >= 2) return 'sure'; }
  return 'likely';
}
// an episode's own verdict: a length that doesn't match is that episode's note, never the series' level
// only where it means something: past 2x or under 0.5x the series runtime (review 3, S4: Severance's "49 min" vs a
// 57 min premiere is ordinary and gets no note)
export const episodeNote = (lenMin, seriesRuntimeMin) => (lenMin && seriesRuntimeMin && (lenMin > 2 * seriesRuntimeMin || lenMin < 0.5 * seriesRuntimeMin) ? 'This episode\'s length is unusual for this series' : '');
// RANKING.md 4.2: what each level allows
export const allows = (level) => ({
  subtitles: level === 'sure' || level === 'likely',                          // Likely downloads, and is re-checked when the length arrives
  addonCopiesEqual: level === 'sure',                                         // Likely: listed after the provider's, "might be another film"
  catalogMerge: level !== 'unsure',
  ask: level === 'unsure',
});
// when the copy's length arrives after a Likely match: keep, or drop with a one-line note
export const recheck = (lenMin, runtimeMin) => (!lenMin || !runtimeMin ? 'keep' : Math.abs(lenMin - runtimeMin) / runtimeMin <= 0.08 ? 'sure' : 'drop');

// ---------- RANKING.md 5: a dub (subtitles default off; no which-film ask). Positive evidence only (review 3, M1) ----------
// A dub is a copy whose sound language differs from the film's original language. It is called a dub ONLY when:
//  a) its name or category says so ("Með íslensku tali", "dubbed"); or
//  b) its prefix is a non-English language (never "EN|": on IPTV that names a section, not the sound) that is none of
//     the languages of the countries Cinemeta lists; or
//  c) the check read an EXPLICITLY tagged sound language (not Media3's "eng" default for an untagged track) that is not
//     English and is none of those countries' languages.
// English is never inferred to be a dub. A multilingual or unmapped country means "can't tell": not a dub.
const COUNTRY_LANG = { 'United States': ['English'], 'United Kingdom': ['English'], Australia: ['English'], Ireland: ['English'], 'New Zealand': ['English'], Iceland: ['Icelandic'], France: ['French'], Germany: ['German'], Austria: ['German'], Mexico: ['Spanish'], Argentina: ['Spanish'], Italy: ['Italian'], Sweden: ['Swedish'], Norway: ['Norwegian'], Denmark: ['Danish'], Finland: ['Finnish'], Poland: ['Polish'], Japan: ['Japanese'], 'South Korea': ['Korean'], Brazil: ['Portuguese'], Portugal: ['Portuguese'], Netherlands: ['Dutch'], Turkey: ['Turkish'] };
const MULTI = new Set(['India', 'Belgium', 'Switzerland', 'Canada', 'Spain', 'China', 'South Africa', 'Luxembourg', 'Singapore']);
export function isDub({ nameSaysDub = false, prefixLang = '', taggedSound = '', country = '' }) {
  if (nameSaysDub) return true;
  const cs = String(country).split(',').map((x) => x.trim()).filter(Boolean);
  if (!cs.length || cs.some((c) => MULTI.has(c) || !COUNTRY_LANG[c])) return false;            // can't tell
  const langs = new Set(cs.flatMap((c) => COUNTRY_LANG[c]));
  const foreign = (l) => !!l && l !== 'English' && !langs.has(l);
  return foreign(prefixLang) || foreign(taggedSound);
}

// ---------- RANKING.md 2 band e: a copy that plays but is a placeholder (add-ons 8.2) ----------
// A film: under 50% of IMDb's runtime. An episode: under 50% of the provider episode's own length when there is one,
// else under an absolute floor of 3 minutes (never a fraction of the series runtime: specials and short episodes are real).
// The add-on's own ⏳ / "download" marker counts either way (readName().notReady).
// A play that turned out to be the clip, for the players (sec: what plays, runtime: the title's, both in seconds). With no
// runtime: an episode under 3 minutes; a film under 90 seconds; a link already known to be a download, under 3 minutes.
export function isPlaceholder({ sec, runtime = 0, episode = false, download = false }) {
  if (!sec || sec <= 0) return false;
  if (runtime > 0) return sec < 0.5 * runtime;
  return sec < (episode || download ? 180 : 90);
}
export const notReadyByLength = (lenSec, runtimeMin) => !!(lenSec && runtimeMin && lenSec < 0.5 * runtimeMin * 60);
export function episodeNotReady({ lenSec, providerLenSec }) {
  if (!lenSec) return false;
  if (providerLenSec) return lenSec < 0.5 * providerLenSec;
  return lenSec < 180;
}
// ---------- END reference ----------

// ---------- app helpers (not in the reference code) ----------
// The film's original language, read as RANKING.md 5 reads it (the first country Cinemeta lists), for an add-on copy
// whose name names no language (most release names are in the original language). '' when it can't be told.
const ORIGIN = { 'United States': 'English', 'United Kingdom': 'English', Australia: 'English', Ireland: 'English', 'New Zealand': 'English', Canada: 'English', Iceland: 'Icelandic', France: 'French', Germany: 'German', Austria: 'German', Spain: 'Spanish', Mexico: 'Spanish', Argentina: 'Spanish', Italy: 'Italian', Sweden: 'Swedish', Norway: 'Norwegian', Denmark: 'Danish', Finland: 'Finnish', Poland: 'Polish', Japan: 'Japanese', 'South Korea': 'Korean', Brazil: 'Portuguese', Portugal: 'Portuguese', Netherlands: 'Dutch', Turkey: 'Turkish' };
export const originalLang = (country) => ORIGIN[String(country || '').split(',')[0].trim()] || '';
// A provider version as a copy: its name's claim, with the provider's own quality tag (often from its category) when
// the name has none. Checked facts come from the subtitles design's check (setChecked) once it exists.
const Q_RES = { '4K': '4K', 'Full HD': '1080p', HD: '720p', SD: 'SD' };
export function providerCopy(v, { pinned = false, checked = null } = {}) {
  const claim = readName({ name: v.name });
  if (!claim.res && v._q) claim.res = Q_RES[v._q] || '';
  if (!claim.hdr && v._hdr) claim.hdr = 'HDR10';
  // (the name's own claim, "MULTI|" too, wins over a language the provider's category gave it)
  return { id: v.id, key: `cp:provider:${v.id}`, source: 'provider', order: 0, lang: claim.lang ? '' : v._lang || '', claim, checked, pinned, size: 0, v };
}
// Words for a copy's first line: "4K · HDR10 · Blu-ray" (claims) or the checked facts. Tags say 1080p, never HD.
const KIND_WORD = { bluray: 'Blu-ray', web: 'web copy', tv: 'TV copy', dvd: 'DVD copy', cinema: 'cinema recording' };
export function copyLine(c) {
  const k = c.checked;
  const res = (k && k.res) || c.claim.res || '';
  const range = k ? (k.dv ? 'Dolby Vision' : k.hdr === 'HDR10+' ? 'HDR10' : k.hdr || '') : (c.claim.dv && !(c.claim.kind === 'bluray' || c.claim.remux) ? 'Dolby Vision' : c.claim.dv || c.claim.hdr ? 'HDR10' : '');
  return [res, range, KIND_WORD[c.claim.kind] || '', k && k.mbps ? `${Math.round(k.mbps * 10) / 10} Mb/s` : ''].filter(Boolean).join(' · ');
}
export const sizeText = (b) => (!b ? '' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
// A copy's other facts for the Copies lists: "Atmos 7.1 · HEVC · 61.2 GB · English · FraMeSToR" (checked facts first,
// then what its name says)
export function copyFacts(c) {
  const k = c.checked, n = c.claim || {};
  const ch = k && k.ch ? (k.ch >= 8 ? '7.1' : k.ch >= 6 ? '5.1' : k.ch === 2 ? '2.0' : '') : n.ch || '';
  const snd = [k && k.atmos ? 'Atmos' : n.audio || '', ch].filter(Boolean).join(' ');
  const lang = (k && k.lang) || c.lang || '';
  return [snd, n.codec || '', sizeText(c.size || n.size || 0), lang === 'Multi' && (n.langs || []).length ? n.langs.join(' + ') : lang, n.group || ''].filter(Boolean);
}
