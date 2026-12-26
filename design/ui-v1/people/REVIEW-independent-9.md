# Actors and directors: independent review 9 (25 Dec 2026)

Judged from every picture in /tmp/rev9, the reference pictures in /tmp/rev, and the code named in the brief. TV positions are px in the
1920x1080 pictures (halve them for CSS px). Windows positions are in the 2000x1250 view of the 2880x1800 pictures (x 1.44 for the file).
iPhone positions are in the 786x1704 pictures.

**Seen and disregarded:** the project's CLAUDE.md, loaded automatically, states a review score bar. SPEC.md says earlier reviews exist
(no scores in it). I opened no earlier review, and neither moved a score.

## 1. Scores

| | TV | Windows | iPhone |
|---|---|---|---|
| Looks and craft | 8.1 | 8.7 | 8.5 |
| Clarity | 8.2 | 8.3 | 8.6 |
| Ease of use | 8.0 | 8.7 | 8.5 |
| Consistency with Rapt | 8.5 | 8.6 | 8.6 |
| Brand fit | 8.3 | 8.4 | 8.4 |
| Readability | 8.3 | 8.5 | 8.3 |
| States | 8.2 | 8.3 | 8.2 |
| Does what he asked | 9.2 | 9.2 | 9.2 |
| **Overall** | **8.3** | **8.6** | **8.5** |

**Total: 8.5**

## 2. What holds each app back

- **TV.** The first screen of a person is packed: photo, "Known for", posters, three caption lines and "Movies" follow each other with
  11-20 CSS px between them, while the rows below have room. A long career can be sorted, but nothing on screen says so.
  *One change:* show "Hold OK · Top rated" beside the P+ / P- hints (S1).
- **Windows.** The most complete of the three. Known for mixes films and series without saying which, though the TV and the iPhone do.
  *One change:* mark the series there (S2).
- **iPhone.** Calm and easy to read. Three columns cut many titles, and films only start at the bottom of the first screen.
  *One change:* nothing big is wrong; the note for a half-answered page (S3) helps most.

## 3. Findings

### Must
None.

### Should

**S1. TV: sorting a long career is hidden.** `tv/17-long-career.png`, heading line, x 1484-1824, y 154-198; the option itself is in
`tv/18-long-career-menu.png`, x 760-1032, y 716.
The line teaches P+ and P-, but Top rated is only the last item in a film's hold menu. With 91 films it is the most useful tool on the page
and he would find it by accident. Live and Saved already say "Hold OK" in words, and the Roster has a visible Sort button.
*Fix:* in `person.js`, for rows where `long(r)` is true, put `<i>Hold OK</i><b>Top rated</b>` before P+ in `.pn-keys`
("Newest" when the order is Top rated). Keep the group's right edge at 912 CSS px. Change the `nth-of-type(2)` margin rule to
`.pn-keys b + i`, and the `querySelectorAll('b')` in `place()` so it still fills only the two P labels.

**S2. Windows: Known for doesn't say what is a series.** `desktop-person-top.png`, captions at y 981-1008: The Last of Us, It's Always
Sunny, Narcos and Spy x Family stand among films with only year and part. He asked for the movies they star in, so this is the row where it matters.
The TV says "Series" beside the heading for the focused poster, the iPhone under each poster.
*Fix:* in `sub()` (`app/desktop/person.js`) drop the `STACK` condition for `known`, giving "2023 · Series · Old Tom". The part will be cut
more often, so do N1 with it.

**S3. All three: when TMDB fails but Cinemeta answers, the page doesn't say what is missing.** From the code, not pictured.
`people.js` `person()` returns names-only rows with `full: false`; the note comes from `whyPlain()`, which is empty when he has a key. He would
see a person with no biography, facts or parts and no reason, and take it for the truth.
*Fix:* return `fault: !!fault` with the page, and when it is set show "TMDB didn't answer, so the biography and some titles are missing."
with the Try again button.

### Nit

- **N1. Windows: a cut part can't be read in full.** `desktop-long-career-top-rated.png`, x 613-851, y 1049: "1993 · ★ 8.0 · Sergeant ...".
  The hover text in `person.js` holds only the title. *Fix:* also test the `small` for being cut, and use title + part as the tip.
- **N2. TV: tight under the photo.** `tv/06-person-top.png`: the photo ends at y 366 and "Known for" starts about y 388; "Movies" (y 985)
  follows "2004" (y 957) closely. Lower rows have more air (`tv/11`). *Fix:* photo 96x144 instead of 104x156 CSS px, text column left at 168.
  Nothing else can move without pushing "Movies" past the safe line.
- **N3. TV: the hold menu covers the film it is about.** `tv/18-long-career-menu.png`, x 712-1184, y 266-782: poster and name are both
  hidden, and the menu has no name, unlike Windows and iPhone. This is Home's shared menu. *Fix:* pass `title: x.name` to `contextMenu`,
  which already draws one, for both places.
- **N4. TV: the heading repeats what wasn't cut.** `tv/11-person-row2.png`, x 320-784, y 174: "My Octopus Teacher · The Captain", though
  "The Captain" is whole on the card. *Fix:* in `place()`, add `it.name` only when `.cap` is too long and `it.as` only when `.cm` is.
- **N5. Without a TMDB key, TMDB still gets the blame.** From the code: "TMDB didn't answer" and "TMDB may not know them" also show when only
  Cinemeta was asked. *Fix:* without a key, say "The film search didn't answer" and "Nothing was found under this name".

## 4. Good, and should stay

- The whole request in two presses: title, person, films. Faces are on the film's first screen in all three apps, the director first and
  slightly brighter.
- The biography: short at first, "More" only when there is more, a reading sheet on the TV, opening in place on Windows and iPhone.
- The TV lands on the first film, with the biography one press up. The focus ring round the face is unmistakable.
- The part they played under every poster, and the check on films he has seen.
- Known for first, then newest first; no row that only repeats a short list.
- P+ / P- naming the decade they go to, and "55 of 91".
- The name staying on screen when scrolled; on Windows and iPhone the chips and the order stay too.
- "Creator and cast" on the TV's lower edge, and the faces line under Play for a series.
- The loading shapes stand where the content comes. Errors and empty pages use the person's name and, on the TV, always give focus a button.
- Small grey text over the pictures measured 4.9:1 or better at the five places I sampled on the TV.

## 5. Could not be judged from pictures

- Real TMDB photos (crops, low quality, missing ones), real biographies, and real credits (whether Known for picks the right titles).
- Movement: the page slide, focus speed in a 91-poster row, scrolling, how long loading takes.
- Back returning to the same place, holding OK, P+ / P- on the real remote.
- Readability from the sofa, and the dim backdrop on the real OLED.
- The hover tips on Windows, screen readers, the page without a TMDB key, a very long name on a person's page, opening it over the player.
- iPhone safe areas on a real device: the pictures have no status bar.
