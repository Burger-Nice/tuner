# Rapt (was airglow): next round

**29 Dec 2026: the TV's Home on a game night redrawn, not released.** From the owner's photo of the real TV ("the whole thing looks off"):
`design/ui-v1/home-final/SPEC.md` 8a. Test: `tests/tv/home-tipoff.js`. Not seen on the real TV yet.

**28 Dec 2026: Break mode on the TV and Windows, released 29 Dec** (`design/ui-v1/break-mode/SPEC.md`). The owner picked it on 25 Dec;
his TV's Clock test worked on 28 Dec. Off until he turns it on (Account > NBA). Tried on made-up broadcasts only: a real game decides
whether the score bar is learned and the thresholds are right.

**26 Dec 2026: Who is that?, on Windows first (0.4.301; the owner: "the cast thing works").** Next: W closes the list again (it stacked another; `player.js` `oneMenu`). On the TV since 28 Dec 2026 (the owner chose it at 8.3; built with `-PwhoTv`, which CI always passes; what is left: `who/SPEC.md` 7). The owner picked it from the ideas: pause a film or an episode and see who is
on screen (`design/ui-v1/who/SPEC.md`, how often it is right in section 5). The iPhone's part (the cast under the paused picture) is
built but off (`CAST_HERE` in `phone/player.js`; the tests turn it on): the owner wants it released once it reaches 8.5. Not tried on the real TV (it may refuse to share an HDR picture; then only the cast shows).

**26 Dec 2026: the bar dead after Next episode or an earlier one, built, not released.** The owner, on Windows in full screen. mpv tells
the episode's length a moment after the file opens; the bar was drawn before that and not again while the pointer kept moving, so it
took no clicks (`desktop/player.js` `drawTrack`; the iPhone had the same hole). Also: controls redrawn in the middle of a drag sent
the drag to the very end (`scrub`). Test: `tests/next-episode.js` "the bar after a switch" (`__stubLate` in the stub). Seen with real
mpv in the real app on Linux, with a slow provider; not on the owner's PC. The TV reads the length live and isn't affected.

**26 Dec 2026: Up next in full screen on Windows, built, not released.** The owner: "when in fullscreen i cant see the next episode thing,
so sometimes the next one just plays suddenly". The card was inside the controls and hidden with them; now it shows by itself, in the mini
player too (`design/ui-v1/desktop-v1/SPEC.md`, "Up next on Windows"). The TV and iPhone showed it already. Test: `tests/next-episode.js`
"Up next while the controls are hidden". Seen in the real app with real mpv on Linux, not on the owner's PC.

**25 Dec 2026: actors and directors, released 25 Dec.** The owner: "when I press on a movie I can see the actors and director and then
press them for a short description maybe and then like be able to see movies they starr in". On all three apps, films and series
(`design/ui-v1/people/SPEC.md`). Tried only with made-up people on the test servers: not on the real TMDB, a TV, a PC or an iPhone.
Fifteen design reviews (the last: 8.5, 8.6, 8.6); what the last one left is in the SPEC.

**25 Dec 2026: highlights of finished games, released 25 Dec** (`design/ui-v1/highlights/SPEC.md`; reviewed three times, 7.8). A Highlights
button on all three apps opens the NBA's own video in YouTube; the owner's `YT_KEY` is in place and the finder reads the real titles.
Not tried on the real TV, PC or iPhone. Left from the review: after the highlights a hidden game stays hidden until he reveals it (offer
"Show the score" on the big card?); look the video up when the button is shown, so the press is instant.

**25 Dec 2026: a bug hunt on all three apps, released 25 Dec with the subtitles change (the file's own first).** Each fault was made to happen in a browser first, then fixed.
Tests: `tests/desktop/account-loss.js` (two PCs, one account) and `tests/hunt-fixes.js desktop|phone|tv <outdir>`.
- **Accounts, the worst one:** a device signing in could empty Saved and Continue watching on every device. When the provider's
  record was newer than the favourites (a changed password is enough), they came first, had no provider to go to, and were
  then sent as deleted. Now everything is read first and providers go in before the rest (`sync.js` `pull`). Also: signing out
  and in brought back what other devices had removed (`stateLeft`); so did a device that had been off for 90 days; and a
  favourite removed and saved again after 90 days never reached the others.
- **Wrong channel:** the TV after Saved was put in another order; Windows and iPhone after picking a group in the player.
- **Multiview:** two quick adds, or leaving while a tile started, left a stream playing with sound that nothing could stop. More
  tiles than the provider allows. A reminder's Watch, or the mini player, played on top of it.
- **Windows player:** Try again after mpv itself stopped did nothing (it said playing). Enter after Stay here went to the next
  episode. An episode picked in the list started from 0. A page opened from inside the player (Ctrl K, Search, Settings) stayed
  hidden behind it: now a channel goes to the mini player, a film stops.
- **iPhone player:** Next episode with no answer waited for ever and wasn't asked again; Subtitles off (or a language) carried
  over to the next film; what is on froze when the programme ended (Windows' channel list too).
- **Title pages, Windows and iPhone:** Start over on a series resumed; an episode could start after the page was left; a slow
  title opened late over another page. Windows: Back lost the place in a list.
- **Home and the TV:** the next episode in Continue watching didn't move on after watching; a title removed from it never came
  back when played again; the final stayed on Home past its half hour; Watch again began with a Special; Search's Play took
  another copy than the one part-way; a film only marked watched opened an empty player; two quick presses opened a title twice.
- Sentry on the same day: only the TV has ever sent a report, and its two code errors were fixed already (0.4.135, 0.4.139).
  Nothing from Windows: its reports were off and Account > About had no report rows (the owner's screenshot, 0.4.213).
  Electron 45 took `Buffer` out of sandboxed preloads, `preload.js` used it to read the reports' settings and the error was
  swallowed. Fixed; the built app's smoke test on CI now fails when the settings don't reach the page. The iPhone isn't
  affected (0.4.201's file has them), but has sent nothing yet either.
- After 0.4.219, on the iPhone: a film's own subtitles now and then never came (about 1 play in 8 in the simulator, older versions
  too). An mp4's subtitle track also comes as a second one of kind `forced`; when WebKit turned that on, the picked track got no
  cues. `phone/player.js` `syncSubs` turns it off and the pick on again. The simulator test's `none` detail shows it.
- CI's iPhone job runs on GitHub's Intel Macs (`macos-15-intel`): in December the Apple-silicon ones were often all taken, and a job
  that waits 15 minutes is dropped. They are slower: the first sign-in there can take 40 s.
- Not tried on the owner's TV, PC or iPhone. mpv is a stand-in in these tests; CI's `windows-test` job runs the real one.

**25 Dec 2026: finding the next episode, released 25 Dec with the browsing below.** The owner, on Windows: "a lot of issues for finding the next episode
for play next". What was wrong, all reproduced with the fake provider (`tests/next-episode.js`):
- Windows and iPhone, since 5 Dec: the title page lost the pressed episode's place in the list. A provider's episode started
  the series' last one instead; an add-on's played, but Up next found nothing after it.
- Next episode marked an episode watched and then saved its place over that, so it came back as part-way. An episode left
  in its first half minute counted as seen, so the one after it was offered. Windows and iPhone title pages didn't count what was
  watched from an add-on on an episode the provider also has.
- Windows: Home's next-episode card opened the page and didn't play; Up next never came without known skip times.
- After the provider's last episode nothing looked at the add-ons. The add-ons' episode list could be a week old. A series
  went on into its Specials. An episode the two sources name differently came twice.
- Now one rule (`nextep.js`, `tests/nextep-test.js`) for all three apps, and Windows and iPhone ask again while nothing is lined
  up, as the TV does (`hostkit.js` `nextAsker`). Not tried on the owner's PC, iPhone, TV or provider.


**25 Dec 2026: Rapt works out moods and More like this itself, not released yet (PR 13).** The owner tried the moods: Moana and Dune
were "hidden gems"; then he wanted lists that keep themselves up to date, for the whole app. Once a week a job reads what is written about
23,000 titles, learns each mood from films picked by hand, and publishes `titles.json` (`design/ui-v1/browse/SPEC.md` "How Rapt knows a mood":
how, how right it is, how to correct it). The first run on `main` after the merge publishes it; until then the app has the picked lists.
Not tried against the real Cinemeta or on the owner's devices: look for posters missing in a mood or in More like this.
The film's mood numbers (`alike.js` `feel`) are there for other features (something for two people).

**24 Dec 2026: finding something to watch in Movies and Series, released 25 Dec.** The owner asked to pick several genres, leave
genres out, "and maybe some more cool, intuitive and qol things". On all three apps (`design/ui-v1/browse/SPEC.md`): genres
wanted or left out (also for good), all or any of them, a live count, tags on the page, moods, Surprise me, New to me,
Hidden gems, Streaming on. No AI. Not tried on the real TMDB, a TV, a PC or an iPhone.

**24 Dec 2026, the second release of the day:** Play on a game (below), the score flash (`design/ui-v1/score-lights/SPEC.md`,
off until turned on in Account > NBA) and the clock test (Options > Clock test on a live game) go out together. None of the three
is proven on the real TV and provider yet.

**24 Dec 2026: Continue watching redesigned, released 24 Dec.** The owner: "tucked in the bottom and super small and looks lame".
It is now Home's first row on all three apps, called Continue watching (was Your shows). Windows and iPhone have new big cards
(a scene, the logo, the episode, what is left) that also hold the next episode of followed shows, with Mark watched and Remove
in the menu; Windows Saved > History uses the same cards. Not tried on a real PC, iPhone or TV.

**24 Dec 2026: Play on a game opens the channel that has it.** The owner: Play mostly opened a channel that wasn't on, and
the provider seems to make a channel when a game starts. What was wrong: the channel list was only checked when the app
started; one team's name was enough (yesterday's "Grizzlies @ Lakers" passed for tonight's "Grizzlies @ Jazz"); the best
picture came before the right game; a numbered channel picked once stayed the team's channel; nothing moved on from a dead one.
- Now `playGame` (player.js, all three apps), `freshGames` (catalog.js), `feedrank.js`, and the players' `nofeed` event: no
  picture in 15 s (20 s on Windows and iPhone), two failed starts, a drop that stays, or a clip that ends within a minute twice.
- Not tried on the owner's provider: how it names its game channels is a guess from how others do it. A channel that shows a
  still "no event" picture without ever ending can't be told from a game; switching to another of the game's channels within
  3 minutes puts it last for that game. Multiview uses the new order but doesn't move on from a dead channel.

**24 Dec 2026: the Windows and iPhone players catch up with the TV, in the combined release of 24 Dec** (with the provider,
debrid-download and small-viewer changes below). What the two shared modules hold: `hostkit.js` (the score's lag clock, the
reconnect waits, Sync's clocks, the file's own subtitles), `hostprefs.js` (the Account settings), `guidecheck.js`.
- Windows plays replays (every one was refused). Both: a live channel that drops is asked for again (2, 4, 8, 16, 16, 16 s), a
  stuck picture counts as a drop (12 s live, 20 s a film), offline waits for the network, a failed copy is tried once more from
  there and then the next one plays by itself (3 at most, never one that only downloads), and scores wait through a pause.
- Windows: add-on titles start with their own English subtitles, Sync by the game clock, a typed channel number outside the list.
- iPhone: next episode for add-on series with Up next, Skip intro / recap, subtitles from OpenSubtitles (as text tracks, so
  picture in picture shows them) with Early / Late, Sync, Not the game?, Home rows.
- Account on both: Subtitles always / foreign / off, with sounds, Shown first, Replays play, Check the guide; Stream format on
  Windows only (the iPhone plays HLS only).
- Test: `PW=... node tests/players.js desktop|phone <outdir>` (serve.sh first), `node tests/hostkit-test.js`. Not tried on a real
  PC, iPhone or provider. Not done: the TV's diagnosis card, its first-replay check on Windows (`replayCheck: false`).

**24 Dec 2026: a provider changed on one device opens on the others, released 24 Dec with the combined release.** The owner changed his provider on the TV
and the laptop stayed on the old, ended one: the login synced into the list, but which provider is open (`active`) is each
device's own, nothing listened to the change, and Windows and the iPhone had no way to switch.
- `account/flow.js` `follow()`: a provider added on another device opens here, a changed login is used at once, an ended or
  refused provider gives way to another of the account's that answers. Not while something plays, not on a device's first sync,
  and never away from a provider that only doesn't answer. Switching by hand between two providers stays per device.
- A provider change is sent at once (it used to wait 5 s, and then until the stream opened after it was closed). The PC also
  asks the account when its window gets the focus, every device when its provider stops answering.
- Stremio: the newer sign-in wins (`rules.js` `stremio`); a device on the old link could put it back by touching the record.
- Account > Provider on Windows and the iPhone: Switch provider. "Active" is no longer shown past the end date or while the
  provider is silent (`accountFacts`), and the player and Check the connection say which it is (`troubleOf`).
- Tests: `tests/desktop/provider-follow.js` (two PCs, one account), `tests/desktop/provider-down.js`.

**23 Dec 2026: the Windows app's top bar and a round over its pages, on `tv-redesign`, not released.** The owner found the
sidebar "lame" and asked for a rethought top bar with Netflix as inspiration, and the whole Windows UI improved. This overrules
`desktop-v1/SPEC.md`'s sidebar.
- One 56 px bar that is also the title bar (`main.js` `drawBar`): Back in the page's margin, the logo, six words (the logo's
  curve under the chosen one), his team's live score beside NBA, what the mini player plays, Search (Ctrl K), the account menu.
  Clear over Home's and a title's picture, solid on scroll. In the player it is the 40 px strip (`html.theater`). Windows'
  caption buttons are clear and as tall as the bar (`win:titlebar`). No more rail or Ctrl B.
- One left edge on every page: `--gx` 56 px. Home: no box round the lit line, the lineup sits right above the first row.
  `home.js` `drawRows` replaces only the cards that changed; keep it so, a full redraw makes clicks miss.
- Movies and Series: one line with a Genres button. Saved: an empty tab says what to do. The guide was empty after the
  player (it was measured while hidden, width 0): fixed in `live.js` `dims` / `seen`.
- Four independent review rounds the same day. Movies and Series open on a title of the day (`library.js` `featured`); a game's page
  has both teams' colours; both conferences side by side from 1500 px; pictures step back on scroll (`--sd`, set in `main.js`
  `shade`); scores always say whose they are. `BD=<a picture>` gives the views test a real backdrop.
- 0.4.169 released 23 Dec: the Windows redesign and the TV freeze fix (0.4.165, the same code, had only the Windows file: Maven answered
  429 to the Android build). On `tv-redesign`, not released: the Windows empty-controls fix below, the CI fixes (the Android build
  retries, a release needs both builds, AltStore's list, missing from the releases since 0.4.150).
- 24 Dec: the Windows player went dead to the mouse until a key resized it (the owner). An Electron fault
  (electron/electron#56379): a never-focused, never-throttled window shown again gets no presses until it is resized;
  `main.js` `wakeOverlay()` resizes it by a pixel and back (released, 0.4.185), and `W32.showInput()` shows the hidden input
  window itself when the pointer comes onto the overlay (needed at 125 % and 150 % scaling). Take both out once Electron has the fix and `tests/desktop/pointer.js`
  passes without it. Also: a click no longer needs the button to survive a redraw (`overlay.js`), and Mute stays put when the
  volume slider unfolds. Test alone: `-f tests=pointer`.
- 24 Dec, released 24 Dec with the combined release: the mini player grew without end while it was moved at 125 % or 150 % scaling (bounds read back and set
  again round up each time, electron/electron#27651): its size is kept in `m._size`, never read back to be set. A sized-up
  `mini.json` from before is dropped once. It also stays on top when it opens from full screen (`pinMini`).
- The Windows player's controls could come up empty (6 of about 45 CI runs, both picture modes, long before the redesign). Likely
  cause: a page that loads without `window.tuner`; not proven, it wouldn't happen on demand. `app/desktop/bridged.js` checks every load,
  loads again and refills the overlay (`tests/desktop/bridged.js` forces the fault). If the spike fails there again, its log
  line "overlay empty:" says which side lost it.
- Not built: a reminder for a programme that isn't a game (the guide only offers "Watch the channel").
- `PART=1` and `PART=2` of `tests/desktop/views.js` can run side by side.

**23 Dec 2026: the page behind the TV player froze, fix on `tv-redesign`, not released.** Android's web engine freezes a page
hidden for about 5 minutes, so another copy, the next episode and the saved place waited until the player closed.
`TunerPlayerPlugin.wakePage` tells the page it is visible for a moment every 25 s and before every question. CI's
`tests=hold` watches a channel for 6.5 minutes and measures the page's longest silence.

**23 Dec 2026: the game clock in team colours, clearer greys, released as v0.4.152.** The clock's panel wears my team's
colours when they play, otherwise the home team's (`util.js` `clockPalette`, `games.js` `clockVars`; Memphis is navy and gold). The owner tried a
version with less pink and said no: pink stays. `--a-text-3` is a real step below text-2 now; over video, and in the TV's native player, it keeps the old bright value.

**23 Dec 2026: a speed and robustness pass, released as v0.4.150** (looks unchanged; compared picture by picture).
- Guide: ▲▼ rebuilt all six rows on every press, because the progress bar's width was written to the millisecond. Whole
  percents now, the row marker is a class, and the panel is written before focus: about half the work per press
  (11.8 → 6.2 ms on the PC). Keep anything that changes by the second out of a row's html.
- Search: the keyboard is drawn once and the letter shows before the results (11.4 → 9.0 ms a letter).
- A server that answers and then stalls halfway is given up on (provider, TMDB, accounts); it used to hang for good.
- One box score loop however many pages ask; the long lists' loops give way to the remote; empty guides are asked again
  after an hour, and channels the provider links no guide to are left out of the guide-empty report (AIRGLOW-2).
- Player: nothing re-tunes behind the home screen, the old stream closes before the next one opens, live is let go 11 s
  after leaving it, a failed logo is tried again after a minute, no drawing ahead on TVs under 2.3 GB (AIRGLOW-5).
- Tried and dropped, no gain measured: containment and font-measured facts lines on Home. One bundle for the cold start
  isn't worth it: the modules are preloaded already, and error reports name files by path.
- Seen in the player, not fixed: the game panel's Sync button is cut off beside Plays; the key hints sit on the subtitles' line.

**10 Dec 2026: the app is renamed Rapt.** The owner dropped the Rapt layout and kept only the name and the logo, in
today's look (`design/brand-v7/rapt/DECISIONS.md`, the 9 Dec section; `design/brand-v8/`).
- Built on `tv-redesign`: every visible "airglow" says "Rapt" on all three apps and the account pages; the Curve logo
  files in `app/tv/brand/assets/`; his violet icon tile and TV banner; the Reel start-up in today's colours with its
  own sound; the Look switch, "Try Rapt" and the Rapt Home removed. New invite codes read `RAPT-XXXX-XXXX` (old
  `AIRGLOW-` ones still work).
- Internal names keep "airglow" / "tuner" on purpose (the list is in `CLAUDE.md`'s first paragraph). The TV's code
  screen still shows `acct.airglow-tv.workers.dev`; a Rapt address needs a domain.
- Only the real TV can confirm: the start-up's sound through SoundPool under its new file names, how long the empty
  splash shows on a cold start (if over about half a second, bridge it with a still lit tile, BRAND-v8 §12 item 5), the
  Reel's frame rate, the violet banner in his launcher.
- Not made: Android's themed icon layer, iOS's dark and tinted icons. The AltStore source still names the app "Tuner"
  with the old icon (`scripts/altstore-source.js`).
- Released 9 Dec as 0.4.144: the copy hand-over fixes (a dead link switches after 20 s, expired links are asked for
  again, a failure while offline waits), the second name in another script dropped from titles, the Home crash.
- Local Home tests that fail on the old code too: `home-gamenight` "Watch live · → From tip-off"; `home-rows` "the end"
  is a timing flake.

Below is the 8 Nov hand-over, kept as it was.

Where things stand (8 Nov): v0.4.125 is on the TV (Philips 55OLED810/12); the iPhone app (AltStore) and the Windows
app ship from the same release. 0.4.125 has the file's own English subtitles first, English descriptions (Cinemeta,
then TMDB), and the Copies lists' extra facts (sound, codec, size, language, release group); its iPhone test passed,
the TV emulator passed on the version just before. The TV app lives in `app/tv/`, the iPhone's in `app/phone/`,
Windows' in `app/desktop/` + `main.js`
/ `mpv.js`; all three share `app/tv/js`. Pushing `tv-redesign` to `main` releases v0.4.<run>; the TV updates itself.
CI: `gh workflow run build.yml --ref tv-redesign -f tests=both|tv|phone|windows`.

**Released 8 Nov:**
- **0.4.127:** error reports through Sentry on all three apps (`design/ui-v1/error-reports/`).
  - Sentry project `airglow`, EU.
  - Account › About/App has "Send error reports" and "Send a report now".
  - The owner's first report from the TV arrived (AIRGLOW-1).
- **0.4.130:** Media3 1.6.0 → 1.11.1, the copy check fixed for it, and "Send a report now" carries what's playing.
Themes are on hold: the owner wants them redone with his design plugins and may do a full rebrand first
(`design/ui-v1/themes/RESEARCH.md` holds the research).

**Open (8 Nov): sound out of sync on add-on episodes** (his report, after 0.4.127):
- TV speakers, a steady delay, add-on (Stremio) episodes. Switching to another copy a couple of times fixed it.
- 0.4.130 has Media3 1.6.0 → 1.11.1. Its 1.8.0 notes list better start-up when audio doesn't begin exactly at
  the requested position, which is what a resume does.
- "Send a report now" now carries what's playing: sound format, channels, `audioOut` (pcm = decoded, eac3/ac3/dts =
  passed to the TV's chip), container, resumed, underruns.
- If it comes back, ask him for a report while it's off, and read it in Sentry.

**First thing to check with the owner:** after 0.4.119, did his TV's add-ons and movies come back (Account's sync line
should say Synced)? If not, the line now names the reason (code, or file:line).

## Done (see CONTEXT.md)

The iPhone app v1 and its NBA tab, the Windows app (desktop-v1), airglow accounts and sync, English first (copies,
sound, descriptions, subtitles), speed pass 2 (instant Home logos).

Team and League pages, best-quality game channel, the playback diagnosis, catch-up / rewatch, subtitles + real quality
per copy, add-ons (Stremio protocol, direct links only).

## Left from the built features

- **Catch-up:** pause / rewind on live turning into the programme's replay, "Try a replay" on a failed channel and in
  Account > Provider, Check the guide's Replays line per kept channel, the "expired" caption on a replay past the
  archive's days (`design/ui-v1/catchup/SPEC.md`). After a matched re-air, the next
  programme shows its real start, not `·` (S3).
- **Subtitles:** subtitle add-ons other than OpenSubtitles are fetched but not listed in the Subtitles sheet. RANKING.md
  4.3's series rules: "This episode's length is unusual for this series" (`episodeNote` unused) and a series made Sure by
  its episodes' lengths (`imdb.js` never passes `epLens`).
- **Add-ons:** what `design/ui-v1/addons/SPEC.md` marks for later. Torrents stay out (direct links only). From bug hunt 2:
  Home asking ahead for
  the first Continue watching add-on card (SPEC 5.4); the setup card without a Stremio sign-in (the phone page has no
  paste-the-setup state, SPEC 3.5/3.7); Search's "4K from Northlight" on a provider title (SPEC 6); "Only titles your
  provider has" counting add-ons that give no copies (S10); Back from the Add-ons list landing on the avatar (SPEC 2.2).
- **Out of scope for now:** VOD "Pause and load ahead".

## airglow accounts (built, design/ui-v1/accounts-v1)

The Worker is live at `https://acct.airglow-tv.workers.dev` (CI's `accounts` job deploys it on manual runs of
`tv-redesign` and on `main`). What the owner does once: make his account on the iPhone or the PC with
`Create an account with an invite`, typing his `AIRGLOW_OWNER_CODE` phrase in the invite field; keep the recovery key.
Then the TV: Account › airglow account › Sign in on your phone (or the first screen). Open items: SPEC §11 (an
`airglow://` QR, whether the three-letter step shows on his home network, the in-app scanner, Argon2id).

**Never rename or delete the `acct` Worker:** its `PEPPER` goes with it, and then nobody can sign in again or recover
(signed-in devices keep working; the data stays safe). Rotate with `PEPPER_PREV`, never by deleting.

## Small things left from 7–8 Nov
- The owner's TV: confirm the sync recovered (above). Windows: still no report from his laptop.
- Subtitles: "the file's own first" (25 Dec: any of his languages, `en-US`, tracks with no language) is untested against a real file; the
  iPhone (HLS) rarely has in-stream text tracks and still uses OpenSubtitles.
- Descriptions: an add-on title with neither an IMDb nor a TMDB id keeps no description rather than a foreign one.
- Ideas offered on 7 Nov (his pick pending): the Google TV home screen row, reminders over other apps, skip intro
  from chapters / learnt per show, Home asking ahead for the first Continue watching copy (instant play), multiview.

## Next features

The owner's pick list (29 Oct), in my suggested order:
1. **Reminders.** Set from a guide programme or a game. In the app: a card at the right moment. Over other apps
   (PS5 on HDMI): an overlay card ("tips off in 5 min · OK to watch") using "Display over other apps", fired by an
   exact alarm even when airglow isn't open; OK switches to airglow and tunes. If the TV won't draw over HDMI,
   fall back to a notification and the in-app card.
2. **Google TV home screen.** Continue watching and "your team plays tonight" on the TV's own home screen (Watch
   Next via androidx.tvprovider, or whatever Google TV on this Philips actually shows).
3. **Multiview.** Two games side by side (two ExoPlayers), if the TV's chip decodes two streams at once.
4. **Skip intro backup.** When TheIntroDB doesn't know an episode: the file's "Intro"/"Credits" chapters, or learnt per
   series (he skips once by hand; the next episodes offer the same skip). The owner still owes us: Options > Intros in
   this show on an episode with no chip ("Not known for this episode" or not).
5. **A simple mode for his mom's TV:** big text, fewer rows, Icelandic first, no NBA unless she wants it.
6. **A web version** (a friend's VIDAA TV): needs a hosted server for the provider's streams; ask the owner first.

Questions to answer on the real TV first: the OS / API level, whether an overlay draws over an HDMI input, whether
"Display over other apps" can be switched on in Settings (or needs `adb shell appops set app.tuner
SYSTEM_ALERT_WINDOW allow`), what the Google TV home screen shows from a sideloaded app, how many decoders there are
(`MediaCodecList`, `getMaxSupportedInstances`), and what the provider sends for catch-up and the guide (the guide still
says "No guide information" on some channels: Account > Provider > Check the guide shows the raw answer).

## Working from a computer on the TV's network

1. On the TV: Settings > System > About > tap "Android TV OS build" 7 times to unlock Developer options; then
   Settings > System > Developer options > turn on USB debugging and Network debugging (or Wireless debugging).
   Note the TV's IP address (Settings > Network).
2. On the computer: install Android platform-tools (adb), then `adb connect <tv-ip>:5555` (Wireless debugging on
   Android 11+ may ask to pair first: `adb pair <ip>:<pair-port>` with the code shown on the TV). Accept the prompt
   on the TV.
3. Handy: `adb install -r Tuner-TV.apk` (from the latest release or a CI run), `adb logcat | grep -i tuner`,
   `adb exec-out screencap -p > tv.png`, and Chrome's `chrome://inspect` to debug the app's WebView on the TV.

## House rules

In `CLAUDE.md` (read automatically by Claude Code).
