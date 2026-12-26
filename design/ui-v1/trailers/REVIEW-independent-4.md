**TV 9.1 · Windows 9.2 · iPhone 8.7** (out of 10)

# Trailer button: independent review 4 (25 Dec 2026)

I read the spec, review 3 and the diff, looked at the pictures, and ran the button's test on all three apps and the TV's row test (all passed).
Then I played extra cases with YouTube's check held back 1.4 s. "Measured" means I saw it happen; "code" means I only read it.

**What is good.** Trailer sits where he will look, one step after Save, and Play stays the one bright button. The word and icon are plain. No trailer
leaves no gap. Every TV row tried ends at 905 or less (limit 912). The message is short, honest and now breaks well on the iPhone.
On Windows and the TV his last press now wins.

## Review 3's findings

| # | Finding | Now |
|---|---|---|
| Should 1 | Play didn't cancel a trailer still opening | **Solved on TV and Windows** (measured: Play and an episode on both, a copy on Windows). **Half solved on iPhone:** an episode does, Open in Infuse and VLC don't (Should 1) |
| Should 2 | TV: "Final season trailer" passed the safe edge | **Solved.** The two worst rows end at 882 and 852 (were 924 and 982) |
| Could 3 | TV: a quick, meant press was ignored | **Solved** on a film opened before (measured: Right, Right, OK at 110 ms apart opens it). A press as a late trailer appears is still left out on Windows and iPhone (measured), as intended |
| Could 4 | Windows: ⋯ lost the keyboard's place | **Solved.** Play, Save, Trailer and ⋯ all keep it through a redraw; Enter on Trailer works and keeps it (measured) |
| Could 5 | Highlights has the plain play mark | **Open** (Could 2) |
| Could 6 | iPhone: Save is as wide as Play with no trailer | **Open**, his call (Could 3) |
| Could 7 | iPhone: the dead video's message broke badly | **Solved.** It breaks after "taken down." |

## Must

None.

## Should

1. **iPhone: Open in Infuse and VLC don't cancel a trailer that is still opening.** `phone/detail.js`, the `infuse` / `vlc` line in the click handler: it calls
   `handOff` straight away, never `play`. Measured: Trailer, then Open in Infuse 0.3 s later. The Infuse link went out, then the YouTube link too.
   VLC did the same. When a film has only MKV copies, Open in Infuse is the page's bright button, so it is Play there. The new test misses it because it
   presses only `data-act="play"`. What iOS does with the second link I couldn't see; it may pull him out of Infuse, or open YouTube when he comes back.
   The wait is normally short, so it is uncommon.
   *Fix:* call `cancelTrailer()` at the top of `handOff` in `phone/streams.js`. That also covers the Copies menu, the episode menus and "Open in VLC" under ⋯
   (code: the same path). Do the same in `desktop/streams.js` for "Open in its own window". Test Trailer, then Open in Infuse.

## Could

2. **Highlights still has the plain play mark** (code), though it opens YouTube as Trailer does. *Fix:* the trailer icon there too.
3. **iPhone: with no trailer, Save is as wide as Play** (`phone-none`, `phone-before-trailer`) and halves when one comes. *Fix, if wanted:* always half width.
4. **TV: "Final trailer" can be read as a film's last trailer**, not the final season's (`tv-row/03`). It shows only in the fullest rows.
   *Fix, if wanted:* use the season's number when it is known ("S5 trailer"), which is also shorter.

## What would raise each score

- **TV:** only 2 and 4 are left, then the real thing.
- **Windows:** nothing in the look.
- **iPhone:** 1, then 3.

## What I couldn't judge

- YouTube really opening on his TV, PC and iPhone, and Back returning to the film. The real TMDB's speed and first pick.
- The TV test has no real player: there I only saw that no YouTube link went out after Play.
- How the row reads from the sofa.
