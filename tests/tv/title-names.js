// A second name in another script is dropped wherever a title's name enters the app (titles.js latinName): the
// provider's names (catalog.js prettyTitle), the add-ons' and TMDB's (shelves.js, tmdb.js), names saved earlier.
// Usage: tests/tv/serve.sh, then node tests/tv/drive.js <out dir> title-names
module.exports = async ({ p, shot }) => {
  const r = await p.evaluate(async () => {
    const C = await import('./tv/js/catalog.js'), SH = await import('./tv/js/shelves.js'), TM = await import('./tv/js/tmdb.js');
    const out = {};
    out.provider = ['The Batman (2022) باتمان 4K', 'EN| SOLO LEVELING سولو ليفلينج', 'Fast X فاست 10', 'باتمان', 'Tidewater.2020.1080p'].map((n) => C.prettyTitle(n));
    out.addon = SH.fromCinemeta({ id: 'tt1', type: 'series', name: 'Solo Leveling | سولو ليفلينغ', year: 2024 }, 'series').name;
    out.tmdb = typeof TM.details;
    return out;
  });
  const want = ['The Batman', 'Solo Leveling', 'Fast X', 'باتمان', 'Tidewater'];
  let bad = 0;
  r.provider.forEach((g, i) => { if (g !== want[i]) { bad++; console.log(`FAIL prettyTitle: ${JSON.stringify(g)}, want ${JSON.stringify(want[i])}`); } });
  if (r.addon !== 'Solo Leveling') { bad++; console.log(`FAIL fromCinemeta: ${JSON.stringify(r.addon)}`); }
  await shot('home');
  console.log(bad ? `${bad} failed` : 'title names: 6 checks pass');
  if (bad) process.exitCode = 1;
};
