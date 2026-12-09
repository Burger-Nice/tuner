// Turns a title into a matching key, the same way in the app and in scripts/build-ratings.js, so provider
// titles like "|EN| The Dark Knight (2008) 4K" find "The Dark Knight" (2008) in the IMDb ratings file.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Titles = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Accents off, lowercase, "&" as "and", punctuation to spaces, and a leading article dropped.
  function norm(s) {
    return String(s || '')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/['’`´]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/^(the|a|an) /, '');
  }

  // Provider extras: language prefixes ("EN -", "|EN|", "[EN]"), a year in brackets, quality and
  // subtitle tags, and season markers on series.
  const PREFIX = /^\s*(?:[[(|]\s*[A-Za-z]{2,5}(?:-[A-Za-z]{2})?\s*[\])|]|[A-Z]{2,5}(?:-[A-Z]{2})?\s*[:|\-–—])\s*/;
  const TAGS = /\b(4k|uhd|2160p?|1080p?|720p?|fhd|hd|sd|hdr10\+?|hdr|dv|dolby vision|hevc|h ?26[45]|x26[45]|multi[ -]?subs?|subs?|subbed|dual|vostfr|vf|vo|imax|3d|remastered|extended|director'?s cut|uncut)\b/gi;
  // A name that carries a second name in another script, as some providers and catalogs send them ("The Batman
  // باتمان", "Solo Leveling | سولو ليفلينغ 2", "باتمان - The Batman"): the Latin-script name alone. Numbers and
  // punctuation after a dropped word go with it ("Fast X فاست 10" is "Fast X"). A name that is only in another
  // script stays as it is, and so does one that starts in another script with a short Latin word in it.
  const LATIN = /\p{Script=Latin}/u, LETTER = /\p{L}/u;
  const EDGE = /^[\s|:\-–—•·/\\,،]+|[\s|:\-–—•·/\\,،]+$/g;
  function latinName(name) {
    const s = String(name == null ? '' : name);
    const letters = s.match(/\p{L}/gu);
    if (!letters) return s;
    const latin = letters.filter((c) => LATIN.test(c)).length;
    if (!latin || latin === letters.length) return s;
    if (!LATIN.test(letters[0]) && (latin < 4 || latin * 2 < letters.length)) return s;
    const kept = [];
    let dropped = false;
    for (const w of s.split(/\s+/)) {
      if (!LETTER.test(w)) { if (!dropped) kept.push(w); continue; }   // a number or a mark: with the word before it
      if (!LATIN.test(w)) { dropped = true; continue; }
      dropped = false;
      // (two scripts in one word, "Batmanباتمان": its Latin letters)
      kept.push(w.replace(/(?!\p{Script=Latin})\p{L}(?:(?!\p{Script=Latin})[\p{L}\p{M}])*/gu, ''));
    }
    const out = kept.join(' ').replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s{2,}/g, ' ').replace(EDGE, '');
    return out || s;
  }

  function clean(name) {
    let s = String(name || '');
    for (let i = 0; i < 2; i++) s = s.replace(PREFIX, '');
    let year = 0;
    s = s.replace(/[([]\s*((?:19|20)\d{2})\s*[)\]]/g, (m, y) => { year = year || +y; return ' '; });
    if (!year) s = s.replace(/\s((?:19|20)\d{2})\s*$/, (m, y) => { year = +y; return ' '; });
    s = latinName(s);
    if (!year) s = s.replace(/\s((?:19|20)\d{2})\s*$/, (m, y) => { year = +y; return ' '; });   // ("Name 2022 الاسم")
    s = s.replace(/\bS\d{1,2}(E\d{1,3})?\b|\bseason \d+\b/gi, ' ').replace(/\((US|UK|AU|CA|NZ|IE)\)/gi, ' ').replace(TAGS, ' ');
    return { key: norm(s), year };
  }

  return { norm, clean, latinName };
});
