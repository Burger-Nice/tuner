# Break mode

When the ads start in a live NBA game the sound goes down and the game shrinks beside the stats; both come back when play does.
TV and Windows. Not on the iPhone: the app can't see its own picture there. The owner's pick of 25 Dec 2026, built 28 Dec after his TV's
Clock test showed that it hands over its picture (30 of 30 looks, 21 ms each).

## What he sees
- **Account > NBA > Break mode**, and the player's Options on a game: Off (at first), Quiet (the ads play softly), Silent. This device only.
- In a break: the picture is small at the top left (TV 368 of 960 and dimmed, Windows 800 px at 1600 and wider). Under it: the stop's name big ("Warriors
  timeout"), why it is quiet, and a graph of the lead with each side's biggest one. On the TV the graph's heading is the run
  when there is one (7 or more in the last three minutes, `BreakWatch.lately`), and the top scorer's card says "9 in last 3 min" when he has just been scoring (6 or more): as
  a headline of its own under the picture it was one thing too many. Windows says what each side scored since the last stop,
  then the latest baskets with the score after each; the graph stands in the panel. Never "+3" alone: it was read as the quarter's score.
- Beside it on the TV (`BreakView.java`, the look of 28 Dec: he chose "Keep working on the look" over the version before it): no card around it all, only a dark room
  with each team's colour behind its score. The crests, the score, the stop's clock, the timeouts left and the quarter's fouls (or Bonus); four tabs (each team, Team stats, Scoring); then
  always one card and four rows. The card: the team's top scorer with his photo (ESPN's; the crest when there is none), or the shooting, or the last basket. The rows: the next players by
  points, two teams' numbers with bars, or the baskets before it (a trip to the line told once; ESPN's "11-foot driving floating jump shot" as
  "11-foot floater"; what a basket was worth comes from the score, because ESPN calls some threes jump shots). A player with 4 fouls or more
  has them beside his name. On Team stats the better number is in its team's colour and the other grey; under the words two percentages have a track of 100 each, and two counts one bar split where their shares meet. OK shows the next four columns and says which. Keys are by what
  they act on.
- On Windows (`breakPanel` in `player.js`, the look of 29 Dec, the same at every window size): on the picture, "Sound turned down for the ads"; beside it the score,
  timeouts and team fouls, each team's top scorer with a photo, three other scorers, and the graph of the lead with the biggest leads written on it. Both teams always; under
  1260 px the ads get 47% of the width and SHOTS goes. "Full box score and plays" opens the older panel with every player, Top players goes back; the next break starts with the calm one.
  One way back, in one place: "Full picture and sound (G)". The player's controls stand on the picture, so nothing moves when they come. A message about the channel takes the words' place.
- Each team has one colour that can be told apart from the other's (`tellApart`). With the scores hidden none of the points are shown; on the TV the card goes, two more rows
  come, and Reveal score is at the foot.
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
- TV: `BreakMode.java` (looks with `PixelCopy` on its own thread, the picture's layout, `player.setVolume`, the note, the room behind it), `BreakView.java` (the stats; `GamePanel` keeps the tab, the place in the list and the keys). ESPN is read every 8 s while
  it is on. A TV that refuses its picture is told so once, after 30 looks.
- Windows: `app/desktop/breaks.js` (looks with `faces.frame`, mpv's `volume-gain` at -20 or -96 dB so his own volume stays put), the docked
  panel, as wide as the controls' 800 px allow (`body.brk`), the note in the player's layer.

- The TV's look went through 13 versions of the old panel (blind reviews 8.0 to 8.3), then six mockups before this one.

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
emulator (`tests=break`, `tests/android-break-boot.js`) and the real mpv with `break.ts` (55 s of game, 50 s of ads, 20 s of game; the fake provider's `/_break`).

## Research
- [SportsWitch](https://github.com/joconr/SportsWitch) (Chrome, 2026) listens for ads about once a second and fills the break with scores: the
  closest thing there is, and where "stats instead of the ads" is proven. It has to learn ads from their sound; here the picture and ESPN do it.
- [Channels DVR's commercial detection on live sport](https://community.getchannels.com/t/commercial-detection-for-in-process-recordings-catch-up-to-live-broadcast-especially-useful-for-live-sports-events/28276?page=6):
  testers switched it off because wrong marks cost them play. So: two signs that agree before going quiet, one look to come back.
- [NBA rule 5](https://official.nba.com/rule-no-5-scoring-and-timing): timeouts of 1:15 to 3:15, halftime 15:00; the 25 minute limit is well past them.
- PixelCopy ([Android](https://developer.android.com/reference/android/view/PixelCopy)) and mpv's `volume-gain` ([manual](https://mpv.io/manual/master/)).
- A departure: ad finders usually learn the broadcaster's logo; the score bar is used here because it is what a game has and its ads don't.
