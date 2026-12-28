# Highlights: eleventh independent design review (25 Dec 2026)

**TV 8.8, Windows 8.5, iPhone 8.7** (out of 10).

- **TV 8.8** rests on a clear, spoiler-safe path whose main button now tells the truth in every state. It is held back by a check whose answer can't be seen from the sofa.
- **Windows 8.5** rests on the same path and a calm, stable layout. It is held back by the keyboard: Check again throws the focus away.
- **iPhone 8.7** rests on well-placed sheets, large targets and a page that no longer jumps. It is held back by the same invisible answer.

Judged from all 79 pictures and the code; nothing was run. "(code)" means read, not seen happening. I had read review 10, with its scores, before setting mine.
Not judged: YouTube really opening on a TV, PC or iPhone, and real waiting times. **No picture shows** a game whose score shows but has no video, a game after 30 hours
("No highlights found"), or "opened" together with "no video yet"; what is said about those comes from the code.
`tv-none-team` has no focus ring anywhere. The picture script opened that section without focusing it (it does so for `tv-hidden-team`), so I don't count it as a fault.

## What holds each app back most

- **TV:** Check again gives no visible answer when there is still no video (1).
- **Windows:** the keyboard loses its place on Check again (2), then (1).
- **iPhone:** the same missing answer (1), then the second button sliding under the thumb (5).

## Must

None found. No picture shows a hidden game's score, winner, video title or video length, and every way to a YouTube search from a hidden game asks first.

## Should

1. **All three, Home, the NBA card and the team's page (`*-none-home`, `*-none-nba`, `*-none-team`): Check again has no answer when there is still no video** (code: `highlights.js`, `openHighlights`: a check that finds nothing just returns).
   The button says "Checking…" for about 0.6 s, then everything is exactly as before: these three places show no time. On the game's page the time changes, but not if he presses twice in one minute.
   From 3 m that looks like a press that did nothing, on the brightest button there is. Check provider, the lesser button, does answer: its sentence lights up for 3 s.
   *Fix:* light the note for 3 s in the same way, and let it say "Still not up · 22:46" on all four places.

2. **Windows, keyboard: pressing Enter on Check again loses the focus** (code: `desktop/nbakit.js`, `paint`, and `desktop/home.js`, `setHtml`, replace the markup and don't put the focus back; the TV's `setHtml` does).
   The button is redrawn as "Checking…" and again after it, so the focused button is gone. A second Enter does nothing, and the next arrow starts at the page's first control. The same happens when the first lookup's answer arrives while he is on the button.
   The weakness in `paint` is older, but this button now sets it off on every press.
   *Fix:* in both, remember the focused control by its `data-*` action and focus its new self with `preventScroll`.

3. **TV, and Windows from the keyboard: a quick second OK still picks one of the two cuts for him** (code: `tv/js/ui.js`, `contextMenu`; `desktop/ui.js`, `menu`). The questions now wait 400 ms, the menus don't.
   The video is usually looked up ahead, so the menu is there at once with "Highlights" in focus, and the second press opens it without a choice. The same holds for the iPhone only if the finger lands on the sheet, which it doesn't here.
   *Fix:* the same 400 ms in both menus when `openHighlights` opens them.

4. **All three, score showing and no video: the button turns into "Search YouTube" without a reason** (code). On the game's page none of the three says why (`highlightsWords` is only used for a hidden game).
   On the TV, neither do the NBA card (`cards.js`, `gameHero`: the top scorers take the note's place) and the team's page (`team.js:133` asks for `v.hidden`). Windows and iPhone do say it on those two.
   He also can't check again there, so after revealing a score early he must search or wait.
   *Fix:* "Highlights not up yet" beside the button everywhere, whether the score shows or not.

## Minor

5. **Windows and iPhone, `*-hidden-nba` against `*-none-nba`, and the game's page: the second button still moves sideways** when the answer comes in, because "Check again" is narrower than "Highlights on YouTube": about 63 pt on the iPhone's NBA card, and about as many pixels on Windows.
   "Game page" or "Reveal score" lands where the right end of the main button was. Reveal asks, so nothing is given away, but it is the wrong button under his finger.
   *Fix:* a fixed least width for the main button, that of "Highlights on YouTube".
6. **All three, `*-none-gamepage`: "Checked at 22:46" is there twice, and two buttons have the same refresh icon**, for two different things. The new name, Check provider, helps, but it still takes a second reading.
   *Fix:* while the highlights aren't up, drop the time from the provider's row ("Not at your provider yet"), and give its button no icon or a search icon.
7. **Windows and iPhone, `*-hidden-gamepage`, `*-opened-gamepage`: the pale line between the team colours runs through the words**, between "the" and "highlights" and through "score" in the line below. It looks like a scratch on the one sentence that matters.
   *Fix:* fade the line out above the words (`.gm-hero .field .edge`, end it at the records' height).
8. **Windows, game cards with no video: the hover button's tip says "Highlights on YouTube", though a press searches** (code: `desktop/cards.js:35` has fixed words, the press uses `highlightsRow`). *Fix:* take the tip and the icon from `highlightsRow(g0)`.
9. **TV, `tv-none-home`: "Check again" has no icon**, while the same button has one on the three other TV places and on both other apps (code: `home.js:272`, `v.play`). *Fix:* draw `highlightsMain(g).icon` in the pill.
10. **All three: while a lookup is under way, another press on a highlights button is dropped without a word**, for up to 5 s on a slow line (code: `busy` in `openHighlights`). That includes "Search YouTube" beside "Checking…", and another game's Highlights after he has gone back.
    *Fix:* let a press with another aim or another game take over from the first.
11. **iPhone, team page after 30 hours: "No highlights found" may not fit** beside "Search YouTube" and "Game page" (code; my estimate leaves about 57 pt, and "highlights" alone needs about 62). *Fix:* look at it at 375 and 393 pt; put the note in the "Last game" line if it breaks into three.
12. **iPhone, `phone-hidden-gamepage`: the lower quarter is still empty** and the two buttons sit in the upper half, away from the thumb. *Fix:* larger crests and more air above them.

Outside this feature (older, not counted): a crossed-out eye beside a record that is shown ("0-1"); the TV cuts "Mavericks" to "Maveri…"; on the iPhone's Home FINAL is stronger than the score; a finished game's Team stats
lists "Team fouls this quarter" and "Timeouts left". "Fri, vs Bulls" beside "Last game at Kings", and "Today · 23 Oct", are the test's data.

## Review 10's findings

| # | Finding | Now |
|---|---|---|
| 1 | The bright button promises a video that isn't there | **Solved**, seen in all twelve "none" pictures. Its answer is too quiet (1), and two "Checked at" remain (6) |
| 2 | A quick second press answers the question | **Solved** for the questions and the iPhone's scrim (code). Not for the two cuts' menu (3) |
| 3 | The page moves down when the answer comes | **Solved** in height, seen on Windows and iPhone. The second button still moves sideways (5) |
| 4 | Score showing and no video: the page doesn't say so | **Partly**: the button is right everywhere, the reason is missing in places (4) |
| 5 | Five wordings for one fact | **Solved**: "Highlights not up yet", and "No highlights found" after 30 hours (code). The message as a menu's search opens still says "No NBA video of it yet" |
| 6 | TV: the note on the green side, far from its button | **Solved**, seen in `tv-none-nba` |
| 7 | Two outlined buttons for the provider's full game | **Solved**: one, "Check provider", smaller |
| 8 | TV team page: the note took "Hold More"'s place | **Solved**: "Hold More" is seen in `tv-opened-team`; both together only in the code |
| 9 | Windows, iPhone: the words after the buttons | **Solved**, seen on both. The seam now crosses them (7) |
| 10 | The provider's answer popped up at the bottom | **Solved**: the row lights up on all three, seen in `*-opened-checked` |
| 11 | Home: "Score hidden" twice | **Solved** on both. "Ended" is still there twice, which does no harm |
| 12 | iPhone: the lower third is empty | **Partly**: less empty, but the buttons are still high (12) |

## What works

- One bright button, in the same place on all four screens, and it now always says what it will do: open, check or search.
- "Highlights not up yet" stands right by that button. When the video comes, the button turns back by itself and a short message says so; nothing opens unasked.
- The hidden game's page reads as one thought: watch first, then reveal; "Seen the highlights?" once he has opened them. The provider's full game is now clearly the lesser thing.
- Spoilers: ENDED instead of FINAL, records from before the game, "the main plays / more plays" instead of minutes, one honest warning that YouTube is outside the shield. An answer that can show a score is never the bright one.
- "Finding…" on the button itself, without a jump. A failed lookup is told apart from "nothing there", and Try again leads only then.
- The TV's focus is on the right control in every picture that a remote would lead to, and Not now or Keep hidden has it in the risky questions.
- Menus have the same rows, order and title on all three apps: under the button on Windows, at the thumb on the iPhone, dimmed behind on the TV.
