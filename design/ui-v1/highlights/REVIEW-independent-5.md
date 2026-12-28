# Highlights: fifth independent design review (25 Dec 2026)

**TV 8.5, Windows 7.6, iPhone 8.5** (out of 10).

The main path is clear and safe on all three apps. One real fault is left, on Windows only: the app's short messages never appear there, so a slow
lookup and an empty "Pick from its videos" look like dead buttons.

Judged from all 58 pictures and the code. I also ran one check in a browser against the test server that was already running (finding 1). "(code)" means read, not seen.
The scores were set before I opened the earlier reviews. Background text I was given mentions a wanted minimum score; I disregarded it.

Not seen: YouTube opening on a real device, and a *hidden* game card's menu on the TV: `tv-hidden-card-menu` shows no menu, because the picture script
never reached the hidden card. (`tv-opened-nba-hold` shows the same menu, and it is fine.) No picture shows the team page after the highlights were opened.

## What keeps each app from a higher score

- **TV 8.5:** "Check now" ends without an answer; the Reveal question has two wordings, one about a clock that a finished game doesn't have; in the questions the brightest button is the risky one.
- **Windows 7.6:** finding 1. Without it, it would sit level with the other two. Also "Check now", and a Reveal question that is wrong when he is signed in.
- **iPhone 8.5:** "Check now", the same wrong Reveal question, and a hidden game page that is plain and mostly empty next to Home.

## Must

1. **Windows: no short message is ever visible.** `desktop-hidden-finding` is the very same file, byte for byte, as `desktop-hidden-gamepage`; the TV and iPhone show
   "Finding the highlights…" at that moment. The page's only `#toast` sits inside the hidden `#tvstub` (`app/desktop.html:25`). In the browser a test message measured 0 x 0 px.
   For this feature:
   - a press during a slow lookup shows nothing for up to 5 s (it is looked up ahead on the main buttons, but not from another game's menu or Ctrl K);
   - "Pick from its videos" does nothing visible when there are none (`app/desktop/nbagame.js:164`), the usual case with this provider.

   The fault is older than this feature and hits every message in the Windows app ("Marked as watched", "is in your favourites"…).
   *Fix:* put `#toast` in the page itself, outside `#tvstub`. While a picture is playing it must also reach the overlay window (`float.js`). Add a test that the message has a size on screen.

## Should

2. **All three, `*-hidden-gamepage`: "Check now" gives no answer when it finds nothing** (code). It reads "Checking…", then "Check now" again. The line that said when and where Rapt
   looked is left out exactly when Highlights leads (`app/tv/js/screens/game.js`, `lk` is unused in the `highlightsLead` card; `app/desktop/nbagame.js:94`, `app/phone/nbagame.js:94`).
   *Fix:* after a check, the sentence says "Checked at 20:34: not there yet. Rapt keeps checking until Mon."

3. **Windows and iPhone, `*-opened-reveal-ask`: the question says the wrong thing about where the score will show.** "…show in Rapt on this PC" / "…on this iPhone".
   Signed in, what he has seen is synced to his other devices (`app/tv/js/account/sync.js:201`, `nbaSeen`), so the TV shows it too. For a spoiler shield, that has to be right.
   The TV has two wordings of its own: "The score, the clock and the records show everywhere." (`screens/game.js:122`, `screens/home.js:750`) and "Its score, record and stories show from now on."
   (`nba/common.js:73`); a finished game has no clock.
   *Fix:* one sentence everywhere: "Its score, records and stories show from now on." Signed in, add "on all your devices".

## Minor

4. **All three, `*-hidden-gamepage`: "Pick from its videos" doesn't say whose.** "Its" means the provider, but beside "Highlights on YouTube" it reads as the game's videos. After opening, on
   Windows and iPhone the provider sentence comes *below* the two buttons it explains, under "Seen the highlights?". *Fix:* "Provider's videos", and the provider sentence above the buttons.
5. **TV and Windows, `*-hidden-ask`, `*-opened-reveal-ask`: the brightest button is the one that can give the score away.** The focus is safely on "Not now" / "Keep hidden", but from 3 m the
   pink button draws the eye before the white ring. `*-failed-ask` does it right. *Fix:* outline both buttons where "yes" can show a score, and keep the focus where it is. The same for the iPhone.
6. **Windows and iPhone, `*-gamepage`: Reveal score carries the crossed-out eye,** the same sign that means "Score hidden" just above it. The TV's menus do too (`gamemenu.js`). *Fix:* an open eye for the action.
7. **All three: "opened" stays on the device** (code: `hlOpened` isn't in `sync.js`'s list). Highlights watched on the TV, and the iPhone still doesn't offer Reveal on Home. It is one step away in ⋯. *Fix:* sync it, or leave it and say so in the spec.
8. **iPhone, `phone-opened-home`: the button drops "on YouTube".** Room is the reason, and he has just used it. Acceptable.
9. **iPhone, `phone-hidden-gamepage`: no team colour, and more than half the page is empty,** while Home and the Windows page use the split colours well. *Fix:* the same colour split behind the two teams.
10. **All three: only the search warns about YouTube.** The video's own page also shows its length and other videos' titles. Rapt can't change that. *Fix:* say it once, the first time he opens a hidden game's highlights.

Outside this feature (older, not counted much): the TV cuts "Grizzlies" to "Griz…" when a record carries the hidden mark (`tv-opened-nba`); "NEXT · SAT NIGHT 03:30" runs to the edge of the
TV's team card (`tv-team`); iPhone Home says "Score hidden" three times and the records twice (`phone-hidden-home`).

## Review 4's findings

| # | Finding | Now |
|---|---|---|
| 1 | Failed lookup: Try again too far away | **Solved** on all three |
| 2 | Two "look" buttons sound alike | **Solved**; the new words leave finding 4 |
| 3 | Big card no longer leads to the game page | **Solved**: hold OK, with a hint, on the TV; the line with › on the iPhone |
| 4 | Reveal not offered after a search | **Solved** (code) |
| 5 | "Yet" for old games | **Solved** (code): a separate question after 30 hours |
| 6 | Windows ▶ on another finished game | **Solved** (code): it opens Highlights, and multiview is gone |
| 7 | iPhone scroll cancels a lookup | **Solved** (code) |
| 8 | iPhone buttons 36 pt high | **Solved**: 44 pt |
| 9 | Reveal worded in several ways | **Partly.** "Keep hidden" is everywhere now; the sentence differs (finding 3), and Windows' Season ranks still says "Reveal Bulls at Bucks" |
| 10 | TV focus ring touches the header | **Solved**: a small clear gap |
| 11 | Page jumps on Reveal | **Solved**: 4 px or less on Windows, none on the iPhone |
| 12 | "Hold More" at the card's edge | **Solved** |
| 13 | iPhone button loses "on YouTube" | **Unchanged**, accepted |
| 14 | Windows team header too tall | **Solved**: Last game and Next side by side |

## What works

- "Highlights on YouTube" is the obvious first thing on every screen, and has the focus on the TV's Home, Games and game page.
- No picture gives the hidden game away: ENDED, records as of tip-off, no title, no length, a warning before a search.
- After opening, Reveal score is one step away, it asks, and nothing shows by itself.
- "None yet", "none found" and "couldn't look" are told apart in plain words, and the safe answer has the focus.
- Text is readable from the sofa and inside the TV's safe area; the feature's touch targets on the iPhone are 44 pt.
