# Highlights: independent design review (25 Dec 2026)

**Overall 6.5 / 10.** TV **6**, Windows **7**, iPhone **7**.

The idea is right and the game page mostly gets it right. The feature is held back by a spoiler gap when the video isn't
known, no route from the TV's Home, a TV that never says "YouTube", and replay controls that lead nowhere for this owner.

Judged from the 32 screenshots and the code. Nothing was run. Not seen:
- The Windows card menu: both `desktop-card-menu` shots show no menu. The test right-clicked the big card, not a game card.
- A hidden game's card menu: in all three `hidden-card-menu` cases the chosen game's score is showing.
- YouTube opening, the toasts, or the TV's Home. Points on these come from the code and say so.

## Must fix

1. **All three, hidden game, video not known: the button opens a page of results without warning** (`highlights.js`
   `openHighlights` → `searchUrl`). Search results show titles, thumbnails and lengths; the Worker's own comment quotes a
   real one, "INSANE OT ENDING Trail Blazers at Celtics". This is every press until `YT_KEY` is set, and afterwards whenever
   the video isn't up yet or the Worker doesn't answer. On the TV's hidden page it is the focused button, so one OK does it.
   *Fix:* when `show(g).hidden` and there is no exact video, ask first: "The NBA's video isn't found yet. YouTube's search
   may show the result." with **Not now** (focused) and **Search YouTube**. A known video can keep opening at once.

2. **TV, `tv-hidden-gamepage`: Down then OK reveals the score.** Focus now starts on Highlights at the far right. By the
   rule in `focus.js` (`pickIn`, nearest centre) Down lands on "Reveal Bulls at Bucks" (centre x 791, Highlights 840), and
   Reveal here has no confirmation. The page's own comment says entry must never risk a stray reveal. (From code, not played.)
   *Fix:* set the card row's `data-entry` to its first safe button, and give Reveal the same confirmation Home uses.

3. **TV Home: no Highlights on the game line.** The spec says the menu has it on Home too. That holds for game cards in
   Home's rows, but the Marquee line for last night's game (`screens/home.js`, unchanged) has it in neither its hints nor its
   hold menu. It is the first thing he sees the morning after. While no replay is found, Right says "Game page", the same as OK.
   *Fix:* for a final with no replay make Right **Highlights**, and add the row to the line's hold menu.

## Should fix

4. **TV, all shots: nothing says the button leaves Rapt.** "YouTube" appears nowhere: not on the buttons, the card menu or
   the two-cut menu. Windows and iPhone say it in menus, but not on the main button (`desktop-gamepage`, `phone-gamepage`).
   *Fix:* label the game-page button "Highlights on YouTube" on Windows and iPhone, and on the TV where it fits; on the TV's
   big card use the caption "Opens YouTube". Menu rows on the TV: "Highlights on YouTube".

5. **TV `tv-nba`, `tv-hidden-nba`; Windows `desktop-nba`, `desktop-hidden-nba`; iPhone `phone-nba`, `phone-hidden-nba`:
   the wrong button is primary.** Box score / Game page is pink (and focused on the TV); Highlights is outlined. The game
   page makes Highlights primary for the same game, so the two contradict each other.
   *Fix:* final and no replay: Highlights first and primary, Box score / Game page second. With a replay, keep the replay first.

6. **TV `tv-hidden-nba` (also `kept/`): the caption is crushed to "N / r."** beside the third button. This feature caused it:
   Highlights took the caption's space. By the widths, the "Watch from tip-off" and "Watch again" cards are at risk too; check them.
   *Fix:* drop "Pick the channel" from this card, which leaves room for "No replay found". Never draw a caption under about 120 px.

7. **TV `tv-gamepage`: four presses to the main button.** Focus starts on Bucks; Highlights is after Plays, Team stats and
   Rewatch…, and passing the tabs switches the page. *Fix:* without Rewatch… (8) it is three; also put Highlights before any
   secondary button, or focus it on entry when there is no replay.

8. **All three: replay controls that can't work for him** (older, but they now compete with Highlights).
   - `tv-hidden-gamepage`: a second pink button, "Pick the channel", whose only answer for him is "Your provider keeps no
     channels for replays". The card also says "Looked at 17:45 in 0 channel archives".
   - `tv-gamepage`: "Rewatch…" opens a sheet with that same dead end.
   - `desktop-gamepage`, `phone-gamepage`: "From tip-off" beside Highlights, with the same play icon, ends in a "No replay found" message.
   - `phone-card-menu`: "Watch from tip-off", and the same row in the Windows menu (code). The TV rightly leaves it out.
   - The Replays tab on Windows and iPhone.

   *Fix:* when `keptFor(g).kept` is 0 and no replay is found, hide Pick the channel, Rewatch…, From tip-off and the Replays
   tab. Reduce the card to "The score is hidden", one line, **Reveal**, and a quiet "Choose a video", since full games can
   still turn up in Movies.

9. **All three: a slow answer can act after he has moved on** (code). The lookup may take 5 s. The toast comes at 0.7 s and
   is gone at 2.7 s, further presses are ignored in silence, and nothing cancels it: press Back and YouTube, or the menu, can still open over
   another screen. *Fix:* keep "Finding the highlights…" up until it ends, drop the result if the screen changed, cut the wait
   to about 2.5 s, or look the video up when the game page opens.

## Minor

10. **TV `tv-card-menu`, `tv-two-cuts`: the `film` icon reads as a list or table** at TV distance (three stacked bars); Windows
    and iPhone have a real film strip. The icon is older, its use here is new. *Fix:* use the film-strip drawing on the TV.
11. **All: icons and words drift.** Play on the page button, film in the card menu, none on the big card on Windows and iPhone
    (`desktop-nba`, `phone-nba`). In the two-cut menu play and film suggest different actions.
    *Fix:* one icon for Highlights everywhere, and play for both cuts.
12. **All, two-cut menu:** "Highlights" repeats the button just pressed, and without lengths the choice is vague.
    *Fix:* "Short" and "Extended" (the NBA's own word), with lengths when the score shows. On the TV the menu has no title and
    covers half the button (the menu's placement is older); add the game's name and open it below the button.
13. **TV `tv-hidden-gamepage`: the focus ring reaches x 917**, 5 px past the safe area. *Fix:* inset the row's right end by 6 px.
14. **iPhone and Windows, Home menus:** the iPhone's Home line lists "Game page" before Highlights, everywhere else Highlights
    is first (code). *Fix:* one order.
15. **Older, seen in passing:**
    - `tv-hidden-gamepage`: the four buttons stick out of both sides of their card and the last line is cut at the bottom.
    - `phone-hidden-nba`: the date line is cut to "L" by the slab, and "11 games" passes the right margin.
    - `desktop-hidden-nba`, `phone-hidden-nba`: the crossed-eye icon sits above its text ("All games", "Score hidden").
    - `desktop-hidden-gamepage`, `phone-hidden-gamepage`: Reveal is offered twice.

## What works

- Highlights is the pink button on the finished game's page in all three apps, and the TV's hidden page opens on it.
- Lengths are left out of the hidden two-cut menus on all three, and shown when the score is. No video title appears anywhere.
- Asking only when there are two cuts keeps the usual case to one press.
- The Worker now accepts only "full game highlights" titles, which keeps clips that give the ending away out of the exact match.
- The Windows and iPhone two-cut menus name the game and "on YouTube", and are easy to read.
- There is always somewhere to go: exact video, then search; on the TV another app that takes the link, then a plain message.
- Live games don't have the button, and with a replay the replay stays the main action on the game page (code).
- Handing over to YouTube instead of embedding it is the right call for a remote.
