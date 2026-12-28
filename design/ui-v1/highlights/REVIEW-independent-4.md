# Highlights: fourth independent design review (25 Dec 2026)

**Overall 8.3 / 10.** TV **8.3**, Windows **8.2**, iPhone **8.4**.

The main path is right on all three apps: one bright button, the same words everywhere, no score given away, and a way on afterwards.
No Must. What is left sits around that path: the question after a failed lookup, two "look" buttons that sound alike, and the game page
going missing once a video was opened.

Judged from all 51 screenshots and the code; nothing was run. "(code)" means read, not seen. "Older" means it was there before this feature.
Not seen: YouTube opening on a real device, "Finding the highlights…", the Reveal question, and a *hidden* game's card menu (the game in
the `*-hidden-card-menu` pictures shows its score). TV measures are in canvas px (960x540).

Disclosure: background text passed to me with this task mentioned a wanted minimum score. I set the scores without regard to it.

## The third review's findings

| # | Finding | Now |
|---|---|---|
| 1 | A second or long press cancels silently | **Solved** (code). Also looked up ahead. One leftover on the iPhone (new 7) |
| 2 | Team page: which game? | **Solved** on all three; on Windows and iPhone the last game has its own block above Next |
| 3 | TV menus reveal at once | **Solved** (code): they ask, "Cancel" focused |
| 4 | Nothing helps him on after watching | **Solved** after a known video (`*-opened-*`), not after a search (new 4); it costs the game page (new 3) |
| 5 | "Game night" over an ended game | **Solved**: "Last night" on all three |
| 6 | TV: "▼ scroll" and crowded focus rings | **Solved.** The hint is by the tabs, Down goes on to scroll (code), about 10 px between ring and next button |
| 7 | Two cuts told apart by one word | **Solved**: "the main plays" / "more plays", and the TV names the game |
| 8 | Hidden card's words mislead | **Partly.** The sentence is right; the two buttons now sound alike (new 2) |
| 9 | "Not found yet": when, Try again, 30 days | **Mostly.** All three added; "yet" is still wrong for older games (new 5) |
| 10 | Older leftovers | **Mostly.** Raised icon, right margin and double Reveal are gone; a little empty space under the buttons stays (new 11) |
| 11 | iPhone scores hang below the names | **Solved** |
| 12 | Windows records without "as of tip-off" | **Solved** |
| 13 | iPhone Home: game page only behind ⋯ | **Solved**: the name with its › opens it |
| 14 | Hidden page's tabs do nothing | **Solved**: team pages on the TV, no tabs elsewhere |
| 15 | Button changes at a cold start | **Solved** (code): the last answer is remembered |

## New findings

### Must

None.

### Should

1. **TV, `tv-failed-ask`: the safe answer is the furthest away, the risky one is on the way to it.** The focus is on Not now; Try again takes two
   presses right, past Search YouTube, which may show the score. Try again gives nothing away and is what he wants. The text says "Try again in a moment" as well.
   *Fix:* order Try again (bright, focused), Not now, Search YouTube, in this question only. On Windows give Try again the keyboard focus too (code: it goes to
   Not now). Text: "Rapt couldn't reach its list of videos. A YouTube search may show the score."

2. **All three, `*-hidden-gamepage`, `*-opened-gamepage`: "Look again" and "Find the full game" sound like the same thing.** One makes Rapt check by itself,
   the other opens the provider's videos to pick from. After a video was opened it is worse: under "Seen the highlights?", "Look again" reads as
   "watch them again", and the sentence about the full game that explained it is gone.
   *Fix:* "Check for the full game" and "Pick from the videos". Keep the provider sentence as a small second line in the opened state.

3. **TV and iPhone, `tv-opened-nba`, `phone-opened-nba`: once a video was opened, the big card no longer leads to the game page.** Reveal score takes the
   place of Game page; there is no ⋯ (Windows has one), the card itself opens nothing, holding OK does nothing, and this game isn't among the cards below (code).
   He would have to reveal it, or go round by Home or the team page's schedule.
   *Fix:* TV: holding OK on the card opens the same menu as the other games (a third button is a tight fit: about 150 px are free). iPhone: let a tap on the teams open the page, as the name does on Home, or add ⋯.

4. **All three: after a YouTube *search*, Reveal isn't offered** (code, `highlights.js`: `opened()` only runs for a known video). The search is the path where he has
   most likely seen the score, and until the video list works it is the only path. He comes back to a page as if nothing had happened.
   *Fix:* count an accepted search as opened too. Reveal still asks.

5. **All three, `*-hidden-ask`: "isn't there yet" promises a video that won't come.** From 30 hours after tip-off Rapt no longer accepts a new video (code), but for a
   game of last week it still says "No highlights found yet", so he keeps coming back.
   *Fix:* past 30 hours: "No highlights found" / "Rapt has no NBA video of this game. A YouTube search may show the score."

6. **Windows, `desktop-opened-nba`: pointing at another finished game shows a bright ▶ and "Add to multiview".** ▶ is labelled "Watch", but without a replay it only opens the
   game page, and a finished game has nothing for multiview (code, `cards.js`, `nba.js` `watchGame`). Older, but it is now the brightest control on the
   card and doesn't do what the same ▶ does on the big one.
   *Fix:* on a finished game with nothing else to watch, ▶ (and Shift Enter, double-click) opens Highlights, labelled "Highlights on YouTube"; hide multiview.

### Minor

7. **iPhone: a scroll that starts on a game card during a slow lookup cancels it without a word** (code: any touch on a button counts; the cards are buttons). It needs a slow or failed
   look-ahead, or another game's menu, which isn't looked up ahead. *Fix:* listen for `click`, not `pointerdown`.
8. **iPhone, `phone-*-gamepage`: "Look again" and "Find the full game" are 36 pt high**, under Apple's 44. *Fix:* 44 pt high, or a taller touch area.
9. **Reveal is worded in several ways:** "Reveal score" and "Reveal Bulls at Bucks" for the same thing on the TV; the question's way out is "Cancel" in the NBA tab but "Keep hidden" on Home
   and the game page (code). *Fix:* "Reveal score" on every button about one named game, "Keep hidden" in every question.
10. **TV, `tv-*-gamepage`: the focus ring touches the score header above it** (ring from y 168, header to 167). *Fix:* move the tab row 4 px down, or don't enlarge this button.
11. **`desktop-nba`, `phone-nba`: a bit more empty space under the buttons than when the score is hidden**, so the page jumps about 10 to 18 px on Reveal (older; an empty caption line). *Fix:* leave out the empty line.
12. **TV, `tv-opened-home`: "Hold More" almost touches the card's slanted edge** (about 7 px). *Fix:* 12 px between the hints, or "Reveal".
13. **iPhone, `phone-opened-home`: the button loses "on YouTube"** exactly when he has just used it. Room is the reason; acceptable.
14. **Windows, `desktop-team`: the header is about 500 px high with its right two thirds empty,** pushing the schedule down (older layout, made taller by the Last game block). *Fix:* Last game and Next side by side.

## Worth knowing

- The one-press promise depends on the owner's `YT_KEY` and on the TV's YouTube app taking the link; neither could be judged here.
- YouTube itself shows a video's title and length once it is open. Accepted; tell the owner once.

## What works

- "Highlights on YouTube" is the obvious first thing on Home, Games, the team page and the game page of every app, and has the focus on the TV's game page, Games and Home.
- It is looked up before he presses, a second press does no harm, and a slow answer says so (code).
- Spoiler safety holds in every picture of the hidden game: ENDED, records as of tip-off, no title, no length, and a warning before a search with "Not now" first.
- After watching, Reveal score is one step away and nothing shows by itself: the right balance.
- The hidden game page is calm and has no dead tabs. A failed lookup is told apart from "none found".
- The team page now says plainly which game the button is about; on Windows and iPhone the Last game / Next blocks read at a glance.
- The two-cut choice is clear with and without lengths, and each app shows it in its own way.
- Text is large enough for the sofa and stays inside the TV's safe area; the main touch targets on the iPhone are 44 pt.
