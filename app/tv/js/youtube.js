// Opening YouTube, shared by the highlights and the trailers. The TV: YouTube's own TV app, else whatever on the TV takes
// the link. Windows: the browser. The iPhone: iOS opens the YouTube app when it's there, else Safari.
import { native } from './native.js';
import { toast } from './ui.js';

export const videoUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
export const searchFor = (words) => `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`;
// -> did something take it. what: "Highlights come", "Trailers come" with the next update (an app from before the launcher)
export async function openYoutube(url, what) {
  if (native?.openApp) {
    if (!native.info?.()?.openApp) { toast(`${what} come with the next Rapt update`, 3500); return false; }
    for (const uri of [`intent://${url.slice(8)}#Intent;scheme=https;package=com.google.android.youtube.tv;end`, url]) {
      try { if ((await native.openApp({ uri }))?.ok) return true; } catch { /* the next one */ }
    }
    toast('YouTube isn’t on this TV', 3500);
    return false;
  }
  if (window.tuner?.openExternal) window.tuner.openExternal(url);
  else window.location.href = url;
  return true;
}
