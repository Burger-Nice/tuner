# Highlights: ninth independent design review (25 Dec 2026)

**TV 8.4, Windows 8.1, iPhone 8.3** (out of 10).

- **TV 8.4** rests on a clear, spoiler-safe main path with the right focus everywhere, held back by a bright button that can lead to nothing although Rapt already knows it.
- **Windows 8.1** rests on the same path, minus a double-click that isn't handled, and small visible slips on the game's page.
- **iPhone 8.3** rests on well-placed sheets and large buttons, minus clipped letters and a game page mostly about something this provider rarely has.

Judged from all 67 pictures and the code. "(code)" means read, not seen happening. I had read review 8, with its scores, before setting mine.
Not judged: YouTube really opening on a TV, PC or iPhone, and the real waiting times.

## What holds each app back most

- **TV:** the button's promise before the video exists (1); the hidden game's page gives half its buttons to the provider (3); Home's hold menu looks unlike the NBA tab's (6).
- **Windows:** double-clicks (2); the promise (1); clipped letters (4) and a message left lit beside a question (5).
- **iPhone:** the promise (1); the card about the provider under a title about highlights (3); clipped letters (4).

## Must

None found. No picture shows a hidden game's score, winner, video title or video length.

## Should

1. **All three: "Highlights on YouTube" stays the big bright button when Rapt has already looked and found nothing** (code; the result is `*-hidden-ask`).
   `warm()` in `app/tv/js/highlights.js` looks the video up as soon as the button is drawn, but throws an empty answer away. In the hours after a game, exactly when he
   wants it, he presses the main button and gets "No highlights so far. Try again later." Nothing on the page said so, and nothing tells him when it changes. A game whose score shows goes to a YouTube search without a word.
   *Fix:* keep the empty answer with its time, and say it on the page: "Not up yet · checked 22:02" near the button. Look again every 10 minutes while the page is open, then remove the line.
   The button can stay; after 30 hours the line reads "No NBA video found".

2. **Windows: a double-click on Highlights misbehaves** (code). The lookup is often finished before the second click, so `busy` is already off.
   - The video opens at once: the second click opens it again, in a second browser tab. On a game card's round ▶, the `dblclick` handler (`desktop/home.js:469`, `desktop/nba.js:235`) can add a third.
   - A question opens first: the second press lands on the dimmed page beside it, and that closes it (`desktop/ui.js`, `mountFloat`, `mousedown` on the scrim). The question flashes and is gone.

   *Fix:* ignore another press for the same game for about 800 ms after opening, let the scrim ignore presses in its first 400 ms, and skip `dblclick` when it came from a round button.

3. **All three, `*-hidden-gamepage`, `*-opened-gamepage`: the card says "Watch the highlights first", but what follows is about something else.** Its small text and both its buttons (Check now, Provider's videos)
   are about a full game from a provider that keeps no recordings. On Windows and iPhone the Highlights button isn't even in that card, so the title points at the wrong buttons.
   "Doesn't have the full game yet" and "Rapt checks until Mon" also sound as if it is coming.
   *Fix:* put the title and its sentence directly with the Highlights and Reveal buttons. Make the provider a separate, quieter row called "Full game", with "Not at your provider. Rapt keeps looking until Mon." and one button, "Check now"; Provider's videos can go behind it.

4. **Windows and iPhone, `desktop-hidden-gamepage`, `phone-hidden-gamepage`: the "g" in "Bulls page" and "Bucks page" is cut off at the bottom.** Easy to see at normal size on both.
   The label has a line height of 1 and hides what sticks out (`.ghost`, `.ellipsis`). *Fix:* `line-height: 20px` on `.gm-teams .ellipsis`; the same label is used under the box score.

## Minor

5. **Windows, `desktop-opened-reveal-ask`: "The full game isn't there yet" stays fully lit below the Reveal question**, brighter than the dimmed page. The iPhone now hides it; Windows has neither guard
   (`desktop/nbagame.js:211`, `desktop/ui.js` `sheet`). The card already says "Checked at 22:03". *Fix:* the iPhone's two rules.
6. **TV Home: holding OK opens the game menu without a title or a dimmed page** (code, `screens/home.js`, `lineHold`). The same menu in the NBA tab has both (`tv-opened-nba-hold`).
   *Fix:* pass `{ title: gameName(g), scrim: true }`.
7. **TV, `tv-card-menu`, `tv-hidden-card-menu`: the menu on small cards lies over other games with nothing dimmed**, so cut words ("FINAL", "Prime Video", a stray "s") stick out around it. *Fix:* dim here too; one rule for every game menu.
8. **TV, `tv-opened-checked`: the button's label becomes "Not there yet".** A button should say what it does; the sentence beside it already gives the answer and the time. *Fix:* keep "Check now" and light the sentence up for a moment.
9. **Windows, `desktop-two-cuts`: where the menu opens depends on how long the lookup took** (code, `desktop/ui.js`, `fresh()`): at the pointer within 1.2 s, in the middle of the window after that. *Fix:* always open it under the button.
10. **Windows and iPhone, `*-hidden-gamepage`: the crossed-out eye beside "Watch the highlights first"** means "hidden" everywhere else, and "Score hidden" with the same eye is just above. *Fix:* no icon in this card.
11. **iPhone Home, `phone-opened-home`: "Highlights on YouTube" shortens to "Highlights" once Reveal score is beside it**, while the NBA tab and the game's page fit both. *Fix:* shrink the ⋯ or the gaps, or put Reveal on its own line.
12. **The menus' words still differ:** one line on the TV, "Highlights" over a small "On YouTube" on Windows and iPhone; and "Bulls at Bucks" is in capitals in one TV menu and not in the other. *Fix:* "Highlights on YouTube" on one line everywhere, and one title style.
13. **TV, `tv-hidden-nba`: "Score hidden" is there twice on one card**, with two more crossed-out eyes and the shield note above. *Fix:* the green side can carry the date, as the middle already says it.

Outside this feature (older, not counted): a crossed-out eye beside a record that is shown ("0-1") on the TV's big card and on small cards; the TV cuts "Mavericks" to "Maveri…"; on the iPhone's Home FINAL is much stronger than the score;
a finished game's Team stats lists "Team fouls this quarter" and "Timeouts left". The team page's "Fri, vs Bulls" beside "Last game at Kings" is the test's data.

## Review 8's findings

| # | Finding | Now |
|---|---|---|
| 1 | Windows: a second click on a card's ▶ cancels silently | **Solved** (code): the pressed button is remembered. The double click has other faults (2) |
| 2 | iPhone Home: no Reveal score when holding a small card | **Solved** (code) |
| 3 | iPhone: a late message over the question | **Solved** (code). Windows still leaves its message up (5) |
| 4 | TV Home: "Hold More" goes missing | **Solved**, seen in `tv-opened-home` |
| 5 | TV Home: a slow lookup isn't said on the button | **Solved** (code); no picture of it |
| 6 | Hidden page says "hidden" twice, no visible way to the teams | **Mostly**: new title and team buttons, but their letters are clipped (4), the eye repeats (10), and the iPhone's lower half is still empty |
| 7 | Menus differ in order and words | **Partly**: the order is the same, the words aren't (12) |
| 8 | TV team page: "Hold" squeezed under the line above | **Solved** |
| 9 | TV: hold menu over an undimmed card | **Solved** on the big card. Not on Home (6) or small cards (7) |

## What works

- One bright button, in the same place and with the same words on Home, Games, the team's page and the game's page. On the TV it has the focus, and its ring is easy to see from the sofa.
- Spoilers: ENDED instead of FINAL, records "as of tip-off", "the main plays / more plays" instead of minutes, and an honest note, once, that YouTube is outside the shield.
- Reveal always asks. The safe answer has the focus on the TV, and an answer that could show a score is never the bright one.
- "Finding…" on the button itself, without a jump in width.
- The questions differ by cause, and Try again leads only when Rapt couldn't reach its list.
- iPhone: questions and menus sit at the thumb, with 44 pt buttons.
- Reveal score moves up beside Highlights once they have been opened, and the way to the game's page stays visible on the TV.
