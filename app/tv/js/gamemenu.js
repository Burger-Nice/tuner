// Hold OK on a game card (the NBA tab's games, Home's Tonight row): its teams' pages, then the game (nba-pages SPEC 1).
// With a replay (catch-up 5.4): Watch from tip-off first (a live game: Watch live, then From tip-off), the teams' pages,
// the game, and Reveal last for a hidden game; the 292 px menu placed below, above or beside the card.
// (Moved here from nba/hub.js so any look's screens can open it.)
import { ic } from './util.js';
import { show } from './games.js';
import { playGame } from './player.js';
import { push, current, screenEl } from './router.js';
import { contextMenu, confirmMenu, overlayOpen } from './ui.js';
import { replaysOf } from './catchup.js';
import { watchFromTipoff } from './replay.js';
import { hasHighlights, openHighlights } from './highlights.js';
import { tc, gameName, reveal as revealIt } from './nba/common.js';

// Highlights from a button or a card: the two cuts' menu opens under it (drawn again meanwhile: under its new self)
export function highlightsFrom(node, g) {
  const at = current();
  const now = () => (node?.isConnected ? node : screenEl()?.querySelector('[data-act="highlights"], .fx:focus') || document.body);
  return openHighlights(g, { menu: (rows) => contextMenu(now(), rows, { cls: 'cu-w yt', title: `${gameName(g)} · on YouTube`, scrim: true }), ask: confirmMenu, here: () => current() === at && !overlayOpen() });
}

export function gameMenu(card, g) {
  if (!g) return;
  const big = !!card.closest('.hero-plate, .nb-btns');   // (from the big card's button: it would lie over the card itself)
  const rp = g.state !== 'pre' && replaysOf(g)?.length;
  const rows = [
    { icon: 'score', label: 'Game page', run: () => push('game', { id: g.id }) },
    { lead: tc(g.away, 's24'), label: `${g.away.name} page`, run: () => push('team', { abbr: g.away.abbr }) },
    { lead: tc(g.home, 's24'), label: `${g.home.name} page`, run: () => push('team', { abbr: g.home.abbr }) },
  ];
  if (hasHighlights(g)) rows.unshift({ icon: 'play', label: 'Highlights on YouTube', run: () => highlightsFrom(card, g) });
  if (!rp) {
    if (show(g).hidden) rows.push({ icon: 'eye', label: 'Reveal score', run: () => revealIt({ dataset: { g: g.id }, hasAttribute: () => true }) });
    return contextMenu(card, rows.map((r) => ({ ...r, lead: undefined, icon: r.icon || 'chevR' })), { title: gameName(g), scrim: big });
  }
  if (g.state === 'in') {
    rows.unshift({ icon: 'play', label: 'Watch live', run: () => playGame(g) }, { icon: 'tipoff', label: 'From tip-off', run: () => watchFromTipoff(g) });
  } else rows.unshift({ icon: 'play', label: 'Watch from tip-off', run: () => watchFromTipoff(g) });
  if (show(g).hidden) rows.push({ lead: `${ic('eye', 'xs')}`, label: 'Reveal score', run: () => revealIt({ dataset: { g: g.id }, hasAttribute: () => true }) });
  return contextMenu(card, rows, { cls: 'cu-w', scrim: big });
}
