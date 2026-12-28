**TV 8.8 · Windows 9.0 · iPhone 8.5** (out of 10)

# Title pages with both the cast row and Trailer: independent review 5 (26 Dec 2026)

I looked at the pictures, read the code, walked the pages with the remote, the keyboard and taps, and ran the Trailer test on all three apps and the
TV's row test (no failures). "Measured" means I saw it happen; "code" means I only read it.

**What is good**

- The order is right everywhere: Play, Save, Trailer, then copies and subtitles, then the people. Play stays the one bright button.
- On the TV and Windows, Trailer costs no height: a film's buttons, six whole faces and their names all stand on the first screen.
- TV, measured on a film (The Departed) and a series (The Bear), each with Trailer, a copy pill, a subtitles pill and the cast. Trailer is two steps
  right of Play. The cast is two presses down from there on a film, three on a series. Up goes back to Trailer itself, and down again to the same person.
  The fullest measured row ends at 901 (limit 912).
- An actor opened while a trailer is still opening wins: no YouTube after it. Back returns to that person (measured on the TV).
- Cast that came 5 s late on the TV kept the focus on the card he was on (measured).
- Windows: Down from Trailer goes to the person under it, and Up goes back (measured).

## Must

None.

## Should

1. **iPhone: the two features together push the content down.** Trailer gave Save a line of its own (52 px), and on a series the "Creator…" line takes
   another 52. Measured at 393x852: a series' first episode starts at 680, so only one stands clear of the tab bar. At 375x667 a film's "Director and
   cast" starts at 590, behind the tab bar, and no face shows, so the cast row can't be found without scrolling. The empty picture above is 270 px on every size.
   *Fix:* in `phone.css`, `.dt-head` top padding `clamp(150px, 26vh, 270px)` instead of 270 px. That gives back about 48 px on the big phone and 97 on
   the small one. Check that the title still reads over the picture.
2. **Windows: the people line on a series takes the page there but not the keyboard.** It is two Tabs after Trailer. Measured on Severance: Enter
   scrolls to the cast (670 px), but the focus stays on the line, now off the screen. The next Tab goes to Season 1 and the page jumps back up (to 67).
   *Fix:* in `desktop/detail.js`, the `people` action: also focus the first `.dt-who .pp` with `preventScroll: true` when the keyboard was used. (The line
   came with the cast.)

## Could

3. **TV: "Opening YouTube…" lies over the cast's names** on a film, and over the episode's line and the people line on a series (measured: y 460 to 500).
   The longer "taken down" message covers three names. It is short, but it is the one place where the two features touch.
   *Fix, if wanted:* on this page show the message in the empty right end of the button row, or above the cast heading at the right.
4. **iPhone: the message covers names too** (`phone-opening`: the second and third). *Fix, if wanted:* say "Opening…" in the button itself.
5. **iPhone: a longer name cuts the people line and loses the count:** "Creator Sofia Marsh · Mara Lindqvis…" (`phone-series`), where Severance has a clean
   "+7". *Fix:* in `fitLine` (`people.js`), when one name doesn't fit either, show only the creator and the count: "Creator Sofia Marsh +8".
6. **TV: a series' page is full to the edge.** Everything from 56 to 514 is used; the episode's line ends at 489 and the people line starts at 492, so they
   read as one block, and the people line is easy to miss. Trailer didn't cause it. *Fix, if wanted:* one line of description on a series with people,
   and the room given to the gap over the people line.

## There before either feature (not scored)

- Windows: the focus ring on a season chip is cut at its left and top edges (`dt-seasons`).

## What I couldn't judge

- The real TV, PC and iPhone, real photos and long real names, YouTube really opening, and which iPhone size he has (Should 1 matters most on a small one).
