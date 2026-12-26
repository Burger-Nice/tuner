# Actors and directors: independent design review

**Bias to know about.** I was told to disregard any score target and to say if I saw one. I saw one twice before scoring: a pass mark in the project's `CLAUDE.md`, and a card answer in the background note that came with the task, saying to keep going until that mark. I opened no earlier review and saw no earlier score. The numbers below come from the pictures, but a reader should know the mark was in view. The overall is the plain average of the eight lines; the total is the average of the three apps. Nothing was adjusted afterwards.

**How I looked.** Every feature picture was opened at full size. All the reference pictures were opened too, but for the TV I compared closely against 01, 09, 16 and 33 only. A rough set of trial numbers was run midway and thrown away.

## 1. Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.6 | 8.5 | 8.6 |
| Clarity | 8.3 | 8.3 | 8.4 |
| Ease of use | 8.0 | 8.5 | 8.5 |
| Consistency with Rapt | 8.2 | 8.6 | 8.7 |
| Brand fit | 8.3 | 8.3 | 8.5 |
| Readability | 8.6 | 8.5 | 8.3 |
| States | 8.3 | 8.5 | 8.5 |
| Does what he asked | 9.2 | 9.1 | 9.1 |
| **Overall** | **8.4** | **8.5** | **8.6** |

**Total: 8.5**

## 2. What holds each app back

- **TV.** Sorting a long career is behind a hold of OK, though Rapt's own Roster has a visible Sort button. The list of what is below looks like tabs that can't be reached. **Raises it most:** the visible Sort button (S1).
- **Windows.** Scrolled to the end of a normal-length career, nothing says whose titles these are. Ratings are missing where he picks a film. **Raises it most:** keep the name on screen (S3).
- **iPhone.** Ratings are missing here too, and the order control has two forms. The 12 px captions are small, as elsewhere in the app. **Raises it most:** ratings in Known for (S4).

## 3. Findings

### Must
None found.

### Should

**S1. TV: sorting is hidden, unlike the Roster.**
- Picture: `tv/17-long-career`, x 559-912, y 77-99 CSS px. Compare `tvref/09-team-roster`, x 753-900, y 48-84.
- What: "Hold OK · Sort and more" sits in a line of three key hints. Roster has a "Sort Points" button.
- Why: he has learnt the button. With 91 films, sorting is the most useful control here, and the menu opens on Play now, not on the sort.
- Fix: on rows where `long(r)` is true, put Roster's Sort pill ("Sort **Newest**" / "Sort **Top rated**") at the right end of the heading, reached with Up. OK opens the same two choices. Drop the "Hold OK" hint; keep P+ and P-. Cost: one more Up press to leave that row.

**S2. TV: the list of rows below reads as tabs.**
- Picture: `tv/06-person-top`, x 562-912, y 218-238 CSS px.
- What: "Movies 11  Series 10  Directed 1  Coming up 2 ⌄" is evenly spaced at the right with the chevron last. It can't be focused.
- Why: with a remote he may press Right or Up to reach "Series". The team page already has a form for this: "⌄ Season ranks · News · Roster" (`tvref/01`), as does the film page ("⌄ More like this").
- Fix: chevron first, dots between: "⌄ Movies 11 · Series 10 · Directed 1 · Coming up 2". In `person.js` move `ic('chevD')` before the spans and join them with `dot`; in `people.css` remove `margin-left:-6px` and reduce the gap.

**S3. Windows: the name is lost at the end of a normal list.**
- Picture: `desktop-person-scrolled`, y 86-120 CSS px (also `desktop-person-menu` and `desktop-long-career-top-rated`).
- What: the bar with the name only comes when the chips are 40 px under its lower edge. An 11-film page at 1440x900 stops scrolling before that, so it shows "Movies 11" and no name.
- Why: going from person to film to person, he can lose track of whose page it is.
- Fix: in `person.js` `bar()`, on Windows, drop the `- 40` so the bar comes when the chips touch it, and add `.pastc .pn-chips { visibility: hidden }` so they don't show twice. Move keyboard focus to the same chip in the bar if it was on a hidden one.

**S4. Windows and iPhone: no ratings in Known for.**
- Picture: `desktop-person-series`, captions at y 698-750 CSS px; `phone-person-top`, y 582-628 CSS px.
- What: the TV gives the focused title's rating. Here a rating appears only in Top rated, which exists only over 24 titles. More like this on the same apps shows it ("2025 · 8.1").
- Why: he comes here to pick something to watch.
- Fix: in `sub()`, for `r.key === 'known'`, use `P.withRating(P.withKind(it, r.key))`. That gives "2004 · ★ 7.1" and "2023 · Series · ★ 8.6". Check the longer one in the iPhone's 132 px card; if it is cut, leave out "Series" before the rating.

### Nit

- **N1. TV, `22-person-error`, y 236-320.** Plain text and an outlined button. The team page's error (`tvref/33`) uses the pink Try again with its icon. Use that button here, and set the first sentence in `--a-text-1` on its own line.
- **N2. All apps, error text.** "Couldn't get Ida Vance's movies" though series are missing too. Say "movies and series".
- **N3. iPhone, `phone-long-career-top` and `phone-long-career`.** The order is two words with an underline at the top, then an icon in the bar. Use the icon and its sheet in both places; it also gives back about 50 px.
- **N4. Windows, `desktop-long-career-top`, x 1300-1384, y 793-825.** The order's underline is pink; the NBA page's sub-tabs use `--a-text-1` (`desktop.css` line 1456). Use the same.
- **N5. TV, `10-person-menu`, y 297.** The menu cuts "It's Always Sunny in Philadelp…" in spaced capitals. Use normal case here, or let it take two lines.

## 4. Good, and should stay

- His whole request works in two presses: people on the film, then a face, a short biography and the films.
- The director comes first and is brighter than the cast. The heading says exactly who is in the row.
- Known for first, then everything by kind. The part they played is under each poster.
- The check on films he has watched.
- On the TV: the full title beside the heading when a card cuts it, "55 of 91", and P+ / P- naming the decade they go to.
- On a series: the faces and names under Play that lead to the row (Windows, iPhone).
- Loading shapes stand where the content will come. The half-loaded page says what is missing and offers Try again.
- The bar with name and chips on a long scroll. Two-line titles on the iPhone.
- The faint film picture behind the person: present, never in the way of the text.

## 5. Could not be judged from pictures

- Movement: the slide between rows, the dimming, how fast P+ / P- feel, scrolling 91 posters on the TV.
- Real photos and their crops, real biographies and their length, real careers with odd credits.
- How the dark greys and the faint background look on his OLED in a dark room.
- Whether Back returns to the same place, and focus after a sort.
- The tooltips for cut names on Windows; the iPhone's hold and its feedback.
- The page without a TMDB key: it is in the code but not in the pictures.
- Screen readers and larger text sizes.
