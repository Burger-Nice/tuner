// Who is that?: the cast sheet of the Windows and iPhone apps (design/ui-v1/who/SPEC.md); the TV draws its own (Who.java).
// Who is in the paused picture first (Windows), then the cast; an episode's guests only when asked for, because a name in
// that list can give away who turns up.
import { whoQuery } from '../player.js';
import { castFor, photoCredits } from './who.js';

const FROM = { tvmaze: 'Cast and photos from TVmaze (CC BY-SA)', wikidata: 'Cast from Wikidata, photos from Wikimedia Commons' };
let open = null;

/**
 * ui: the app's own { ic, esc, sheet }. picture(): what is known of the paused picture, { list: [{ person, sure }], say }
 * (say: why nobody is), or null. onPerson(person): a row was pressed; without it rows are plain. title: the iPhone names nobody in the picture, so its sheet is the Cast.
 */
export async function castSheet({ ui: { ic, esc, sheet }, title = 'Who is that?', picture = () => null, onPerson = null, onClose = null, full = false }) {
  let cast, cr = null, guests = false, shown = [];
  const row = (p, note = '') => {
    const u = p.photos?.[0], c = cr?.get(u), i = shown.push(p) - 1, tag = onPerson ? 'button' : 'div';
    return `<${tag} class="lr who-row"${onPerson ? ` data-act="p${i}"` : ''}><span class="who-ph">${ic('user')}${u ? `<img src="${esc(u.replace('?width=500', '?width=250'))}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span><span class="col"><span>${note ? `<i class="who-may">${note}</i> ` : ''}${esc(p.name)}</span>${p.role ? `<small>${esc(p.role)}</small>` : ''}${c ? `<small class="who-cr">Photo: ${esc(c)}</small>` : ''}</span></${tag}>`;
  };
  const body = () => {
    if (cast === undefined) return '<p class="who-say">Getting the cast…</p>';
    if (!cast) return '<p class="who-say">The cast could not be reached. Check the internet and try again.</p>';
    if (!cast.people.length) return '<p class="who-say">Nobody is listed for this one yet.</p>';
    shown = [];
    const pic = picture(), on = pic?.list || [], keys = new Set(on.map((m) => m.person.key));
    const rest = cast.people.filter((p) => !keys.has(p.key)), main = rest.filter((p) => !p.guest).slice(0, 40), g = rest.filter((p) => p.guest);
    return `${on.length ? `<div class="who-h">In this picture</div>${on.map((m) => row(m.person, m.sure ? '' : 'Possibly')).join('')}` : pic?.say ? `<p class="who-say">${esc(pic.say)}</p>` : ''}
      ${main.length ? `${title === 'Cast' ? '' : '<div class="who-h">Cast</div>'}${main.map((p) => row(p)).join('')}` : ''}
      ${g.length ? (guests ? `<div class="who-h">Guests in this episode</div>${g.map((p) => row(p)).join('')}` : `<button class="lr" data-act="guests">${ic('eye')}<span class="col">Show this episode's guests<small>It can give away who turns up</small></span></button>`) : ''}
      <p class="who-from">${FROM[cast.from] || ''}</p>`;
  };
  const s = sheet(`<h3>${title}</h3><div class="body">${body()}</div>`, {
    full,
    onClick: (a, el, close) => { if (a === 'guests') { guests = true; me.draw(); } else if (/^p\d+$/.test(a) && onPerson) { const p = shown[+a.slice(1)]; if (p) { close(); onPerson(p); } } },
    onClose: () => { if (open === me) open = null; onClose?.(); },
  });
  const me = open = { draw() { const b = s.el.querySelector('.body'); if (b) { const y = b.scrollTop; b.innerHTML = body(); b.scrollTop = y; } } };
  const q = await whoQuery(), c = q ? await castFor(q) : { people: [], from: '' };
  if (open !== me) return;
  cast = c;
  me.draw();
  if (c?.from === 'wikidata') { const x = await photoCredits(c.people.slice(0, 40)); if (open === me) { cr = x; me.draw(); } }
}
/** The picture's names changed while the sheet is open. */
export const redrawCast = () => open?.draw();
