# What airglow does

airglow is an ad-free app for watching live TV from an IPTV provider (Xtream Codes or M3U) and films and series from
Stremio add-ons, with the NBA built in. It runs on Google TV / Android TV (the main app, made for the remote), on the
iPhone and on Windows. All three share the same data code, so most features below are on all three; the ones that
aren't say so.

How it's built is in `CLAUDE.md`. Each feature's design, with the research behind it, is under `design/ui-v1/`.

## Home

- **The Marquee:** three big lines at the top (four on a game day): Continue watching, what's on, a film for tonight,
  your team's game. The line you're on opens into a card in place, with the title's logo, a short story and its
  picture behind it.
- **Game night:** on a game day the top of Home is the game: score, clock, both teams' records, "Watch live".
- **Rows like Netflix:** rows built from what you watch (your genres, "Because you watched…", blends, new episodes of
  your shows, trending, In Icelandic and more), from TMDB with your own free key, plus your Stremio lists.
- **It learns:** a log of what you've played builds a taste profile. "Why this row?", Hide this row, Not interested,
  and a genre picker on first start when there's no history yet.
- **Fast:** logos and details are fetched ahead for the card you're on and its neighbours, and kept on the device.

## Live TV

- **The guide:** a grid of channels and programmes. Moving over a channel previews it, and OK watches it. The guide
  loads the rows on screen first, retries failures, and corrects the provider's clock.
- **Channel numbers:** type a number on the remote to jump to that channel.
- **Saved channels:** your favourites, in your own order.
- **Catch-up / replays:** if the provider keeps an archive, past programmes play again ("Start over", "Watch from
  tip-off" for games), and pausing live TV becomes the programme's replay.
- **Check the guide:** Account › Provider shows what the provider actually sends, to explain "No guide information".

## The NBA (any team; the owner's is the Grizzlies)

- **Games:** today's scoreboard with live scores, which of your channels carry each game, and the best-quality one
  picked for you.
- **Spoiler shield:** hides scores of games you haven't watched (across Home, the NBA tab and news) until you choose
  to reveal them.
- **Score synced to your stream:** IPTV runs behind the real game. Pick the moment you just saw and airglow holds the
  score back by exactly that much (from ESPN's play-by-play times).
- **In the player:** the score and full box score at the side (points, rebounds, assists, +/-, fouls and more),
  switching between teams.
- **The NBA tab:** Games, your team's page (schedule, ranks, news, injuries, roster), Standings, Leaders, Team stats,
  News, a player sheet, and other teams' pages. All of it is ESPN's public data and uses the teams' real colours.

## Films and series (from Stremio add-ons)

- **Stremio add-ons:** sign in to your Stremio account with a code or QR and your whole add-on list comes over and
  stays in step. You can also add one from a link sent from your phone, or type it in. Direct links only, no torrents;
  debrid add-ons work.
- **The library:** Movies and Series browse every genre and catalog your add-ons have, in long scrolling grids.
- **Title pages:** details, cast, IMDb rating, trailers, seasons and episodes with what you've watched ticked, More
  like this.
- **The best copy, picked for you:** every copy from every add-on is ranked by what it really is. The best English
  copy wins, then picture quality (4K, Dolby Vision, HDR), source and bitrate. The real resolution, HDR and sound of a
  copy are checked, not just its name.
- **Copies list:** each copy shows its quality, sound (Atmos, TrueHD, DTS-HD, Dolby Digital+), channels, video
  format, size, language, release group and add-on. Pin one, or let "Always the best copy" choose.
- **Descriptions in English,** whatever language the add-on sends (from Cinemeta, then TMDB).
- **Continue watching** and **Up next:** the next episode is lined up before the credits, with an end card. Episodes
  you've watched count on the show's page.

## The player (TV)

- **Native player** (Media3/ExoPlayer) at the TV's full resolution, 4K and HDR included.
- **Controls:** one bar for live and on-demand, title block, a buttons row, back/forward 10 s.
- **Skip intro / skip recap** (from TheIntroDB) and the next episode at the credits.
- **Options:** quality and copies, audio tracks (English first), subtitles, picture size (fit, zoom, stretch), match
  frame rate (no judder on films), channel list, other feeds of the same game.
- **Subtitles:** the file's own English subtitles first; if there are none, from OpenSubtitles, with the timing
  checked and fixed to fit your copy. Early or late in 0.5 s steps, and Match a line. Your choice is remembered per
  title.
- **Playback diagnosis:** when something won't play, it tests the connection and the stream and says in plain words
  what's wrong (Wi-Fi, provider, the stream itself).
- **Hand-over:** a link the TV can't play can be opened in another app.

## Search and Saved

- **Search** across live channels, films and series (or one of them), typed or from the phone.
- **Saved:** your channels, films and series in one place.

## airglow accounts (optional)

- **One account on every device:** your provider logins, Stremio add-ons, TMDB key, Saved, history, Home rows and
  settings follow you between the TV, iPhone and PC.
- **End-to-end encrypted:** the server only stores locked data it can't read.
- **The TV signs in from your phone** with a short code or QR; no typing a password with the remote.
- **Devices, invites for friends, a recovery key, undo** for big changes, and sync that never blocks on one bad item.
- Works fine without an account too.

## Reliability

- **Updates itself:** the TV and Windows apps download new versions on their own; the iPhone updates through AltStore.
- **Error reports** (Sentry) on all three apps, scrubbed so no link, address, channel or secret leaves the device.
  "Send a report now" in Account; can be turned off.
- **Offline bar** when the internet drops, and data kept on the device so screens still open.
- **Built for a slow TV:** the screens redraw only what changed, and lists load in parts.

## Look and sound

- **airglow's brand:** its own launch animation, UI sounds that play instantly on the remote, and the teams' real
  colours.
- **A second look, Rapt** (in progress): a different layout and launch, switched in Account › About › Look.
  Themes (team colours, OLED black, mood themes) are designed but on hold.

## iPhone

- The same Home, Live, NBA (as deep as the TV's), library, title pages, Search and Account, laid out for the phone.
- Plays HLS streams in the app; other formats hand off to VLC or Infuse.
- Installs and updates through AltStore.

## Windows

- The TV app on a PC with a sidebar, mouse and keyboard: every key in one map (press ? to see them), Ctrl K to jump
  anywhere.
- **mpv** plays every format inside the window, with the same controls as the TV.
- **Mini player** over your other windows, **multiview** (several streams at once, one with sound), a docked game
  panel, reminders, media keys, the tray, and it remembers its window size and place.

## Not built yet

The Google TV home-screen row, reminders that pop up over other apps (like a game console on HDMI), multiview on the
TV, skip intro for shows TheIntroDB doesn't know, and themes. The list and order are in `NEXT.md`.
