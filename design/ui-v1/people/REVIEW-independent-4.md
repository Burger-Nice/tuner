# Review: actors and directors (row of people + person's page)

Judged from the 50 pictures in /tmp/rev4 at full size, the code named in the brief, and the reference pictures of the rest of the app. All positions are CSS px (picture px / 2). No app was run.

## Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.1 | 8.3 | 8.0 |
| Clarity | 8.3 | 8.4 | 8.3 |
| Ease of use | 8.1 | 8.5 | 7.8 |
| Consistency with Rapt | 8.5 | 7.9 | 8.2 |
| Brand fit | 8.2 | 8.2 | 8.2 |
| Readability | 8.1 | 8.5 | 8.1 |
| States | 7.8 | 8.0 | 8.1 |
| Does what he asked | 9.0 | 9.0 | 9.0 |
| **Overall** | **8.2** | **8.3** | **8.2** |

**Total: 8.2**

The request is fully met on all three: people on the title page, one press to a short biography, one more to any film. There is no Must. What separates it from the best shipping apps is finish, and handling of long filmographies.

## What holds each app back

- **TV.** The faces are small for the space and the distance (80 px in a 140 px pitch), the heading line repeats what the focused card already says, and a long career is one row with one press per film. Biggest gains: T1 (larger faces, air for the ring), T2 (the echo line), T3 (a way to jump).
- **Windows.** The scrolled bar's chips are a different component from the chips they replace, the biography is cut although three more lines fit, and the grid does not fill a smaller window. Biggest gains: W1 and W2, both one-line changes.
- **iPhone.** Once scrolled, he can't change from Movies to Series without going all the way back up, and Known for shows a 3.5 px sliver of the next poster that looks like a clipping fault. Biggest gains: P1 and P2.

## Must

None found.

## Should

**T1. TV, 02-film-cast, 14-series-cast: faces small, ring tight under the heading.** Faces are 80 px (x 48-128, y 356-436) in a 140 px pitch, so 43% of the row's width is empty and a face is much smaller than the 124 px posters. The focused ring's top is at y 346.5, about 3.5 px under the heading's baseline (y 343); in 14 it is y 369 under 365.5. The written-out name in 03 (baseline y 343, x 219-497) ends above the left shoulder of the ring (x 463-557), about 5 px clear. Why: faces are the content, seen from the sofa. Fix: `WHO_Y` 322 to 312, rail offset 34 to 38 px, `.pp-tr .ph` 80 to 88 px, initials 26 px. The names then start 2 px lower than now (y 450) and the ring gets about 7 px under the heading, still clear of the cue at y 495. For series, use the same 38 px and 88 px; the slide already follows the row's height.

**T2. TV, 06, 11, 12: the line beside the heading repeats the card.** In 12 the heading reads "Series 10 Great News · 2017 · The Captain" (y 87) while the card under it says exactly "Great News / The Captain / 2017" (y 319-356), nothing cut. `person.js` `place()` always writes it; the spec says only for a title or part too long, and the cast row does obey that (`tooLong`). The count also runs into the title: "Movies 11 My Octopus Teacher" (11, x 124-136 to 148), a 12 px gap and nearly the same style. Why: it moves with every press, and says nothing new. Fix: in rows after the first, write it only when `tooLong` is true for the title or the part; in Known for (no year on the card) keep it. Give `.pn-now` a further `margin-left: 12px` after a count.

**T3. TV, 11-person-row2, code: no way to jump in a long filmography.** `filmography()` has no cap and each press moves one card (148 px). The test people have 11 films, which hides it; a working actor has 60 to 100. `person.js` handles no paging key, though the library, the guide and Home all use P+/P- (`lib.js` 421, `live.js` 458, `home.js` 699). Why: "movies they star in" is the point, and the older ones are the far end. Holding Right will help, but he can't see where he is. Fix: P+/P- (or a held Right) moves six cards at a time, and the focused position shows in the count ("Movies 14 of 86").

**T4. TV, 17-nothing-found: a dead end with nothing focused.** Two lines of text at y 230-255 and no `.fx` on the page, so no ring and every arrow does nothing. The app's rule is exactly one ring per screen (UI-SPEC 3.2). Fix: a `btn2` "Search for Ava Nobody" under the text, 14 px below like Try again in 18, focused on arrival. The same button in the Windows and iPhone cards.

**W1. Windows, desktop-person-small-window: the bar's chips are another design.** In the bar (y 65-99) the chosen chip is surface-3 with pink text and the others are filled and outlined; in the page (desktop-person-scrolled, y 130-164) the chosen one is surface-2 with chalk text and the others are bare. Cause: the plain style is on `.chips .chip` (desktop.css 1393-1395, 1452) and the bar's holder is `.pn-bc` without `chips`. Why: the control changes its look mid-scroll, and the bar's look is not the Windows app's. Fix: `<span class="pn-bc chips">`, keeping `padding: 0; flex-wrap: nowrap`.

**W2. Windows, desktop-person-top: the biography is cut with room to spare.** Four lines end at y 286; the photo ends at y 358. The 72 px between are empty, exactly three lines of 24 px. Why: an extra press to read what would have fitted, and a hole beside the portrait. Fix: `-webkit-line-clamp: 7` in `.pn-bio .tx`, and eight bars (one for the facts, seven for the text; `height: 186px`) in the loading page. Nothing below moves.

**W3. Windows, desktop-person-small-window: the grid leaves a wide empty strip.** At 1200 px the five 170 px columns end at x 986 while the page's edge is x 1144: 158 px empty on the right. `repeat(auto-fill, 170px)` can't stretch. Fix: `repeat(auto-fill, minmax(160px, 1fr))` with the 2:3 box following the width: six columns of about 165 px at 1200, seven of about 173 px at 1440. Known for may stay 170 px.

**P1. iPhone, phone-person-scrolled: no way to switch kind once scrolled.** The bar (y 0-48) has only the name; `.pn-bc { display: none }`. Windows has the chips there. With 80 films (27 rows of 234 px) Series is more than 6,000 px back up. Fix: a second 44 px line in the bar with the chips once they have scrolled past (`pastc` is already set), 34 px chips, 16 px side padding, scrolling sideways; bar height `--st + 92px`.

**P2. iPhone, phone-person-top: a sliver instead of a peek.** In Known for the fourth poster starts at x 389.5 of 393, so 3.5 px of it and the first strokes of its caption show (y 378-596). Why: it reads as a layout fault, not as "there is more". More like this on the title page has a good 24 px peek. Fix: in `.cards` only, posters 104 x 156 px with a 10 px gap: the fourth then starts at x 358 and shows 35 px. Keep the grid's 112 px.

**P3. iPhone (also TV and Windows, less), phone-person-top: another face behind the name.** The backdrop is a film still at 35% (y 0-320), and a clear stranger's face stands at about x 175-265, y 45-165, right behind "Mara Holt" and the birth date; in phone-died a head fills x 130-260. Which still it is, is test data, but `back` is simply the first Known for item with a picture, and such stills usually show the leads. Why: beside a portrait, a second face says "this is them"; facts still pass contrast (8:1 or more measured), so it's a meaning problem. Fix: iPhone `.pn-pic` opacity .35 to .18; TV `.pn-back` .4 to .28; Windows .5 to .35.

## Nit

- **N1. TV, 06 against 11: captions disagree.** Known for shows part only, the rows below part then year, Windows year then part. The focused line gives the missing year, so it is a trade for height. If T2 is done, keep one order (part, year) on TV and iPhone at least.
- **N2. iPhone, phone-person-scrolled: posters lose their outline in the grid.** Known for's posters have the 1 px border all round (outer edge x 15); in the grid only the bottom and corners remain, because `.lb-grid > * { overflow: hidden }` cuts the outside shadow. Fix: `[data-screen="person"] .lb-grid .poster { overflow: visible }`, as Windows already has.
- **N3. iPhone, phone-person-loading against phone-person-top: posters jump 6 px.** Skeleton posters start at y 372, real ones at y 378. Fix: `.pn-sk` top margin 61 to 67 px. Its first biography bar is also the short one (46%), so the paragraph looks upside down: make the first bar 100% in `.pn-lines.b`.
- **N4. iPhone, phone-person-scrolled: long titles can't be read.** "Popstar: Never …", "The Grand Bud…" at 112 px have no other place to be read but the hold menu. Fix: two lines for the title in this grid (`white-space: normal; -webkit-line-clamp: 2`).
- **N5. Windows, desktop-film-cast: parts don't share a line.** "Sergeant Pike" stands at y 574, the others at y 555, because one name takes two lines. The iPhone solved this. Acceptable; if touched, reserve two lines only when the row has a long name.
- **N6. Windows, desktop-nothing-found: small initials.** 40 px letters in a 180 x 270 tile (the iPhone has 40 px in 104 x 156). Fix: 64 px.

## What works; leave it

- The row's place: on a film it is on the first screen on all three, without scrolling, director first and in a brighter tone.
- The heading that says who is in it, and initials that sit quietly among photos.
- TV focus: the white ring on the round photo, the part brightening, the name written out when cut, entry on the first film with the biography one press up, and the biography sheet.
- Rows rising under the person's name on TV, and the dimmed backdrop.
- Known for first, then Movies / Series / Directed / Coming up; "Directed" first for a director; the plain heading when there is only one kind.
- Windows: hover, keyboard ring, play and menu on posters, More at the end of a fading line, the name bar.
- iPhone: facts one to a line, captions on a shared line, the biography opening in place.
- Error state: says what failed and offers Try again, focused on TV.
- Text contrast: parts and years measured 6:1 or better against the typical background where I sampled them (TV and iPhone).

## Couldn't judge

- Real photos (crop of faces, mixed quality), real biographies' length, real filmographies of 60 or more, and speed with them on the TV.
- Motion: the slide, the fade, scrolling, held keys. Pictures only.
- Without a TMDB key, a very long name on the person's page, and no biography: no current pictures.
- The iPhone's real status bar and Dynamic Island, and the page on the OLED itself.
- The TV pictures say "age 51" and the others "age 52" for the same birthday. The rule in `age()` is right for either side of 11 November, so I take it for a test clock; I did not prove it.
