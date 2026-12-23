// Now and then a window's page comes up without window.tuner (its preload didn't run on that load; seen in about one
// Windows test run in eight). The page then looks right and does nothing: the overlay stays empty, so the player has a
// picture and no controls. So every load is checked, a page without it is loaded again, and a page that died comes back.
const PROBE = '!!(window.tuner && window.tuner.overlay)';
function bridged(win, { onReady = () => {}, onLost = () => {}, tries = 4 } = {}) {
  let left = tries, gone = [];
  const wc = win.webContents;
  const alive = () => !win.isDestroyed() && !wc.isDestroyed();
  wc.on('did-finish-load', async () => {
    const ok = await wc.executeJavaScript(PROBE).catch(() => null);   // (null: the page went away meanwhile)
    if (!alive() || ok === null) return;
    if (ok) { left = tries; onReady(); return; }
    onLost();
    if (left-- > 0) { console.log(`bridge: no window.tuner on this load, loading again (${left} left)`); wc.reload(); }
  });
  wc.on('render-process-gone', (_, d) => {
    if (!alive() || d?.reason === 'clean-exit') return;
    onLost();
    const now = Date.now(); gone = gone.filter((t) => now - t < 60000); gone.push(now);
    if (gone.length <= 3) setTimeout(() => { if (alive()) wc.reload(); }, 300);   // (not for ever)
  });
}
module.exports = { bridged };
