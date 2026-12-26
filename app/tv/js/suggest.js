// The add-ons Rapt suggests (design/ui-v1/no-provider/SPEC.md 5): only ones that add something the app hasn't got, that
// work without a setup of their own, and never one that finds copies (those hold a person's own debrid key, and the app is
// public). Each by its plain public address. Cinemeta and OpenSubtitles aren't here: both are built in.
// `useful` says when one adds something: the services' catalogs need an add-on that plays films (Movies and Series open with
// one), and with a TMDB key Rapt has the streaming services' rows itself.
import { store } from './state.js';
import * as A from './addons.js';
import { anyStreamAddon, anyPlayingAddon } from './imdb.js';
import { hasKey } from './tmdb.js';

export const SUGGESTED = [{
  id: 'pw.ers.netflix-catalog',
  url: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json',
  name: 'Streaming Catalogs',
  why: 'A community add-on that lists what\'s on Netflix, Disney+, HBO Max, Prime Video and Apple TV+ in Movies and Series. It only lists them: your other add\u2060-\u2060ons play what they can.',
  useful: () => anyPlayingAddon() && !hasKey(),
}];
const list = () => store.get('suggestList', null) || SUGGESTED;   // (the tests' own add-on)
export const missing = () => list().filter((s) => !A.addons().some((a) => a.manifest?.id === s.id || a.url === s.url) && (s.useful ? s.useful() : anyStreamAddon() && !hasKey()));
// Adds it; the text to show either way
export async function add(s) {
  const r = await A.readManifest(s.url);
  if (!r.ok || r.manifest.id !== s.id) return { ok: false, text: `${s.name} didn't answer. You can add it later from Account.` };
  A.addAddon({ url: r.url, manifest: r.manifest }, 'list');
  return { ok: true, text: `${s.name} added` };
}
// After signing in to Stremio: asked once per suggestion, only for one that is missing. confirm: the app's own question
// (ui.js confirmMenu on the TV, confirm on Windows and iPhone); say: its toast.
export function offer(confirm, say, done) {
  const asked = store.get('suggestAsked', {}), s = missing().find((x) => !asked[x.id]);
  if (!s) return false;
  store.set('suggestAsked', { ...asked, [s.id]: Date.now() });
  confirm({ title: `Rapt suggests ${s.name}`, text: `${s.why} It's free and needs no setup.`, yes: 'Add it', no: 'Not now', yesFirst: true, onYes: () => add(s).then((r) => { say(r.text); done?.(); }) });
  return true;
}
