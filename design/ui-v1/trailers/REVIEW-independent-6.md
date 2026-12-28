**Windows 8.7 · iPhone 8.9** (out of 10; the TV was not reviewed again)

# Title pages with both the cast row and Trailer: independent review 6 (26 Dec 2026)

I looked at the pictures at all sizes, ran the Trailer test on both apps (no failures), and walked the pages at 1440x900 (keys and mouse),
375x667 and 393x852 (taps). "Measured" means I saw it happen; "code" means I only read it.

**Review 5's two Shoulds**

- iPhone, less empty picture: **done.** Breaking Bad at 393x852: the first episode starts at 611 (was about 659) and two stand clear of the tab bar (was one). At 375x667
  a film now shows "Director and cast" and the faces; the names are still behind the tab bar. At 430x932 the whole cast row and the posters show.
- Windows, the people line: **the focus now goes along** (measured on two series). Enter lands on the creator, Tab goes to the next person, Up to
  the episodes and Down back. With the arrows the ring shows round the photo. With Tab no ring shows at all: see Should 1.

**What is good**

- One clear order on both: title, facts, a short description, Play, then Save and Trailer, then the people. Play is the only bright button.
- Windows: a film's title, buttons and a row of faces with their names stand on the first screen, with the posters starting under them.
- iPhone: Save and Trailer are equal halves under Play, 44 px high, easy to hit. The people line is 44 px too, and a tap lands on the cast.
- The title still reads well over the picture with the shorter top, as a logo and as text, and the faces in the pictures stay clear of it.

## Must

None.

## Should

1. **Windows: Tab moves the focus but nothing shows where it is.** Measured on Severance: Tab from Trailer to "…", to the people line, Enter, then Tab
   along the people: no ring on any of them. The arrows do show it. The ring needs `html.kb`, and only the arrows, menus and row paging set it. It is
   older than these two features and probably the same on every page, but it hides the new step to the cast from anyone who uses Tab.
   *Fix:* in `desktop/main.js`, at the top of the `keydown` listener (before the early returns): `if (e.key === 'Tab') root.classList.add('kb');`.
   Add a check to `tests/people.js`: Tab to the line, Enter, and the first photo has the ring.

## Could

2. **iPhone, small size: the picture is dim all over.** At 375x667 it is 303 px high, but the top shade (130) and the bottom shade (260) kept their
   heights and now overlap, so no part is clear (`375x667/phone-film`: a dark picture turns muddy). *Fix:* in `phone.css`, `.dt-pic .st` height
   `calc(var(--dh, 270px) * .48)` (130 before, 83 on the small phone). Leave the bottom shade: the title needs it.
3. **iPhone: a longer name still cuts the people line and loses the count:** "Creator Sofia Marsh · Mara Lindqvis…" at 375 and 393; at 430 it ends in "+7".
   *Fix:* in `fitLine` (`people.js`), when one actor doesn't fit, show the creator and the count: "Creator Sofia Marsh +8".
4. **iPhone: "Opening YouTube…" still lies over the faces** at 375x667 (`phone-opening`). It is short. *Fix, if wanted:* say "Opening…" in the button.
5. **Windows: after a mouse click on the people line, the next Tab goes to Season 1** and the page jumps back up (measured: scroll 640 to 37). Rare, as it
   mixes mouse and keys. *Fix:* focus the first person after a click too; the ring stays hidden for the mouse anyway.

## What I couldn't judge

- The real PC and iPhone, real photos and long real names, the notch and status bar over the shorter picture, and YouTube really opening.
