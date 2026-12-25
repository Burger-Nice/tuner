// Hold OK on a game card (the NBA tab's games, Home's Tonight row): its teams' pages, then the game (nba-pages SPEC 1).
// With a replay (catch-up 5.4): Watch from tip-off first (a live game: Watch live, then From tip-off), the teams' pages,
// the game, and Reveal last for a hidden game; the 292 px menu placed below, above or beside the card.
// (Moved here from nba/hub.js so any look's screens can open it.)
import { ic } from './util.js';
import { show } from './games.js';
import { playGame } from './player.js';
import { push } from './router.js';
import { contextMenu } from './ui.js';
import { replaysOf } from './catchup.js';
import { watchFromTipoff } from './replay.js';
import { hasHighlights, openHighlights } from './highlights.js';
import { tc, gameName, reveal as revealIt } from './nba/common.js';

export function gameMenu(card, g) {
  if (!g) return;
  const rp = g.state !== 'pre' && replaysOf(g)?.length;
  const rows = [
    { lead: tc(g.away, 's24'), label: `${g.away.name} page`, run: () => push('team', { abbr: g.away.abbr }) },
    { lead: tc(g.home, 's24'), label: `${g.home.name} page`, run: () => push('team', { abbr: g.home.abbr }) },
    { icon: 'score', label: 'Open the game', run: () => push('game', { id: g.id }) },
  ];
  if (hasHighlights(g)) rows.unshift({ icon: 'film', label: 'Highlights', run: () => openHighlights(g, (r) => contextMenu(card, r)) });
  if (!rp) return contextMenu(card, rows.map((r) => ({ ...r, lead: undefined, icon: r.icon || 'chevR' })));
  if (g.state === 'in') {
    rows.unshift({ icon: 'play', label: 'Watch live', run: () => playGame(g) }, { icon: 'tipoff', label: 'From tip-off', run: () => watchFromTipoff(g) });
  } else rows.unshift({ icon: 'play', label: 'Watch from tip-off', run: () => watchFromTipoff(g) });
  if (show(g).hidden) rows.push({ lead: `${ic('eyeOff', 'xs')}`, label: `Reveal ${gameName(g)}`, run: () => revealIt({ dataset: { g: g.id } }) });
  return contextMenu(card, rows, { cls: 'cu-w' });
}
