// An NBA game: compact header (status, team plates, score, Watch live), tabs for each team's box score, the plays and
// team stats. Tables are upright (only the plates slant). Under the shield the body is a Reveal card, never a score.
import { esc, ic, dot, liveP, crest, teamVars, setHtml, hm, dateText } from '../util.js';
import { on, emit } from '../state.js';
import { noProvider, WORDS } from '../noprov.js';
import { catalog } from '../catalog.js';
import { nba, gameById, show, clockText, ordinal, wantSummary, reveal, isMine, mySide, teamChannel, feedsNow, findFeeds, favTeam } from '../games.js';
import { playGame, watching } from '../player.js';
import { current, push } from '../router.js';
import { focus } from '../focus.js';
import { contextMenu, confirmMenu, overlayOpen } from '../ui.js';
import { findReplays, replaysOf, replaysLooked, replaysBusy, keptUntil, keepsReplays, nightLabel, videosNaming } from '../catchup.js';
import { watchFromTipoff, resumeGame, backToLive, sourcesSheet, chooseVideo, lookAgain, pickChannel } from '../replay.js';
import { hasHighlights, highlightsLead, highlightsMain, highlightsWords, revealText } from '../highlights.js';
import { highlightsFrom } from '../gamemenu.js';
import { behindReplay, shielded, replayPick, liveByClock, replayProgress, holdGame, boxTable, teamStatsOf } from '../games.js';

let el, id = null, tab = 'away', scroll = 0, cur = null;   // cur: this page's params (its tab and scroll go back in them)

// Empty states that say what's actually going on: before tip-off, still loading, or ESPN has nothing for it.
const none = (g, s, what) => `<div class="t-body" style="padding:24px 0">${g.state === 'pre' ? `${what} ${what === 'Box score' ? 'appears' : 'appear'} at tip-off.` : !s && nba.sumFail.has(g.id) ? `ESPN didn't send the ${what.toLowerCase()} for this game. Trying again.` : !s ? `Loading the ${what.toLowerCase()}…` : g.state === 'in' ? `ESPN hasn't sent the ${what.toLowerCase()} yet. It fills in as the game goes.` : `No ${what.toLowerCase()} from ESPN for this game.`}</div>`;
// The whole box score (games.js boxTable: ESPN's 14 columns), narrow columns so it fits the safe area.
function table(s, abbr, g) {
  const t = boxTable(s, abbr);
  if (!t.rows.length) return none(g, s, 'Box score');
  const td = (vals) => vals.map((v, k) => `<td${t.cols[k] === 'PTS' ? ' class="b"' : ''}>${esc(v)}</td>`).join('');
  const rows = t.rows.map(({ p, vals }) => `<tr class="${p.starter ? 'st' : ''}"><td><span class="nm">${esc(p.short || p.name)}</span><span class="pos">${esc(p.pos)}</span></td>${td(vals)}</tr>`).join('');
  const tot = t.totals.length ? `<tr class="tot"><td>Team</td>${td(t.totals)}</tr>` : '';
  const side = g.home.abbr === abbr ? g.home : g.away;
  return `<table class="box full"><thead><tr><th>Player</th>${t.cols.map((c) => `<th>${c === '3PT' ? '3P' : c}</th>`).join('')}</tr></thead><tbody>${rows}${tot}</tbody></table>${teamRow(side)}`;
}
// Under the box score's Team totals: that team's page (SPEC 1; OK on a tab never navigates).
const teamRow = (t) => `<div data-row style="padding:14px 0 6px 6px"><span class="pillbtn fx gd-tp" tabindex="-1" data-act="teampage" data-abbr="${esc(t.abbr)}">${crest(t, 's24')}${esc(t.full || t.name)} page ›</span></div>`;
function plays(s, g) {
  if (!s?.plays.length) return '<div class="t-body" style="padding:24px 0">No plays yet.</div>';
  return `<div class="plays">${s.plays.slice(0, 40).map((p) => `<div class="play"><span class="clk">${esc(ordinal(p.period))} ${esc(p.clock)}</span><span class="tm">${esc(p.team)}</span><span class="tx${p.scoring ? ' sc' : ''}">${p.scoring ? '<i></i>' : ''}${esc(p.text)}</span><span class="sco">${p.scoring ? `${esc(p.away)}–${esc(p.home)}` : ''}</span></div>`).join('')}</div>`;
}
// Team stats (games.js teamStatsOf): two columns of compared lines, so they fit with little scrolling.
function teamStats(s, g) {
  const list = teamStatsOf(s, g);
  if (!list.length) return none(g, s, 'Team stats');
  const mineAway = g.away.abbr === favTeam();
  return `<div class="tstats two">${list.map(({ label, away, home }) => {
    const av = parseFloat(away) || 0, hv = parseFloat(home) || 0, sum = av + hv || 1;
    return `<div class="ts"><span class="v l">${esc(away)}</span><div class="bars"><div class="bar ${mineAway ? 'l' : 'r'}" style="width:${(av / sum) * 100}%"></div><div class="bar ${mineAway ? 'r' : 'l'}" style="width:${(hv / sum) * 100}%"></div></div><span class="v">${esc(home)}</span><span class="n">${esc(label)}</span></div>`;
  }).join('')}</div>`;
}

let behind = false;
on('player-closed', () => { if (behind) { behind = false; draw(); } });
function draw() {
  if (watching()) { behind = true; return; }   // nothing to see under the TV player; drawn once it closes
  if (!el || el.hidden || !id) return;
  const g0 = gameById(id);
  if (!g0) { setHtml(el, '<div class="center-col" style="top:200px"><div class="state big"><b>This game is no longer listed</b><p>Back returns to where you were.</p></div></div>'); return; }
  holdGame(g0);   // (kept while you look at it: the scoreboard's day moving on doesn't take the page away)
  const v = show(g0), g = v.g, s = v.s;
  const side = (t, right) => `<div class="side${right ? ' r' : ''}" style="${teamVars(t)}">${right ? '' : crest(t, 'md')}<div class="nm">${esc(t.name)}</div>${right ? crest(t, 'md') : ''}</div>`;
  const mid = v.hidden ? `<span class="shield">${ic('eyeOff')}<span>Score hidden</span></span>` : g.state === 'pre' ? '<span class="score md">VS</span>' : `<span class="score md">${esc(g.away.score)}</span><span class="t-3" style="font:700 20px var(--a-font-display)">–</span><span class="score md">${esc(g.home.score)}</span>`;
  const night = nightLabel(g0.date);
  const status = behindReplay(g0) && shielded(g0) && g.state !== 'pre' ? `${liveByClock(g0) ? liveP() : ''}<span class="t-label t-2">You're in ${esc(replayProgress(g0.id)?.item?.pos?.chapter || 'the replay')}</span>`   // (7.2: never the live clock)
    : g.state === 'in' ? `${liveP()}<span class="t-label t-2">${esc(clockText(g))}</span>${!v.hidden && v.delayed != null ? `<span class="synced">${ic('clock')}${v.synced != null ? `Synced · ${v.synced} s behind live` : `Delayed ${v.delayed} s (default)`}</span>` : ''}` : `<span class="t-label t-2">${g.state === 'pre' ? `Tip-off ${new Date(g.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}` : `${v.hidden ? 'Ended' : 'Final'}${dot}${esc(night)}`}</span>`;
  // catch-up (5.5): the tab row's watch buttons, and the shield cards
  const reps = replaysOf(g0), best = reps?.[0] || null, inReplay = behindReplay(g0);
  const until = best?.kind === 'channel' ? keptUntil(best.windowStart, best.days) : '';
  let watch = g.state !== 'post' ? noProvider() ? `<span class="btn2 fx" tabindex="-1" data-act="addprov">${WORDS.addWatch}</span>` : `<span class="btn fx" tabindex="-1" data-act="watch">${ic('play')}Watch live</span>` : '';
  // (Back to live while the game could still be on, by the clock; after tip-off + 3 h 30: From tip-off, N5)
  if (inReplay && g.state !== 'pre') watch = `<span class="btn fx" tabindex="-1" data-act="resume" data-hold>${ic('play')}Resume</span>${liveByClock(g0) ? '<span class="btn2 fx" tabindex="-1" data-act="golive">Back to live</span>' : `<span class="btn2 fx" tabindex="-1" data-act="tipoff">${ic('tipoff')}From tip-off</span>`}`;
  else if (g.state === 'in' && best) watch += `<span class="btn2 fx" tabindex="-1" data-act="tipoff" data-hold>${ic('tipoff')}From tip-off</span>`;
  else if (g.state === 'post' && !v.hidden && best) watch = `${until ? `<span class="t-cap" style="margin-left:auto">Replays until ${esc(until)}</span>` : ''}<span class="btn fx" tabindex="-1" data-act="again" data-hold>${ic('play')}Watch again</span>`;
  // no replay found by itself: he can say which channel showed it (its replays), or pick a video
  else if (g.state !== 'pre' && !v.hidden && reps && !reps.length && keepsReplays() && !noProvider()) watch += `<span class="btn2 fx" tabindex="-1" data-act="rewatch">${ic('hist')}Rewatch…</span>`;
  // its highlights on YouTube: the main button when there is no replay to watch instead
  const hidLead = v.hidden && g.state === 'post' && highlightsLead(g0);
  if (hasHighlights(g0) && !hidLead) watch += `<span class="${/class="btn fx"/.test(watch) || (v.hidden && (best || inReplay)) ? 'btn2' : 'btn'} fx" tabindex="-1" data-act="highlights">${highlightsLead(g0) ? `${ic(highlightsMain(g0).icon)}${highlightsMain(g0).label}` : `${ic('play')}Highlights`}</span>`;
  const tabs = [['away', g.away.name], ['home', g.home.name], ...(v.hidden ? [] : [['plays', 'Plays']]), ['team', 'Team stats']];
  if (!tabs.some(([k]) => k === tab)) tab = 'away';
  let body;
  const name = `${esc(g.away.name)} at ${esc(g.home.name)}`;
  const card = (title, text, btns, cap) => `<div class="state big cu-state" style="margin:28px auto 0"><div class="ico">${ic('eyeOff')}</div><b>${title}</b><p>${text}</p><div class="row-flex" data-row data-entry=".fx:not([data-act='reveal'])">${btns}</div>${cap ? `<div class="t-cap">${cap}</div>` : ''}</div>`;
  const revealB = '<span class="btn2 fx" tabindex="-1" data-act="reveal">Reveal score</span>';
  if (v.hidden && inReplay) body = card(`${name} is hidden`, 'You’re behind in its replay: it counts as seen at the replay’s final buzzer.', `<span class="btn fx" tabindex="-1" data-act="resume" data-hold>${ic('play')}Resume</span>${revealB}`, '');
  else if (v.hidden && g.state === 'post' && best) {
    const pick = replayPick(g0.id);
    const what = best.kind === 'channel' ? `${esc(best.name)}${dot}replays until ${esc(until)}` : `${esc(best.name)}${pick?.kind === 'video' ? '' : `${dot}${esc(best.detail)}`}`;
    body = card(`${name} is hidden`, 'Watch it from tip-off: it counts as seen at the replay’s final buzzer.', `<span class="btn fx" tabindex="-1" data-act="tipoff" data-hold>${ic('play')}Watch from tip-off</span>${revealB}`, `${what}${dot}hold OK: other sources`);
  } else if (hidLead || (v.hidden && g.state === 'post' && reps)) {
    const lk = replaysLooked(g0), day = dateText(new Date(g0.date + 3 * 864e5 - 6 * 3600e3), { weekday: 'short' });
    const still = Date.now() < g0.date + 3 * 864e5;
    // nothing but its highlights: they lead here, Reveal beside them (it asks); the provider's side is a quiet row below
    const alone = noProvider(), lookB = alone ? `<span class="btn2 sm fx" tabindex="-1" data-act="addprov">${WORDS.add}</span>` : `<span class="btn2 sm fx" tabindex="-1" data-act="look">${ic('refresh')}${replaysBusy(g0) ? 'Checking…' : 'Check provider'}</span>`, [say, how] = highlightsWords(g0), main = highlightsMain(g0);
    const maybe = alone ? WORDS.replay : lk ? `Not at your provider. Checked at ${hm(lk.at)}.` : still ? `Rapt looks for it at your provider until ${day}.` : 'Your provider may have added it since.';
    if (hidLead) body = `<div class="state big cu-state hl-lead"><b>${say}</b><p>${how}</p>
      <div class="row-flex" data-row><span class="btn fx hl-main" tabindex="-1" data-act="highlights">${ic(main.icon)}${main.label}</span>${revealB}${main.does === 'check' ? `<span class="btn2 fx" tabindex="-1" data-act="hlsearch">${ic('search')}Search YouTube</span>` : ''}</div>
      <div class="hl-more"><span class="t-cap${notYet === g0.id ? ' lit' : ''}"><b>Full game</b>${maybe}</span><div class="row-flex" data-row>${lookB}</div></div></div>`;
    else body = card('No replay of this game yet', `Full games often reach Movies a few hours after the final. ${still ? `Rapt looks every hour until ${day}.` : 'Look again when one may have arrived.'}`,
      `<span class="btn fx" tabindex="-1" data-act="pickch">${ic('live')}Pick the channel</span><span class="btn2 fx" tabindex="-1" data-act="look">${ic('refresh')}${replaysBusy(g0) ? 'Looking…' : notYet === g0.id ? 'Not there yet' : 'Look again'}</span><span class="btn2 fx" tabindex="-1" data-act="choose">${ic('search')}Choose a video</span>${revealB}`,
      lk ? `Looked at ${hm(lk.at)} in ${lk.tables ? `${lk.tables} channel archive${lk.tables === 1 ? '' : 's'} and ` : ''}${lk.videos} NBA video${lk.videos === 1 ? '' : 's'}` : '');
  } else if (v.hidden && g.state === 'post') body = card(`${name} is hidden`, 'Looking for a replay of it…', revealB, '');
  else if (v.hidden) body = `<div class="state" style="margin:28px auto 0;width:520px"><div class="ico">${ic('eyeOff')}</div><b>Box score is hidden</b><p>The spoiler shield covers this game. Revealing it shows its score everywhere, from now on.</p><span class="btn fx" tabindex="-1" data-act="reveal">Reveal ${esc(g.away.name)} at ${esc(g.home.name)}</span></div>`;
  else if (tab === 'plays') body = plays(s, g);
  else if (tab === 'team') body = teamStats(s, g);
  else body = table(s, tab === 'home' ? g.home.abbr : g.away.abbr, g);
  setHtml(el, `<div class="gd-head">
      <div class="abs row-flex" style="left:20px;top:8px;gap:10px;height:24px">${status}</div>
      <div class="mt">${side(g.away)}<div class="sc">${mid}</div>${side(g.home, 1)}</div>
    </div>
    <div class="gd-tabs" data-row>${v.hidden ? [g.away, g.home].map((t) => `<span class="chip lg fx" tabindex="-1" data-act="teampage" data-abbr="${esc(t.abbr)}">${esc(t.name)} page</span>`).join('') : tabs.map(([k, l]) => `<span class="chip lg fx${k === tab ? ' sel' : ''}" tabindex="-1" data-tab-g="${k}"${k === 'away' || k === 'home' ? ' data-hold' : ''}>${esc(l)}</span>`).join('')}<span class="t-cap" style="margin:0 auto 0 6px">${v.hidden ? '' : '▼ scroll'}</span>${watch.replace(/class="btn fx"/g, 'class="btn sm fx" style="transform-origin:100% 50%;margin-right:6px"').replace(/class="btn2 fx"/g, 'class="btn2 sm fx"')}</div>
    <div class="gd-body" style="bottom:27px;overflow:hidden"><div class="inner" style="transform:translateY(${-scroll}px);--sy:${scroll}px" ${hidLead ? 'data-col' : v.hidden ? 'data-row' : ''}>${body}</div></div>`);
}

let notYet = '', notYetT = 0;   // the game whose check just found nothing
export default {
  name: 'game',
  mount(root) {
    el = root;
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab-g]');
      if (t) { tab = t.dataset.tabG; scroll = 0; draw(); focus(el.querySelector(`[data-tab-g="${tab}"]`)); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'teampage') { push('team', { abbr: b.dataset.abbr }); return; }
      if (b.dataset.act === 'reveal') {
        // (it's for good, and one Down from Highlights: asked first)
        const g = gameById(id), it = id;
        if (g) confirmMenu({ title: `Reveal ${g.away.name} at ${g.home.name}?`, text: revealText(), yes: 'Reveal', risky: true, no: 'Keep hidden', onYes: () => { reveal(it); draw(); focus(el.querySelector(`[data-tab-g="${tab}"]`)); } });
        return;
      }
      const gg = gameById(id);
      if (b.dataset.act === 'tipoff' || b.dataset.act === 'again') return watchFromTipoff(gg);
      if (b.dataset.act === 'highlights') return highlightsFrom(b, gg);
      if (b.dataset.act === 'hlsearch') return highlightsFrom(b, gg, 'search');
      if (b.dataset.act === 'resume') return resumeGame(gg);
      if (b.dataset.act === 'golive') return backToLive(gg);
      if (b.dataset.act === 'addprov') return emit('add-provider');
      if (b.dataset.act === 'choose') return chooseVideo(gg);
      if (b.dataset.act === 'pickch') return pickChannel(gg);
      if (b.dataset.act === 'rewatch') return sourcesSheet(gg);   // (none found: Pick the channel, Choose a video)
      if (b.dataset.act === 'look') {
        const it = id;
        lookAgain(gg).then(() => {
          if (current() !== 'game' || id !== it) return;
          const at = document.activeElement, mine = !overlayOpen() && (!el.contains(at) || at.dataset.act === 'look');   // (he may have gone on meanwhile)
          draw();
          const none = !replaysOf(gg)?.length;
          if (none) { notYet = it; clearTimeout(notYetT); notYetT = setTimeout(() => { notYet = ''; if (current() === 'game') draw(); }, 3000); draw(); }   // (the answer: the sentence beside the button lights up)
          if (none && mine && highlightsLead(gg) && videosNaming(gg).length) { focus(el.querySelector('.cu-state [data-act="look"]')); return chooseVideo(gg); }   // (not found by itself: what the provider has of these teams)
          if (mine) focus((none && el.querySelector('.cu-state [data-act="look"]')) || el.querySelector('.cu-state .btn') || el.querySelector('[data-tab-g]'));
        });
        draw(); return;
      }
      if (b.dataset.act === 'watch') {
        playGame(gameById(id));
      }
    });
    // Hold OK on a team's tab: its page (the tab itself only switches the box score).
    root.addEventListener('tvhold', (e) => {
      const hb = e.target.closest('[data-act="tipoff"],[data-act="again"],[data-act="resume"]');
      if (hb) return sourcesSheet(gameById(id));
      const t = e.target.closest('[data-tab-g]'), g = gameById(id);
      if (!t || !g || (t.dataset.tabG !== 'away' && t.dataset.tabG !== 'home')) return;
      const side = g[t.dataset.tabG];
      contextMenu(t, [{ icon: 'chevR', label: `${side.name} page`, run: () => push('team', { abbr: side.abbr }) }]);
    });
    // Moving along the tabs switches them; Down scrolls the table.
    root.addEventListener('tvfocus', (e) => { const t = e.target.dataset.tabG; if (t && t !== tab) { tab = t; scroll = 0; draw(); } });
    const redraw = (gid) => { if (current() === 'game' && (gid == null || gid === id)) draw(); };
    on('summary', redraw); on('nba', () => redraw()); on('replays', (gid) => redraw(gid)); on('progress', () => redraw());
    setInterval(() => { if (current() === 'game') draw(); }, 1000);
  },
  enter(root, params, { fresh }) {
    cur = params;
    if (params.id && (fresh || params.id !== id)) {
      if (id) wantSummary(id, false);
      id = params.id; scroll = 0;
      const g = gameById(id);
      tab = params.tab || (g && g.home.abbr === favTeam() ? 'home' : 'away');
      // back to this page from one pushed on it (its team's page, then another game): the tab and scroll you left
      if (!fresh && params._g) ({ tab, scroll } = params._g);
      wantSummary(id, true);
      if (g) findFeeds(g);
      if (g && g.state !== 'pre') findReplays(g);   // (its replays: looked up when its page opens, 5.3)
    }
    draw();
  },
  leave() { if (id) wantSummary(id, false); if (cur) cur._g = { tab, scroll }; },
  // (never the Reveal button: a second OK while the page opens would reveal the game for good)
  // the shield card's first button (Watch from tip-off, Resume, Look again; catch-up 5.5's fix), else the tabs
  // (a final whose provider keeps no recordings: its highlights, the one thing there is to watch; from Box score: its tab)
  entry: (root) => (!cur?.tab && gameById(id) && highlightsLead(gameById(id)) && root.querySelector('.btn[data-act="highlights"]')) || root.querySelector('.cu-state .btn') || root.querySelector(`[data-tab-g="${tab}"]`) || root.querySelector('[data-tab-g]') || root.querySelector('.gd-tabs .fx'),
  key(k) {
    let a = document.activeElement;
    const inner = el.querySelector('.gd-body .inner');
    if (a?.classList.contains('gd-tp')) {   // the team-page row under the table: Up goes back to the tabs
      if (k === 'up') { focus(el.querySelector(`[data-tab-g="${tab}"]`)); return true; }
      return k === 'down';
    }
    // Highlights had the focus: Down goes to the tab and scrolls its table at once (hidden: to the card's buttons)
    if (k === 'down' && a?.dataset?.act === 'highlights' && !el.querySelector('.gd-head .shield')) { a = el.querySelector(`[data-tab-g="${tab}"]`); focus(a); }
    if (!a?.dataset?.tabG) return false;
    if (!inner) return false;
    if (inner.querySelector('.fx:not(.gd-tp)')) return false;   // something to focus below (Reveal score): ▼ goes there
    const max = Math.max(0, inner.scrollHeight - (513 - 224));
    const to = (y) => { scroll = y; inner.style.transform = `translateY(${-scroll}px)`; inner.style.setProperty('--sy', `${scroll}px`); };
    const row = inner.querySelector('.gd-tp');
    if (k === 'down') { if (scroll < max) to(Math.min(max, scroll + 120)); else if (row) focus(row); return true; }
    if (k === 'up' && scroll > 0) { to(Math.max(0, scroll - 120)); return true; }
    return false;
  },
};
