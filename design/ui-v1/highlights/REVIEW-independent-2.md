# Highlights: second independent design review (25 Dec 2026)

**Overall 7.3 / 10.** TV **7.5**, Windows **7.5**, iPhone **7**.

On Home, the NBA tab's Games and the game page, the right button now leads, says where it goes, and works in one press.
What holds it back: your team's own page was missed and still sends him to dead ends, and one route to an unasked Reveal is left on the TV.

Judged from all 33 screenshots and the code; nothing was run. Points marked (code) were read, not seen. Not seen by anyone yet:
YouTube opening on the real devices, the "Finding the highlights…" message, and a *hidden* game's card menu (the pictured one shows its score).
"Older" means it was there before this feature.

## The first review's findings

| # | Finding | Now |
|---|---|---|
| 1 | Search opens unwarned for a hidden game | **Solved.** All three ask first; "Not now" has the focus on the TV and Windows |
| 2 | TV: Down then OK reveals the score | **Partly.** Down lands on Look again, but not while the replay lookup runs (new 1). Reveal still has no question |
| 3 | TV Home had no Highlights | **Solved.** It is OK on the line, and in the hold menu |
| 4 | Nothing says "YouTube" | **Solved** on every main button and menu |
| 5 | Wrong button primary in the NBA tab | **Solved** in Games. Not on the team's page (new 2) |
| 6 | TV caption crushed to "N / r." | **Solved** in these shots; the caption is dropped when there are three buttons (code) |
| 7 | TV: four presses to the main button | **Solved.** It has the focus on entry |
| 8 | Replay controls that can't work | **Partly.** Gone from Games, Home and the game page; still on the team's page and in Windows' Ctrl K (new 2, 3) |
| 9 | A slow answer acts after he moved on | **Partly.** Dropped on another screen, and the message now stays. Moves within one screen aren't noticed (new 9). The wait is still up to 5 s |
| 10 | TV film icon reads as a list | **Solved** (play) |
| 11 | Icons drift | **Solved** |
| 12 | Two-cut menu: vague labels, no title, covers the button | **Mostly.** It has a title, sits below the button and shows lengths. The first row is still just "Highlights" (new 12) |
| 13 | TV focus ring reaches x 917 | **Not solved.** Same in `tv-gamepage` and `tv-hidden-gamepage` (new 11) |
| 14 | iPhone Home menu order | **Solved** (code) |
| 15 | Older things in passing | **Partly.** The TV card's buttons now fit; its last line is still cut. The clipped "L", the raised eye icons, "11 games" past the margin and the double Reveal remain |

## New findings

### Must

1. **TV, hidden game page while a replay is being looked up: Down, OK still reveals the score** (code, `screens/game.js`).
   In that state the card says "Looking for a replay of it…" and Reveal is its only button. `data-entry` excludes Reveal, finds
   nothing, and `pickIn` falls back to the nearest button: Reveal. It acts at once and for good. The lookup waits for the
   channel and movie lists, so after a cold start this can last seconds, and Highlights now has the focus right above it.
   *Fix:* put this page's Reveal behind the `confirmMenu` question Home already uses ("Reveal Bulls at Bucks?", "Keep hidden" focused).
   That also covers every other route to it.

2. **All three, your team's page (the "Bucks" pill beside Games): no Highlights, and the dead end is still there** (code;
   `tv/js/nba/team.js`, `phone/nbateam.js`, `desktop/nbateam.js`, `heroParts`; not in the screenshots). For last night's hidden game its
   big card says "Game page", "Pick the channel" and "No replay found". On Windows and iPhone, Pick the channel opens the Replays tab this
   feature removed, so he lands on Summary with no explanation. A shown final has only "Box score". The menus on the game tiles have no Highlights either.
   This is the page a one-team fan uses most, and it contradicts Games one pill away.
   *Fix:* same rule as Games: `highlightsLead` → "Highlights on YouTube" first and primary, Game page / Box score second, no
   Pick the channel, no "No replay found". Add the Highlights row to the three tile menus.

### Should

3. **Windows, Ctrl K: "Watch Bulls at Bucks from tip-off · The replay from the start"** is offered for every finished game (code,
   `palette.js` `gameRows`; older, now contradicting). For him it ends in no replay, and Highlights can't be found there.
   *Fix:* for a final show it only when `canReplay(g)`; add "Highlights of Bulls at Bucks · On YouTube".

4. **TV, `tv-hidden-gamepage`: Look again throws the focus to the Bulls tab** (code). When it finishes, the page focuses `.cu-state .btn`.
   With Pick the channel removed the card has only `.btn2` buttons, so it falls back to the first tab. New with this feature.
   *Fix:* focus `.cu-state .btn, .cu-state [data-act="look"]`, and only if the focus is still in the card.

5. **TV, `tv-nba`: "Box score" doesn't take him to the box score** (code). `hub.js` opens the page without a tab, so the focus goes
   to Highlights again, the button he just passed over. The comment in `game.js` says "from Box score: its tab". It costs an extra
   Down before he can scroll. *Fix:* pass your team's side as `tab` for `box`.

6. **TV, `tv-gamepage`: nothing says the table scrolls.** "▼ scroll" is removed whenever Highlights leads, and the first Down only moves
   to the tabs. *Fix:* keep the hint where there is room (there are 280 px between Team stats and the button), or fade the table's bottom edge.

7. **TV, `tv-hidden-gamepage`: the card is still a replay card, and its last line is cut in half at y 513.** "Looked at 17:59 in 7 NBA videos"
   can't be scrolled to (code). The biggest words on the page are "No replay of this game yet", for a man who has highlights.
   (Card older; the cut was reported before.) *Fix:* when Highlights leads: title "The score is hidden", one line "A full game may still turn up in
   Movies: Rapt looks until Sun", the three buttons, no "Looked at" line, no 56 px icon. It then fits. Use the same words on Windows and iPhone.

8. **All three: after watching, the game is still hidden everywhere** (code). A replay counts as seen at its final buzzer; highlights don't,
   and nothing offers it. He knows the result, yet Home, standings and news stay covered until he finds Reveal.
   *Fix:* the first time he comes back after opening a hidden game's exact video, ask once: "Seen the highlights? Show the score" with "Keep hidden"
   focused. Never by itself.

9. **All three: moving within a screen doesn't cancel the lookup** (code). On the TV `here()` compares only the screen's name, so within 5 s another
   line on Home, another NBA section or another game's page still counts as "here", and YouTube can open over it.
   *Fix:* also compare the game (page id, or the focused line / card), or drop the request at the next key press. Better: look the video up when
   the card or page is shown, so the press is instant.

10. **iPhone, `phone-hidden-home`, `phone-home`: Home is worded differently from everything else.**
    - The button says "Highlights" and "On YouTube" floats at the end of the facts line, where it reads as if the *game* were on YouTube.
    - The chip says "FINAL" beside "Ended · Score hidden"; TV and Windows say "ENDED".
    - `phone-home`: "0-2 · as of tip-off" under the crest is false. That is the record after the game (older).

    *Fix:* "Highlights on YouTube" as a full-width button with Game page and ⋯ under it, or drop "On YouTube" from the facts;
    "ENDED" when hidden; "as of tip-off" only when the score is hidden.

### Minor

11. **TV, `tv-gamepage`, `tv-hidden-gamepage`: the focus ring ends at x 917**, 5 px outside the safe area. *Fix:* 6 px margin on the right of the last button.
12. **All, `*-two-cuts`: "Highlights" / "Extended highlights".** For a hidden game nothing tells them apart but one word.
    *Fix:* "Short" and "Extended"; the title already says the rest. On the TV make the title "Highlights on YouTube".
13. **TV, `tv-nba`, `tv-hidden-nba`: the focused button's ring almost touches the next button** (3 px). In `tv-hidden-ask` it is 4 px.
    *Fix:* scale this wide button from its left edge less, or add 8 px between them.
14. **TV, `tv-hidden-home`: "Hold Reveal" runs to about 5 px from the slanted edge**, and hold doesn't reveal: it opens a menu with Highlights first.
    *Fix:* "Hold More", as in `tv-home`.
15. **Windows and iPhone, `desktop-home`, `phone-home`: "Game night" over last night's final**; the TV says "Last night". On Windows both stand
    in the same card (older). *Fix:* the TV's 6-hour rule.
16. **`tv-nba`, `phone-nba` say "Box score", `desktop-nba` says "Game page"** for the same second button (older). *Fix:* "Box score" on all three when the score shows.
17. **All: a failed lookup says "No highlights found yet"** (code). Without a connection or an answer that isn't true.
    *Fix:* "Couldn't look for the highlights", with Try again beside Not now and Search YouTube.
18. **TV, card menu: no title, and Reveal only when a replay exists** (code, `gamemenu.js`), so he never gets it. Windows and iPhone have both (older).
    *Fix:* use the new `title` option with the game's name, and add the Reveal row for any hidden game.
19. **Older, still there:** the raised eye icon (`desktop-hidden-nba`, `phone-hidden-nba`), the date cut to "L" and "11 games" past the margin (`phone-hidden-nba`),
    Reveal twice (`desktop-hidden-gamepage`, `phone-hidden-gamepage`), and the empty band under the buttons on the big card (`desktop-nba`).

## Worth knowing

A known video of a hidden game opens without a warning. YouTube itself then shows the length (a long one hints at overtime) and other videos.
The spec says so openly, and it is a fair trade for one press, but the owner should be told once.

## What works

- One press from Home, Games and the game page, with the same words almost everywhere. On the TV the button has the focus on all three.
- The label says what he gets and that it leaves Rapt, and is easy to read from the sofa.
- The question before a search is short and honest, with "Not now" focused on the TV and Windows (code).
- No title anywhere; lengths appear only when the score shows. No result was visible for the hidden game in any shot.
- Removing Rewatch, From tip-off, Pick the channel and the Replays tab makes the game page calm. When a replay exists it still leads (code).
- The TV's two-cut menu opens under its button, inside the safe area.
- Rapt doesn't act on an answer after he has left the screen, and always offers a way on when the video isn't known.
