# airglow: the whole story so far

Everything a new session needs that isn't obvious from the code: what was asked, what was decided and why, what
shipped, and how the owner likes to work. Read this, then `CLAUDE.md` (how the code fits together, the rules) and
`NEXT.md` (what's next). The project ran in one long Claude Code cloud session from 24 to 26 Oct 2026.

## The owner

- Builds this for himself. Mainly watches NBA, above all the **Memphis Grizzlies**, on a **Philips 55" OLED Ambilight
  4K, 55OLED810/12 (Google TV)** with the remote. Also has a Windows laptop and an iPhone.
- Writes casually and fast ("fuck yeah", "fireee", "release baby"). Likes big ambition and top-notch polish, and wants
  plain answers. Tests on the real TV and reports with photos. Has the Max plan, so cost isn't a worry, but don't waste.
- Enjoys the agent-team way of working: specialist agents (brand designer, UI/UX designer, engineer, reviewers, bug
  hunters) that critique and score each other's work.

## How it got here (timeline)

**24 Oct, "can we make an IPTV player real quick, everything I find is so lame".**
- Built "Tuner": an Electron Windows app with Xtream Codes, M3U and mpv playback, self-updating from GitHub releases.
- Added live NBA scores, box scores and play-by-play from ESPN's public JSON, in team colours, with a score delay so the
  score doesn't run ahead of the stream. 4K/HEVC playback. A first logo (scanline T).
- Added an iPhone app (Capacitor) released through AltStore.

**25 Oct, "now I got my TV, it's Google TV Philips".**
- Added the Android/Google TV app: a Capacitor WebView UI with a native **Media3/ExoPlayer** player
  (`android/app/src/main/java/app/tuner/player/`), always the top quality, plus a 4K/HDR badge.
- The APK is signed with a key kept encrypted in the repo. Its password lives only in the `TUNER_KEY_PASSWORD` GitHub
  secret. The owner offered to make the repo private or commit the password; the answer was no, keep it in the secret.
- Self-update on the TV from `android.json` in the latest release. An Android TV emulator test runs in CI.
- The owner wanted separate builds per device after a "Layout" switch got stuck zoomed on the TV. Now each build is
  locked to its device (`scripts/build-web.js tv|phone`).
- Remote-first TV layout:
  - The keyboard only opens when OK is pressed on a field.
  - The update prompt is reachable with the remote.
  - Subtitles, picture size and Match frame rate.
  - A Popular sort plus filters.
  - IMDb ratings (from IMDb's free datasets) for Popular and Top rated.
  - A new Account page.
- The owner asked for "agents that work together, one UI/UX expert, one QoL expert…, they review and rate". So:
  - **Audits:** a UI/UX audit (5.0/10), a speed/memory audit, and fixes from both.
- **Brand:**
  - **Agents:** a brand agent ("Fable" at first, then Sonnet because Fable was expensive) plus an independent UI reviewer.
  - **The 7.5 bar:** the owner's process is that the reviewer scores, and if it's under 7.5 the reviewer writes a review
    and the brand agent goes again. **Never tell the reviewer about the 7.5 bar.**
  - **The rounds:**
    - v2 "Needle": the T of TUNER as the mark.
    - The owner: "doesn't scream TV and shows and movies watching awesomeness"; the name can change too.
    - v3: four directions (SLATE, airtime, TIPOFF, …).
    - The owner loved airtime's gradient and name, SLATE's colours (but "slate" is taken by another project of his),
      and TIPOFF's slant.
    - v4 hybrids: **airglow**, FLARE, SKYLIT. The owner: "I really really like airglow".
    - v5: airglow Soft and Sharp. The owner picked Soft, with Sharp slanted bits for the NBA section.
    - The owner then rejected the glow ("looks cheaply made") and picked the earlier echo mark.
    - v5.3–5.4 refined it: a wedge with three tucked bands, pink→violet, no glow. Reviewed 7.5.
    - The tile's corner hue is near Twitch purple, a deliberate owner decision: "looks nothing like twitch".
  - **Palette:**
    - ink `#0C0B12`
    - chalk `#F3EFE6`
    - orchid `#E04BFF`
    - pink `#FF5CB8`
    - violet `#5B2BD9`
  - **Rules:** red is for LIVE only, and there's no amber or yellow. Files are in `design/brand-v5/v5.4/`.

**26 Oct, the airglow TV interface.**
- **The design team:**
  - **Brief and process:** a UX brief (top bar, not a side rail) and a UI designer with the brand agent and UX expert
    as consultants. "The UI can look completely different, be creative." The owner asked for a launch animation.
  - **Milestones:** all screens, the player overlays and the launch animation were designed in `design/ui-v1/` (UI-SPEC.md,
    43+ mocks), then went through UX checks, brand checks and independent reviews (6.5 → 7.5).
  - **Spoiler shield:** hides scores until you reveal; watching a game counts as revealing it.
  - **Synced score delay:** per channel, matched with "Match the game clock".
  - **Choose-channel and backup feeds** for the game.
  - **Team colours:** after the owner said "team colours should stay, it's the teams' colors", plates use each team's
    real primary with a secondary 4 px bar. Memphis and OKC are darkened slightly for contrast.
- **The port:** to the app (`app/tv/`) and the native player overlays (ListPanel, GamePanel, VodControls, Ui), plus
  the rename to airglow (icon, TV banner, splash) and the launch animation. An engineering agent measured speed at 6x
  CPU throttle, and the fixes followed. **First airglow release: v0.2.41 / v0.2.45.**
- **Owner feedback from the TV, then fixed:**
  - The guide showed "No guide information".
  - The filters couldn't be reached with Down.
  - Movies' Sort/Filters couldn't be reached.
  - The top bar switched page by itself.
  - Only one genre could be filtered at a time (now multi-select).
  - The launch was too fast (now about 2.3 s with a hold).
  - The "g" was clipped.
- **Sounds:** the brand agent made a sound set (`design/sound-v1/`): launch, focus tick, select, back, open/close,
  toggles. "Change the whoosh", then "none and the long version": the long launch sound, no wipe sound. Later the
  owner said: **"the sounds are fine, don't worry about how they sound, just make them fast"**. The design is final.
- **Joint engineer + UX review:**
  - Speed: chunked catalog storage, a guide request queue, Home ready sooner, a launch key-skip.
  - Fixes: the offline bar, honest guide labels, Back to the exact item.
  - Then the to-do list:
    - a cached NBA schedule
    - cancellable sign-in with errors under the fields
    - "None" and all 30 teams
    - "Tonight's games" on Home
    - Series Down landing on the resume episode
    - wording fixes
  - **Released v0.2.53.**
- **Owner on the TV:** "sound isn't there" (he had it off), "intro lagging", "No guide information" still,
  bottom-row titles cut in grids, More like this "lame" with duplicates, overlaps on title pages, Settings boxes
  clipping, the NBA grid's empty space, sounds "delay behind what I do", and "can't go into the search results".
  All fixed:
  - **Sounds:** they now play through Android SoundPool (native), not the WebView, and default to On.
  - **Intro lag:** Home is drawn once during the intro, not 3–4 times.
  - **Guide:** a full-table fallback, the clock-offset logic and a "Check the guide" readout in Account.
  - **More like this:** rebuilt with scoring.
  - **Search:** Right goes from the keyboard into the results.
- **New features:**
  - **Full description:** Up from the buttons on a title page.
  - **Quality in the player:** see and change it (Options > Quality).
- **The bug hunt ("bug exterminators roll out"):** five agents (Home/sign-in, Live/Saved, Movies/Series/detail,
  NBA/game/Search/Account, plus a code review) were given QA research (TV safe area, D-pad rules, boundary values,
  live-update, flood and bad-network tours). They found about 70 issues, all fixed. **Released v0.2.58.**
- Owner: "it's wonderful brother we've made something amazing."

**27 Oct, the NBA pages, buffering and the diagnosis (released v0.2.66 overnight, with the owner's OK to release).**
- **NBA tab:** a section row (`Games · [crest] Grizzlies · Standings · Leaders · Team stats · News`), every team's page,
  the player sheet, the team picker (design `design/ui-v1/nba-pages/`, reviewed 6.8 → 7.8). The spoiler shield covers
  all of it: a seen store `{ upTo, ids }` (seen = Reveal or the final buzzer while watching; 7-day / 3-day auto-seen),
  records counted from seen finals, standings/leaders/team stats copied at tip-off, news covered and scanned.
- **Owner asks, done:** the highest-quality copy for games (`bestChannel`); "my game constantly hitting the load": live
  `.ts` streams now wait for 6 s of picture after a stall (was 3), 12 s read timeout, calmer reconnects, and the stall
  and pause lag is added to every score delay; "sync score just doesn't work": the clocks now come from a fresh ESPN
  fetch and messages show over the open panel (the emulator test presses Sync); "is it my internet or the provider": the
  playback diagnosis (`design/ui-v1/diagnosis/`, reviewed 6.3 → 7.2 → 7.8): a card naming the side at fault with one
  action, Options > Connection, Account > Provider > Check the connection.
- **Designed, not built yet:** catch-up / rewatch (`design/ui-v1/catchup/`, 6.3 → 7.4 → 8.0; owner's answers in its
  section 13: a `Replays play` setting, seen at the buzzer, `Watch live` first, "Replays for 3 days"); subtitles from
  OpenSubtitles + real quality per copy (`design/ui-v1/subtitles/`, owner: "sometimes no subtitles, bad quality") and a
  Stremio-compatible add-on system (`design/ui-v1/addons/`, owner: "just do stremio's system on our app"; direct links
  only, no torrents), both in their second design round.

## What the app does now (v0.2.66)

- **Sign-in:** an Xtream server/user/password, or a full get.php link, or an M3U link. Several saved accounts.
  Three quick choices: your team (or None), the spoiler shield, and your languages.
- **Launch:** the airglow logo builds and wipes to Home, with a long launch sound. A key skips it once Home is ready.
- **Top bar:** Search · Home · Live · NBA · Movies · Series · Saved, with Account at the right. It hides when you
  scroll down.
- **Home:**
  - **Hero:** your team's game (from 3 h before tip-off), else Resume, else the last channel.
  - **Rows:** Continue watching, On now, and Tonight's games.
- **Live:** a guide grid (2.5 h window, favourites first), a Now panel, the group sheet, digits to jump to a channel,
  and hold OK to favourite.
- **NBA:**
  - **Hub:** day chips, your team's hero, and the games grid.
  - **Game page:** the box score (with FG), plays and team stats.
  - **Scores:** the shield and the synced delay everywhere.
- **Movies/Series:** Popular (IMDb-weighted) and other sorts, quick chips, Filters (multi-genre, language, quality,
  subtitles, IMDb, decade), versions merged into one card, title pages with More like this, the full description,
  seasons and episodes.
- **Search:** an on-screen keyboard, suggestions and results.
- **Saved:** channels (reorderable), movies, series and history.
- **Account:**
  - **Provider:** the provider details, Check the guide and Refresh.
  - **Settings:** playback, sound (On/Quiet/Off), NBA (team, shield, score on picture, delays), languages and Home rows.
  - **App:** updates and About.
- **Player (native):**
  - **Live:** zapping, the channel list, groups, the game panel with the box score, a "your team is live" chip, the
    score bug, Sync score and other feeds.
  - **Options:** subtitles, audio, picture size, Quality, speed and Match frame rate.
  - **Movies and shows:** a seek bar and Up next.

## v0.2.70 (27 Oct)

What the owner asked for after v0.2.66, built from designs that passed review, then four report-only bug hunters
(catch-up + the shield, subtitles + quality, add-ons, a code review), every finding fixed or listed in `NEXT.md`, and
CI 45/45 before the release:
- **Catch-up / rewatch** ("being able to rewatch games"): Watch from tip-off on Home, the NBA tab, team and game pages,
  past programmes in the guide (◀ before now), a timeline with the quarters; the shield holds while you're behind in a
  replay; seen at the replay's final buzzer. The owner's answers: Replays play (option to choose), Watch live first,
  seen at the final buzzer, "Replays for 3 days".
- **Subtitles from OpenSubtitles and real quality per copy** ("sometimes no subtitles, bad quality"): Always on,
  Icelandic first; each copy's real resolution, HDR and sound are checked (one connection at a time) and the copies are
  ranked by what they really are (`design/ui-v1/copies/RANKING.md`).
- **Add-ons, Stremio's system** ("just do stremios system on our app"): Stremio account sign-in with a code (his whole
  Stremio list comes over and stays in step), Stremio's list, a link from the phone, typing one; catalogs in
  Movies/Series, add-on copies next to the provider's, direct links only (no torrents; debrid add-ons work).

## v0.3.71–0.3.81 and 0.4 (27–29 Oct)
- **0.3.77:** skip intro / recap (TheIntroDB, design/ui-v1/skip/), Up next at the credits, search by type (All / Movies /
  Series / Channels), Pick the channel for a rewatch, the add-on menu fix, episodes watched from an add-on copy counting.
- **0.3.81:** the new Home (design/ui-v1/home-final/, A "Marquee" picked from six directions over two rounds; reviews
  7 → 7.5): 3 big lines (4 on a game day) whose lit one opens in place, the browsing rows (personal genres, blends,
  Because you watched, In Icelandic, Trending…), TMDB with the owner's key (Account > Provider), films and series from
  add-ons only (the provider is live TV, the owner's call), the add-on library in Movies / Series.
- **0.4 (this release):** his first-day Home report (14 items: the Continue card's picture, Down's motion, Right needing
  several presses, hold OK playing, Back restarting, 3-line plots, the Channels row, curated rows and more of them, In
  Icelandic, Stremio list names, the episode row shaking, no Add-on badge); bug hunt 3 (Live, Search/Account, NBA,
  Home/library; about 40 bugs fixed); Up next for add-on episodes from Continue watching; the player controls v2
  (design/ui-v1/player-v2/, reviews 7.4 → 8.1); the speed pass (Home was redrawing every 80 ms; now idle); Search's ▼
  stays in the results, the channel number top right, Back in Account returns to the group first.
- The owner said the spoiler shield matters less to him now; keep it, but don't spend much on it.
- He wants usage kept low: Sonnet for cleanups and bug hunts; batch fixes before a CI run.

## 0.4.x after the 0.4 batch (29 Oct – 8 Nov)
- **iPhone (29 Oct – 3 Nov):** his screenshots fixed (the Library grid wider than the screen, subtitles drawn off screen,
  copies/feeds switchable while watching); the NBA tab as deep as the TV's (six sections, team pages, the player
  sheet, the game page); `tests=phone` runs only the simulator (the owner asked why the TV test ran for iPhone work).
- **Up next for add-on series** from anywhere (lined up early, asked again, the end card), episodes from add-on copies
  counting as watched on the show page.
- **Player:** Sync reads ESPN natively (the app's page is throttled behind the player: the old "game clocks didn't
  come in"); more box-score stats (+/-, fouls…).
- **Windows app (0.4.106, fixes 0.4.112):** design desktop-v1 (review → v1.1), Electron + mpv `--wid` in Win32 host
  windows (plan A proved on CI), the overlay window, mini player, multiview, the real app's flows on the Windows runner.
  The owner hasn't reported from his laptop yet.
- **airglow accounts (0.4.112):** design accounts-v1 (three independent reviews), the Cloudflare Worker + D1, end-to-end
  encrypted sync of providers, add-ons, Saved, history, Home rows, settings; the TV signs in from the phone. The owner
  made his account and signed in on phone, laptop and TV, choosing **Merge** on each. He wants friends able to use
  it; selling later is on his mind.
- **English first (0.4.117):** "the description is often in some other language and it auto picks the source in
  another language". The copy pick takes the best-quality English copy (30 languages read from names and flags; a
  Multi copy with English counts as English); the sound prefers English on all three players; descriptions always in
  English (a non-English add-on meta takes Cinemeta's text by the IMDb id, else TMDB's en-US overview, else none).
- **Hold OK opened its menu twice:** the remote's first repeat (~500 ms, unmarked) counted as a new press; fixed.
- **Speed pass 2 (0.4.117):** Home's show logos showed ~1 s late (a 450 ms wait, then two fetches, the download, the
  crop); now prefetched for the lit card and its neighbours, the crop box kept in IndexedDB, decoded before the swap:
  under 30 ms. Kept Intl formatters (the NBA tab), settings parsed once per change.
- **Accounts sync stuck on his TV (0.4.117, 0.4.119):** "server didn't answer", then "list is not iterable", and no
  movies. Causes: one refused record stopped the whole sync; the first sign-in's merge never ran again after a
  failure; and the add-on list in memory was dropped by a sync while an add-on step saved it, writing null over the
  saved list. Now: refused records wait and the rest syncs, the merge retries every 2 min, the null list is never
  written and is rebuilt from the last sync's values (never read as all add-ons deleted), and Account names the reason
  (with file:line for a JS error).
- **Subtitles (0.4.125):** English always first; the file's own English
  track before an English download (TV and Windows); OpenSubtitles only when the file has none; his own pick still
  wins. **Copies show more:** codec, sound and channels, size, language, release group next to the add-on's name.
- The owner wants releases fast when he's watching: "just release" means push to main without waiting for the
  emulator (the release job doesn't wait anyway). He reported permission prompts after worker restarts: the mode
  dropdown (Auto) fixes it. He moved to a new chat after this to use plugins (suggested: frontend-design, Design, Axe Accessibility,
  code-review, Cloudflare), starting with themes: Grizzlies, OLED black and a couple of mood themes.

## 8 Nov (a new chat on the owner's Windows PC)
- The repo is now on his PC at `C:	uner`: Java 21, the Android SDK, Python and ffmpeg (see CLAUDE.md). He didn't want
  adb on the TV.
- **Themes:** research done (`design/ui-v1/themes/RESEARCH.md`), then put on hold. He wants them redone with his design
  plugins, and may do a full rebrand first.
- **Setup:**
  - Connectors: Sentry and Cloudflare are signed in.
  - Axe needs a paid plan (skipped).
- **Error reports (0.4.127):** his idea of what would help most.
  - The plan went through five independent reviews (6 → 6 → 6.5 → 7 → 7), then he said build. The code review's
    findings were fixed.
  - Friends: on by default (his call).
  - The leak tests plant a password and fail CI if it shows up.
- **Descriptions, English only, everywhere (9 Nov):** he still saw some in other languages.
  - The check now runs at the point of showing: `addons.js` `englishOnly`/`englishInfo` on the title pages (all three
    apps) and Home's text. That covers the provider's plots and episode summaries, TMDB, and copies saved before the fix.
  - Short text is judged by other languages' little words, set against English's.
  - The guide's programme descriptions stay as the provider sends them (his call).
- **0.4.130:** Media3 1.11.1, after he reported sound out of sync on resumed add-on episodes (TV speakers, a steady
  delay, switching copies fixed it). Unconfirmed on his TV.

## Nov – Dec 2026: the rebrand that became a rename
- The owner wanted a full rebrand ("Airglow doesn't really make sense for the app"). Several rounds of design followed
  (`design/brand-v6`, `brand-v7`): the name **Rapt**, the Curve logo, the Reel start-up, and a whole new layout ("Canvas").
  Two stages of that layout were built behind a Look switch and released, off by default.
- On 9 Dec he asked whether to scratch it, then chose to keep **only the name and the logo**, drawn into today's brand
  rules (`design/brand-v8`). The designer and reviewer picked a pink gradient icon; he kept his violet tile.
- 10 Dec: the rename was built (see `NEXT.md`), and the Rapt layout code was removed. The decisions are in
  `design/brand-v7/rapt/DECISIONS.md`; the design folders are local only, never committed.

## Things that are true but easy to miss

- **airglow accounts' Worker is `acct` on the owner's Cloudflare** (`https://acct.airglow-tv.workers.dev`, made by CI
  with its D1 database, PEPPER and TOKEN_SECRET). Renaming or deleting it loses the pepper: nobody can sign in again.

- **Pushing `tv-redesign` to `main` = a release.** The release job does **not** wait for the emulator test, so run CI
  on the branch first and only merge on the owner's "release".
- **What CI can and can't test:** the emulator test can't judge feel (sounds, intro smoothness), the real provider, or
  anything over HDMI. The owner is the final test.
- **CI flakes:** CI has failed once on a Gradle download (a network flake, not the code), and one run hung for over
  30 min (cancel it and rerun).
- **ESPN:** it's called from the TV directly. The cloud session couldn't reach it until the owner allowed all domains.
- **Unconfirmed guide fixes:** the owner's provider still showed "No guide information" on some channels at the last
  report. The fallbacks are in but unconfirmed. Ask for a photo of Account > Provider > Check the guide.

## What's next (the owner's list, 26 Oct)

All of these: catch-up (rewind / watch from tip-off), reminders (also over other apps, e.g. while playing **PS5 on
HDMI**), the Team page, the **League page** (standings, stats, league leaders, big NBA news), the Google TV home screen
("a sick home screen would be awesome"), and multiview. Details and the order are in `NEXT.md`. The owner moved to
working from his computer so builds can go straight onto the TV over adb.
