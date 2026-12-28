# Highlights: third independent design review (25 Dec 2026)

**Overall 7.8 / 10.** TV **7.8**, Windows **7.8**, iPhone **7.7**.

The right button now leads on Home, Games, your team's page and the game page of all three apps, with the same words, and no shot of the
hidden game gives its result away. What holds it back is what happens after the press: while the video is being looked up, a second press
or a long one cancels it without a word.

Judged from all 39 screenshots and the code; nothing was run. "(code)" means read, not seen. Not seen: YouTube opening on a real device,
"Finding the highlights…", "Couldn't look for the highlights", and a *hidden* game's card menu (the pictured game shows its score).
"Older" means it was there before this feature. TV measures are in canvas px (960x540).

## The second review's findings

| # | Finding | Now |
|---|---|---|
| 1 | TV: Down, OK reveals the score | **Solved** (code). The game page's Reveal asks first |
| 2 | Your team's page: no Highlights, dead ends | **Solved** on all three, tile menus too (code). Which game it means is unclear (new 2) |
| 3 | Windows, Ctrl K offers a replay that isn't there | **Solved** (code), and Highlights is there |
| 4 | TV: Look again throws the focus to a tab | **Mostly** (code). It returns to Look again, but also pulls the focus back if he has moved on meanwhile |
| 5 | TV: Box score doesn't open the box score | **Solved** (code) |
| 6 | TV: nothing says the table scrolls | **Partly.** The hint is back, but Down from Highlights goes to the tabs first (new 6) |
| 7 | Hidden card is a replay card, last line cut | **Solved.** Short, the same words on all three, ends at y 426 on the TV |
| 8 | Still hidden after watching | **Not changed**, on purpose (new 4) |
| 9 | Moving on doesn't cancel the lookup | **Solved, but overdone** (new 1). It is still looked up only at the press |
| 10 | iPhone Home worded differently | **Solved**: button, ENDED, "as of tip-off" |
| 11 | TV focus ring outside the safe area | **Solved** (ends at x 911) |
| 12 | Two cuts told apart by one word | **Not solved** (new 7) |
| 13 | TV focus ring almost touches the next button | **Not solved** (3 px in `tv-nba`, 4 px in `tv-hidden-ask`; new 6) |
| 14 | TV Home: "Hold Reveal" | **Solved** ("Hold More") |
| 15 | "Game night" over last night's final | **Not solved** on Windows and iPhone (new 5) |
| 16 | Box score / Game page | **Solved** in the NBA tab |
| 17 | A failed lookup says "none found" | **Mostly** (code). The words are right; there is no Try again |
| 18 | TV card menu: no title, no Reveal | **Solved** (title seen, Reveal in the code). That Reveal doesn't ask (new 3) |
| 19 | Older leftovers | **Not solved** (new 10) |

## New findings

### Must

1. **All three: pressing twice, or holding, cancels Highlights silently** (code, `highlights.js` `openHighlights`).
   While it looks, any key press or touch counts as "he has gone on to something else". So:
   - an impatient second OK, click or tap on the same button cancels the first, and is itself ignored because the lookup is busy;
   - a double-click on Windows does the same if the answer isn't already there;
   - on the TV, OK held for half a second can do it: `main.js` says a TV doesn't always mark a held key's repeats, and this listener
     sits on `window`, ahead of the code there that drops them;
   - on the iPhone, a touch anywhere, even a small scroll, does it.

   After that nothing opens; at most the "Finding…" message disappears. It is likeliest exactly when the lookup is slow, and it looks as if the main button is broken.
   *Fix:* cancel only on real leaving: another page, another game, a sheet opened, Back, or the focus on another item. OK / Enter / a tap on the
   same button never cancels. Better still, look the video up when the button is shown, so the press is instant.

### Should

2. **All three, your team's page (`*-team`, `*-hidden-team`): nothing says which game the highlights are of.**
   On Windows and iPhone the button is directly under "NEXT · SAT NIGHT 03:30, at Clippers", a game not yet played. The line beside or under it says
   only "Final · W 123–112" or "Score hidden". On the TV the next game is on the right, but the last one isn't named either when the score shows.
   *Fix:* name it: "Last game · Fri, at Kings · W 123–112" and "Last game · Fri, vs Bulls · Score hidden". On Windows and iPhone put the buttons
   and that line above "Next", or give them a "LAST GAME" label.

3. **TV: Reveal in the card menu and the team page's tile menu acts at once** (code, `gamemenu.js`, `nba/team.js`). Home's menu and the game page ask first,
   and so do Windows and iPhone everywhere. It can't be undone. The row is new in the card menu when there is no replay; the tile's is older.
   *Fix:* the same question, "Keep hidden" focused (`reveal()` already has `data-confirm` for it).

4. **All three: after the highlights he comes back to a covered game, and nothing helps him on** (known decision). Not revealing by itself is right.
   But for this owner highlights are the *only* way to have seen a game, so every game ends in hunting for Reveal: on the TV it isn't on
   the big card, and is Down and two to the right on the game page.
   *Fix:* still never by itself. For a hidden game whose exact video he opened, show "Show the score" as the second button on the big card, asking first.

5. **Windows and iPhone, `desktop-home`, `phone-home`: "Game night" (and "Tonight" on Windows) over a game that ended;** the TV says "Last night" for the
   same game, and so do both apps when it is hidden. Older, reported twice; it now sits right above "Highlights". *Fix:* the TV's 6-hour rule in both `home.js`.

6. **TV, `tv-gamepage`: "▼ scroll" is squeezed against the focused button and isn't true there.** It ends 2 px from the focus ring, and Down from
   Highlights moves to the tabs; only the next Down scrolls. The same crowding is in `tv-nba` / `tv-hidden-nba` (3 px between the ring and the next
   button) and `tv-hidden-ask` (4 px).
   *Fix:* put the hint after the tabs, on the left, and let the first Down both focus the tab and scroll. Give wide focused buttons 8 px more air, or scale them less.

7. **All three, `*-hidden-two-cuts`: "Highlights" / "Extended highlights".** With the lengths rightly gone, he can't tell what he is choosing.
   *Fix:* "Short" and "Extended" under "Highlights on YouTube", or fixed text that gives nothing away: "The main plays" and "More of the game". The TV's title also lacks
   the game, which the others name.

8. **All three, `*-hidden-gamepage`: the card's words mislead.** "A full game may still reach Movies" sends him to a tab that shows only the add-on library,
   never the provider's videos. "Choose a video", right by "Highlights on YouTube", sounds like choosing a highlights video.
   (The words are older, but they are now nearly all the card says.)
   *Fix:* "Your provider may still add the full game. Rapt looks until Mon." and "Find the full game".

### Minor

9. **All, `*-hidden-ask`: "No highlights found yet" doesn't say when to try again,** and after a failed lookup there is no Try again (code). For a game more than
   30 days old "yet" is wrong: Rapt doesn't even look.
   *Fix:* "They usually come a few hours after the game"; Try again after a failure; "Rapt keeps videos for 30 days" for old games.
10. **Older, still there:** the raised eye icon by "All games", "Score hidden" and the records (`desktop-hidden-nba`, `phone-hidden-nba`); "11 games" past the right margin
    (`phone-nba`); Reveal twice on one page (`desktop-hidden-gamepage`, `phone-hidden-gamepage`); the empty band under the buttons (`desktop-nba`).
11. **`phone-nba`: the scores hang below the team names** and 125 almost touches the buttons (older). *Fix:* centre each score on its team's row.
12. **Windows, `desktop-hidden-home`: the records "0-1" don't say "as of tip-off"**; TV and iPhone do (older). *Fix:* add it.
13. **iPhone Home, `phone-home`, `phone-hidden-home`: the game page is only behind ⋯** in the card, and nothing says so. Acceptable for space.
    *Fix:* let a tap on the game's name open its page.
14. **TV and Windows / iPhone hidden game page: the tabs do nothing** ("Bulls", "Bucks", "Team stats"; "Summary", "Box score"): every one shows the same card (older).
    On the TV they are extra stops for the remote. *Fix:* leave them out while the score is hidden.
15. **All, cold start** (code): until the channel list is loaded Rapt assumes there are recordings, so the button can start as "Game page" and turn into
    "Highlights on YouTube" under his thumb. *Fix:* remember the last answer on the device.

## Worth knowing

- Until the owner's `YT_KEY` is in place, no video is ever known: every hidden game asks, and every other one opens a search. The one-press promise depends on it.
- A known video of a hidden game opens without a warning. YouTube itself shows its length, which can hint at overtime. A fair trade; tell the owner once.

## What works

- One press from Home, Games, the team page and the game page. On the TV the button has the focus in Home's line, Games and the game page.
- "Highlights on YouTube" says what he gets and that he leaves Rapt, and reads easily from the sofa. All of it is inside the safe area.
- The dead ends are gone: no Rewatch, Pick the channel, From tip-off or Replays tab for a finished game that can't have one. A replay, when there is one, still leads (code).
- The hidden game page is calm: one bright button, one short card. Down lands on Look again, never on Reveal.
- Spoilers: no title anywhere, no length while hidden, ENDED instead of FINAL, records as of tip-off on TV and iPhone.
- The question before a search is short and honest, with "Not now" focused on the TV. A failed lookup now says so.
- The two-cut menu opens under its button on the TV, as a sheet on the iPhone, and as a dialog on Windows: each app's own way.
