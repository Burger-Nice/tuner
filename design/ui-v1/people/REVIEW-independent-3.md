# People row and person page: independent review 3 (25 Dec 2026)

Judged from the 46 pictures in `/tmp/rev3`, the code and the spec (its "Design reviews" section and the earlier reviews unread). Positions are CSS px.
Disclosure: a background note I was given before starting quoted the owner setting a minimum of 8.5. I scored without aiming at it, but I did know it.

## Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.0 | 8.2 | 8.0 |
| Clarity | 8.0 | 8.1 | 8.2 |
| Ease of use | 7.7 | 7.8 | 8.0 |
| Consistency with Rapt | 8.0 | 8.0 | 8.2 |
| Brand fit | 8.4 | 8.2 | 8.2 |
| Readability | 7.7 | 8.6 | 8.2 |
| States | 7.9 | 8.0 | 7.7 |
| Does what he asked | 9.0 | 9.0 | 9.0 |
| **Overall** | **8.0** | **8.2** | **8.1** |

**In total: 8.1**, the TV counting most.

## What holds each app back

- **TV (8.0).** Small faults of remote use and reading: holding OK on a film does nothing, a series' creator is off screen when you arrive, and names, titles and parts are often cut. Raise it most: 1 (hold OK), then 2 (start on the creator), then 3 (cut parts).
- **Windows (8.2).** The top of the page is strong, but once you scroll the filmography has lost both whose it is and its filter, and right-click is dead. Raise it most: 6 (a bar that stays, with the name and the chips), then 1.
- **iPhone (8.1).** Close to the best in structure, but details are loose: three-word names get cut, the two poster grids don't line up, the loading state is rough. Raise it most: 4 (names), then 8 (one grid).

## Findings

### Must

**1. TV, Windows, iPhone: the hold menu is dead on a person's films.** `tv/06-person-top.png`, any poster (first: x 40-180, y 227-431); the same posters on the other two.
TV posters carry `data-hold` (`cards.js` `poster`), so after 500 ms `main.js` `okPress` sends `tvhold` and swallows the click. `screens/person.js` has no `tvhold` listener, so holding OK gives nothing at all, not even the page. Home promises "Hold: Play now, Save, Not interested". `person.js` on Windows and iPhone likewise never calls `longPress`, and Windows hides the card's "more" button here (`desktop.css` 1632).
Why: a filmography is where you save things for later; today each one needs its page opened. From the code, not played. Clearly wrong on the TV; on Windows and iPhone it is a missing menu (a Should there).
Fix: the same menu as Home and the library on all three (Play now, Save); then show Windows' "more" button again. At the very least remove `data-hold` from these TV cards so a long press opens the page.

### Should

**2. TV: a series' creator is off screen when you arrive.** `tv/13-series-cast.png`, row at x 48-960, y 378-502.
The heading says "Creator and cast", but the first face is Ida Lindqvist / Agnes. The script only presses Down: focus goes to the nearest face under episode 3 (the fourth person), and the row slides 140 px, putting Ava Lind, the creator, off the left edge with no sign that anyone is there.
Fix: give the row `data-entry` = its first card until he has been on another; the memory of the last one stays.

**3. TV: parts and titles are cut on half the cards.** `tv/06-person-top.png`, y 455-475: "Agnes / ...", "Sergeant ...", "Sergeant..."; `tv/10-person-row2.png`: "2020 · The Capt...".
The year and dot take about 45 of 124 px, so a part as short as "The Captain" doesn't fit. The full text beside the heading (y 214) helps only the focused card, and is 240 px above the line it completes.
Fix: on this page give the part its own line, 14/18, and put the year after it on a third line, or drop the year in Known for. The step goes from 290 to 308 px: on the first screen the next row's heading still shows (y 506), but its posters no longer do; that is the price. Then the text by the heading is needed only for long titles.

**4. iPhone and TV: long names are cut.** Measured with the app's Inter at its own sizes.
- iPhone (92 px, `phone.css` 891-893): the forced break after the first name leaves "Seymour Hoffman" 114 px, "Bonham Carter" 95 px and "Elizabeth Winstead" 121 px, with two lines at most: the surname goes. A plain wrap would help little ("Philip Seymour" is 94 px).
  Fix: cards 100 px wide, gap 8, and break before the last word instead of after the first when there are three or more.
- TV (128 px, one line, `people.css` `.pp`): "Philip Seymour Hoffman" 164, "Matthew McConaughey" 162, "Joseph Gordon-Levitt" 148 px: all cut, and focus doesn't write them out as it does for posters.
  Fix: write the focused name and part beside "Director and cast", as the person page does.

**5. TV: the facts line is too faint over a bright picture.** `tv/15-died.png`, "Bergen, Norway", x 634-741, y 79-93.
Measured 3.8:1 (#A9A5B9 on about #494850), under 4.5:1. Windows and iPhone use the brighter text-2 for the same line.
Fix: `color: var(--a-text-2)` on that line: 5.9:1 on the same spot.

**6. Windows: scrolled down, the page doesn't say whose films these are.** `desktop-person-scrolled.png`, y 0-190.
The TV keeps the name (y 32) and the iPhone has a bar; Windows sets `.pn-bar { display: none }`, and the chips scroll away too. With 60 or more films you go back up to change from Movies to Series.
Fix: past the header, a sticky 48 px bar under the top bar (y 56-104): name in 16/600 at x 56, then the chips, on bg-0 with the 1 px border.

**7. TV: the title page loses its title when it slides.** `tv/04-film-more.png` (y 0-73 empty, then the copy and subtitle pills); `tv/13-series-cast.png` (y 0-64 empty).
What is left at the top is a row of pills belonging to nothing you can see; the person page solves this with its small name line.
Fix: the same line: "Heat" at x 48, y 32, 15/20, text-2. On a film, fade the pills out with the rest.

**8. iPhone: the two poster grids don't line up.** `phone-person-top.png`, y 403-566 against y 676 and below.
Known for has 108 px posters at x 16, 134, 252; the grid below has 112 px ones at x 16, 141, 265. The left edges drift by 7 and 13 px, and the grid's own gaps are 13 and 12.
Fix: Known for at 112 px wide, 168 tall, gap 12 or 13.

**9. TV: the biography's focus ring leaves "More" outside.** `tv/07-person-bio-focus.png`: ring to x 837, "More" from x 840; ring top y 98, facts line to about y 94.
3 px apart, the word that says what OK does looks like something left over beside the button, and the ring crowds the line above.
Fix: put "More" inside the focused box (box to x 890) and move the biography down 4 px.

### Nit

**10. iPhone: the loading lines look unfinished.** `phone-person-loading.png`, x 16-377, y 234-318: one striped block, so the first line is round only on top, the last only below, and the middle two are square. The poster row is cut hard at x 377, while the real one runs to the edge. Fix: four real bars (radius 6, last 72% wide); the row's right margin 0.

**11. TV: the header stands tight on Known for.** `tv/06-person-top.png`: photo ends y 189, heading box starts y 198; elsewhere rows are about 18 px apart. Fix: photo 100 x 150, everything else stays.

**12. TV: the line about the next row sticks to the episode line.** `tv/12-series-top.png`, y 483 and y 504 (centres), about 3 px between their boxes: they read as one paragraph. Fix: move the episode line up 4 px, or align the cue right, at x 912.

**13. iPhone: somebody else's face behind the person's facts.** `phone-person-top.png`, x 170-290, y 30-190. The picture is from a film, so a clear second face stands right beside the portrait and under the name. The text is still readable (6.7:1 or better where measured). Fix: opacity .55 to .35 here.

**14. Windows: "More" costs a line, and the text ends inside a word.** `desktop-person-top.png`: "it al..." at x 1005-1025, y 274, "More" below at y 302. Fix: "More" at the end of the fourth line with a 60 px fade under it.

## What works; leave it

- The row itself: round faces, director first and slightly brighter, a heading that says who is in it, initials that look meant.
- On the TV, a film's people are visible without a press, and the "More like this" line says what is below.
- The page's order: portrait, facts, a short biography, Known for, then everything newest first with counts. It answers his request in full.
- The year and the part under each poster; two parts in one title both named; Directed first for a director.
- The name that stays on the TV and in the iPhone's bar; the photo and name shown at once while the rest loads.
- One plain sentence and Try again when TMDB fails. Focus, chips, posters and state cards are Rapt's own.

## What I could not judge

- Motion, focus moves and Back keeping its place: only stills and code.
- The Windows keyboard ring: `desktop-film-cast-keyboard.png` is byte for byte `desktop-film-cast.png`. The script moves the mouse after the key, which removes the ring. A fault of the picture, not the app; the CSS rule for the ring is there.
- Real photos and TMDB data, the OLED, a real iPhone's notch (the pictures have no status bar), pages without a TMDB key, very long names in place, and very long filmographies.
