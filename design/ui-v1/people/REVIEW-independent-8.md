# Actors and directors: independent design review

Judged from the 19 TV, 21 Windows and 18 iPhone pictures, the reference pictures of the rest of the app, and the code where a picture left a question. Pixels are CSS px on each app's own canvas (TV 960x540, Windows 1440x900, iPhone 393x852).

## 1. Scores (out of 10)

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.2 | 8.3 | 8.3 |
| Clarity | 8.5 | 8.4 | 8.2 |
| Ease of use | 8.2 | 8.1 | 7.8 |
| Consistency with Rapt | 8.6 | 8.4 | 8.6 |
| Brand fit | 8.3 | 8.1 | 8.3 |
| Readability | 8.4 | 8.6 | 8.1 |
| States | 8.6 | 8.2 | 8.2 |
| Does what he asked | 9.0 | 8.7 | 8.5 |
| **Overall** | **8.5** | **8.3** | **8.2** |

**Total: 8.3.** No Must, two Shoulds, seven Nits.

## 2. What holds each app back

**TV.** The top of a person's page is packed: photo, biography, a full poster row with three caption lines and the next heading leave 10-12 px between blocks. A very long career is one row of up to 91 posters, in date order only.
*The change that would raise it most:* give the long Movies row the Top rated order that Windows and iPhone already have (S2).

**Windows.** A film is excellent: the faces are on the first screen. A series is not: they come after every episode, with nothing at the top to say so.
*The change that would raise it most:* bring a series' people within reach (S1).

**iPhone.** The same fault, and worse, because episodes stand one to a line.
*The change that would raise it most:* S1.

## 3. Findings

### Must
None.

### Should

**S1. Windows and iPhone: a series' people are buried under its episodes.**
- Pictures: `desktop-series-top`, `phone-series-top` (no trace of them), against `desktop-series-cast`, `phone-series-cast`.
- Where: on the iPhone, episode 1 starts at y 575 and each takes 84 px, so with 8 episodes the row starts near y 1250, about one and a half screens down. A 22-episode season puts it near y 2425, almost three screens down. On Windows the 8 episodes already push it off the first screen; each further pair adds 112 px.
- Why: he asked to press a title and see who is in it. For a series he has to know to scroll past a whole season. The TV handles this well with its "Creator and cast" line at the bottom of the first screen (`tv/13`).
- Fix: when a season has more than 6 episodes, show 6 (starting at the one he is on) and a "All 22 episodes" button that opens the rest in place. The people then always follow at a fixed, short distance. If folding episodes is unwelcome, add a "Creator and cast" text button at the right of the season chips' line that scrolls to the row.

**S2. TV: no Top rated order for a long list.**
- Picture: `tv/17-long-career`, heading line, y 77-99 ("55 of 91", P+ Newer, P- Older).
- Why: Windows and iPhone offer Newest / Top rated over 24 titles. The TV, his main screen and the slowest to browse, does not. Known for gives 12; after that, finding a good older film means walking the row by date.
- Fix: for a row over 24 titles, add "Order: Newest / Top rated" to the menu that holding OK on a poster opens, using the existing `top` value. In that order show the rating after the year ("2009 · ★ 7.9"), make P+ / P- move six cards, and change their labels from Newer / Older to Back / On.

### Nit

**N1. Windows: the row arrow sits 20 px too low.** `desktop-film-cast-hover` (arrow centre y 498, faces' centre y 478), `desktop-person-hover` (y 580 against 560). It covers half the initials "OL". Cause: `app/desktop/main.js` line 310 reads the height of the first `.ra`, the left arrow, after `ends(row)` has hidden it, so it is 0. Fix: use `20` in place of `ra.offsetHeight / 2`.

**N2. TV: the top of the page is tight.** `tv/06`: the photo ends at y 183 and "Known for" begins at about y 195; the year ends at about y 479 and "Movies" begins at about y 492. Fix: photo 96x144 in place of 104x156. That gives the first heading 24 px without moving a row.

**N3. Windows and iPhone: Known for mixes films and series without saying which.** `desktop-person-top`, `phone-person-top` (Narcos and The Last of Us beside Heat). The TV says it for the focused card. Fix: in that row only, start a series' year line with "Series · ".

**N4. iPhone: once scrolled, the order is only an icon.** `phone-long-career`, top right (y 24). Nothing says Newest until the sheet is opened. In Top rated the stars give it away. Fix: put the current order in the button's `aria-label`, and tint the icon `--a-pink-text` when it is not Newest.

**N5. TV: "Newer" / "Older" does not say how far a press goes.** `tv/17`, x 742-912. The keys jump a decade. Fix: name the target, "P+ 2010s", "P- 1990s".

**N6. iPhone: no "Play now" in the poster menu.** `phone-person-menu` has Details, Save, Not interested; TV and Windows start with Play now. Fix: add it if the iPhone's title page can expose the same action; otherwise leave it.

**N7. iPhone: the empty message breaks inside the name.** `phone-nothing-found`, y 262-310: "found for Ava / Nobody". Fix: `text-wrap: balance` on `.state b`, and a no-break space in the name.

## 4. Good, and should stay

- The flow is exactly what he described: title, faces, person, short description, their films, and any film opens as usual.
- "Director and cast" as a heading, the director first with a brighter role line. It answers "who directed it" at a glance.
- On the TV, a film's faces are on the first screen, under the buttons, without pushing Play around.
- The focus ring round the face on TV, and the clear difference between hover and keyboard focus on Windows.
- The TV writes a cut-off name or title out in full beside the heading instead of scrolling text.
- The biography is short by default. "More" appears only when there is more. The TV opens a readable sheet; Windows and iPhone open it in place.
- Known for first, then complete lists with counts. Parts and years under each poster. The check on watched films.
- The bar on Windows and iPhone that keeps the name, the chips and the order while scrolling.
- "55 of 91" on the TV's long row.
- Loading shows the name and photo at once, with shapes where the content lands. The error says what failed and offers Try again. Initials stand in for a missing photo.
- One grid: Known for and the list under it share columns on Windows.

## 5. Could not be judged from pictures

- Movement: the TV page's slide, the fades, scrolling and how fast focus follows a held key.
- Real TMDB photos: how faces crop in the circle and the 2:3 frame, and how busy real backdrops look behind the text.
- Real biographies, very long names of people, and long part names.
- Whether Back returns to the same face and poster (the code intends it).
- The page without a TMDB key, a person with only one or two titles, and Coming up: not pictured.
- Tooltips on cut names on Windows (in the code, not pictured).
- OLED black levels and reading distance on his TV; touch feel on a real iPhone.

## What I saw that I was told to disregard

The project notes loaded with the session (`CLAUDE.md`) mention a score threshold for design reviews. I disregarded it. I opened no earlier review and saw no earlier score. I read `SPEC.md` with any line mentioning a score or review filtered out.
