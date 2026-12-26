# Highlights: seventh independent design review (25 Dec 2026)

**TV 8.2, Windows 8.4, iPhone 8.2** (out of 10).

A finished, careful feature. The main action is plain on every screen, I found no picture that gives a hidden result away, and the failure states say
what went wrong. There is no Must. What is left is one message in the wrong place, one misleading key hint, and small things.

Judged from all 67 pictures, one by one, and the code. "(code)" means read, not seen happening. The scores were set before I opened review 6.
Not judged: YouTube really opening on a TV, PC or iPhone, and the wait there.

## What keeps each app from a higher score

- **TV 8.2:** the "Hold" hint doesn't work from the button it stands beside (2); the messages while something is being looked up sit away from the button or
  move it (4, 5); the menu with the two cuts covers the text of the card it came from (6).
- **Windows 8.4:** a hidden game's card speaks about the provider, not about what to do (3); Home's ⋯ can't reveal (7); the lower half of that page is empty.
- **iPhone 8.2:** a message can cover the Reveal question (1); the same card text and ⋯ gap as Windows (3, 7).

## Must

None found.

## Should

1. **iPhone, `phone-opened-reveal-ask`: a short message covers the question.** "The full game isn't there yet" lies over "Reveal Bulls at Bucks?" and most of the sentence saying what revealing does.
   It happens when Reveal score is tapped within 2.8 s of a check that found nothing. That is the one question on the phone that can't be taken back. Messages sit above sheets
   (`app/phone/phone.css:55` z-index 80, `:398` z-index 60) at the height where a sheet's title is.
   *Fix:* take the message away when a sheet opens (`toast('', 0)` in `app/phone/ui.js` `sheet()`), or show it above the sheet.

2. **TV, `tv-opened-nba`, `tv-opened-team`: "[Hold] More" stands right beside Reveal score but only works on Highlights** (code). Reveal has no `data-hold` (`app/tv/js/cards.js:216`, `app/tv/js/nba/team.js:183`),
   so holding OK there is an ordinary press and opens the Reveal question (`main.js:115`). The score stays safe, but it isn't what the hint promised, and this menu is the way to the game's page once Reveal has taken its place.
   *Fix:* give Reveal the same hold menu, or show the hint only while Highlights has the focus.

3. **Windows and iPhone, `*-hidden-gamepage`: the card's title and text don't belong together.** "The score is hidden" is followed by "Your provider hadn't added the full game at 21:27", which reads as the reason. The TV says
   "Watch the highlights first. Rapt shows the score when you say so." (`app/tv/js/screens/game.js:92`); the other two say nothing like it before he has opened the highlights (`app/desktop/nbagame.js:95`, `app/phone/nbagame.js:95`).
   *Fix:* the TV's sentence first, the provider's in the smaller, dimmer line, as the opened state already does.

## Minor

4. **TV, `tv-hidden-finding`: "Finding the highlights…" lies over the Check now button**, and is far from the button he pressed. Windows has it at the bottom of the page, about 460 px below. Check now on the TV already
   answers on the button itself. *Fix:* say "Finding…" on the Highlights button, at a fixed width, on all three.
5. **TV, `tv-opened-checked`: the answer "Not there yet" is the button's label, and the button grows.** Its left edge moves about 40 px (of 1920), and its ring ends up close to the sentence. For 3 s a button names a state, not what it does.
   *Fix:* a fixed width for the longest of the three labels; or put "Not there yet" in the sentence.
6. **TV, `tv-hidden-two-cuts`: the menu covers the card's title and half its sentence**, with nothing dimmed, so scraps of text stick out ("n", "core when you say so."). Its title also lacks "on YouTube", which the other two apps have
   (`app/tv/js/gamemenu.js:19`, `nbakit.js:15`). *Fix:* dim the page behind this menu, and use the same title.
7. **Windows and iPhone Home: the ⋯ menu has no Reveal score for a hidden game** (code, `app/desktop/home.js:434`, `app/phone/home.js` `lineMenu`). Before the highlights are opened, the way is through the game's page.
   The TV's menu for the same line has it, and so do the game cards' menus on both apps. *Fix:* the same rows as the game cards' menu, Reveal last.
8. **All three, `*-hidden-ask`: "The NBA hasn't put up a video of this game that Rapt knows of" is hard to read**, and doesn't say whether to come back. *Fix:* "Rapt hasn't found the NBA's video yet. Try again later. A YouTube search may show the score."
9. **All three, `*-hidden-first-time`: it warns about the video's length without saying why that matters.** *Fix:* "Its page shows how long the video is (a long one can mean overtime), and other videos there may show scores."
10. **All three: "hadn't added the full game at 21:27" is an odd way to say it.** *Fix:* "Checked at 21:27: your provider doesn't have the full game yet. Rapt checks until Mon."
11. **TV Home, `tv-opened-home`: the hint says "Reveal", every button says "Reveal score".** There is room for it here. *Fix:* the full words, in this state.

Outside this feature (older, not counted): beside a crossed-out eye, "All games" on Windows and iPhone doesn't say it is the shield, as the TV does; the TV team page's record has no "as of tip-off" mark (`tv-hidden-team`);
the TV cuts "Mavericks" to "Maveri…" (`tv-card-menu`); on Windows "tap for Team stats" should be "click" (`desktop-team`).

## Review 6's findings

| # | Finding | Now |
|---|---|---|
| 1 | TV Home: "→ Reveal" stops being shown | **Solved** (code): always shown when it says Reveal (`home.js:312`) |
| 2 | TV game page: main button in the corner | **Solved**: it leads in the card, full size, with Reveal beside it and the provider's row below |
| 3 | "No highlights yet" wrong for most of its time | **Solved**: other words after 8 h, 30 h and 30 days; a list not read for 2 h counts as "couldn't look". New wording: finding 8 |
| 4 | TV: a finished check takes the focus back | **Solved** (code): only if it is still on that button or was lost, and no question is open |
| 5 | A check that finds nothing barely answers | **Solved**: a message, or the button's label on the TV. Side effects: findings 1 and 5 |
| 6 | TV: the hold hint in two styles | **Solved**: one key cap. Still only after opening. See finding 2 |
| 7 | "Open the game" | **Solved**: "Game page" everywhere |
| 8 | Menu labels don't line up | **Solved** |
| 9 | Windows: the card not part of the page | **Solved**: centred and narrower |
| 10 | iPhone Home repeats the facts | **Solved**: the card says only "Final" or "Ended" |
| 11 | Team card without a way to the game | **Solved**: the Last game line opens it (Windows, iPhone); hold OK (TV) |
| 12 | "Reveal score" with and without the eye | **Mostly solved**: buttons without, menus with. TV Home still says "Reveal" (finding 11) |

## What works

- "Highlights on YouTube" says what it does and where it goes, and leads on every main screen. On the TV it has the focus.
- Spoilers: ENDED instead of FINAL, records from before the game, no title and no length for a hidden game, no hint of overtime.
- Reveal always asks. On the TV, Keep hidden and Not now have the focus, and only a choice that shows no score is bright.
- Failure states differ: not up yet, not found, too old, couldn't look. Try again leads where it can help.
- The TV's hidden game page is now the best of the three: one card, one clear order.
- On the iPhone the main buttons are 44 pt high and the questions sit within the thumb's reach.
