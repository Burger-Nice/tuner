// The full-screen picture behind a screen (Home's now; any look's later): two image layers that crossfade after the
// focus has rested, plus a game-night field and a flat fill, each with the black layer's opacity (--capa) that keeps
// text readable over the art (art.js's brightness cap) and its ambient colour (--amb). (Moved here from screens/home.js.)
// createPicture(root, { rest, target, fieldHtml, sel }): root holds the layers; rest is the wait before the fade (ms);
// target() the brightness the art is capped to; fieldHtml(g, quiet) the game field's markup; sel the layers' selectors.
// Returns { want(spec, { now }), apply(spec), reset() }. A spec: { kind: 'img' | 'game' | 'glow' | 'poster' | 'flat', url,
// key, pos, g, quiet, logo, name }.
import { esc, sized, setHtml, initials } from './util.js';
import { settings } from './state.js';
import { analyse, known, capFor, glowOf } from './art.js';

export const posterUrl = (u) => sized(String(u || '').replace(/\/poster\/(medium|large)\//, '/poster/small/'), 342);
export const bgUrl = (u) => sized(String(u || '').replace(/\/background\/large\//, '/background/medium/'), 1280);

export function createPicture(pic, { rest = 600, target: targetOf = () => 0.3, fieldHtml = () => '', sel = {} } = {}) {
  const S = { field: '.hf-field', flat: '.hf-flat', layers: '.hf-bd', ...sel };
  let picT = 0, picKey = '', wantKey = '';
  function want(spec, { now = false } = {}) {
    if (!spec) return;   // (Pick what you like: the picture stays)
    const key = spec.key || spec.kind;
    if (key === wantKey && !now) return;
    wantKey = key;
    clearTimeout(picT);
    picT = setTimeout(() => apply(spec), now ? 0 : rest);
  }
  function apply(spec) {
    const key = spec.key || spec.kind;
    if (key === picKey) return;
    picKey = key;
    const target = targetOf();
    const field = pic.querySelector(S.field), flat = pic.querySelector(S.flat);
    const layers = [...pic.querySelectorAll(S.layers)];
    const imgOf = (x) => x.querySelector('img') || x.appendChild(document.createElement('img'));   // (always one per layer)
    const setCap = (a) => { pic.style.setProperty('--capa', capFor(a, target).toFixed(2)); pic.style.setProperty('--amb', a ? glowOf(a, 1) : 'transparent'); };
    const showOnly = (which) => { field.classList.toggle('vis', which === 'field'); flat.classList.toggle('vis', which === 'flat'); if (which !== 'img') layers.forEach((x) => x.classList.remove('vis')); };
    if (spec.kind === 'img') {
      const showing = layers.find((x) => x.classList.contains('vis') && imgOf(x).getAttribute('src') === spec.url);
      if (showing && !field.classList.contains('vis') && !flat.classList.contains('vis')) { const a = known(spec.url); setCap(a); return; }
      const next = layers.find((x) => !x.classList.contains('vis')) || layers[1];
      const img = imgOf(next);
      const swap = () => {
        if (picKey !== key) return;
        layers.forEach((x) => x.classList.toggle('vis', x === next));
        showOnly('img');
        const a = known(spec.url); setCap(a);
        if (!a) analyse(spec.url).then((b) => { if (picKey === key) setCap(b); });
      };
      next.style.setProperty('--pos', spec.pos || '70% 40%');
      if (img.getAttribute('src') === spec.url && img.complete) swap();
      else {
        // (decoded off the main thread before the fade: a 1280 px backdrop decoded in the fade's first frame stalled it)
        const fail = () => { if (picKey === key) { showOnly('flat'); flat.innerHTML = ''; } };
        img.onload = null; img.onerror = null; img.src = spec.url;
        if (img.decode) img.decode().then(swap, () => { if (img.getAttribute('src') !== spec.url) return; if (img.complete && img.naturalWidth) swap(); else fail(); });
        else { img.onload = swap; img.onerror = fail; }
      }
      return;
    }
    if (spec.kind === 'game') {
      setHtml(field, fieldHtml(spec.g, spec.quiet), false);
      field.classList.toggle('quiet', settings().gameNight === 'quiet');   // (Account > NBA > Game night: quiet)
      showOnly('field');
      pic.style.setProperty('--capa', '0');
      return;
    }
    // flat: a channel's logo on its colour; a title without a backdrop: its poster upright on a glow of its colour
    pic.style.setProperty('--capa', '0'); pic.style.setProperty('--amb', 'transparent');
    if (spec.kind === 'glow') {
      // no backdrop anywhere: the screen takes the poster's colour as a glow, and nothing is drawn as a card
      flat.style.setProperty('--flat', 'var(--a-bg-0)');
      flat.innerHTML = '<div class="glow wide"></div>';
      analyse(spec.url).then((a) => { if (picKey === key) { flat.querySelector('.glow')?.style.setProperty('--g', glowOf(a, 0.9)); pic.style.setProperty('--amb', a ? glowOf(a, 1) : 'transparent'); } });
    } else if (spec.kind === 'poster') {
      flat.style.setProperty('--flat', 'var(--a-bg-0)');
      flat.innerHTML = `<div class="glow"></div><span class="pst"><img src="${esc(posterUrl(spec.url))}" alt=""></span>`;
      analyse(spec.url).then((a) => { if (picKey === key) flat.querySelector('.glow')?.style.setProperty('--g', glowOf(a, 0.9)); });
    } else if (spec.logo || spec.name) {
      flat.style.setProperty('--flat', 'var(--a-bg-1)');
      flat.innerHTML = `<div class="wm">${spec.logo ? `<img src="${esc(spec.logo)}" alt="" onerror="this.replaceWith(document.createTextNode(${JSON.stringify(initials(spec.name || ''))}))">` : esc(initials(spec.name || ''))}</div>`;
      if (spec.logo) analyse(spec.logo).then((a) => { if (picKey === key && a) flat.style.setProperty('--flat', glowOf(a, 1)); });
    } else { flat.style.setProperty('--flat', 'var(--a-bg-1)'); flat.innerHTML = ''; }
    showOnly('flat');
  }
  return { want, apply, reset() { picKey = ''; wantKey = ''; } };
}
