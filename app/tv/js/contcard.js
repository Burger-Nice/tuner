// The Continue watching card of the Windows and iPhone Homes: a scene from the title, its logo, where you are (the
// episode and its name) and what is left, over a progress bar. One markup, each app's CSS sizes it (.cw). The TV draws its
// own (screens/home.js wideCard) from the same rules: a hidden game's name and score never show.
import { esc, leftText, sized, teamPalette } from './util.js';
import { videoMask } from './catchup.js';
import { imdbOfItem } from './homeplan.js';
import { findBackdrop } from './backdrop.js';
import { logoInfo, logoKnown, logoFailed, logoCors } from './art.js';

const pct = (p) => (p?.d ? Math.min(100, (p.t / p.d) * 100) : 0);
const small = (u) => sized(String(u).replace(/\/background\/(medium|large)\//, '/background/small/'), 780);
// a logo goes in once it is known to load; the name in text stands until then (and for a logo too dark to read)
const asked = new Set();
function logoOf(url, done) {
  if (!url || logoFailed(url)) return '';
  if (!asked.has(url)) { asked.add(url); const was = !!logoKnown(url); logoInfo(url).then((r) => { if (r && !was) done(); }).catch(() => {}); }
  const k = logoKnown(url);
  return k && !k.dark ? url : '';
}
// An episode's own name ('' when the file is only named after the show or its number)
const epName = (n, show) => { const x = String(n || '').replace(/^.*?\bS\d+\s*E\d+\b\s*[-:–.]?\s*/i, '').trim(); return /^(episode|ep\.?)?\s*\d*$/i.test(x) || x === show ? '' : x; };

// x: { cont: a progress record } or { show: a followed show with its next episode }; opts: { metaOf(type, imdb), done()
// (something it waited for landed), ic(icon), crest(team, size), over: the app's own controls on the picture }
export function contView(x, { metaOf, done }) {
  if (x.show) {
    const f = x.show, m = f.meta, ep = `S${f.next.season} · E${f.next.episode}`;
    return { name: f.name, logo: logoOf(m?.logo, done), art: [f.next.thumbnail, m?.background, m?.poster].filter(Boolean), where: ep, what: epName(f.next.name, f.name), right: f.fresh ? `${f.count} new` : 'Next episode', fresh: true, bar: null, verb: 'Play' };
  }
  const p = x.cont, it = p.item, mk = it.kind === 'movie' ? videoMask(it) : null;
  if (it.kind === 'rp' || mk) {
    const g = it.game;
    return { name: mk ? mk.title : g ? `${g.away.name} at ${g.home.name}` : it.title || it.name, logo: '', art: [], game: mk ? null : g, where: 'Replay', what: it.pos?.chapter ? `Stopped in ${it.pos.chapter}` : it.channel || '', right: '', bar: pct(p), verb: 'Resume' };
  }
  const ep = it.kind === 'episode', type = ep ? 'series' : 'movie', imdb = imdbOfItem(it), m = metaOf(type, imdb);
  const name = (ep ? it.seriesName || it._title || m?.name : it._title || it.name) || '';
  const vid = ep ? m?.videos?.find((v) => v.season === +it.season && v.episode === +it.ep) : null;
  const back = m?.background || (m === null && imdb ? '' : findBackdrop(type, imdb, name, +it.year || 0, it.tmdb, done));
  return { name, logo: logoOf(m?.logo, done), art: [ep && p.t > 30 ? it.still || vid?.thumbnail : '', back, it.poster || m?.poster].filter(Boolean), where: ep ? `S${it.season} · E${it.ep}` : 'Film', what: ep ? epName(vid?.name, name) || epName(it.name, name) : it.year ? String(it.year) : '', right: leftText(p.d - p.t), bar: pct(p), verb: 'Resume' };
}
export function contCard(x, i, opts) {
  const v = contView(x, opts), g = v.game;
  const [first, ...rest] = [...new Set(v.art.map(small))];
  // (a picture that doesn't load gives way to the next one, then to the card's own colour)
  const art = first ? `<img class="art" src="${esc(first)}" data-next="${esc(rest.join('|'))}" alt="" decoding="async" draggable="false" onerror="const n=this.dataset.next.split('|');const u=n.shift();this.dataset.next=n.join('|');u?this.src=u:this.remove()">` : '';
  const teams = g ? `<span class="tm" style="background:linear-gradient(105deg,${teamPalette(g.away).p} 0 49.6%,${teamPalette(g.home).p} 50.4% 100%)">${opts.crest(g.away, 64)}${opts.crest(g.home, 64)}</span>` : '';
  const say = [v.verb, v.name, v.where, v.what, v.right].filter(Boolean).join(', ');
  return `<button class="cw" data-i="${i}" aria-label="${esc(say)}"><span class="box">${g ? '' : `<span class="ini">${esc((v.name.match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase())}</span>`}${teams}${art}<span class="sh"></span>${opts.over || ''}
    ${v.logo ? `<img class="lg" src="${esc(v.logo)}" alt=""${logoCors(v.logo)}>` : `<b class="nm">${esc(v.name)}</b>`}
    <span class="ln"><b>${esc(v.where)}</b><span class="wt">${esc(v.what)}</span><span class="rt${v.fresh ? ' new' : ''}">${esc(v.right)}</span></span>
    ${v.bar == null ? '' : `<span class="pb"><i style="--p:${v.bar.toFixed(1)}%"></i></span>`}</span></button>`;
}
