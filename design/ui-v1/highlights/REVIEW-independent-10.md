# Highlights: tenth independent design review (25 Dec 2026)

**TV 8.6, Windows 8.5, iPhone 8.4** (out of 10).

- **TV 8.6** rests on a clear, spoiler-safe path with the focus in the right place on every picture, held back by a main button that still promises a video the page says isn't there.
- **Windows 8.5** rests on the same path, now with the double-click, the clipped letters and the menu's place put right, held back by the same button and a page that moves while he aims.
- **iPhone 8.4** rests on well-placed sheets and large buttons, held back by the same two faults and a double tap that closes the question it opened.

Judged from all 79 pictures and the code. "(code)" means read, not seen happening. I had read review 9, with its scores, before setting mine.
Not judged: YouTube really opening on a TV, PC or iPhone, and the real waiting times. The "hidden" and "none" pictures of the team page are the same file on Windows and iPhone, and the TV's
also shows "Highlights not up yet", so no picture shows a hidden team page whose video exists.

## What holds each app back most

- **TV:** the button in the "not up yet" state (1), then a quick second OK that answers the question it has just opened (2).
- **Windows:** the same button (1), then the NBA card growing under the pointer (3).
- **iPhone:** the same button (1), then the double tap (2) and the page moving (3).

## Must

None found. No picture shows a hidden game's score, winner, video title or video length.

## Should

1. **All three, `*-none-gamepage`, `*-none-home`, `*-none-nba`: the page says the highlights aren't up, and the bright button beside it still says "▶ Highlights on YouTube".**
   The page is now honest, but its loudest thing isn't. Pressing it checks again and then opens a question that repeats the sentence he has just read ("No highlights so far … Try again later").
   The game's page makes it worse: its only "Check now" checks the *provider*, and "Checked at 22:22" is there twice, for two different things. He will press the wrong one.
   *Fix:* while `highlightsNote(g)` has a time, make the main button "Check again" (refresh icon, not play). If the video is there, the button turns back into "Highlights on YouTube"; if not, only the time changes.
   Put "Search YouTube" with its warning in the ⋯ or hold menu, or as a quiet button on the game's page. After 30 hours the main button is "Search YouTube". Rename the provider's button to "Check provider".

2. **TV and iPhone, and Windows from the keyboard: a quick second press answers or closes the question that the first one opened** (code). The 800 ms rule in `openHighlights` only stops a second *lookup*. The video is usually looked up ahead, so the question is there at once.
   - TV: the new question takes the focus (`tv/js/ui.js`, `confirmMenu`, `openOverlay`). A second OK presses "Open YouTube", so the one-time warning is skipped and never shown again (`hlTold`), or presses "Not now", so the question only flashes. Enter twice on Windows does the same.
   - iPhone: the second tap lands on the dimmed page and closes the sheet (`phone/ui.js`, `sheet`: the scrim has no 400 ms guard; Windows has one).

   *Fix:* ignore OK, Enter and clicks in a question for its first 400 ms, in `confirmMenu` and both `confirm`s, and give the iPhone's scrim the guard that Windows has. SPEC section 1 already promises this.

3. **Windows and iPhone, `*-hidden-nba` against `*-none-nba`: when the answer comes in, the card grows and everything below moves down**, about 30 px on Windows and 26 pt on the iPhone. The lookup starts when the card is drawn, so this happens
   just as he reaches for a day or a game, and he can hit the wrong one. The team page grows the same way, and the iPhone's game page moves 18 pt when the sentence takes two lines.
   *Fix:* always keep the line's height for a hidden finished game, or on Windows put the note to the right of the buttons, where there is room. On the iPhone's game page: "Checked at 22:22. Looks again every 10 min." or keep two lines.

## Minor

4. **All three: when the score shows and there is no video, the page doesn't say so** (code: `highlightsNote` answers only for hidden games). The button leaves for a YouTube search, with a short message as the browser or YouTube takes over the screen.
   *Fix:* use the note for every game, and call the button "Search YouTube" then. No question is needed.
5. **All three: one fact has five wordings:** "No video yet", "Highlights not up yet", "The highlights aren't up yet", "No highlights yet", "No highlights so far". *Fix:* "Highlights not up yet" everywhere, and "No highlights found" after 30 hours.
6. **TV, `tv-none-nba`: "NO VIDEO YET" stands on the green side, far from the button it is about.** The space right of "Game page" is free. *Fix:* put it there, where the opened state has "Hold More", and keep the date on the green side.
7. **All three, `*-hidden-gamepage`: the provider's full game still has two outlined buttons**, on the TV as strong as Reveal score, for something this provider doesn't keep. *Fix:* one button, "Check provider"; its videos go behind it or into a menu.
8. **TV, `tv-opened-team`: "Highlights not up yet" takes the place of "Hold More"**, so nothing shows the way to the game's page once Reveal score has taken its button (code: `tv/js/nba/team.js:133`). *Fix:* show both; the first line, "Last game · at Kings", can hold the note.
9. **Windows and iPhone, `*-hidden-gamepage`: "Watch the highlights first" comes after the buttons it introduces**; the TV has it above them. *Fix:* the title above, as on the TV, or one quiet sentence below.
10. **Windows, `desktop-opened-checked`: the answer to "Check now" pops up at the bottom, though the row above already has the new time.** The TV lights up the row instead, which is calmer. The iPhone does as Windows does. *Fix:* the TV's way on all three.
11. **TV and Windows Home, `*-hidden-home`: "Ended" and "Score hidden" are each there twice**, once in the line and once in the big plate. The iPhone has already dropped the second "Score hidden". *Fix:* drop it in the line on the other two as well; "Highlights not up yet" then stands out.
12. **iPhone, `phone-hidden-gamepage`: the lower third is empty** while the buttons sit in the upper part, away from the thumb. *Fix:* larger crests and more air above, so that the two buttons come down.

Outside this feature (older, not counted): a crossed-out eye beside a record that is shown ("0-1"); the "g" in "Kings" is slightly flattened on Windows' game cards; the TV cuts "Mavericks" to "Maveri…"; on the iPhone's Home FINAL is stronger than the score;
a finished game's Team stats lists "Team fouls this quarter" and "Timeouts left"; Windows' cover card says "on this iPhone" (code, `desktop/nbakit.js`, `coverHtml`). "Fri, vs Bulls" beside "Last game at Kings" is the test's data.

## Review 9's findings

| # | Finding | Now |
|---|---|---|
| 1 | The bright button though Rapt knows there is no video | **Partly**: the pages say it, with the time on the game's page, and look again. The button hasn't changed (1), and a game whose score shows has only a short message (4) |
| 2 | Windows: double-click opens twice or closes the question | **Solved** for the mouse (code): 800 ms, the scrim's 400 ms, `dblclick` skips the round buttons. Not for Enter twice, nor for the TV and iPhone (2) |
| 3 | The hidden page's title over the provider's buttons | **Solved**: the words stand with the right buttons, the full game has its own row. That row is still heavy (7) |
| 4 | Clipped "g" in "Bulls page" | **Solved**, seen on both |
| 5 | Windows: a message lit beside the question | **Solved**, seen in `desktop-opened-reveal-ask` |
| 6 | TV Home: hold menu without title or dimming | **Solved** (code); no picture |
| 7 | TV: small cards' menu over an undimmed page | **Solved**, seen in both card menus |
| 8 | TV: the button became "Not there yet" | **Solved**, seen in `tv-opened-checked` |
| 9 | Windows: the menu's place depends on the lookup | **Solved**: under the button, seen in both two-cuts pictures |
| 10 | The crossed-out eye beside "Watch the highlights first" | **Solved** |
| 11 | iPhone Home: the label shortens | **Solved**: Reveal score has its own line |
| 12 | The menus' words differ | **Solved**: "Highlights on YouTube" on one line everywhere. Capital titles are now the TV's one menu style |
| 13 | TV: "Score hidden" twice on the NBA card | **Solved**: the green side has the date |

## What works

- One bright button, with the same words and place on Home, Games, the team's page and the game's page. On the TV it has the focus, and the ring is easy to see from the sofa.
- The hidden game's page now reads as one thought: watch first, then reveal. After opening, it asks "Seen the highlights?" without assuming that he has.
- Spoilers: ENDED instead of FINAL, records from before the game, "the main plays / more plays" instead of minutes, and an honest note, once, that YouTube is outside the shield.
- Reveal always asks. The safe answer has the focus on the TV, and an answer that could show a score is never the bright one.
- "Finding…" on the button itself, without a jump in width. A failed lookup is told apart from "nothing there", and only then does Try again lead.
- Menus have the same rows, order and title on all three apps, dimmed where the screen is read from afar, under the button on Windows, at the thumb on the iPhone.
- Nothing is lost when Reveal moves up beside Highlights: hold OK on the TV's NBA card and Home, ⋯ on Windows, the tappable title on the iPhone.
