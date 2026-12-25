# Actors and directors: independent design review

Judged from the 19 TV, 21 Windows and 17 iPhone pictures, the reference pictures and the code. The made-up faces, titles and years were not judged.

**What I saw that I shouldn't have:** `SPEC.md` prints two earlier review scores, and `CLAUDE.md` (loaded into my context) states a pass mark. I disregarded both. I opened no earlier review file.
**How I looked:** every picture was opened. The TV set and eight of the Windows ones were scored from half-size (TV) and one-third-size (Windows) sheets, with close-ups where I measured.
**Missing:** `design/brand-v8/BRAND-v8.md` isn't in this checkout. Brand fit is judged from `app/tv/brand/tokens.css` and the reference pictures.

## 1. Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.0 | 8.4 | 8.1 |
| Clarity | 8.1 | 8.4 | 8.4 |
| Ease of use | 8.2 | 8.4 | 7.8 |
| Consistency with Rapt | 8.5 | 8.7 | 8.5 |
| Brand fit | 8.2 | 8.2 | 8.3 |
| Readability | 7.9 | 8.5 | 8.2 |
| States | 8.4 | 8.3 | 7.7 |
| Does what he asked | 9.0 | 9.0 | 9.0 |
| **Overall** | **8.3** | **8.5** | **8.2** |

**Total: 8.3**

## 2. What holds each app back

**TV.** The person page's top half is tight: "Known for" starts about 9 px under the photo, and the first row fills the rest of the screen. Known for leaves the year off its cards. In long rows the key hint reads against the direction of the row.
*Change that would raise it most:* put the year on Known for's cards (S2).

**Windows.** The strongest of the three. Its weak point is a long career: with "Best known" chosen, the grid opens with the same posters as the Known for row directly above.
*Change that would raise it most:* remove that repeat (S3).

**iPhone.** A clear, well-ordered page, but 91 films is about 31 rows, and the Newest / Best known switch is only at the top of them. The loading state also runs off the screen.
*Change that would raise it most:* make the order reachable from the sticky bar (S4).

## 3. Findings

### Must
None.

### Should

**S1. TV: the P−/P+ hint is the wrong way round for the row.** `tv/17-long-career.png`, x 1494-1824, y 160-196 (1920 px picture).
The row runs newest on the left to oldest on the right, and P− moves right (`key()`: `chdown` is `+1`). The hint puts "P− Older" on the left and "P+ Newer" on the right, so each label sits on the opposite side from where its key goes. He will read it from the sofa in the middle of a long row.
Fix, in `screens/person.js` `draw()`: `<i>P+</i>Newer<i>P−</i>Older`. "Coming up" is sorted soonest first, so if it ever passes 12 titles its words should be `<i>P+</i>Sooner<i>P−</i>Later`.

**S2. TV: Known for's cards have no year for an actor.** `tv/06-person-top.png` and `tv/09-person-right.png`, captions at y 870-945.
Every other row, and Windows and iPhone, give the year. Here it appears only for the focused card, up beside the heading, away from the caption. When a title is cut, that line changes to title, part and year, and drops film/series and the rating. The row he lands on first is the one that is hardest to scan.
Fix: in `draw()` stop passing `i === 0` as `noYear`, so the year gets its third line, and set `STEP` to 308 like the other rows. The Movies heading then moves from about y 502 to 520, below the safe edge (513), so also win about 18 px above: a biography of two lines, the photo 100x150, `TOP` 180. If that is too much, put the year first on the part's line ("2004 · Ray"); a long part is already written out by the heading. In both cases use one pattern beside the heading: [title if cut] · [part if cut] · film/series · rating.

**S3. Windows and iPhone: "Best known" repeats Known for straight away.** `desktop-long-career-top.png`, posters at y 860-1380 and again from y 1655 (2880 px picture): the same seven, in the same order. `phone-long-career-top.png`, y 755-1150 and again from y 1503: the same three.
It looks like a fault, and he has to pass films he has just seen.
Fix, in `app/desktop/person.js` `draw()` and its iPhone copy: leave the Known for row out while `sort === 'best'` and the order switch is shown for the current chip. In the `[data-sort]` click, note the chips' `getBoundingClientRect().top` before `draw()` and add the difference to `el.scrollTop` after it, so the switch stays under the pointer or thumb.

**S4. iPhone: the order can't be changed once he has scrolled.** `phone-long-career.png` and `phone-long-career-best-known.png`, bar at y 0-190.
The sticky bar has the name and the chips but neither the order nor a sign of which one is on. Windows' bar has it. With 91 films he must scroll all the way back up.
Fix: when `long && STACK`, put one 44x44 px sort button at the right of the bar's name line (the 64 px side padding is free). It opens the usual sheet with Newest and Best known, the current one ticked, and starts the list from its top, as a chip in the bar does.

**S5. iPhone: the loading lines run off the screen.** `phone-person-loading.png`, x 272-786, y 216-328.
The three lines beside the photo go to the glass, past the 16 px margin, and the second is not shorter as intended. `.pn-lines` is a grid with an automatic column, and `people.css` gives its lines `width:640px`, so the column grows to 640 px. He sees it on every person's first opening.
Fix, in `phone.css`: `.pn-lines { grid-template-columns: minmax(0, 1fr); }` and `.pn-n .pn-lines i { width: 100%; }`, then 40%, 90% and 60% for the three lines, like the facts that replace them.

### Nit

- **N1. TV, `tv/06-person-top.png`, y 390-435.** The heading is about 9 px under the photo and the caption-to-next-heading gap is far larger, so "Known for" looks attached to the portrait. Photo 104x156 at the same top gives it 12 px more.
- **N2. TV, `tv/17-long-career.png`, y 160-196.** The key caps' letters are 11 px, the smallest text on the page. Use 13 px in a 22 px cap.
- **N3. Windows, `desktop-film-cast.png` and `desktop-series-cast.png` (Nadia Bonham-Lindqvist).** A two-line name pushes that person's part a line lower than the rest. Keep one line with an ellipsis and give the full name in the app's own `data-tip`.
- **N4. Windows, `desktop-person-scrolled.png` ("Popstar: Never Stop …", "The Grand Budapest …").** Cut titles have no tooltip in `cards.js` `posterCard`. Add `data-tip` with the name when it is cut.
- **N5. iPhone, `phone-person-scrolled.png`, `phone-long-career.png`.** Titles are often cut in the three-column grid ("The Grand Bud…", "Everything Eve…") while the part and the year each take a line. A two-line title with "2014 · Old Tom" under it would use the same height better.
- **N6. All three, person pages.** The dim still behind the biography often shows another actor's face, close to this person's portrait (`tv/06-person-top.png`, x 1150-1900). It is dim enough to read over. A little less on the TV (.28 to .20) would stop it competing.

## 4. Good, and should stay

- It does all of the request: people on the title page, one press to a person, a short biography, then their films, and each film opens.
- The director comes first and is marked by a brighter part line; the heading names what is in the row ("Creator and cast").
- Known for first, then films, series, directed and coming up, with counts. A director's page leads with Directed.
- The part he or she played under each poster, and the tick on films already watched.
- The TV lands on the first film, with the biography one press up; the focus ring is unmistakable; the person's name stays in view on lower rows; a cut name is written out by the heading.
- "55 of 91" and jumping by decade on the TV.
- The Windows sticky bar with name, chips and order together; the grid and Known for share one column width.
- The iPhone's facts one to a line, and chips that stay under the name.
- Photo and name are there at once while the rest loads. Errors say what failed and offer Try again. Initials are a decent stand-in for a missing photo.
- Restraint with pink: Play, the selected chip and the thin order line only.

## 5. Not judged from pictures

- Real TMDB photos: crops of faces in the circles and portraits, brightness on the OLED, very pale or missing pictures.
- Motion: the slide between rows, the fades, the scroll position when a chip or the order changes.
- Speed on the real TV and with a real long career, and image loading while scrolling.
- Going Back through film, person, film, and whether the place is kept.
- The page without a TMDB key, a very long name on the person page, a biography that fits, and "Coming up": no picture of them.
- Touch feel, screen readers, and the real iPhone status bar.
- The TV's film page has blank cards in More like this (`tv/04-film-more.png`); I took them for pictures the test had not loaded.
