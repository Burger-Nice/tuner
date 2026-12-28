# Trailer button: independent review 3 (25 Dec 2026)

**TV 8.8 · Windows 9.1 · iPhone 8.9** (out of 10)

Better than review 2 on all three (8.2, 9.0, 8.7), most of all on the TV. I read the spec, both reviews and the diff, looked at every picture, and ran
the button's test on Windows and iPhone and the TV's row test (all passed). Then I played extra cases on the test data: slow answers, a trailer
found late, Play pressed after Trailer, quick keys, and longer words in the real row.
"Measured" means I saw it happen; "code" means I only read it.

**What is good.** The button sits where he will look, one step after Save, and Play stays the one bright button with the focus. The word is plain and
the icon can't be taken for Play. A title without a trailer shows no gap. A press answers at once, and the message stays until YouTube opens.
A dead video is told honestly. On the TV a trailer found late leaves the focus where it was (measured on the Subtitles pill), and the crowded
rows now lose the least useful words first. On the iPhone Play and the lines below stay still.

## The second review's findings

| # | Finding | Now |
|---|---|---|
| Must 1 | TV: a film's download row left the safe area | **Solved.** "Download" ends at 886, "Check the download" at 809 (was 953) |
| Should 2 | TV: "Dolby Vision" and "HDR10" dropped too early | **Solved.** "web" / "Blu-ray" go first, then "4K DV" / "4K HDR"; "4K" alone only in the longest rows |
| Should 3 | TV: no protection as Trailer appears | **Solved**, but it also swallows a press that was meant (could 3) |
| Could 4 | A slow answer went quiet | **Solved.** Measured with YouTube's check held back: the message stays until the link opens |
| Could 5 | Windows: the keyboard's place was lost | **Solved** for Save and Trailer; the ⋯ button still loses it (could 4) |
| Could 6 | TV: the ring touched Save | **Solved.** About 4 px of air in the fullest row (`tv-row/03`); the last pill stops at 907 |
| Could 7 | Highlights has the plain play mark | **Open** (could 5) |
| Could 8 | iPhone: Save is as wide as Play with no trailer | **Open**, his call (could 6) |

## Must

None.

## Should

1. **All three: Play doesn't cancel a trailer that is still opening.** `trailers.js` `openTrailer`; `here()` in the three `detail.js` files only asks
   whether the page is the same. Measured with YouTube's check held back: Trailer, then Play 0.3 s later. On Windows and iPhone the player opened, and
   YouTube opened as well. On the TV the YouTube link also went out after Play, though the test has no real player there.
   Normally the check is quick, so it is rare; but it can wait up to 3.5 s, and a dead video always waits 1.2 s. His last press should win.
   *Fix:* export a `cancelTrailer()` that ends the opening and hides the message, and call it from `play` in all three. Test Trailer, then Play.
2. **TV: "Final season trailer" is never shortened, and passes the safe edge.** `detail.js` `draw()` only swaps `Season ` with a capital S, so the
   `abbr` step does nothing here. Measured by putting the words in the real row, all steps used, limit 912:

   | Play | Copy | Subtitles | Without Trailer | With it |
   |---|---|---|---|---|
   | Resume S10 · E12 | 4K | No subs yet | 723 | 899 |
   | Watch again from S1 · E1 | 4K | English | 772 | **924** |
   | Watch again from S1 · E1 | 1080p | No subs yet | 807 | **982** |

   It needs a show he has finished where only the final season's trailer is known, so it is uncommon. "S5 trailer" fits the same kind of row (885).
   *Fix:* use the show's last season number when it is known ("Season 5 trailer", then "S5 trailer"); else shorten to "Final trailer".
   Add the row to `trailer-row.js`.

## Could

3. **TV: a quick, meant press is ignored in silence.** `detail.js`, the 600 ms rule. Measured: on a film opened before, whose trailer is already known, Right, Right,
   OK at 110 ms apart did nothing and said nothing. Windows and iPhone have the same rule (code), with 500 ms. *Fix:* start the clock only when Trailer
   joins a page that was already drawn without it, not on the page's first drawing.
4. **Windows: ⋯ still loses the keyboard's place on a redraw.** `desktop/detail.js` `draw()`. Measured: focus on ⋯, redraw, focus on the page. The first
   `data-act="more"` in the page is the iPhone's round button, which is hidden here. *Fix:* focus the first match that is visible.
5. **Highlights still has the plain play mark** (`gamemenu.js`, `screens/game.js`, `nbagame.js`), though it opens YouTube as Trailer does.
   *Fix:* the trailer icon there too.
6. **iPhone: with no trailer, Save is as wide as Play** (`phone-none`, `phone-before-trailer`), and halves when a trailer comes. It is steady and easy
   to hit, but a small choice looks big. *Fix, if wanted:* keep Save at half width always.
7. **iPhone: the dead video's message breaks badly** (`phone-gone`): "Searching" ends one line and "YouTube…" stands alone on the next.
   *Fix:* balance the lines (`text-wrap: balance`), or break after "taken down."

## What would raise each score

- **TV:** 1, 2 and 3. Then the row is finished.
- **Windows:** 1 and 4. The look needs nothing.
- **iPhone:** 1, then 6 and 7.

## Older (not in the scores)

- Save is a bookmark on the TV and a heart on the others; the TV says Movie, the others Film.
- TV: the button row sits very close to the pills below it, and the dashed Subtitles pill is hard to read over a bright picture (`tv-series`).
- TV: `tv-row/02` offers Resume S3 · E4 while Season 1 is shown; it may only be how the test changes the progress.
- Windows: Copies also arrives late and moves ⋯.

## What I couldn't judge

- YouTube really opening on his TV, PC and iPhone, and whether Back returns to the film with the focus on Trailer and no old message.
- The real TMDB: how late it answers, and whether its first pick is the right video. Videos blocked in his country can't be seen by the check.
- How the row reads from the sofa, and the picture's brightness on the OLED. Hover on Windows; no picture shows it.
- A trailer press on Windows while a film plays in the mini player: I only read that code.
