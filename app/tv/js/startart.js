// The first start's pictures, drawn here (design/ui-v1/no-provider/SPEC.md 1.1), the same on all three apps: the wall of
// posters bowed like the logo's screen behind the welcome, and a strip on each of the setup page's cards (a piece of the
// guide, a fan of posters, a court that takes the picked team's colours). No film, channel or person is shown: they are shapes.
import { teamPalette } from './util.js';

// Poster colours: muted, from the brand's pink and violet round to the blues, with a few warm ones
const INKS = ['#F95BAC', '#6A33E6', '#2B4C9B', '#D540F5', '#1F6F78', '#B4472F', '#3B2A6B', '#C98A1B', '#7A2B5E', '#28527A', '#8C3FD0', '#A33B63'];
const r1 = (x) => Math.round(x * 10) / 10;

// A poster in a w x h box: a sky, a hill and a sun or a figure, by its number
function posterArt(x, y, w, h, i, rx = 6, kinds = 4) {   // (kinds 6, the wall's: with a ball and a guide among them)
  const c = INKS[i % INKS.length], d = INKS[(i * 5 + 3) % INKS.length], k = i % kinds, id = `sp${i}`;
  const cx = x + w * (0.3 + ((i * 7) % 5) / 10), hill = y + h * (0.58 + ((i * 3) % 4) / 20);
  const fig = k === 0 ? `<circle cx="${r1(cx)}" cy="${r1(y + h * 0.36)}" r="${r1(w * 0.2)}" fill="#F3EFE6" opacity=".55"/>`
    : k === 1 ? `<path d="M${r1(cx - w * 0.16)} ${r1(y + h)}V${r1(y + h * 0.52)}a${r1(w * 0.16)} ${r1(w * 0.16)} 0 0 1 ${r1(w * 0.32)} 0V${r1(y + h)}Z" fill="#15131D" opacity=".6"/>`
      : k === 2 ? `<path d="M${r1(x)} ${r1(y + h * 0.7)}L${r1(x + w * 0.45)} ${r1(y + h * 0.3)}L${r1(x + w)} ${r1(y + h * 0.75)}V${r1(y + h)}H${r1(x)}Z" fill="#15131D" opacity=".45"/>`
        : k === 4 ? `<g transform="translate(${r1(x + w / 2)} ${r1(y + h * 0.42)}) scale(${r1(w / 78)})"><circle r="27" fill="#C8642B"/><path d="M-27 0H27M0 -27V27M-19 -19Q-4 0 -19 19M19 -19Q4 0 19 19" fill="none" stroke="#15131D" stroke-width="2.4" opacity=".75"/></g>`
        : k === 5 ? [0.2, 0.36, 0.52].map((q, n) => `<rect x="${r1(x + w * 0.1)}" y="${r1(y + h * q)}" width="${r1(w * [0.45, 0.3, 0.55][n])}" height="${r1(h * 0.11)}" rx="4" fill="#F3EFE6" opacity="${[0.5, 0.3, 0.4][n]}"/><rect x="${r1(x + w * [0.6, 0.45, 0.7][n])}" y="${r1(y + h * q)}" width="${r1(w * [0.4, 0.55, 0.3][n])}" height="${r1(h * 0.11)}" rx="4" fill="#15131D" opacity=".35"/>`).join('')
        : `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h * 0.42)}" r="${r1(w * 0.28)}" fill="none" stroke="#F3EFE6" stroke-width="${r1(w * 0.05)}" opacity=".5"/>`;
  return { def: `<linearGradient id="${id}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient><clipPath id="${id}c"><rect x="${r1(x)}" y="${r1(y)}" width="${w}" height="${h}" rx="${rx}"/></clipPath>`,
    art: `<g clip-path="url(#${id}c)"><rect x="${r1(x)}" y="${r1(y)}" width="${w}" height="${h}" fill="url(#${id})"/>${fig}<path d="M${r1(x)} ${r1(hill + h * 0.16)}Q${r1(x + w / 2)} ${r1(hill)} ${r1(x + w)} ${r1(hill + h * 0.2)}V${r1(y + h)}H${r1(x)}Z" fill="#15131D" opacity=".35"/></g>` };
}

// Behind the welcome: rows of posters bowed like the logo's screen, dark in the middle where the words are
let wallMade = '';
export function wall() {
  if (wallMade) return wallMade;
  const W = 1600, H = 900, w = 118, h = 174, gap = 16, defs = [], art = [];
  let i = 0;
  for (let row = 0; row < 5; row++) {
    const n = 12, x0 = -40 - (row % 2) * 67;
    for (let c = 0; c < n + 1; c++) {
      const x = x0 + c * (w + gap), u = (x + w / 2 - W / 2) / (W / 2);
      const bow = (row - 2) * -34 * u * u * -1;   // (the outer posters lean away from the middle row, as on a curved screen)
      const y = H / 2 - h / 2 + (row - 2) * (h + gap) + bow;
      const p = posterArt(x, y, w, h, i * 5 + row * 3, 8, 6), id = `w${i}`;
      defs.push(p.def.replaceAll(/sp\d+/g, (m) => `${m}${id}`)); art.push(p.art.replaceAll(/sp\d+/g, (m) => `${m}${id}`));
      i++;
    }
  }
  wallMade = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs.join('')}</defs>${art.join('')}</svg>`)}")`;
  return wallMade;
}
export const wallHtml = () => `<div class="st-wall" aria-hidden="true"><i style='background-image:${wall()}'></i></div>`;

// ---------- the setup page's strips (300 x 96) ----------
const svg = (body, at = 'xMid') => `<svg class="st-art" viewBox="0 0 300 96" preserveAspectRatio="${at}YMid slice" aria-hidden="true">${body}</svg>`;
function guideArt() {
  const rows = [[14, 70, 96, 60, 80], [44, 88, 54, 104, 40], [0, 60, 120, 66, 74]], on = [1, 1, 2];
  let out = '<rect width="300" height="96" fill="#221F2E"/>';
  rows.forEach((ws, r) => {
    let x = 52 - ws[0]; const y = 12 + r * 27;
    out += `<rect x="20" y="${y}" width="24" height="20" rx="5" fill="${['#D540F5', '#2B6CB0', '#C98A1B'][r]}" opacity=".85"/>`;
    ws.slice(1).forEach((w, i) => { const a = Math.max(52, x), b = x + w - 5; if (b > a) out += `<rect x="${a}" y="${y}" width="${b - a}" height="20" rx="5" fill="${i + 1 === on[r] ? '#5A5470' : '#3D3A4C'}"/><rect x="${a + 7}" y="${y + 8}" width="${Math.max(4, (b - a) * 0.5)}" height="4" rx="2" fill="#F3EFE6" opacity="${i + 1 === on[r] ? 0.75 : 0.28}"/>`; x += w; });
  });
  return svg(`${out}<rect x="128" y="0" width="2.5" height="96" fill="#F95BAC"/><circle cx="129.2" cy="5" r="5" fill="#F95BAC"/>`);
}
let made = 0;
function filmsArt() {
  const defs = [], art = [];
  [[36, 10, -14], [84, 5, -7], [132, 2, 0], [180, 5, 7], [228, 10, 14]].forEach(([x, y, a], i) => {
    const p = posterArt(x - 13, y + 10, 62, 92, [2, 11, 4, 7, 9][i], 6);
    defs.push(p.def.replaceAll(/sp\d+/g, (m) => `f${m}`)); art.push(`<g transform="rotate(${a} ${x + 17} 130)">${p.art.replaceAll(/sp\d+/g, (m) => `f${m}`)}</g>`);
  });
  const no = ++made;   // (its own ids: a hidden page's drawing would take the colours with it)
  return svg((`<defs>${defs.join('')}</defs><rect width="300" height="96" fill="#221F2E"/>${[0, 4, 1, 3, 2].map((i) => art[i]).join('')}`).replaceAll(/\bfsp(\d+)/g, `sf${no}n$1`));
}
function teamArt(abbr) {
  const t = abbr ? teamPalette({ abbr }) : { p: '#3A2F5C', a: '#F95BAC' };
  const line = 'fill="none" stroke="#F3EFE6" stroke-width="2.5" opacity=".5"';
  return svg(`<rect width="300" height="96" fill="${t.p}"/><path d="M196 0H300V96H168Z" fill="#15131D" opacity=".35"/><path d="M194 0H200L172 96H166Z" fill="${t.a}"/>
    <path d="M-2 14H62A34 34 0 0 1 62 82H-2" ${line}/><path d="M-2 30H58V66H-2" ${line}/><circle cx="58" cy="48" r="18" ${line}/>
    ${abbr ? `<text x="261" y="57" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="800" font-size="${abbr.length > 3 ? 20 : 26}" fill="${t.fg}">${abbr}</text>` : ''}<g transform="translate(260 48)"${abbr ? ' visibility="hidden"' : ''}><circle r="27" fill="#C8642B"/><g fill="none" stroke="#15131D" stroke-width="2.4" opacity=".75"><path d="M-27 0H27M0 -27V27M-19 -19Q-4 0 -19 19M19 -19Q4 0 19 19"/></g></g>`, 'xMax');
}
export const cardArt = { hubtv: guideArt, hubfilms: filmsArt, hubteam: teamArt };
