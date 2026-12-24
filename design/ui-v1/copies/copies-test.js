// node design/ui-v1/copies/copies-test.js   -> proves copies.js against RANKING.md, with every case the subtitles review 2
// (M3, S3, S6) and the add-ons reviews raised. Exit 1 on a failure. Started from design/ui-v1/addons/tools/copies-test.js.
const { readName, rank, pinNote, waitPlan, matchLevel, episodeNote, allows, recheck, isDub, notReadyByLength, episodeNotReady, cutLabel, CUT, isPlaceholder } = require('./copies.js');
let bad = 0, n = 0;
const eq = (what, got, want) => { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };
const nm = (filename, name = '') => readName({ name, behaviorHints: { filename } });
const ids = (l) => l.map((c) => c.id);

// ---- RANKING.md 6: reading names (whole tokens, extension first) — unchanged from the add-ons tests ----
eq('".ts" file is not a cinema recording', nm('Dune.Part.Two.2024.1080p.WEB-DL.ts').kind, 'web');
eq('"DTS" is not "TS"', nm('Dune.Part.Two.2024.2160p.BluRay.DTS-HD.MA.mkv').kind, 'bluray');
eq('"DVDRip" is not Dolby Vision', nm('Old.Film.1999.DVDRip.x264.avi').dv, false);
eq('"DVDRip" is a DVD copy', nm('Old.Film.1999.DVDRip.x264.avi').kind, 'dvd');
eq('"HDRip" is not HDR', nm('Film.2020.720p.HDRip.mkv').hdr, '');
eq('"webcam" in a title is not a web copy', nm('The.Webcam.Murders.2019.1080p.BluRay.mkv').kind, 'bluray');
eq('"sd" inside a word is not SD', nm('Hudson.Hawk.1991.1080p.BluRay.mkv').res, '1080p');
eq('real release name: 2160p WEB-DL DV HDR', ((c) => [c.res, c.kind, c.dv, c.hdr])(nm('Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-FLUX.mkv')), ['4K', 'web', true, 'HDR10']);
eq('HDTS is a cinema recording', nm('New.Film.2026.1080p.HDTS.x264.mkv').kind, 'cinema');
eq('size from the description', readName({ name: '4k', description: '💾 51.6 GB' }).size, 51.6e9);
eq('videoSize wins over the text', readName({ description: '💾 51.6 GB', behaviorHints: { videoSize: 123 } }).size, 123);
eq('"Með íslensku tali" in a name says dub', readName({ name: 'IS| Konungur ljónanna (Með íslensku tali)' }).dub, true);

// ---- RANKING.md 2: the add-ons mocks' Dune: Part Two copies (the order must not change) ----
const B = { id: 'B', source: 'Northlight', order: 1, match: 'sure', lang: 'English', claim: nm('Dune.Part.Two.2024.2160p.BluRay.REMUX.DV.HDR.TrueHD.Atmos.mkv'), size: 51.6e9 };
const A = { id: 'A', source: 'Northlight', order: 1, match: 'sure', lang: 'English', claim: nm('Dune.Part.Two.2024.2160p.WEB-DL.DV.HDR.mkv'), size: 23.4e9 };
const P = { id: 'P', source: 'provider', order: 0, lang: 'English', claim: nm('EN| Dune: Part Two 4K'), checked: { res: '1080p', mbps: 7.1, plays: true }, size: 6.1e9 };
const N = { id: 'N', source: 'Northlight', order: 1, match: 'sure', lang: 'English', claim: nm('Dune.Part.Two.2024.1080p.BluRay.mkv'), size: 14.2e9 };
const F = { id: 'F', source: 'provider', order: 0, lang: 'French', claim: nm('FR| Dune 2 1080p'), checked: { res: '1080p', mbps: 6.9, plays: true } };
eq('add-ons mocks\' order (detail-sources-sheet): an add-on Blu-ray 1080p now beats the provider\'s checked 1080p (add-ons review 2, S2)', ids(rank([P, N, A, F, B], { runtime: 166 * 60 })), ['B', 'A', 'N', 'P', 'F']);
eq('DV on a Blu-ray counts as HDR10 (B beats A on kind, not on range)', ids(rank([A, B])), ['B', 'A']);
eq('a checked profile-7 copy the TV can\'t play drops', ids(rank([{ ...B, checked: { res: '4K', dv: true, dvProfile: 7, mbps: 41, plays: false } }, A])), ['A', 'B']);
eq('band b: faster than 0.7 x the measured speed goes after copies that fit', rank([{ ...B, checked: { res: '4K', hdr: 'HDR10', mbps: 41, plays: true } }, P], { speedMbps: 40 })[0].id, 'P');
eq('checked before unchecked: between provider copies of a class', ids(rank([{ ...P, id: 'Pu', checked: null, claim: nm('EN| Dune: Part Two 1080p') }, P])), ['P', 'Pu']);
eq('add-ons review 2 S2: an unchecked add-on copy isn\'t buried under a checked provider copy (kind decides)', ids(rank([P, N], { runtime: 166 * 60 })), ['N', 'P']);
eq('add-ons review 2 S2: a provider "4K" at 9 Mb/s vs an add-on 4K Blu-ray remux (51.6 GB): the remux', ids(rank([{ ...P, id: 'P4', checked: { res: '4K', mbps: 9, plays: true } }, B], { runtime: 166 * 60 })), ['B', 'P4']);
eq('band c: a Likely add-on match never outranks the provider', ids(rank([{ ...A, match: 'likely' }, P])), ['P', 'A']);
eq('band e: a not-ready copy is last', ids(rank([{ ...B, notReady: true }, F])), ['F', 'B']);
eq('band d: a cinema recording is below every copy that plays', ids(rank([{ ...A, claim: nm('Film.2026.2160p.HDCAM.mkv') }, F])), ['F', 'A']);
eq('his pin wins', rank([B, { ...F, pinned: true }])[0].id, 'F');
eq('ties: provider first, then add-on order', ids(rank([{ ...N, order: 2, id: 'N2', claim: P.claim, checked: P.checked, size: 6.1e9 }, P])), ['P', 'N2']);

// ---- the subtitles mocks' Oppenheimer copies (SPEC 0) ----
const O = [
  { id: 'a', source: 'provider', lang: 'English', claim: nm('EN| Oppenheimer 4K'), checked: { res: '4K', hdr: 'HDR10', mbps: 15, plays: true, len: 10800, ch: 6, lang: 'English' } },
  { id: 'b', source: 'provider', lang: 'English', claim: nm('EN| Oppenheimer FHD'), checked: { res: '1080p', mbps: 6.6, plays: true, len: 10800, ch: 6, lang: 'English', subsInFile: ['English', 'Spanish'] } },
  { id: 'c', source: 'provider', lang: 'English', claim: nm('EN| Oppenheimer (2023) 4K UHD'), checked: { res: '1080p', mbps: 2.8, plays: true, len: 10800, ch: 2, lang: 'English' } },
  { id: 'd', source: 'provider', lang: 'English', claim: nm('MULTI| Oppenheimer 2160p DV'), checked: { res: '4K', dv: true, dvProfile: 8, mbps: 22, plays: false, len: 10800, ch: 6, lang: 'English' } },
];
eq('subtitles mocks\' order (detail-copies, player-quality)', ids(rank([O[3], O[2], O[1], O[0]], { langs: ['English', 'Icelandic'], runtime: 181 * 60 })), ['a', 'b', 'c', 'd']);

// ---- review 2 M3: no sound vs language ----
const Edts = { id: 'Edts', source: 'provider', lang: 'English', claim: nm('EN| Film 4K'), checked: { res: '4K', mbps: 20, plays: false, lang: 'English' } };
const Iok = { id: 'Iok', source: 'provider', lang: 'Icelandic', claim: nm('IS| Film 1080p'), checked: { res: '1080p', mbps: 6, plays: true, lang: 'Icelandic' } };
eq('M3: an English copy with DTS-only sound never beats a copy that plays', ids(rank([Edts, Iok], { langs: ['English', 'Icelandic'] })), ['Iok', 'Edts']);
eq('M3: "plays" is decided now (soundbar on: DTS passes through)', ids(rank([Edts, Iok], { langs: ['English', 'Icelandic'], playsNow: (c) => true })), ['Edts', 'Iok']);

// ---- review 2 M3: a longer cut in English vs a dub of the main cut ----
const runtime = 167 * 60;
const Elong = { id: 'Elong', source: 'provider', lang: 'English', claim: nm('EN| Film Extended 4K'), checked: { res: '4K', mbps: 18, plays: true, len: 200 * 60, lang: 'English' } };
const Gmain = { id: 'Gmain', source: 'provider', lang: 'German', claim: nm('DE| Film 4K'), checked: { res: '4K', mbps: 18, plays: true, len: 167 * 60, lang: 'German' } };
const Emain = { id: 'Emain', source: 'provider', lang: 'English', claim: nm('EN| Film FHD'), checked: { res: '1080p', mbps: 7, plays: true, len: 166 * 60, lang: 'English' } };
eq('M3: the only English copy (a longer cut) beats a German dub of the main cut', ids(rank([Gmain, Elong], { langs: ['English'], runtime })), ['Elong', 'Gmain']);
eq('M3: in one language, the main cut beats a better longer cut', ids(rank([Elong, Emain], { langs: ['English'], runtime })), ['Emain', 'Elong']);
eq('the main cut with no IMDb runtime: the most common checked length', ids(rank([Elong, Emain, { ...Emain, id: 'Emain2' }], { langs: ['English'] })), ['Emain', 'Emain2', 'Elong']);

// ---- review 2 M3: kind unknown (every provider copy) vs a TV rip ----
const Pu = { id: 'Pu', source: 'provider', lang: 'English', claim: nm('EN| Film FHD'), checked: { res: '1080p', mbps: 6, plays: true } };
const Tv = { id: 'Tv', source: 'Northlight', order: 1, match: 'sure', lang: 'English', claim: nm('Film.2024.1080p.HDTV.x264.mkv'), checked: { res: '1080p', mbps: 8, plays: true } };
eq('M3: an unknown kind (the provider\'s) ranks above a TV rip of the same class', ids(rank([Tv, Pu])), ['Pu', 'Tv']);
eq('a web copy ranks above an unknown kind', ids(rank([Pu, { ...Tv, id: 'Web', claim: nm('Film.2024.1080p.WEB-DL.mkv') }])), ['Web', 'Pu']);

// ---- review 2 M3: "Shown first" order ----
const En = { id: 'En', source: 'provider', lang: 'English', claim: nm('EN| Film 1080p'), checked: { res: '1080p', mbps: 6, plays: true } };
const Is = { id: 'Is', source: 'provider', lang: 'Icelandic', claim: nm('IS| Film 1080p'), checked: { res: '1080p', mbps: 6, plays: true } };
eq('owner rule: English first even when Shown first puts Icelandic first', ids(rank([Is, En], { langs: ['Icelandic', 'English'] })), ['En', 'Is']);
{
  const n = (name) => { const claim = readName({ name }); return { id: name, source: 'Torrentio', order: 1, match: 'sure', lang: claim.lang || 'English', claim, checked: null }; };
  const ru4k = n('Film.2019.2160p.RUS.BDRip'), it4k = n('🇮🇹 Film 2160p HDR'), en1080 = n('Film.2019.1080p.WEB-DL');
  eq('owner rule: a 1080p English copy beats 4K Russian and 4K Italian ones', ids(rank([ru4k, it4k, en1080], { langs: ['English'] }))[0], 'Film.2019.1080p.WEB-DL');
  const multi4k = n('Film 2160p 🇬🇧 / 🇮🇹');
  eq('owner rule: a 4K copy with English and Italian sound counts as English (and wins on quality)', ids(rank([en1080, multi4k], { langs: ['English'] }))[0], 'Film 2160p 🇬🇧 / 🇮🇹');
  eq('readName: ENG.ITA is Multi with English', readName({ name: 'Film.1080p.ENG.ITA' }).langs.join(), 'English,Italian');
}
eq('M3: Shown first = English, Icelandic: English first (no longer a tie)', ids(rank([Is, En], { langs: ['English', 'Icelandic'] })), ['En', 'Is']);
eq('Multi or unknown come after his languages and before others', ids(rank([{ ...En, id: 'Fr', lang: 'French' }, { ...En, id: 'Mu', lang: 'Multi' }, { ...En, id: 'Is2', lang: 'Icelandic' }], { langs: ['English', 'Icelandic'] })), ['Is2', 'Mu', 'Fr']);

// ---- review 2 M3 and S6: a failed pin, and a pin with no sound right now ----
eq('M3: a pin that failed this session is not first', ids(rank([{ ...Is, pinned: true, failed: true }, En], { langs: ['Icelandic', 'English'] })), ['En', 'Is']);
eq('M3: ... and the Copies menu says why', pinNote([{ ...Is, pinned: true, failed: true }, En]), 'Your pick didn\'t play this time');
eq('S6: a pin with no sound right now (soundbar off) is passed over, and kept', ids(rank([{ ...Edts, pinned: true }, Iok], { langs: ['English', 'Icelandic'] })), ['Iok', 'Edts']);
eq('S6: ... and the Copies menu says why', pinNote([{ ...Edts, pinned: true }, Iok]), 'Your pick has no sound on this TV right now');

// ---- range: HDR10+ counts as HDR10 ----
eq('HDR10+ counts as HDR10 (bitrate decides)', ids(rank([{ ...En, id: 'p10', checked: { res: '4K', hdr: 'HDR10+', mbps: 12, plays: true } }, { ...En, id: 'h10', checked: { res: '4K', hdr: 'HDR10', mbps: 16, plays: true } }])), ['h10', 'p10']);
eq('a starved 4K copy (under 8 Mb/s) ranks with the 1080p ones', ids(rank([{ ...En, id: 's4k', checked: { res: '4K', mbps: 5, plays: true } }, { ...En, id: 'fhd', checked: { res: '1080p', mbps: 7, plays: true } }])), ['fhd', 's4k']);

// ---- RANKING.md 3: the one wait ----
eq('the wait: never for a copy check, on a 3+ connection account', waitPlan({ best: P, uncheckedBetter: [{ id: 'x' }], maxCons: 3 }), { wait: false, budgetMs: 0, for: [] });
eq('the wait: never for a copy check, on a 1 connection account', waitPlan({ best: P, uncheckedBetter: [{ id: 'x' }], maxCons: 1 }), { wait: false, budgetMs: 0, for: [] });
eq('the wait: up to 4 s for an add-on still asking, below 4K', waitPlan({ best: P, asking: [{ name: 'Kestrel' }], maxCons: 3 }), { wait: true, budgetMs: 4000, for: ['Kestrel'] });
eq('the wait: none with a 4K copy in hand', waitPlan({ best: O[0], asking: [{ name: 'Kestrel' }] }).wait, false);

// ---- RANKING.md 4: the match levels ----
const dune = [{ year: 2021 }, { year: 1984 }];
eq('no year, two films: Unsure (asks)', matchLevel({ cand: dune }), 'unsure');
eq('a film with no year and one candidate is Unsure, never Sure', matchLevel({ cand: [{ year: 2024 }] }), 'unsure');
eq('year ±1, one row, no length yet: Likely', matchLevel({ cand: [{ year: 2024 }], year: 2024 }), 'likely');
eq('length within 8%: Sure', matchLevel({ cand: [{ year: 2024 }], year: 2024, len: 166, runtime: 167 }), 'sure');
eq('Oppenheimer: 180 min copy, 181 min on Cinemeta: Sure', matchLevel({ cand: [{ year: 2023 }], year: 2023, len: 180, runtime: 181 }), 'sure');
eq('length off by more than 8%: Unsure (another film or cut)', matchLevel({ cand: [{ year: 2024 }], year: 2024, len: 128, runtime: 167 }), 'unsure');
eq('TMDB ids agree: Sure', matchLevel({ cand: dune, tmdb: 693134, moviedb: 693134 }), 'sure');
eq('a series with no year and one candidate: Likely', matchLevel({ cand: [{ year: 2022 }], kind: 'series' }), 'likely');
eq('an episode skips the length check (Cinemeta has no episode runtimes)', matchLevel({ cand: [{ year: 2022 }], year: 2022, len: 57, runtime: 52, kind: 'episode' }), 'likely');
eq('his pick: Sure', matchLevel({ cand: dune, picked: 'tt1160419' }), 'sure');
eq('S3: subtitles download on Likely', allows('likely').subtitles, true);
eq('S3: subtitles don\'t download on Unsure (it asks)', [allows('unsure').subtitles, allows('unsure').ask], [false, true]);
eq('S3: a Likely match is dropped when the length arrives 8% off', recheck(128, 167), 'drop');
eq('S3: ... and becomes Sure when it agrees', recheck(166, 167), 'sure');

// ---- RANKING.md 5: dubs, positive evidence only (review 3, M1) ----
eq('M1: an English copy of The Lion King (United States) is not a dub', isDub({ taggedSound: 'English', country: 'United States' }), false);
eq('M1: "IS| Konungur ljónanna" (United States) is a dub (a non-English prefix foreign to the film)', isDub({ prefixLang: 'Icelandic', country: 'United States' }), true);
eq('M1: a tagged Icelandic sound track on a United States film is a dub', isDub({ taggedSound: 'Icelandic', country: 'United States' }), true);
eq('M1: The Fifth Element (France), English: never an English dub', isDub({ taggedSound: 'English', country: 'France' }), false);
eq('M1: Melancholia (Denmark, Sweden, France, Germany, Italy), English: not a dub', isDub({ taggedSound: 'English', country: 'Denmark, Sweden, France, Germany, Italy' }), false);
eq('M1: "EN| Parasite" unchecked (South Korea): the EN prefix never counts', isDub({ prefixLang: 'English', country: 'South Korea' }), false);
eq('M1: an untagged MKV sound track (Media3 says eng) on a Korean film: not a dub', isDub({ taggedSound: '', country: 'South Korea' }), false);
eq('M1: a Tamil original (India) with a tagged Tamil track: India is multilingual, can\'t tell', isDub({ taggedSound: 'Tamil', country: 'India' }), false);
eq('M1: a Telugu original (India): can\'t tell', isDub({ taggedSound: 'Telugu', country: 'India' }), false);
eq('M1: Touch (Iceland, United Kingdom), English: not a dub', isDub({ taggedSound: 'English', country: 'Iceland, United Kingdom' }), false);
eq('M1: Lamb (Iceland, Sweden, Poland, United States), Icelandic: not a dub', isDub({ taggedSound: 'Icelandic', country: 'Iceland, Sweden, Poland, United States' }), false);
eq('M1: a German track on Amélie (France, Germany): not a dub (German is a listed country\'s language)', isDub({ taggedSound: 'German', country: 'France, Germany' }), false);
eq('M1: a tagged Italian track on Amélie (France, Germany): a dub', isDub({ taggedSound: 'Italian', country: 'France, Germany' }), true);
eq('M1: a Spanish track on a Spain film: Spain is multilingual here, can\'t tell', isDub({ taggedSound: 'Catalan', country: 'Spain' }), false);
eq('M1: an unmapped country: not a dub', isDub({ taggedSound: 'Icelandic', country: 'Iran' }), false);
eq('M1: no country: not a dub', isDub({ taggedSound: 'Icelandic', country: '' }), false);
eq('M1: a name that says "Með íslensku tali" is a dub', isDub({ nameSaysDub: true, country: 'United States' }), true);

// ---- review 3 S1: titles found only through Cinemeta search ----
eq('S1: a Cinemeta-accepted result with a year is Likely', matchLevel({ cand: [], year: 2003, search: 'year' }), 'likely');
eq('S1: ... and Sure once the length agrees ("Leitin að Nemo", 100 vs 100 min)', matchLevel({ cand: [], year: 2003, search: 'year', len: 100, runtime: 100 }), 'sure');
eq('S1: ... and Unsure when the length is 8% off', matchLevel({ cand: [], year: 2003, search: 'year', len: 80, runtime: 100 }), 'unsure');
eq('S1: no year, a single exact name: Likely only with a length that agrees', matchLevel({ cand: [], search: 'exact', len: 152, runtime: 152 }), 'likely');
eq('S1: no year, a single exact name, no length: Unsure', matchLevel({ cand: [], search: 'exact' }), 'unsure');

// ---- review 3 S2: PAL and IMDb rounding in the cut tolerance ----
eq('S2: a PAL copy (25 fps, 95.9 min) of a film IMDb gives as 102 min is the same cut', cutLabel(95.9 * 60, 102 * 60, 25), '');
eq('S2: ... the same length at 23.976 fps would be a shorter cut', cutLabel(95.9 * 60, 102 * 60, 23.976), 'Shorter cut');
eq('S2: in the ranking, a PAL copy is in the main cut', ids(rank([{ ...En, id: 'pal', checked: { res: '1080p', mbps: 9, plays: true, len: 95.9 * 60, fps: 25 } }, { ...En, id: 'ntsc', checked: { res: '1080p', mbps: 6, plays: true, len: 101 * 60, fps: 23.976 } }], { runtime: 102 * 60 })), ['pal', 'ntsc']);
eq('nit: no IMDb runtime and two lengths, one each: the provider copy\'s length is the main cut', ids(rank([{ ...N, id: 'addonLong', checked: { res: '1080p', mbps: 9, plays: true, len: 200 * 60 } }, { ...P, id: 'provMain', checked: { res: '1080p', mbps: 7, plays: true, len: 166 * 60 } }])), ['provMain', 'addonLong']);

// ---- review 3 S4: the episode note only where it means something ----
eq('S4: Severance S1 E1, 57 min of a "49 min" series: no note', episodeNote(57, 49), '');
eq('S4: a 110 min special of a "49 min" series: a note', episodeNote(110, 49), 'This episode\'s length is unusual for this series');

// ---- add-ons 8.2: placeholders ----
eq('a 30 s clip for a 167 min film is not ready', notReadyByLength(30, 167), true);
eq('a 160 min copy is ready', notReadyByLength(160 * 60, 167), false);

// ---- add-ons review 2: the speed cap reaches unchecked copies (size x 8 / runtime), and only a recent speed counts ----
eq('S1: an unchecked 51.6 GB remux (about 41 Mb/s) is capped on a 30 Mb/s link', ids(rank([B, P], { runtime: 166 * 60, speedMbps: 30 })), ['P', 'B']);
eq('S1: ... but not when the measured speed is 10 days old', ids(rank([B, P], { runtime: 166 * 60, speedMbps: 30, speedAgeDays: 10 })), ['B', 'P']);
eq('S1: no measured speed, no cap', ids(rank([B, P], { runtime: 166 * 60 })), ['B', 'P']);

// ---- add-ons review 2 M1: each difference settled once ----
eq('M1: plays before language (a playable French copy beats an English copy with no sound)', ids(rank([{ ...En, id: 'Eno', checked: { ...En.checked, plays: false } }, { ...En, id: 'Fr', lang: 'French' }], { langs: ['English'] })), ['Fr', 'Eno']);
eq('M1: the cut at one tolerance, 5%: a PAL copy (4% short) is the same cut', cutLabel(160 * 60, 167 * 60), '');
eq('M1: ... a copy 12% longer is a longer cut', cutLabel(187 * 60, 167 * 60), 'Longer cut');
eq('M1: ... and 5% is the one number', CUT, 0.05);
eq('M1: kind order Blu-ray > web > unknown > TV', ids(rank([Tv, Pu, { ...Tv, id: 'Bd', claim: nm('Film.2024.1080p.BluRay.mkv') }, { ...Tv, id: 'Wb', claim: nm('Film.2024.1080p.WEB-DL.mkv') }])), ['Bd', 'Wb', 'Pu', 'Tv']);
eq('M1: Atmos counts only when parsed', ids(rank([{ ...En, id: 'ch6', checked: { res: '1080p', mbps: 6, plays: true, ch: 6 } }, { ...En, id: 'atm', checked: { res: '1080p', mbps: 6, plays: true, ch: 6, atmos: true } }])), ['atm', 'ch6']);
eq('M1: the last tie is the bigger file', ids(rank([{ ...N, id: 's', size: 10e9 }, { ...N, id: 'b', size: 14e9 }])), ['b', 's']);
eq('M1: 2+ rows within ±1 year: Unsure', matchLevel({ cand: [{ year: 2019 }, { year: 2019 }], year: 2019 }), 'unsure');
eq('M1: 2+ rows for the key, only one within ±1 year: that one (Likely)', matchLevel({ cand: [{ year: 1994 }, { year: 2019 }], year: 2019 }), 'likely');

// ---- add-ons review 2 M2: series ----
eq('M2: a series is Sure when the TVDB ids agree', matchLevel({ cand: [{ year: 2022 }], kind: 'series', tvdb: 403294, tvdbMeta: 403294 }), 'sure');
eq('M2: a series is Sure when the TMDB ids agree (The Bear 136315)', matchLevel({ cand: [{ year: 2022 }], kind: 'series', tmdb: 136315, moviedb: 136315 }), 'sure');
eq('M2: a 60 min episode of a "35 min" series doesn\'t make the series Unsure', matchLevel({ cand: [{ year: 2022 }], year: 2022, kind: 'series', runtime: 35, epLens: [60] }), 'likely');
eq('M2: lengths agreeing on 2 of the first 3 episodes make it Sure', matchLevel({ cand: [{ year: 2022 }], year: 2022, kind: 'series', runtime: 35, epLens: [34, 60, 36] }), 'sure');
eq('M2: ... and a 60 min episode of a 35 min show gets no note (under 2x)', episodeNote(60, 35), '');
eq('M2: a 12 min special is ready (no provider length; the floor is 3 min)', episodeNotReady({ lenSec: 12 * 60 }), false);
eq('M2: a 30 s clip is not ready', episodeNotReady({ lenSec: 30 }), true);
eq('M2: with the provider episode\'s own length (20 min), a 15 min add-on copy is ready', episodeNotReady({ lenSec: 15 * 60, providerLenSec: 20 * 60 }), false);
eq('M2: ... and a 5 min one isn\'t', episodeNotReady({ lenSec: 5 * 60, providerLenSec: 20 * 60 }), true);

// ---- RANKING.md 2.2: links that only start a download at the debrid service (Dec 2026) ----
const dl = (name, description = '') => readName({ name, description }).notReady;
for (const n of ['[RD download] 4K', '[TB ⏳] 1080p', '[RD⬇️] 1080p', 'UNCACHED 1080p', '☁️ 1080p', '[AD downloading]']) eq(`"${n}" is only a download`, dl(n), true);
for (const n of ['[RD+] 4K', '[TB ⚡] 1080p', '☁️ ⚡ 1080p', 'cached 1080p']) eq(`"${n}" is ready`, dl(n), false);
eq('"not cached" in the description counts', dl('RD 1080p', 'not cached'), true);
eq('⬇️ in the description can be a speed: not a download', dl('RD 1080p', '⬇️ 20 Mb/s'), false);
const dc = (id, name, more = {}) => ({ id, source: 'a', match: 'sure', claim: readName({ name }), notReady: readName({ name }).notReady, ...more });
const best4k = dc('d', '[RD download] 2160p BluRay REMUX'), sd = dc('s', '[RD+] 480p DVDRip');
eq('a 4K download ranks under an SD copy that plays', ids(rank([best4k, sd])), ['s', 'd']);
eq('... also when the download is his pick', ids(rank([{ ...best4k, pinned: true }, sd])), ['s', 'd']);
eq('... and the menu says why', pinNote([{ ...best4k, pinned: true }, sd]), 'Your pick isn\'t downloaded yet');
eq('... also under a copy that failed', ids(rank([best4k, { ...sd, failed: true }])), ['s', 'd']);
eq('a title with only a download still has its copy', ids(rank([best4k])), ['d']);
eq('a 4K download in hand doesn\'t end the wait for add-ons', waitPlan({ best: best4k, asking: ['A'] }).wait, true);
eq('a 20 s clip of a 2 h film is the clip', isPlaceholder({ sec: 20, runtime: 7200 }), true);
eq('... also with no runtime known', isPlaceholder({ sec: 20 }), true);
eq('a 5 min short with no runtime is a film', isPlaceholder({ sec: 300 }), false);
eq('an episode of 2 min 30 s with no runtime is the clip', isPlaceholder({ sec: 150, episode: true }), true);
eq('no length known yet decides nothing', isPlaceholder({ sec: 0, runtime: 7200 }), false);

console.log(`\n${n} cases, ${bad} failed`); process.exit(bad ? 1 : 0);
