# Highlights: eighth independent design review (25 Dec 2026)

**TV 8.4, Windows 8.3, iPhone 8.3** (out of 10).

The main path is clear and safe on all three apps: one bright button that says where it goes, a plain question where a score could slip out, and
Reveal score beside it afterwards. No picture gives a hidden result away. There is no Must. What is left sits at the edges: a double click that
cancels itself, one menu without Reveal, and a hint that goes missing.

Judged from all 67 pictures, one by one, and the code. "(code)" means read, not seen happening. The scores were set before I opened review 7.
Not judged: YouTube really opening on a TV, PC or iPhone, and the wait there.

## What keeps each app from a higher score

- **TV 8.4:** on Home the way to the game's page loses its hint once the highlights were opened (4); Home answers a slow lookup differently from the
  other pages (5); the hidden game's page gives two of its four buttons to a full game this provider rarely has.
- **Windows 8.3:** a double click on a game card's play button can open nothing (1); the hidden game's page says "hidden" twice and leaves its lower half empty (6).
- **iPhone 8.3:** no Reveal score in the menu of Home's game cards (2); a late message can still cover the Reveal question (3); the same half-empty page (6).

## Must

None found.

## Should

1. **Windows: a second click on a game card's round play button cancels the highlights, silently** (code). While the video is looked up, any click on something without
   "Highlights" in its text counts as "he has moved on" (`app/tv/js/highlights.js`, `act` in `openHighlights`). The card's button is only an icon, and the nearest button is the whole card (`app/desktop/cards.js:35-36`),
   so the second click of a double click matches that rule and nothing opens. These cards aren't looked up ahead (`onlyHighlights`), so there is always a wait to fall into.
   *Fix:* remember the element that was pressed and ignore clicks on it, instead of reading its words.

2. **iPhone Home: holding a hidden game's card in "Tonight in the NBA" gives no Reveal score** (code, `app/phone/home.js:335`). Windows' menu for the same card has it (`app/desktop/home.js:374`), and so do the iPhone's own
   big card and NBA tab. *Fix:* add the same last row.

3. **iPhone: a check that ends while a question is open still puts its message over it** (code). Opening a sheet now takes a message away (`app/phone/ui.js:112`), but a check started just before can finish afterwards
   (`app/phone/nbagame.js`, `look`) and messages still sit above sheets (`phone.css:55`). It would cover the title of "Reveal Bulls at Bucks?".
   *Fix:* don't show that message while `sheetOpen()`; the card's "Checked at" line already has the answer.

## Minor

4. **TV Home, `tv-opened-home`: "Hold More" disappears exactly when it is needed.** Reveal score has taken Game page's place, so holding OK is the only way from here to the game's page, but the hint is left out on purpose
   (`app/tv/js/screens/home.js:313`). The NBA tab and the team's page show it in the same state. By the picture's measures it just fits, about 20 px of 1920 from the edge.
   *Fix:* show it, with slightly smaller gaps between the hints.
5. **TV Home: a slow lookup is announced at the bottom of the screen, not on the button** (code). The bright label there is a `.hf-pill` inside the card, which `sayFinding` doesn't recognise, so it falls back to the message.
   Everywhere else the button itself says "Finding…". *Fix:* let it find the pill's text too.
6. **Windows and iPhone, `*-hidden-gamepage`: "Score hidden", then "The score is hidden", then half a page of nothing.** The teams open their pages when pressed, but nothing shows it on the iPhone, and only an underline on
   hover does on Windows. The TV has "Bulls page" and "Bucks page". *Fix:* the same two links under the card, and a card title that says something new, such as "Watch the highlights first".
7. **The card menus differ in order and words.** TV: Highlights on YouTube, Game page, teams. Windows and iPhone: Highlights / On YouTube, teams, Game page (`app/tv/js/gamemenu.js:30`, `app/desktop/nba.js:253`,
   `app/phone/nba.js:225`). *Fix:* the TV's order everywhere; the game's own page is nearer to what he pressed.
8. **TV, `tv-opened-team`: the "Hold" key cap is squeezed under "Last game · at Kings"**, almost touching it, and the pair reads as one sentence. *Fix:* 4 px more between the lines, or both on one line.
9. **TV, `tv-opened-nba-hold`: the hold menu lies over the card with nothing dimmed**, cutting through the Bulls plate, the bright button and the day row. The menu with the two cuts dims the page. *Fix:* dim behind this one too.

Outside this feature (older, not counted): a crossed-out eye beside a record that is shown ("0-1") doesn't say "as of tip-off" on the TV's big card and on small cards; "All games" beside the same eye on Windows and iPhone doesn't say it is the shield;
on the iPhone's Home the word FINAL is much stronger than the score beside it (`phone-home`); the TV cuts "Mavericks" to "Maveri…"; "tap for Team stats" on Windows.

## Review 7's findings

| # | Finding | Now |
|---|---|---|
| 1 | iPhone: a message covers the Reveal question | **Mostly solved**: gone when the question opens. Still possible if the check ends later (finding 3) |
| 2 | TV: "Hold More" beside a button where it didn't work | **Solved** (code): Reveal score has the same hold menu, in the NBA tab and on the team's page |
| 3 | Windows, iPhone: the card's title and text don't belong together | **Solved**: the TV's sentence first, the provider's smaller and dimmer |
| 4 | "Finding…" far from the button | **Solved** on the game, NBA and team pages; TV Home still uses the message (finding 5) |
| 5 | TV: the check button grows | **Solved**: a fixed width |
| 6 | TV: the two cuts' menu over undimmed text, without "on YouTube" | **Solved** |
| 7 | Windows, iPhone Home: ⋯ without Reveal score | **Solved** for the big card. The iPhone's small cards still lack it (finding 2) |
| 8 | "No highlights" hard to read | **Solved** |
| 9 | The first-time note didn't say why the length matters | **Solved** |
| 10 | "hadn't added the full game at 21:27" | **Solved** |
| 11 | TV Home: "Reveal" | **Solved**: "Reveal score" |

## What works

- The same bright button leads on Home, Games, the team's page and the game's page, and has the focus on the TV.
- Spoilers: ENDED instead of FINAL, records from before the game, no lengths and no titles while hidden, and an honest note once that YouTube is outside the shield.
- Reveal always asks. The safe answer has the focus on the TV, and an answer that could show a score is never the bright one.
- "Finding…" on the button itself keeps its width, so nothing jumps.
- The failure questions differ by cause, and Try again leads only where it can help.
- On the iPhone the feature's buttons are 44 pt high and the questions sit within the thumb's reach.
