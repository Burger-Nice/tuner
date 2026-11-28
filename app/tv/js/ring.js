// The channels a live channel is played among (the player's channel list and P+/P−): your Saved channels when it is
// one of them, else all channels. Shared by every screen that tunes a channel, whatever the look.
import { isFav, favList } from './state.js';
import { catalog } from './catalog.js';

export const ringFor = (ch) => (isFav(ch) ? favList('live').map((f) => catalog.live?.byId.get(f.id) || f) : catalog.live?.items || [ch]);
export const ringName = (ch) => (isFav(ch) ? 'Saved' : 'All channels');
