# Break mode

**Paused on 25 Dec 2026, until the owner has run Clock test on his TV during a live game.** Only `app/tv/js/breakwatch.js`
is written. It has never been run or tested, and nothing uses it. The rest of this page is the plan.

When the ads start in a live game, the sound fades and the game shrinks beside the stats. It grows back when play resumes.

## How a break is found
- Not by reading the clock: one look took about 3.7 s to read on the emulator. `Bar` learns the broadcaster's score bar as the
  one wide thing whose edges stay put while the picture moves, from a 320x180 look about once a second. No words are read.
- ESPN has to agree (a timeout or the end of a quarter near the moment on the picture): then 3 s without the bar is a break on
  a synced channel, 8 s on one that isn't. Without ESPN it takes 40 s, because replays hide the bar too.
- Back the moment the bar is seen. Any key that closes the panel also ends it, until the bar has been seen again.
- If ESPN says play went on and the bar isn't back, the game comes back anyway and the bar is learned again.

## To build
- TV: `BreakWatch.java` (the same rules), looks through `PixelCopy` (as `ClockTest`), the picture beside `GamePanel`, the sound
  down with `player.setVolume`. If the TV refuses or gives a black picture, this can't work there: Clock test tells.
- Windows: looks through mpv's `screenshot-to-file ... video`, the docked game panel, and mpv's `volume-gain`, so his own volume
  setting isn't touched. Not checked against the real mpv.
- iPhone: no, the app can't see its own picture there.
- A setting (off, quiet, silent), off at first, as with the score lights. The run since the last timeout in the panel.

## To test
- `tests/breakwatch-test.js` and `BreakWatchTest` on one made-up broadcast, then the players. The thresholds are guesses until
  they meet a real broadcast.
- The emulator's "the clock is read off the picture" check failed on 25 Dec (run 51753753588): the reader gave no answer in
  15 s, 0 of 8 looks read, while all 8 pictures came. Probably a slow first read; more time for the first look is untried.
