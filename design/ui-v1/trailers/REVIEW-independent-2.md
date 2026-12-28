# Trailer button: independent review 2 (25 Dec 2026)

**TV 8.2 · Windows 9.0 · iPhone 8.7** (out of 10)

I read the spec, the first review and the diff, looked at every picture, ran the button's test on Windows and iPhone (all passed), and played
extra cases on the test data: slow answers, a trailer found late, the debrid download rows, the longer copy names.
"Measured" means I saw it happen; "code" means I only read it.

**What is good.** The button is where he will look for it, one step after Save. Play stays the one bright button. The word is plain, the icon can't be
taken for Play, and a title without a trailer shows no gap. A press says at once what happens. A dead video is handled honestly.
On the TV a trailer found late leaves the focus where it was (measured on the Subtitles pill).

## The first review's findings

| # | Finding | Now |
|---|---|---|
| 1 | iPhone: the page jumped | **Solved.** Play has its own line; nothing moves (`phone-before-trailer`, `phone-later-season`) |
| 2 | Trailer didn't stop "Playing in 3 s" | **Solved.** Code in all three; the TV has a test for it |
| 3 | "Trailer" could open a later season's | **Solved.** Tested: it goes to the search instead |
| 4 | TV: the fullest series row left the safe area | **Solved for series**, at a price (should 2). A film's download row still leaves it (must 1) |
| 5 | TV: "none yet" said nothing alone | **Solved.** Room goes first, and the short form is "No subs yet" |
| 6 | Windows: Trailer took ⋯'s place | **Solved** by ignoring the first half second. ⋯ still moves |
| 7 | Nothing said it leaves the app | **Solved.** "Opening YouTube…" |
| 8 | The dead video's wording | **Solved.** Clear, and it stays 1.2 s before YouTube opens |
| 9 | The search forgot the season | **Solved** |
| 10 | Seasons read from film titles | **Solved**, and seasons in words are read |
| 11 | Highlights has the plain play mark | **Open** (could 7) |
| 12 | iPhone: Save and Trailer are heavy | **Open**, his call (could 8) |

## Must

1. **TV: a film's download row runs out of the safe area.** `detail.js` `wcap` and `fitRow`; no picture shows it. Measured on Salt Road, a film
   that only has a download link: "Check the download", Save, Trailer and "Your debrid service is fetching it · it plays when it's there" end at
   **x 953** of 960; the limit is 912. All five steps are used, and none shortens this sentence. By the widths, it fitted before
   Trailer (about 835). He asked for these download titles himself, so he will see it. The first state ("Download") fits, at 886.
   *Fix:* put the second half in a span that `tight` hides, as `.ad-wlead` does: "Your debrid service is fetching it". Add both download states to
   `trailer-row.js`.

## Should

2. **TV: the button takes "Dolby Vision" and "HDR10" off ordinary rows.** `app.css` `.bare .ad-kd`. Measured in the real row with "Subtitles: English":

   | Play | Copy | Without Trailer | With Trailer |
   |---|---|---|---|
   | Play S1 · E1 | 4K Dolby Vision web | all of it, ends 811 | "4K", ends 806 |
   | Resume S3 · E4 | 4K HDR10 web | all of it, ends 802 | "4K", ends 840 |
   | Resume S3 · E4 | 4K Dolby Vision Blu-ray | all of it, ends 867 | "4K", ends 840 |

   On an OLED that is the word worth keeping, and there are 72 px or more to spare. The line under the episodes still says it, so
   it isn't lost, only far from the button. *Fix:* split the step: first drop "web" / "Blu-ray" and write "4K DV" or "4K HDR"; go down to "4K" only when that doesn't fit.
3. **TV: nothing protects a press as Trailer appears.** `detail.js`, the `trailer` action (code). Windows and iPhone ignore the first half second; the TV
   doesn't. The focus stays put, but the next stop to the right changes: ▶ from Save to the Version or Subtitles pill, then OK, opens YouTube over the app if
   Trailer came in between. It is rare, but leaving the app is the costliest wrong press here.
   *Fix:* the same 500 ms rule, only when the focus reached Trailer within that time.

## Could

4. **All three: a slow answer goes quiet before YouTube opens.** `trailers.js` `openTrailer`. Measured with slow answers (Windows, iPhone): "Opening YouTube…" goes at
   2.6 s, YouTube opens at 3.5 s, and presses in between do nothing. *Fix:* keep the toast up until the link is handed over (4.5 s covers the longest wait).
5. **Windows: a trailer found late drops the keyboard's place.** `desktop/detail.js` `draw()`. Measured: focus on Save, the trailer came, focus was on the page.
   The page already redraws this way for Copies; this adds one more time. *Fix:* put the focus back on the same `data-act` after a redraw.
6. **TV: the bright ring touches Save in a tightened row.** `tv-row-03`, nearly so in `tv-row-02` (3 px). Play grows 5%, so the longer its words the closer it comes. Likewise the last pill can end at 909, so its
   ring reaches about 914. *Fix:* 10 px instead of 6 after Play in `.close`, and test against 907.
7. **Highlights still has the plain play mark** (`gamemenu.js`, `screens/game.js`), though it opens YouTube as Trailer does. *Fix:* the trailer icon there too.
8. **iPhone: with no trailer, Save is as wide as Play** (`phone-none`, `phone-before-trailer`), so a small choice looks big, and it halves when
   the trailer comes. It is steady and easy to hit. *Fix, if wanted:* keep Save at half width always, or lighten the second line.

## What would raise each score

- **TV:** 1 first, then 2. With 3 and 6 too, the row is finished.
- **Windows:** 4 and 5. The look needs nothing.
- **iPhone:** 4, then 8.

## Older (not in the scores)

- Save is a bookmark on the TV and a heart on the others; the TV says Movie, the others Film.
- TV: the button row sits very close to the pills below it, and the dashed Subtitles pill is hard to read over a bright picture (`tv-series`).
- TV: `tv-row-02` offers Resume S3 · E4 while Season 1 is shown; it may only be how the test changes the progress.
- Windows: Copies also arrives late and moves ⋯.

## What I couldn't judge

- YouTube really opening on his TV, PC and iPhone, and whether Back returns to the film with the focus on Trailer.
- The real TMDB: how late it answers, and whether its first pick is the right video. Videos blocked in his country can't be seen by the check.
- How the row reads from the sofa, and the picture's brightness on the OLED. Hover on Windows; no picture shows it.
- A trailer press on Windows while a film plays in the mini player: the message moved to the layer drawn over the picture, and I only read that code.
