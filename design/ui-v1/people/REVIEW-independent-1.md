# Independent review 1: cast rows and person pages (25 Dec 2026)

Judged from the pictures in /tmp/rev, UI-SPEC, people/SPEC.md and the CSS/JS. Positions are CSS px (TV picture / 2, phone picture / 2,
Windows picture 2880 / 2). `design/brand-v8/BRAND-v8.md` is not in this checkout, so brand fit is judged against UI-SPEC and the existing screens.
"(code)" = read in the code, not seen in a picture.

## Verdict
It does what the owner asked, on all three apps, with the right structure: director first, a face, a name, a part, a short biography,
Known for, then everything. It looks like Rapt. It isn't finished: headings are sliced at the bottom of the TV, the parts are chopped
mid-letter on Windows and iPhone, most of a 20-person cast is hard to reach with a mouse, and the phone header wastes its best space.

## Scores (out of 10)
| | TV | Windows | iPhone | Overall |
|---|---|---|---|---|
| Looks and craft | 6.5 | 7 | 6 | 6.5 |
| Clarity | 7.5 | 7.5 | 7.5 | 7.5 |
| Ease of use | 7 | 6 | 7 | 6.7 |
| Consistency with Rapt | 7 | 7 | 7.5 | 7.2 |
| Brand fit | 7 | 7 | 7 | 7 |
| Readability | 6.5 | 7 | 6.5 | 6.7 |
| States (loading, error) | 6.5 | 6 | 6 | 6.2 |
| Does what he asked | 8.5 | 8.5 | 8.5 | 8.5 |
| **Overall** | **6.9** | **6.9** | **6.8** | **6.9** |

## What works
- Director or creator first in the same row, with the part under each name. Two presses down from Play on a film.
- Known for, then newest first, split by kind. Better with a remote than Plex's single long list.
- TV biography: a clear focus box, OK opens a readable sheet (10), Back returns.
- Initials for a missing photo look deliberate. The error has one focused action.
- Posters, captions, ring and chips are the app's own parts.

## Against the best
- Apple TV: bigger faces, centred names. Ours on TV are 64 px circles in 140 px columns, so more gap than face.
- Plex: the same person page order; ours splits the filmography better.
- Letterboxd: the person's name stays with you as you scroll; ours is lost on TV and iPhone.

## Must
1. **TV, 08 / 09 / 13 (and 03-05): the next row's heading is cut or outside the safe area.** "Movies 11" and "Cast and creators" are sliced
   by the screen edge; "More like this" sits at about y 521-537, below the 513 line, and moves up to 16 px lower with a long title (code).
   UI-SPEC v1.2 item 4 forbids sliced text.
   Fix, person page: photo 108 x 162 at y 27, name and biography from y 27, facts on one line, `TOP` 232 -> 198. Captions then end
   about y 474 and the next heading stands at 488-508.
   Fix, series: replace the peeking heading with the team page's 14 px cue ("⌄ Cast and creators", tvref 01) ending by y 513; win the
   room by tightening the episode block about 12 px.
   Fix, film: see Should 1.
2. **Windows and iPhone, desktop-person-top / -scrolled, phone-person-scrolled: the part is chopped mid-letter with no ellipsis**
   ("2005 · Agnes / The T", "2021 · Sergeant Pike", "2004 · Sergeant Pik"). Real parts are longer.
   Fix: `.poster .cap small { overflow: hidden; text-overflow: ellipsis; }` in both apps' CSS.
3. **Windows, desktop-film-cast, desktop-person-top: no arrows on the cast row or Known for.** Home's rows have them (`.ra`). Nine people fit
   at 1440 wide, the row can hold 20 or more, and the scrollbar is hidden: a mouse has only Shift + wheel (code).
   Fix: Home's left and right discs on both rows, centred on the 96 px photo.

## Should
1. **TV, 03-05: small faces, empty space above, a cramped row.** 74 px are empty between the pills (y 292) and the heading (y 366), while the
   focus ring stops about 2 px above the name.
   Fix: place the heading 24-28 px under the column instead of a fixed 366; in the pictured case heading at y 332, photos 80 px at 366-446,
   name at 456, part to 492, next heading as a 14 px cue at 495-513. Column 128 plus 12 gap stays. At least 8 px between ring and name.
   With a two-line title and plot, let the cue go before the faces shrink.
2. **TV, 11 / 12: nobody's name on the page once you go down, and half of the row above fills the top.**
   Fix: a 14 px line "Mara Holt · Movies" at y 27-45, as the roster page does, and the row's heading at y 71 instead of 150.
   The next row then shows its heading and about 140 px of posters.
3. **TV, 08 / 11: who they played is cut on most cards** ("Agnes / ...", "Sergeant ...", "The Capt..."), and that is why he is on this page.
   Fix: write the focused title in full on the row's heading line, 14 px text-2: "Known for   Narcos · 2015 · Sergeant Pike".
   It costs no height; Home already has a line there.
4. **iPhone, phone-person-top: 265 px beside the photo are empty** and the name starts at y 244.
   Fix: photo 104 x 156 left, name (28/32, two lines) and facts to its right, 16 gap, biography below at full width.
   Everything under it moves up about 100 px, so most of the first grid row shows above the tab bar.
5. **iPhone, phone-person-series / -scrolled: text runs under the back button** ("Bergen, Norway" behind the arrow) and there is no name
   once scrolled. Fix: past the name, a solid 48 px bar under the status bar with the name (Inter 600 16). The title page has the same
   fault, so one fix for both.
6. **iPhone, phone-series-cast: ordinary names are cut** ("Victor Lindq..."; 92 px holds about 13 letters).
   Fix: names on up to two lines (13/16), the part on one, tops aligned. Do the same on Windows (132 px) for long names.
7. **Windows, desktop-person-scrolled: the hover outline is clipped** on the top and sides of Popstar; only the bottom edge shows. Known for is fine.
   Cause: `.lb-grid > * { overflow: hidden }`. Fix: `overflow: visible` on `.lb-grid .poster`. The Library grid shares the rule.
8. **Windows, desktop-person-top: Known for is smaller (140 px) than the grid under it (173 px)**, so the best films look less important.
   Fix: the same width on this page; at 1440, `minmax(140px, 1fr)` for its grid, or Known for at 170.
9. **Windows and iPhone: nothing says the biography opens**, and on Windows it is pressable when it already fits: opening only adds a paragraph
   break (desktop-person-top against -bio-open). TV also makes an uncut biography focusable (code).
   Fix: only when cut (the TV title page already measures this); then "More" / "Less" in text-1 at the end of the last line.
10. **Windows and iPhone, *-person-loading: one large grey slab** looks like a broken banner, and the facts and biography then push everything
    down. TV shows a spinner line instead. Fix on all three: two text bars in the header at the final height, then a row of poster-shaped blocks
    (TV 124 x 186, Windows 140 x 210, iPhone 108 x 162), as UI-SPEC 5.11 says.
11. **TV, 14: the page slides but the picture behind stays at full strength**, so episode text crosses the face and lights. I sampled about
    4.4:1 at worst on "21 min left", under the 4.5 rule. Fix: take the picture to about .35 opacity while the page is slid. Windows already dims.

## Nit
1. TV, 04 / 08: the first card's ring reaches x 40-41; UI-SPEC's limit is 43. Grow the first card from its left edge.
2. All: "Cast and director" puts the director first and is fixed text (code), so it is wrong with no director or two. Use "Director and cast",
   "Directors and cast", "Creator and cast", or "Cast", from who is in the row.
3. All: Known for appears above 8 titles (code), so with 9-15 titles it repeats nearly everything below. Raise it to about 16, or show 6.
4. TV: "Director" is as quiet as every part. Text-2, or the pink used for eyebrows, would help him find it.
5. TV and the others: the errors are worded differently. Use one: "Couldn't get Ida Vance's films" / "TMDB didn't answer." / Try again.
6. TV: a series has no More like this, Windows and iPhone do. It may be older than this work; decide whether it is meant.
7. iPhone, phone-person-scrolled: the middle column's captions sit 1 px lower. Use `aspect-ratio: 2/3` instead of `padding-top: 150%`.
8. Circles left-aligned over left-aligned names look a little loose on all three. Bigger TV faces mostly solve it.

## Couldn't judge
- Real faces: the crop (`object-position: 50% 20%`) should suit TMDB's portraits, but needs a look with real ones.
- The picture behind the person page: almost invisible here because the test server's picture is a flat dark colour.
- Not pictured: a director's own page, someone who has died, a very long biography in the TV sheet, no TMDB key, no films found,
  a two-line title on TV, keyboard focus on Windows. Take these before the next review.
- Nothing was seen on a real TV, PC or iPhone.
