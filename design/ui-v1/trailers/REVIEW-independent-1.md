# Trailer button: independent review 1 (25 Dec 2026)

**TV 7.6 · Windows 8.0 · iPhone 7.2** (out of 10)

I read the spec and the diff, looked at all 25 pictures, and ran the app on the test data with a slow answer, dead videos and longer labels.
"Measured" means I saw it happen; "code" means I read it and did not play it through.

**What is good.** The place is right: one step after Save, Play stays the one bright button and keeps the focus. The word is plain, the icon
(a screen with a play mark) can't be mistaken for Play, and an unknown trailer leaves no trace. On the TV the focus stays on its control when
the page redraws, and on Trailer after a press. A dead video goes to the next one. "Season 5 trailer" is honest and short. Targets are 44 px high everywhere.

## Must

1. **iPhone: the page jumps when the trailer is found, and Play lands where Save was.** `phone/detail.js` `draw()`. Measured on Breaking Bad
   with the answer held back 2.5 s (my delay): Save was at x 283-377, y 417-461; then Play became 361 px wide on that same line, Save moved to the line
   below, and the seasons and episodes dropped 52 px. A tap meant for Save starts the show; one meant for an episode can open another.
   *Fix:* use two lines from the first drawing, on every title: Play (with VLC when needed), then Save. Trailer joins Save's line when it
   comes, so Save only gets narrower and nothing moves down. With no trailer Save fills its line.
2. **All three: Trailer doesn't stop "Playing in 3 s".** `tv-row-03-waiting`; code: the `trailer` action never calls `tc.stopWait()`, and only
   Play, Back and leaving the page do. The countdown can run out and start the film while he is in YouTube, or just before it opens.
   *Fix:* call `tc?.stopWait()` before `openTrailer` in the three `detail.js` files, and test a press during the wait.
3. **All three: "Trailer" can open a later season's trailer without saying so.** `trailers.js` `openTrailer` takes the first of four that is up. Measured:
   with the show's own video gone and a season 5 one next, a button that said Trailer opened season 5's. That is the spoiler the spec promises to avoid.
   *Fix:* when the label is plain "Trailer", try only videos with `season: 0`, then the search. Or say "Only the season 5 trailer is left"
   and let him press again.

## Should

4. **TV: the fullest series row still leaves the safe area.** `detail.js` `fitCol`, `app.css` `.close`. Measured by putting longer words in the
   real row (Saved, Subtitles: English, all four steps used). The limit is x 912:

   | Play | Version pill | Without Trailer | With Trailer |
   |---|---|---|---|
   | Resume S3 · E4 | 4K Dolby Vision Blu-ray | 877 | **928** |
   | Resume S10 · E12 | 4K Dolby Vision web | 869 | **920** |
   | Resume S10 · E12 | 4K Dolby Vision Blu-ray | 891 | **942** |

   "Season 5 trailer" adds about 70 more. These are the good copies he would pick for an OLED, and the test only tries `1080p web`.
   *Fix:* a last step that shortens the pill to `4K DV` or `4K`, then `Season 5 trailer` to `S5 trailer`. Add these rows to `trailer-row.js`.
5. **TV: "none yet" says nothing by itself.** `tv-row-02-series-resume`: the pill lost the word Subtitles, and only a small CC mark explains it.
   With Trailer this happens in an ordinary Resume row; without it, none of the eight rows I measured lost the word. *Fix:* tighten the gaps before dropping the word
   (steps `tight, short, close, tighter`). Measured: Resume S3 · E4 with 1080p web then ends at 909 with "Subtitles:" kept. When the word must go, write
   "No subs yet"; "English" alone is fine.
6. **Windows: a late Trailer takes the place of the ⋯ button.** `desktop/detail.js`. Measured: ⋯ was at x 310-354, then Trailer at 310-411 and ⋯ at 421. A click
   aimed at ⋯ (or Copies) opens the browser over the app. *Fix:* ignore a click on Trailer in its first 400 ms on the page, or put it
   after Copies and ⋯, where it pushes nothing.

## Could

7. **TV and iPhone: nothing says it leaves the app.** Windows has "Opens YouTube" on hover; the TV's old Copies row said it too, and that is gone.
   *Fix:* an "Opening YouTube…" toast on press, or the same words as a small caption on focus where there is room (film rows).
8. **The toast's wording.** `*-gone`: "That trailer is gone. Searching YouTube" is clear but blunt, and leaves too quickly to read if YouTube opens at once.
   *Fix:* "The trailer was taken down. Searching YouTube…", and wait about 1 s before opening.
9. **The search after a dead "Season 5 trailer"** asks for "<name> series official trailer". *Fix:* add "season 5" when that is what the button said.
10. **Seasons are read from film titles too.** `rankVideos` runs `seasonIn` on films, so a video named "Series 7: The Contenders" would read "Season 7 trailer".
    *Fix:* only for `kind === 'series'`. Seasons in words ("Season Two") are missed; add two to ten.
11. **Highlights use the plain play mark, Trailer its own.** Both open YouTube. *Fix:* give Highlights the trailer icon too.
12. **iPhone: Save and Trailer are heavy for second choices.** With Play they fill three wide shapes, and "French · plays here" moves further from Play.
    Fine as it is; a 40 px second line would be calmer only if the touch area stays 44.

## What would raise each score

- **TV:** 2, 3, 4 and 5. Then the fullest row is right with his real copies, and the button is close to finished.
- **Windows:** 2, 3 and 6. The look needs nothing.
- **iPhone:** 1 above all, then 2 and 3.

## Older (not in the scores)

- Save is a bookmark on the TV and a heart on Windows and iPhone; the TV says Movie, the others Film.
- TV: the button row sits very close to the pills below it (about 12 px, less with the focus ring).
- TV: the dashed Subtitles pill is hard to read over a bright backdrop (`tv-series`, the yellow suit).
- TV: `tv-row-02` offers Resume S3 · E4 but shows Season 1. The test changed the progress with the page open, so it may only be the test.
- Windows: Copies also arrives late and moves ⋯.

## What I couldn't judge

- YouTube really opening on the TV, PC and iPhone, how long it takes, and whether Back returns to the film with the focus on Trailer.
- How late the answer usually is with the real TMDB, so how often 1 and 6 happen; and whether TMDB's picks are the right videos.
- Videos blocked in his country (the spec says it can't see them), and YouTube's grey picture for real dead videos.
- Reading distance and the picture's brightness on the OLED; hover and keyboard focus on Windows, which no picture shows.
