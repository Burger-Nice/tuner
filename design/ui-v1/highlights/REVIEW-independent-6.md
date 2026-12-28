# Highlights: sixth independent design review (25 Dec 2026)

**TV 7.8, Windows 8.1, iPhone 8.2** (out of 10).

A clear, careful feature. The main action is obvious, no picture gives a hidden result away, and the failure states are told apart in plain words.
There is no Must. What is left is mostly on the TV, where the remote path has some weak spots, plus one message that is wrong for most of the time it can appear.

Judged from all 67 pictures, one by one, and the code. "(code)" means read, not seen happening. The scores were set before I opened review 5; reading the code for the
TV Home hint afterwards (finding 1) took 0.1 off the TV. Some background text mentions a wanted minimum score; I disregarded it.
Not judged: YouTube really opening on a TV, PC or iPhone. The three TV team page pictures show no focus ring anywhere, so I couldn't judge where the focus lands there.

## What keeps each app from a higher score

- **TV 7.8:** on Home, Right changes meaning without a label once he knows the hints (1); a hidden game's page puts its main button small in a corner, away from the card that has the attention (2);
  a finished check can pull the focus away (4); the hold hint and the menu differ between Home and the NBA tab (6, 7).
- **Windows 8.1:** the "No highlights yet" wording (3); a check that finds nothing barely answers (5); a hidden game's page is a centred top over a wide, left-aligned, mostly empty card (9); uneven menu rows (8).
- **iPhone 8.2:** the same wording and check answer (3, 5); uneven menu rows (8); Home says the same facts two and three times (10).

## Must

None found.

## Should

1. **TV Home: "→ Reveal" stops being shown, while Right still changes to it** (code). The key hints on a Home line disappear after five uses (`app/tv/js/rows.js:272`, counted for every game line together), and
   `app/tv/js/screens/home.js:311` hides the Right hint that way. After five presses of Right on game lines, opening a hidden game's highlights silently turns Right from "Game page" into "Reveal" (`home.js:272`).
   He is neither offered the reveal nor told why Right now asks a question. The question still protects the score.
   *Fix:* always show the Right hint when it says Reveal, or give Reveal its own counter.

2. **TV, `tv-hidden-gamepage`, `tv-opened-gamepage`: the main button is in the corner and the lesser ones are in the middle.** Highlights is a small button (36 px high) at the far right of the tab row. The big centred card
   talks about what the provider *doesn't* have, with three larger, equal buttons (44 px). From 3 m the eye lands on the card. After opening, Reveal is at the card's left end, diagonally across from Highlights.
   *Fix:* for a hidden game, put Highlights first in the card, full size and focused, with Reveal score beside it. Move Check now and Provider's videos, with their sentence, to a quieter row below.

3. **All three, `*-hidden-ask`: "No highlights yet. They're usually up a few hours after the game" is shown until 30 hours after tip-off** (`app/tv/js/highlights.js:115-117`). In the test the game tipped off 12 hours ago,
   so the few hours have passed and the sentence explains nothing. The app also can't tell "not up yet" from "our list isn't being updated": the Worker returns only `{ list }` (`worker/src/highlights.js`, `listHighlights`),
   with no key or after a failed YouTube request too.
   *Fix:* after about 8 hours say "Rapt hasn't found the NBA's video of this game." Have the Worker also send when it last read the channel; if that is hours old or missing, use the "Couldn't look" question.

4. **TV game page: a finished "Check now" takes the focus back** (code, `app/tv/js/screens/game.js:133`). When the check ends, focus goes to the card whatever he has done since. If he has moved up to Highlights, he is pulled
   down again. If he has opened the Reveal question, its ring disappears and his next press is only used to bring it back (`main.js:113`).
   *Fix:* move the focus only if it is still on Check now, or was lost in the redraw, and no question is open.

## Minor

5. **All three, `*-opened-checked`: a check that finds nothing answers only by changing the minute** (20:59 to 21:00), in the dimmer second line once the highlights were opened. Twice in the same minute, nothing changes but a flash of "Checking…".
   *Fix:* a short message, "Checked now: the full game isn't there yet."
6. **TV: the same hint in two styles.** Home has a key cap, "[Hold] More" (`tv-opened-home`); the big card has plain dim text, "Hold OK: more" (`tv-opened-nba`), and only after opening, though holding works before too (code). *Fix:* the key cap in both places.
7. **All three: "Open the game" in the card menus means the game's page.** Under "Highlights on YouTube" it can be read as playing the game, and the buttons say "Game page" (`*-card-menu`; `gamemenu.js:28`, `desktop/nba.js:253`).
   The TV's Home menu does say "Game page", and has Reveal second instead of last (`home.js:803-805`). *Fix:* "Game page" everywhere, and one order.
8. **Windows and iPhone, `*-card-menu`: the menu labels don't line up.** The rows with a crest start about 10 px (Windows) and 8 pt (iPhone) further right than Highlights, Open the game and Reveal. *Fix:* one fixed width for icon and crest.
9. **Windows, `desktop-hidden-gamepage`: the bottom half doesn't belong to the top half.** Teams, status and buttons are centred; the card below runs the full width with a short text and two small buttons at its left, then nothing. *Fix:* a centred card, about 700 px wide.
10. **iPhone, `phone-home`, `phone-hidden-home`: the same facts repeated.** The score or "Score hidden" is there three times on one screen, the records twice or more. *Fix:* drop the score and record lines from the card, as the picture above has them.
11. **TV and Windows, `*-opened-team`: once Reveal takes the second place, the team card has no way to the game's page** (code: no hold on the TV, no ⋯ on Windows; the iPhone's Last game line isn't a link either). The spec says the page stays one step away.
    The schedule tile below still opens it. *Fix:* make the "Last game" line open the page, and on the TV give the button the same hold menu as the Games card.
12. **"Reveal score" has the open eye on the game page and in menus, but not on Home, the NBA card or the team card** (Windows, iPhone). The TV's Home says only "Reveal". *Fix:* one form of the button.

Outside this feature (older, not counted): on the TV a record has only a small crossed-out eye where the other apps say "as of tip-off" (`tv-hidden-nba`); "All games" beside an eye on Windows and iPhone doesn't say it is the shield, as the TV does;
the TV cuts "Mavericks" to "Maveri…" (`tv-card-menu`).

## Review 5's findings

| # | Finding | Now |
|---|---|---|
| 1 | Windows: short messages never visible | **Solved**: `desktop-hidden-finding` shows it; `#toast` is out of the hidden part. Not seen over a playing picture |
| 2 | "Check now" gives no answer | **Mostly solved**: the sentence has the time; findings 4 and 5 are what's left |
| 3 | Reveal question wrong about other devices | **Solved**: one sentence, "on all your devices" when signed in (code) |
| 4 | "Pick from its videos"; sentence below its buttons | **Solved** |
| 5 | The brightest button is the risky one | **Solved**: both are outlined |
| 6 | Crossed-out eye on Reveal | **Solved** |
| 7 | "Opened" stays on the device | **Solved** the way it offered: said in the spec |
| 8 | iPhone Home drops "on YouTube" | **Unchanged**, accepted; I agree |
| 9 | iPhone hidden game page plain | **Solved**: it has the team colours. Still empty below, which is fine |
| 10 | Nothing said about YouTube's own page | **Solved**: a one-time note, with clear words |

## What works

- "Highlights on YouTube" says what it does and where it goes, and leads on every screen.
- Spoilers: ENDED instead of FINAL, records as of tip-off, no title and no length for a hidden game, "the main plays / more plays" for the two cuts.
- Safe defaults: "Not now" and "Keep hidden" have the focus on the TV, and a failed lookup leads with Try again.
- After opening, Rapt reveals nothing by itself, and Reveal score comes one step closer.
- A slow lookup says so, and opens nothing if he has moved on. Main buttons on the iPhone are 44 pt high.
