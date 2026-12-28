# Actors and directors: independent design review (25 Dec 2026)

Positions are pixels in the picture file as delivered. TV and iPhone pictures are 2x (divide by 2 for CSS px). Windows positions are in a 2000 px wide view of the picture (multiply by 1.44 for the file).
How it was done: every picture was opened at least once. The pictures of the feature were compared closely; of the reference pictures, four were looked at again while scoring (the TV's card menu, the Windows library, the iPhone's Home and Library), so the consistency scores rest mostly on those and on the title pages.
No earlier review or score target was opened. The project's CLAUDE.md, which loads by itself, mentions a review bar, and SPEC.md says earlier reviews exist (no scores given). I disregarded both.

## 1. Scores (out of 10)

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.0 | 8.6 | 8.3 |
| Clarity | 7.9 | 8.6 | 8.4 |
| Ease of use | 8.1 | 8.7 | 8.4 |
| Consistency with Rapt | 8.6 | 8.6 | 8.6 |
| Brand fit | 8.3 | 8.3 | 8.4 |
| Readability | 8.2 | 8.5 | 8.1 |
| States | 8.0 | 8.2 | 8.0 |
| Does what he asked | 9.2 | 9.2 | 9.2 |
| **Overall** | **8.2** | **8.6** | **8.4** |

**Total: 8.4**

## 2. What holds each app back, and the one change that would raise it most

**TV.** The person page is dense, and the cost shows in small places: names with descenders are cut, the second heading crowds the row above, and the order control is hidden in a menu whose hint promises something else. Biggest gain: make "Hold OK" say what it does (S2). The cheapest visible gain is the cut name (S1).

**Windows.** The strongest of the three, with no real fault found. It is a very good standard layout and not a distinctive one: the backdrop is so faint that every person's page looks alike. Biggest gain: a little more picture on the right side, where no text stands (N4).

**iPhone.** Clear and well stacked. Long titles are cut early in the three-column grid, and two controls are quieter than they should be: Try again, and the order icon. Biggest gain: make Try again a button (S3).

## 3. Findings

### Must
None.

### Should

**S1. TV: letters that go below the line are cut off in a person's name.**
- Picture: `tv/21-person-half.png`, x 720-852, y 142. Also the y in `tv/20-nothing-found.png`, x 740-775.
- What: the bottom of the "g" in "Norgay" is sliced flat. Measured: about 40 px of letter in row 141, none in row 142, which is exactly the 44 px line box ending. The iPhone shows the same name whole.
- Why: it is the largest text on the page, on a 55" screen, and many real names have g, j, p or y (Joaquin Phoenix, Meryl Streep, Jake Gyllenhaal).
- Fix, in `people.css`: `.d-page>.pn-h>.t-display{padding-bottom:6px;margin-bottom:-6px}`. The app already does this for two-line film titles (`app.css` line 194). It covers the smaller size for long names too.

**S2. TV: "Hold OK · Top rated" does not do what it says.**
- Pictures: `tv/17-long-career.png`, x 1180-1450, y 176; then `tv/18-long-career-menu.png`.
- What: beside it, P+ and P- act at once. Holding OK opens the film's menu instead, with Play now focused and "Top rated first" last, four presses down.
- Why: he would expect the list to re-sort. If he presses OK again he starts a film.
- Fix: change the hint to `Hold OK  Menu, order`. Better: when the row is long, put the order item first in the menu under its own divider and leave the focus on Play now, so it is one press up. If the hint stays "Top rated", holding has to land on that item.

**S3. iPhone: Try again looks like a line of text.**
- Picture: `phone-person-half.png`, x 32-158, y 580.
- What: bold text with no outline, underline or icon, under a grey sentence. The full error page (`phone-person-error.png`, y 692) uses Rapt's pill for the same action.
- Why: it is the only way to get the biography back, and it reads as a caption.
- Fix: give it the `ghost sm` classes in `person.js` on the iPhone and drop the bare style in `phone.css` line 974, keeping a 44 px touch height. On Windows the same text sits at the end of its sentence and underlines on hover, so it can stay.

### Nit

**N1. TV: the second row's heading crowds the row above it.** `tv/06-person-top.png`, y 946-1048. The year ends about 28 px above "Movies", and "Movies" ends about 33 px above its own posters, so it sits as close to the wrong row as to the right one. Lower rows have clearly more air (`tv/11-person-row2.png`, y 712-787). Fix: `STEP` 298 to 304 in `person.js`; the posters still show at the bottom edge.

**N2. TV: Known for mixes films and series, and only the focused card says which.** `tv/06-person-top.png`, x 688-1530, y 946. Windows and iPhone write "2023 · Series". Fix: in the TV's `known` row, pass the year as `2023 · Series`, as `sub()` in the shared file does; it fits the 124 px card. The heading can then drop the word and keep the rating.

**N3. iPhone: the order in use is shown only by the icon's colour.** `phone-long-career.png` and `phone-long-career-top-rated.png`, x 726, y 48. White is Newest, pink is Top rated. The ratings under the posters help, and the sheet is clear. Fix: a small pink dot on the icon as well, as on the chosen chip.

**N4. Windows: the backdrop barely registers.** `desktop-person-top.png`, x 1300-2000, y 80-600. At 35% under a scrim it is close to plain. Fix: opacity .35 to .45 with the left part of the scrim unchanged; check a bright picture such as the one in `desktop-died.png`.

**N5. Windows and iPhone: "No movies or series found" offers nothing to press.** `desktop-nothing-found.png`, y 542-705; `phone-nothing-found.png`, y 480-747. The TV has Go back. Back is always on screen in both, so this is small. Fix: a `Search` button that opens Search with the name filled in.

## 4. What is good and should stay

- The cast is where he will look for it: visible on a film's page without scrolling on all three apps, director first, and the heading says who is in the row.
- The whole request in one press each: film, person, short biography, their films, film. The part played under every poster answers "who were they in that?".
- Known for first, then everything. It suits both a quick look and a long career.
- The TV's focus: a clear white ring round the photo, the focused card's text brighter, a cut title written out beside the heading, and the name kept on top in lower rows.
- P+ and P- naming the decade they go to, with "55 of 91". Few TV apps make a 91-film row this manageable.
- The check on films he has watched.
- Windows: the bar with name, chips and order once scrolled; Known for in line with the grid below; Play and the menu on hover, with their keys written in the menu.
- A series' line of faces under Play on Windows and iPhone, which solves the row being far below the episodes.
- The loading pages hold the final layout, with the name and photo already there.
- Error text in plain words that says what is missing. Initials for someone without a photo look intended.

## 5. What could not be judged from pictures

- Movement: the page sliding, focus speed, how fast the P keys feel, the iPhone's scrolling and holds.
- Real TMDB photos: whether the crop (centred, 20% from the top) suits real portraits, and how sharp they are on the 55" screen.
- Real biographies, very long names on the person page, and people with only one or two titles.
- The iPhone's status bar and notch: the pictures have none.
- Whether Back returns to the same card, and the page without a TMDB key: no picture shows either. The code handles both.
- The faint backdrop on his OLED in a dark room, where near-black steps look different.
- Tooltips on Windows for cut names and titles (in the code, not in a picture).
