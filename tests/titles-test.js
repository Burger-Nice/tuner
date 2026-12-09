// A title's name with a second name in another script (app/titles.js latinName): the Latin-script name alone.
// Usage: node tests/titles-test.js
const { latinName, clean } = require('../app/titles.js');
const T = [
  // English first, then the other script (the owner's case)
  ['The Batman باتمان', 'The Batman'],
  ['Solo Leveling سولو ليفلينج', 'Solo Leveling'],
  ['Solo Leveling | سولو ليفلينغ', 'Solo Leveling'],
  ['Solo Leveling - سولو ليفلينغ', 'Solo Leveling'],
  ['Solo Leveling (سولو ليفلينج)', 'Solo Leveling'],
  ['Fast X فاست 10', 'Fast X'],
  ["Ocean's 8 أوشن 8", "Ocean's 8"],
  ['Mission: Impossible 7 المهمة المستحيلة 7', 'Mission: Impossible 7'],
  ['Up فوق', 'Up'],
  ['X علامة', 'X'],
  ['Batmanباتمان', 'Batman'],
  ['Spirited Away 千と千尋の神隠し', 'Spirited Away'],
  ['Leviathan Левиафан', 'Leviathan'],
  ['WALL·E وول-إي', 'WALL·E'],
  ['Dune: Part Two، كثيب', 'Dune: Part Two'],
  // the other script first
  ['باتمان - The Batman', 'The Batman'],
  ['فاست 10 Fast X', 'Fast X'],
  // nothing to do
  ['The Batman', 'The Batman'],
  ['Amélie', 'Amélie'],
  ['Amélie', 'Amélie'],   // (a combining accent stays on its letter)
  ['Þrestir', 'Þrestir'],
  ['2001: A Space Odyssey', '2001: A Space Odyssey'],
  ['Se7en', 'Se7en'],
  ['', ''],
  ['1917', '1917'],
  // only in another script, or mostly so: as it is
  ['باتمان', 'باتمان'],
  ['الحلقة 5', 'الحلقة 5'],
  ['برنامج المسابقات الكبير MBC', 'برنامج المسابقات الكبير MBC'],
  ['千と千尋の神隠し', '千と千尋の神隠し'],
];
let bad = 0;
for (const [raw, want] of T) {
  const got = latinName(raw);
  if (got !== want) { bad++; console.log(`FAIL latinName(${JSON.stringify(raw)}) = ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}
// the matching key: the same title with and without the second name, and the year still found
const K = [
  ['Fast X فاست 10', 'Fast X'],
  ['|EN| The Batman (2022) باتمان 4K', 'The Batman (2022)'],
  ['The Batman باتمان 2022', 'The Batman 2022'],
  ['The Batman 2022 باتمان', 'The Batman 2022'],
];
for (const [a, b] of K) {
  const x = clean(a), y = clean(b);
  if (x.key !== y.key || x.year !== y.year) { bad++; console.log(`FAIL clean(${JSON.stringify(a)}) = ${JSON.stringify(x)}, want ${JSON.stringify(y)}`); }
}
console.log(bad ? `${bad} failed` : `titles: ${T.length + K.length} checks pass`);
process.exit(bad ? 1 : 0);
