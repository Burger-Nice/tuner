// Break mode's setting and words, shared by the TV and Windows (design/ui-v1/break-mode/SPEC.md). The watching is the
// player's: BreakMode.java on the TV, desktop/breaks.js on Windows, both by breakwatch.js's rules.
import { settings } from './state.js';

export const BREAKS = [
  { v: 'off', l: 'Off' },
  { v: 'quiet', l: 'Quiet', sub: 'The ads play softly' },
  { v: 'silent', l: 'Silent', sub: 'No sound until the game is back' },
];
export const breakMode = () => (BREAKS.some((x) => x.v === settings().breakMode) ? settings().breakMode : 'off');
export const breakName = () => BREAKS.find((x) => x.v === breakMode()).l;
export const BREAK_LINE = 'During the ads in a live game, the picture shrinks beside the stats and the sound goes down';
