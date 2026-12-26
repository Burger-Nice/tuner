# Actors and directors: independent design review

Reviewed from the 53 pictures in /tmp/rev5, the eight reference pictures of the rest of the app, and the code. Nothing was run. Positions are CSS px (TV 960x540, Windows 1440x900 or 1200x640, iPhone 393x852). A score target appeared in the material around this task; it was disregarded.

## Scores (out of 10)

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.3 | 8.2 | 8.5 |
| Clarity | 8.2 | 8.4 | 8.6 |
| Ease of use | 7.8 | 8.0 | 8.3 |
| Consistency with Rapt | 8.5 | 8.4 | 8.5 |
| Brand fit | 8.0 | 7.9 | 8.1 |
| Readability | 8.4 | 7.9 | 8.4 |
| States | 8.2 | 7.9 | 8.3 |
| Does what he asked | 9.0 | 9.0 | 9.1 |
| **Overall** | **8.2** | **8.1** | **8.4** |

**Total: 8.2.** No Must findings: nothing seen is broken.

## What holds each app back

- **TV.** A long career is one sideways strip (91 films), and the P+/P- shortcut that makes it bearable is never shown. The focused film's name is also printed twice. Raises it most: decade jumps with a visible key hint (S1).
- **Windows.** The biography is a wide, dense block where he asked for something short, and scrolling can come to rest in a half-finished state with two stacked strips. Raises it most: the shorter biography (S4), then the bar (S5).
- **iPhone.** The best of the three. It is held back by what the grid doesn't tell him: no way to reorder 91 films, no sign of what he has already watched. Raises it most: a sort control (S2) with watched marks (S3).

## Should

**S1. TV, 17-long-career, heading at x 48-175, y 87.** "19 of 91" films in one row. Right moves one film; P+/P- moves six (`person.js` `key()`), so the end is still about 15 presses from the start, and nothing on the page mentions the keys. Home shows its key caps ("Hold", "P-"). It matters because this is the page's main job on the main device. Fix: in rows over 12, put a P- key cap and "Older" right-aligned to x 912 on the heading line, and make P+/P- go to the first film of the next or previous decade (six films when the row spans one decade).

**S2. Windows and iPhone, desktop-long-career and phone-long-career.** 91 films, newest first only, with no sort in the picture or in `person.js`. Known for holds at most 12, so his 13th best-known film means scanning 13 rows on Windows (7 a row) or 31 on the iPhone (3 a row). Letterboxd and Plex let you reorder. Fix: over 24 titles, a "Newest / Best known" control: right end of the chip row at x 1384 on Windows, a last chip on the iPhone. The weight already exists on each item (`w`).

**S3. All apps, every person grid.** Nothing marks a film he has already watched. The poster cards (`cards.js` in each app) draw a bar only while a film is in progress; a finished one (`done`) looks the same as one he never opened. "What else have they been in" is mostly "that I haven't seen". Fix: a 20 px round check (24 on the TV) 8 px from the poster's top right corner, the same check the TV's episode cards use. Match by IMDb id where it is known.

**S4. Windows, desktop-person-top, x 268-1028, y 190-358.** Seven lines at 760 px wide: the longest lines run to about 95 characters (counted), well over the comfortable 60 to 80. It reads as a wall beside the TV's three lines and the iPhone's four, and he asked for "a short description". Fix: `.pn-bio` max-width 640 px and clamp 5. More already opens the rest.

**S5. Windows, desktop-person-scrolled, y 56-108.** A full-width 52 px bar holds only "Mara Holt", with the chips in a second strip straight under it at y 122-156. The chips move into the bar only once they have scrolled past it (`bar()`, `pastc`), and here the 11 films end first, so the page rests in this state. It costs a strip of screen and looks unfinished next to the good one-line bar in desktop-person-small-window. Fix: show the bar only at `pastc`, name and chips together; drop the name-only state.

**S6. TV, 06-person-top, 09-person-right, 15-director-top, heading line y 214.** The focused film is written beside the heading and again under its poster: "Mean Girls · 2004 · Ray" above, "Mean Girls / Ray" below; "Happy Gilmore · 1996" above, the same two facts below. Only the year is new, and for a director nothing is. `place()` does this for every Known for card. The orders also differ (year then part above, part then year below). Fix: when title and part fit, write only what the card lacks ("2004"), and nothing when it lacks nothing; keep the full line for cut text. Use one order everywhere: year, then part, as on Windows.

**S7. Windows and iPhone, the hold / right-click menu (`person.js` `more()`).** Save is added only if the IMDb id arrived within 0.8 s; on a slow answer the menu opens without it and says nothing. On the iPhone that leaves just Details, which is what a tap does. The TV avoids this by looking the id up when Save is pressed. Read in the code, not seen. Fix: always show Save, look the id up on press, and show a toast if it can't be found.

## Nits

- **N1. TV, 06-person-top, x 48-150, y 27-180.** The portrait (102x153) is smaller than every film poster under it (124x186), so the person is not the largest picture on their own page. Fix: 112x168 (ends y 195, heading starts 198), text from x 184, biography 650 px wide.
- **N2. Windows, desktop-person-loading, y 430.** Placeholders are 170 px wide, the real posters about 174: the seventh jumps about 14 px right when the page loads, and the row about 3 px down. The text bars are 720 px wide against 760, and the first biography bar is about 12 px above its line. Fix: size placeholders from the same grid width (`--pw`) and place the bars on the real lines.
- **N3. TV, 05-person-loading, x 174-912.** Biography placeholders run to x 912, the real text ends at 834. Fix: width 660 px on lines 2 to 4.
- **N4. iPhone, phone-person-top, y 378.** The 1 px border along the top of the Known for posters is cut off by the scroller; the sides and the grid below have it (seen at 4x). More like this has the same cut. Fix: `.cards` padding-top 1px, margin-top 11px.
- **N5. Windows, desktop-film-top, x 920, y 604-641.** A two-line name pushes that person's part one line lower than everyone else's (y 641 against 622). Fix: one line with an ellipsis and a tooltip, or reserve two lines when any name in the row needs them.
- **N6. All apps, wording.** The chips say "Movies", the messages say "films" ("Couldn't get Ida Vance's films"). Rapt already mixes the two, so this is inherited. Fix: "movies" in this feature's messages.
- **N7. Windows and iPhone menus against Home.** Home's menu has "Not interested" on both apps; the person page's does not (the TV's does). Fix: add the row for parity.

## What works and should not change

- The director first, in the brighter label, and the heading that says who is in the row.
- Round faces for people, rectangles for titles; initials that look intended rather than missing.
- TV: the row visible without scrolling on a film, the small "More like this" / "Creator and cast" cue, the dimmed picture and quiet title line once the page slides, focus held third from the left, long names written out in full.
- TV: the biography sheet, and focus starting on the films rather than the text.
- iPhone: facts one per line, the four-line biography with More at the end, chips under the name when scrolled.
- Windows: Known for and the grid on the same columns; the one-line bar in the small window; Play and More on hover.
- "Known for" ranked by votes and size of part, left out for short careers; Coming up kept apart.
- Error text that names the person and offers Try again.
- Contrast of the dimmest text: parts in the TV row measure about 6.5:1 over the brighter side of the picture.

## What could not be judged

- Movement, scrolling and loading on the real TV, PC or iPhone, and legibility from the sofa.
- Real TMDB photos (crops, old low-resolution portraits), real biographies and real long part names.
- Long film titles on the TV title page (the smaller faces), a very long person's name, and the page without a TMDB key: in the code, but not in this set of pictures.
- Back returning to the same place, P+/P- and the focus start were confirmed in code only.
