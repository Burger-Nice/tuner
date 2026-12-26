# Actors and directors: independent design review (7)

Judged from all the pictures in /tmp/rev7 and the reference pictures, with the code read where a picture left a question. Pixels are those of the picture named; TV pictures are 2x the 960x540 canvas, Windows and iPhone pictures are 2x CSS px.
I opened no earlier review and no score reached me. The project notes (CLAUDE.md) mention a pass mark for design reviews; I disregarded it. SPEC.md says earlier reviews exist, without scores.

## 1. Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.2 | 8.4 | 8.2 |
| Clarity | 8.0 | 8.0 | 7.9 |
| Ease of use | 8.1 | 8.4 | 8.1 |
| Consistency with Rapt | 8.5 | 8.3 | 8.4 |
| Brand fit | 8.0 | 8.0 | 8.1 |
| Readability | 8.0 | 8.4 | 8.3 |
| States (loading, empty, error, focus/hover) | 8.0 | 8.0 | 7.8 |
| Does what he asked | 9.2 | 9.2 | 9.2 |
| **Overall** | **8.2** | **8.3** | **8.2** |

**Total: 8.2**

## 2. What holds each app back

- **TV.** In Known for, the row he lands on, the part is cut on most cards that have a longer one ("2015 · Sergeant …"), while every row below gives the part its own line. One change: give the part the whole line there and move the year up beside the heading (S2).
- **Windows.** A complete, calm page. "Top rated" is the weak spot: the ratings it prints are not in order. One change: S1.
- **iPhone.** The same fault, more visible in a three-column grid where the rating ends each card. One change: S1.

## 3. Findings

### Must
None. Nothing in the pictures is broken or stops him doing what he asked.

### Should

**S1. "Top rated" is not in the order of the ratings it shows (Windows, iPhone).**
- Where: `phone-long-career-order-sheet.png`, the captions at y 609 and 1077: 7.5, 7.8, 7.9, then 7.9, 7.4, 7.6. `desktop-long-career-top-rated.png`, first row (8.1, 8.1, then 8.2 at x 2450–2660, y 846) and second row (y 1510): 8.0, 7.9, 8.0, 7.9, 8.1, 7.9, 7.9.
- Why: `people.js` `rated()` sorts by a rating pulled towards 6.3, but the card prints the raw one. The rule is sensible; he can't see it, so the list looks badly sorted. It will happen with real data: 8.0 from 300 people sorts as 7.3, below 7.4 from 5,000.
- Fix: make the order and the number agree. Sort films with at least 200 ratings by the printed rating (one decimal), ties by number of ratings; put those with fewer after them, in the same order. In `rated()`: `const n = +r.vote_count || 0, v = Math.round((+r.vote_average || 0) * 10) / 10; return n ? (n >= 200 ? 100 : 0) + v + Math.min(n, 1e6) / 1e8 : 0`. A lone 9.5 from six people still can't lead the list. The only remaining step in the numbers is where the little-rated ones begin.

**S2. Known for cuts the part he came to read (TV).**
- Where: `tv/06-person-top.png`, y 930: "2005 · Agnes / …" (x 985–1213), "2015 · Sergeant …" (1281–1521), "2004 · Sergeant…" (1577–1817). Three of the six whole cards. The rows below (`tv/11-person-row2.png`, y 676–712) show "Sergeant Pike" whole, on its own line.
- Why: who they played is what helps him recognise an actor, and this is the first row. The focused card's part is written out beside the heading, so nothing is lost for good, but he has to walk to each card. The year takes about 80 of the 248 px and is the less useful half.
- Fix: in Known for on the TV print only the part when there is one (`it.as || year`), and put the year in the heading's line: "Movie · 2004 · ★ 7.1". The row's height, and the look at the next row under it, stay as they are. A director's Known for keeps the year.

### Nit

- **N1. Windows: the name goes before the bar that brings it back comes.** `desktop-person-scrolled.png` and `desktop-long-career-top-rated.png`: the chips are at y 180–280, the name is gone and the bar isn't there yet, so nothing says whose films these are. Fix: once the `h1` is past the top bar, show the bar with the name alone; add the chips and the order when they pass, as now.
- **N2. iPhone: the hold menu has no Play now.** `phone-person-menu.png`: Details, Save, Not interested. TV and Windows start with Play now. The iPhone's title page has no `playNow` to call and its Home menu has none either, so it is consistent within that app. Fix it for the whole iPhone app or leave it.
- **N3. Windows: "Not interested" shows no key.** `desktop-person-menu.png`, y 998: the other three do, and Home's menu shows X. This page only answers S from a poster. Fix: answer X here too and show it; don't show a key that does nothing.
- **N4. The check sits on poster lettering.** `tv/11-person-row2.png` at 1785,256 and the same film on the others: it covers the S of RAMS. Unavoidable now and then in a top corner. Leave it unless real posters show it often.
- **N5. The empty page ends in a card without a next step (Windows, iPhone).** `desktop-nothing-found.png`, `phone-nothing-found.png`. Back is in reach, so it is no trap. A "Search for Ava Nobody" button would make use of it.

## 4. Good, and should stay

- The path is what he asked for: open a film, the faces are there without scrolling on all three apps, one press gives a short biography and the films.
- The director comes first and in a brighter role line; the heading says who is in the row ("Director and cast", "Creator and cast").
- TV: the focus ring round the face, the line under the edge that names the next row, the cut name written out beside the heading, the lower row that stands under the person's name.
- TV: "55 of 91" with P+ Newer and P− Older. A good answer to a 91-film row on a remote.
- The biography: three to five lines and "More"; a sheet on the TV, in place on the other two.
- The part under every film, checks on what he has watched, counts on the chips, and Coming up kept apart.
- Windows: the grid and Known for share their columns; hover, keyboard focus and the menu are clearly different and are Rapt's own.
- iPhone: a fact a line beside the photo; the name, chips and order in one bar when scrolled.
- Loading keeps the photo and name from the card he pressed and holds the places of what is coming, so nothing jumps.
- The dimmed film picture behind the page adds depth and never hurts the text. Pink is kept for selection and Play.

## 5. Not judged from pictures

- Real TMDB photos (crops, dark or bright ones), real biographies, long real names, and which titles really lead Known for.
- Movement: the TV page's slide, focus while holding a key, how fast P+ / P− feels, whether Back returns to the same card.
- Reading distance and black levels on the OLED; the iPhone's real safe area at the top (these pictures show none); a screen reader.
- The page without a TMDB key, which has no picture here.
- The same birthday reads "age 51" on the TV and "age 52" on the other two. All three use one function (`people.js` `age()`), and 52 is right for 25 December 2026, so I take it to be the TV test's clock. Worth a glance.
