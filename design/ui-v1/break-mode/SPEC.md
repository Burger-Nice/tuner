# Break mode

When the ads start in a live NBA game the sound goes down and the game shrinks beside the stats; both come back when play does.
TV and Windows. Not on the iPhone: the app can't see its own picture there. The owner's pick of 25 Dec 2026, built 28 Dec after his TV's
Clock test showed that it hands over its picture (30 of 30 looks, 21 ms each).

## What he sees
- **Account > NBA > Break mode**, and the player's Options on a game: Off (at first), Quiet (the ads play softly), Silent. This device only.
- In a break: the picture is small at the top left (TV 416 of 960, Windows 800 px at 1600 and wider). Under it: the stop's name big ("Warriors
  timeout"), what each side scored since the last one ("This quarter: Grizzlies 17–14") and the top scorers of that stretch under their own heading, then
  a graph of the lead from the tip-off with the biggest leads. Never "+3": it was read as the lead. On the TV the line under the name says "Sound down for the ads,
  the game returns by itself"; on Windows the foot does.
- Beside it the game panel: the score on two plates in the teams' colours with the stop's clock between, timeouts left and the quarter's fouls under each,
  bigger and fewer rows (starters, then the bench), the most points in the team's colour. Each team has one colour that can be told apart from the other's
  (`tellApart`): the graph, the scorers and the plate's foot share it. TV: no Sync tab, the keys at the foot, plays without the substitutions, each team stat with a line per team (percentages out of 100, the rest against the higher one) and the better one bright, the panel stands still from tab to
  tab. Windows: both teams side by side from 1320 px, All players, the latest baskets. With the scores hidden none of the points are shown.
- The way back by hand: Back on the TV, G or "Full picture and sound" on Windows. Then nothing more until the bar has been seen again; ▶ on the TV and G on
  Windows quiet the same ads once more. On the TV CH+/−, the digits, Options and subtitles work over the stats.
- Opening the channels or Options in the ads keeps them quiet; the stats return after it. Another channel or closing:
  his sound is back at once. The mini player stays quiet until the break ends.
- A panel he had open himself stays open when the game is back.

## How a break is found
- No words are read. `Bar` learns the broadcaster's score bar as the one wide thing whose edges stay put while the picture moves, from a
  320x180 look about once a second (twice in a break). About half a minute of play; three channels are remembered.
- ESPN has to agree (a timeout or the end of a period near the moment on the picture): then 3 s without the bar is a break on a
  synced channel, 8 s on one that isn't. Without ESPN it takes 40 s, because replays hide the bar too.
- Back the first time the bar is seen. If ESPN says play went on and the bar isn't back, or nothing can be told for 20 s, the game comes back
  anyway and the bar is learned again. 25 minutes is the most a break can last.
- The final buzzer and what follows it are never a break.
- The looks are never kept or sent. On the TV they stay in memory; on Windows mpv writes each to the temp folder and it is deleted once read.

## As built
- Rules: `app/tv/js/breakwatch.js` and `BreakWatch.java`, the same; change both. The setting and words: `app/tv/js/breakmode.js`.
- TV: `BreakMode.java` (looks with `PixelCopy` on its own thread, the picture's layout, `player.setVolume`, the note). ESPN is read every 8 s while
  it is on. A TV that refuses its picture is told so once, after 30 looks.
- Windows: `app/desktop/breaks.js` (looks with `faces.frame`, mpv's `volume-gain` at -20 or -96 dB so his own volume stays put), the docked
  panel, as wide as the controls' 800 px allow (`body.brk`), the note in the player's layer.

## Not known until a real game
- The thresholds (`ON`, `OFF`, 30 looks) are proven on made-up broadcasts only: no real footage could be reached from the build machine. A
  broadcaster whose bar shows during the ads, or whose bar moves between play and breaks, would need them changed.
- Whether a look a second makes a 4K channel stutter on a real PC.
- The points under the picture are ESPN's up to the stop. On a channel that isn't synced, a long replay just before a timeout could bring them a
  little early. Sync fixes it.
- Dolby sound sent to a receiver as it is can't be turned down by the app; the picture still shrinks.
- Tuning in during the ads does nothing until some play has been seen on that channel.

## Tests
`tests/breakwatch-test.js` and `BreakWatchTest` (one made-up broadcast, both sides), `tests/desktop/break-mode.js <outdir>` (the page), and on CI the
emulator (`tests=break`, `tests/android-break-boot.js`) and the real mpv with `break.ts` (55 s of game, 35 s of ads, 20 s of game; the fake provider's `/_break`).

## Research
- [SportsWitch](https://github.com/joconr/SportsWitch) (Chrome, 2026) listens for ads about once a second and fills the break with scores: the
  closest thing there is, and where "stats instead of the ads" is proven. It has to learn ads from their sound; here the picture and ESPN do it.
- [Channels DVR's commercial detection on live sport](https://community.getchannels.com/t/commercial-detection-for-in-process-recordings-catch-up-to-live-broadcast-especially-useful-for-live-sports-events/28276?page=6):
  testers switched it off because wrong marks cost them play. So: two signs that agree before going quiet, one look to come back.
- [NBA rule 5](https://official.nba.com/rule-no-5-scoring-and-timing): timeouts of 1:15 to 3:15, halftime 15:00; the 25 minute limit is well past them.
- PixelCopy ([Android](https://developer.android.com/reference/android/view/PixelCopy)) and mpv's `volume-gain` ([manual](https://mpv.io/manual/master/)).
- A departure: ad finders usually learn the broadcaster's logo; the score bar is used here because it is what a game has and its ads don't.
