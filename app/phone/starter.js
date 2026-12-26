// The first start on the iPhone and in the Windows app (design/ui-v1/no-provider/SPEC.md; one file, copied to both): the
// welcome, the setup page (live TV, films and series, your team: each can wait), signing in to Stremio and the add-on Rapt
// suggests after it. The TV's are in screens/first.js and screens/addons.js; the words and rules are shared (noprov.js,
// suggest.js).
import { S, settings } from '../tv/js/state.js';
import * as AD from '../tv/js/addons.js';
import { anyStreamAddon } from '../tv/js/imdb.js';
import { noProvider, WORDS } from '../tv/js/noprov.js';
import { offer } from '../tv/js/suggest.js';
import { favTeam } from '../tv/js/games.js';
import { toast } from '../tv/js/ui.js';
import { ic, esc, sheet, confirm, go } from './ui.js';

const PC = !!window.tuner;
const lockup = '<img src="tv/brand/assets/lockup.svg" alt="Rapt">';

export const helloHtml = () => `<div class="si st-hello"><div class="si-lockup">${lockup}</div>
  <h1>Welcome to Rapt</h1><p>Films, series, live TV and your NBA team in one place. No ads, ever.</p>
  <button class="pill noicon" data-act="noacct">Get started</button>
  <button class="ghost" data-act="agIn">I have a Rapt account</button>
  <button class="ag-link" data-act="agUpOpen">Got an invite? Create an account</button></div>`;

export function hubHtml() {
  const live = !!S.acc && !noProvider(), films = anyStreamAddon(), n = AD.enabled().length;
  const team = window.NBA.team(favTeam()), picked = !!settings().teamPicked || !!settings().setupDone;
  const card = (act, icon, t, text, done, line) => `<button class="st-card" data-act="${act}"><span class="ico${done ? ' ok' : ''}">${ic(done ? 'tick' : icon)}</span><span class="col"><b>${t}</b><span class="tx">${esc(text)}</span></span><span class="go">${esc(line)}${ic('chevR')}</span></button>`;
  return `<div class="si st-hub"><div class="si-lockup">${lockup}</div>
    <h1>Bring what you have</h1><p>Start with any of these, or none. It can all wait: you find it again in Account.</p>
    <div class="st-cards">
      ${card('hubtv', 'tv', 'Live TV', live ? S.acc.name || 'Your provider is in' : 'Channels and the guide, with the login from your TV provider.', live, live ? 'Added' : WORDS.add)}
      ${card('hubfilms', 'film', 'Films and series', films ? `${n} add-on${n === 1 ? '' : 's'}` : n ? 'Your add-ons tell you about films, but none of them plays one yet.' : 'From your Stremio add-ons. At least one has to play films.', films, films ? 'Added' : n ? 'Add one that plays' : 'Bring your add-ons')}
      ${card('hubteam', 'ball', 'Your team', picked ? team?.name || 'No team' : 'Its games lead Home. Scores can wait until you have watched.', picked, picked ? 'Change' : 'Pick a team')}
    </div>
    <button class="pill noicon" data-act="done">Go to Home</button></div>`;
}

// Films and series: the Stremio account, or one add-on by its link (Account's own page for add-ons)
export function filmsSheet(done) {
  if (AD.stremioSignedIn()) return go('account', { open: 'addons' });
  const s = sheet(`<h3>Films and series</h3><p class="tx">They come from Stremio add-ons. Rapt brings the posters, details, ratings and subtitles. For something to play you need an add-on that finds copies, usually one you set up with a service like Real-Debrid.</p>
    <div class="act2 st-two"><button class="ghost" data-act="link">Add one by its link</button><button class="pill noicon" data-act="stremio">Sign in to Stremio</button></div>`, {
    center: true,
    onClick: (a, t, close) => { if (a === 'link') { close(); go('account', { open: 'addons' }); } else if (a === 'stremio') { close(); stremioSignIn(done); } },
  });
  return s;
}

export function stremioSignIn(done) {
  const f = (id, label, attrs) => (PC ? `<label class="fld"><span>${label}</span><input id="${id}" ${attrs}></label>` : `<label for="${id}" style="display:block;margin-top:12px;font:var(--ph-label);color:var(--a-text-2)">${label}</label><div class="si-in"><input id="${id}" ${attrs}></div>`);
  const body = `${f('se', 'Email', 'type="email" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username"')}${f('sp', 'Password', 'type="password" autocomplete="current-password" enterkeyhint="go"')}<div class="si-err" id="serr" hidden></div>`;
  const ov = sheet(`<h3>Sign in to Stremio</h3><p class="tx">Your add-ons come from your Stremio account. Your password goes only to Stremio.</p>${PC ? body : `<div style="padding:0 16px">${body}</div>`}<div class="act2" style="margin-top:12px"><button class="ghost" data-act="no">Cancel</button><button class="pill noicon" data-act="ok">Sign in</button></div>`, {
    center: PC,
    onClick: async (a, t, close) => {
      if (a === 'no') return close();
      if (a !== 'ok' || t.disabled) return;
      const err = ov.el.querySelector('#serr');
      try {
        err.hidden = true; t.disabled = true; t.textContent = 'Signing in…';
        await AD.stremioLogin(ov.el.querySelector('#se').value.trim(), ov.el.querySelector('#sp').value);
        const got = await AD.stremioCollection();
        AD.importFromStremio(got.usable.filter((x) => x.start && !AD.addons().some((y) => y.url === x.url)), got.usable.filter((x) => !x.start));
        close(); toast(`${got.usable.length} add-on${got.usable.length === 1 ? '' : 's'} from your Stremio account`); done?.();
        setTimeout(() => offer(confirm, toast, done), 350);   // (once the sign-in sheet has gone)
      } catch (e) { err.hidden = false; err.textContent = e.wrongEmail ? 'Stremio doesn\'t know that email' : e.message || 'Stremio didn\'t sign you in'; t.disabled = false; t.textContent = 'Sign in'; }
    },
  });
  ov.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'sp') { e.preventDefault(); ov.el.querySelector('[data-act="ok"]').click(); } });
  setTimeout(() => ov.el.querySelector('#se')?.focus(), PC ? 30 : 300);
}
