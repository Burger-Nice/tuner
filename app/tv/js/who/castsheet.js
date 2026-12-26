// Who is that?: the cast sheet of the Windows and iPhone apps (design/ui-v1/who/SPEC.md); the TV draws its own (Who.java).
// Who is in the paused picture first (Windows), then the cast; an episode's guests only when asked for, because a name in
// that list can give away who turns up.
import { whoQuery } from '../player.js';
import { hasPart, hidden, partOf, playing, showGuess, showPart } from './asked.js';
import { shortAbout } from './cast.js';
import { castFor, titleOf, photoCredits, photoPage, photoFace, photoFaces, smallPhoto } from './who.js';
import { initials } from '../people.js';

export const FROM = { tvmaze: 'Cast and photos from TVmaze (CC BY-SA)', wikidata: 'Cast from Wikidata and Wikipedia (CC BY-SA), photos from Wikimedia Commons and TVmaze' };
export const SPOT = 'Match a face to the picture, then tap it.';   // (the iPhone)
// who took a photo, and its licence: a row that opens it on Commons
export const creditRow = (p, by, act, esc, icon = '') => `<button class="lr who-cr" data-act="${act}"><span class="col">${esc(by)}<small>Photo of ${esc(p.name)}</small></span>${icon}</button>`;
export const creditsRow = (open, ic, from = '') => `<button class="lr who-more" data-act="credits" aria-expanded="${open}">${ic('info')}<span class="col">Photo credits${from ? `<small>${from}</small>` : ''}</span>${ic(open ? 'chevU' : 'chevD')}</button>`;
let open = null;
// a photo in its circle: the face when it's known where it is, about 70 % of the height; else the upper part (the CSS)
export function crop(img) {
  const S = img.parentElement?.clientWidth || 44, f = (img.dataset.face || '').split(',').map(Number), W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) return;
  if (f.length !== 4) { if (H > W * 1.55) { img.style.objectPosition = '50% 0'; img.style.transformOrigin = '50% 0'; img.style.transform = 'scale(2.2)'; } return; }   // (a tall photo is a whole person: the top of it)
  const k = Math.max(S / W, S / H, (0.72 * S) / (f[3] * H)), w = W * k, h = H * k, in01 = (v, most) => Math.min(0, Math.max(S - most, v));
  img.style.cssText = `inset:auto;object-fit:fill;max-width:none;width:${w}px;height:${h}px;left:${in01(S / 2 - (f[0] + f[2] / 2) * w, w)}px;top:${in01(S / 2 - (f[1] + f[3] / 2) * h, h)}px`;
}

/**
 * ui: the app's own { ic, esc, sheet }. picture(): what is known of the paused picture, { list: [{ person, sure }], say }
 * (say: why nobody is; more: faces nobody could name), or null. onPerson(person): a row was pressed; without it rows are plain. onPlay, onBack: Play and 10 s back stay on the picture (the iPhone's list covers the player's), title over them sideways. onTry(sec): nobody was found, so another moment is offered. names: the app names the faces in the picture (Windows); the iPhone can't.
 */
export async function castSheet({ ui: { ic, esc, sheet }, names = true, picture = () => null, onPerson = null, onClose = null, onLit = null, openUrl = null, full = false, find = null, onPlay = null, onBack = null, title = '', onTry = null, onAsked = null }) {
  let cast, cr = null, guests = false, credits = false, want = '', shown = [];
  const ask = !names;   // (all of the cast at once is asked for: the iPhone's button says so)
  let all = ask;
  const row = (p, note = '', hid = false, shot = '') => {
    const u = hid ? '' : smallPhoto(p), f = photoFace(p.photos?.[0]), i = shown.push(hid ? { ...p, hid } : p) - 1, part = hid ? '' : partOf(p);
    const words = hid ? '<span>Not sure who this is</span><small class="who-part">Show a guess</small>' : `<span>${note ? `<i class="who-may">${note}</i> ` : ''}${esc(p.name)}</span>${part ? `<small>${esc(part)}</small>` : hasPart(p) ? `<button class="who-part" data-act="r${i}" aria-label="Show ${esc(p.name)}'s character">${names ? 'Show character' : 'Character'}</button>` : names && !p.role && p.about ? `<small>${esc(shortAbout(p.about))}</small>` : ''}`;
    return `<div class="lr who-row${hid ? ' hid' : ''}${shot && !hid ? ' may' : ''}" data-i="${i}">${hid || onPerson ? `<button class="who-cover" data-act="${hid ? 'g' : 'p'}${i}" aria-label="${hid ? 'Not sure who this is. Show a guess' : esc(p.name)}"></button>` : ''}${shot && !hid ? `<span class="who-ph film"><img class="shot" src="${shot}" alt="The face in the picture"></span>` : ''}<span class="who-ph"><i>${hid ? '?' : esc(initials(p.name))}</i>${shot && hid ? `<img class="shot" src="${shot}" alt="">` : ''}${u ? `<img src="${esc(u)}"${f ? ` data-face="${f.join()}"` : ''} alt="" loading="lazy">` : ''}</span><span class="col">${words}</span>${!hid && onPerson ? ic('chevR') : ''}</div>`;
  };
  // the photographers, whose licences ask to be named: one row at the end opens them
  const by = () => (cr ? shown.filter((p) => !p.hid && cr.has(p.photos?.[0])) : []);
  // what became of a picture with nobody named: the answer to the question, so it stands first, over the search
  const res = () => { const pic = cast?.people.length ? picture() : null; return pic?.say && !pic.list?.length ? `${faces(pic, pic.say)}${near(pic)}` : ''; };
  // the faces nobody could name, as the picture has them: which ones another moment is offered for
  const faces = (pic, says) => {
    const l = (pic.unknown || []).slice(0, 4);
    const discs = pic.busy ? '<span class="who-ph film busy"><i class="spin"></i></span>' : l.length ? l.map((u) => `<span class="who-ph film"><i>?</i>${u ? `<img class="shot" src="${u}" alt="">` : ''}</span>`).join('') : `<span class="who-ph film">${ic('user')}</span>`;
    return `<div class="who-un">${discs}<span class="col"><span>${esc(says)}</span></span></div>`;
  };
  const others = (n) => (n > 1 ? `${n} more faces not recognised` : 'One more face not recognised');
  // another moment close by, while somebody is without a name, and the way back to where the film was paused
  const near = (pic) => { const go = pic?.back || (pic?.tip && (!pic.list?.length || pic.more)); return go && onTry ? `<div class="who-try"><button class="chip" data-act="t-10">10 s earlier</button><button class="chip" data-act="t10">10 s later</button>${pic.back ? `<button class="chip" data-act="tback">${ic('rew')}Return to ${esc(pic.back)}</button>` : ''}</div>` : ''; };
  const body = () => {
    if (cast === undefined) return '<p class="who-say">Getting the cast…</p>';
    if (!cast) return '<p class="who-say">The cast could not be reached. Check the internet and try again.</p>';
    if (!cast.people.length) return `<p class="who-say">There is no cast list for this title${!names ? '' : ', so nobody in it can be named'}.</p>`;
    shown = [];
    const pic = picture(), on = pic?.list || [], keys = new Set(on.filter((m) => !hidden(m)).map((m) => m.person.key));   // (a face not named yet: its guess isn't missing from the list either)
    const rest = cast.people.filter((p) => !keys.has(p.key) && (!want || `${p.name} ${partOf(p)}`.toLowerCase().includes(want))), main = rest.filter((p) => !p.guest).slice(0, 40), g = rest.filter((p) => p.guest);
    return `${on.length ? `<div class="who-h">In this picture${pic.at ? ` · ${esc(pic.at)}` : ''}</div><div class="who-on">${on.map((m) => row(m.person, m.sure ? '' : 'Possibly', hidden(m), m.sure ? '' : m.face?.shot || '')).join('')}</div>${pic.more ? faces(pic, others(pic.more)) : ''}${near(pic)}` : ''}
      ${!all && rest.length ? `<button class="lr who-all" data-act="fullcast">${ic('user')}<span class="col">Show full cast<small>It can give away who else turns up</small></span>${names ? ic('chevD') : ''}</button>` : ''}
      ${all && main.length ? `${on.length ? `<div class="who-h">Rest of the cast${want ? '' : ` · ${main.length}`}${names ? '<button class="who-few" data-act="few">Hide</button>' : ''}</div>` : pic?.say ? `<div class="who-h">The cast${names ? '<button class="who-few" data-act="few">Hide</button>' : ''}</div>` : ''}<div class="who-rows">${(names ? main : [...main].sort((a, b) => !a.photos?.length - !b.photos?.length)).map((p) => row(p)).join('')}</div>` : ''}
      ${all && g.length ? (guests ? `<div class="who-h">Guests in this episode</div>${g.map((p) => row(p)).join('')}` : `<button class="lr" data-act="guests">${ic('eye')}<span class="col">Show this episode's guests<small>It can give away who turns up</small></span>${names ? ic('chevD') : ''}</button>`) : ''}
      ${want && !main.length && !g.length ? '<p class="who-say">Nobody in the cast by that name.</p>' : on.length && !main.length && !g.length ? '<p class="who-say">Nobody else is listed for this title.</p>' : ''}
      ${names && (by().length || !shown.length) ? '' : `<p class="who-from">${FROM[cast.from] || ''}${names ? '' : '.<br>On iPhone, names can\'t be shown on the picture itself.'}</p>`}
      ${by().length ? `${creditsRow(credits, ic, names ? 'From Wikidata, Wikipedia, Wikimedia Commons and TVmaze' : '')}${credits ? by().map((p, i) => creditRow(p, cr.get(p.photos[0]), `c${i}`, esc, openUrl ? ic('ext') : '')).join('') : ''}` : ''}`;
  };
  // (under the list on Windows, so nothing moves when the full cast comes)
  const find0 = `<label class="who-find" hidden>${ic('search')}<input type="search" placeholder="Find a name" aria-label="Find a name" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>`;
  const s = sheet(`${onPlay ? `<button class="who-play" data-act="play" aria-label="Play">${ic('play')}</button>` : ''}${onBack ? `<button class="who-back" data-act="back" aria-label="Back 10 seconds">${ic('rew')}<small>10</small></button><div class="who-now">${esc(title)}</div>` : ''}<button class="who-x" data-act="shut" aria-label="Close" data-tip="Close · Esc">${ic('close')}</button><h3>${names ? 'Who is that?' : 'Cast'} <small></small></h3>${onPerson ? `<div class="sub">${names ? 'Choose a person to open their page.' : SPOT}</div>` : ''}<div class="who-res"></div>${names ? '' : find0}<div class="body">${body()}</div>${names ? find0 : ''}`, {
    full,
    onClick: (a, el, close) => { if (a === 'shut') close(); else if (a === 'play') { close(); onPlay(); } else if (a === 'back') onBack(); else if (/^t(-?10|back)$/.test(a)) onTry(a === 'tback' ? 'back' : +a.slice(1)); else if (a === 'few') { all = guests = false; want = ''; if (box) { box.value = ''; box.parentElement.hidden = true; } me.draw(); count(); pics.scrollTop = 0; s.el.querySelector('.who-all')?.focus({ preventScroll: true }); } else if (a === 'fullcast') { all = true; me.draw(); count(); find1(); s.el.querySelector('.who-rows .who-cover')?.focus({ preventScroll: true }); } else if (/^[rg]\d+$/.test(a)) { const p = shown[+a.slice(1)], i = a.slice(1); if (p) { (a[0] === 'r' ? showPart : showGuess)(p); me.draw(); onAsked?.(); s.el.querySelector(`.who-row[data-i="${i}"] .who-cover`)?.focus({ preventScroll: true }); } } else if (a === 'guests' || a === 'credits') { if (a === 'guests') guests = true; else credits = !credits; me.draw(); if (credits && a === 'credits') s.el.querySelector('.who-cr')?.scrollIntoView({ block: 'center' }); } else if (/^c\d+$/.test(a)) openUrl?.(photoPage(by()[+a.slice(1)]?.photos[0])); else if (/^p\d+$/.test(a) && onPerson) { const p = shown[+a.slice(1)]; if (p) { close(); onPerson(p); } } },
    onClose: () => { if (open === me) open = null; onClose?.(); },
  });
  const find1 = () => { if (box && all && cast?.people.length > 12) box.parentElement.hidden = false; };   // (a long cast is a long look)
  const count = () => { const n = all && cast?.people.filter((p) => !p.guest).length; s.el.querySelector('h3 small').textContent = n && (want || !names) ? (want ? `${shown.length} of ${n}` : n) : ''; };
  const mark = (p) => (p && !p.hid && picture()?.list?.some((m) => m.person.key === p.key && hidden(m)) ? null : p);   // (which face somebody further down may be isn't given away)
  const lit = (e) => { const r = e.target.closest?.('.who-row'); onLit?.(r ? mark(shown[+r.dataset.i]) : null); };   // (whose row the pointer or the keys are on: the name in the picture lights up)
  if (onLit) for (const t of ['mouseover', 'focusin']) s.el.addEventListener(t, lit);
  const pics = s.el.querySelector('.body'), box = s.el.querySelector('.who-find input');
  box?.addEventListener('input', () => { want = box.value.trim().toLowerCase(); me.draw(); count(); pics.scrollTop = 0; });
  box?.addEventListener('keydown', (e) => { if (e.key === 'Enter') box.blur(); });
  pics?.addEventListener('scroll', () => pics.classList.toggle('down', pics.scrollTop > 4), { passive: true });   // (the rows fade out under the heading)
  pics?.addEventListener('load', (e) => { if (e.target.tagName === 'IMG' && !e.target.classList.contains('shot')) crop(e.target); }, true);
  pics?.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
  const me = open = { draw() { const b = s.el.querySelector('.body'); if (b) { const was = s.el.contains(document.activeElement) && document.activeElement.dataset.act, y = b.scrollTop, r = s.el.querySelector('.who-res'), h = res(); if (r._h !== h) { r._h = h; r.innerHTML = h; } const sub = s.el.querySelector('h3 + .sub'); if (sub && names) sub.hidden = !!cast && !all && !picture()?.list?.length;   // (nobody to pick yet)
    const w = body(); if (b._h !== w) { b._h = w; b.innerHTML = w; b.scrollTop = y; } if (/^t(-?10|back)$/.test(was) && !s.el.contains(document.activeElement)) (s.el.querySelector(`[data-act="${was}"]`) || s.el.querySelector('.who-cover'))?.focus({ preventScroll: true }); if (onLit) for (const ms of [30, 300]) setTimeout(() => { const r = open === me && b.querySelector('.who-row:hover, .who-row:focus-within'); if (r) onLit(mark(shown[+r.dataset.i])); }, ms); } } };   // (the row under the pointer is somebody else's now, maybe)
  const q = await whoQuery();
  if (q) playing(titleOf(q));
  const c = q ? await castFor(q) : { people: [], from: '' };
  if (open !== me) return;
  if (c) await photoFaces(c.people.slice(0, 60));
  if (open !== me) return;
  cast = c;
  if (!c?.people.length) s.el.querySelector('h3 + .sub')?.remove();   // (nobody to open)
  count();
  find1();
  me.draw();
  // a photo at a time: only that one is set again
  find?.(c?.people.slice(0, 40) || [], (u) => { if (open === me) for (const img of s.el.querySelectorAll('.who-ph img:not(.shot)')) { const i = shown[+img.closest('.who-row').dataset.i]; if (i?.photos?.[0] === u) { img.dataset.face = photoFace(u).join(); const v = smallPhoto(i); if (img.getAttribute('src') === v) { if (img.complete) crop(img); } else img.src = v; } } });
  if (c?.from === 'wikidata') { const x = await photoCredits(c.people.slice(0, 40)); if (open === me) { cr = x; me.draw(); } }
}
/** The picture's names changed while the sheet is open. */
export const redrawCast = () => open?.draw();
