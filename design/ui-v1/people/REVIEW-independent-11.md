# Actors and directors: independent review 11

Disclosure: the project's CLAUDE.md, loaded into my context, states a pass bar for design reviews. I disregarded it. I saw no earlier scores and opened no REVIEW file.
How I looked: every feature and Windows/iPhone reference picture was opened at full size. The full-size TV pictures and six of the Windows ones then left my context, so I scored those from a second look at about half size (TV near its 960x540 canvas). The 33 TV reference pictures were seen only on contact sheets, a third of full size.

## 1. Scores (out of 10)

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.0 | 8.3 | 8.2 |
| Clarity | 7.7 | 7.9 | 8.2 |
| Ease of use | 8.0 | 8.5 | 8.2 |
| Consistency with Rapt | 8.2 | 8.4 | 8.4 |
| Brand fit | 8.0 | 8.1 | 8.2 |
| Readability | 7.9 | 8.1 | 7.9 |
| States | 8.2 | 8.4 | 8.2 |
| Does what he asked | 9.2 | 9.2 | 9.2 |
| **Overall** | **8.1** | **8.3** | **8.3** |

**Total: 8.2**

## 2. What holds each back

**TV.** The first screen is tightly packed: biography, heading and focus ring nearly touch. The line beside the heading changes its meaning from card to card. Sorting sits in a poster's hold menu.
*One change:* make the line beside Known for always name the film its rating belongs to (S1).

**Windows.** The widest screen shows the least about parts: year, "Series" and the part share one line and the part is what gets cut.
*One change:* give the part its own line, as the other two apps do (S2).

**iPhone.** The closest to finished. Much of a small screen goes to the header and Known for before the full list starts, and grid titles are often cut.
*One change:* say which titles are series in Directed, Wrote and Coming up (S3). The rest is polish.

## 3. Findings

### Must
None.

### Should

**S1. TV: a rating with no owner beside "Known for".** `06-person-top` (canvas x 119-152, y 197), also `15-director-top`, `16-died`.
"Known for ★ 7.1" reads as a score for the row or the person. On a card whose title is cut the same place says "It's Always Sunny in Philadelphia · ★ 8.8", which is clear. This is the first thing on the page he lands on.
Fix, `screens/person.js` `place()`: in Known for always put the title before the rating: `(tr.dataset.r === 'known' && +it.rating) || cut('.cap') ? it.name : ''`. Result: "Mean Girls · ★ 7.1".

**S2. Windows: the part is cut in Known for and in Top rated.** `desktop-person-top`, `desktop-person-hover` (image px: x 1267-1610, y 1450, "2005 · Series · Agnes / …"; x 1652-1995, "2015 · Series · Sergeant…"); `desktop-long-career-top-rated` (x 882-1228, y 1510, "1993 · ★ 8.0 · Sergeant …").
Who they played is the useful fact on this page, and it is lost first. The tooltip helps only a mouse on one card at a time. TV and iPhone show it whole.
Fix: in `app/desktop/person.js` `sub()`, use `P.underNarrow` on both apps, and in `desktop.css` add `.pg-person .poster .cap small { white-space: pre; }`. It costs one 18 px line per row.

**S3. All three: only Known for says what is a series.** `desktop-director-top` shows Ozark as "2017 · Series" in Known for; the same title is in Directed below, a mixed list of 13. From the code, `withKind` is applied only when `r.key === 'known'`, so Directed, Wrote, Coming up and As themselves mix films and series unmarked. (The Directed captions are below the edge of the pictures; this part is read from the code.)
For a director those are the main lists: he can't tell a film for tonight from a series without opening it.
Fix, both `person.js` files: use `withKind` for every row except `movies` and `series`; on Top rated add the rating after it.

### Nit

- **N1. TV, `06`:** the biography ends at y 174, the heading's letters run 188.5-202.5 and the focus ring starts at 210.5: gaps of 14 and 8 px. Fix: `TOP = 188` instead of 182. The Movies heading then ends at about y 512.5, still inside 513.
- **N2. TV, `18-long-career-menu` (x 355-590, y 197):** "Top rated first" acts on the whole row but stands under the film's name, "A PROPHET", in the same list as Save. Fix: put it last, under a thin divider, labelled "Sort Movies: top rated first".
- **N3. TV, `10-person-menu` (y 292-298):** a two-line title ends about 5 px above the focus ring on Play now. Fix: 6 px more under a menu title that wraps. This is the shared menu.
- **N4. TV, `01-film-top` (x 48-160, y 502):** "More like this" sits right under "Director" in the first person's column and at first looks like part of that card. Fix: 4-6 px more space above it when the page has room.

## 4. Good, and should stay

- Director first, in brighter text than the parts; honest headings ("Director and cast", "Creator and cast").
- The people row is visible on opening a film on all three apps, with no extra press.
- Three or four lines of biography on TV and iPhone (five on Windows), then More: just the "short description" he asked for.
- Known for first, then the whole list; counts; the check on films he has watched.
- TV: P+ / P− name the decade they go to, and "55 of 91" says where he is. Better than most TV apps for a long career.
- TV: lower rows move up under the person's name, with the next row in view.
- Windows and iPhone: the name, chips and order stay in the bar on top. Windows' grid and Known for share one poster width.
- The series line with three faces under Play: it solves a row that is far down.
- Name and photo are there while the rest loads, and the placeholders match the final layout.
- The partial state says what is missing and offers Try again; initials stand in well for a missing photo.
- Hover, keyboard focus and TV focus are distinct and go round the face.

## 5. Could not be judged from pictures

- Real TMDB photos (crop of faces in circles), real biographies, places of birth and very long names.
- Motion: the TV page's slide, focus travel, the bar's fade, speed on the real TV.
- Whether Back restores the exact place; whether P+ / P− exist and work on his remote.
- How the dimmed backdrops and grey text look on the OLED from the sofa.
- Whether the iPhone's last captions clear the floating bar at the end of the list (`phone-person-scrolled` may not be at the end).
- The page without a TMDB key, As themselves, Wrote and Coming up: no pictures.
- Touch, VoiceOver and other screen reader use.
