# Game highlights

Asked for on 25 Dec 2026: the provider keeps no recordings, "but we could also have like a highlights instead".
**Not tried on the owner's TV, PC or iPhone, nor against the real YouTube** (section 5).

## 1. What it does

- A finished game has **Highlights**: on its page, on your team's big card in the NBA tab, and in a game card's menu (Home's too).
- It opens the NBA's own video of that game in YouTube: the TV's YouTube app, the iPhone's (Safari without it), the
  browser on Windows. When the NBA has put up a normal and an extended cut, it asks which.
- When the video isn't known, YouTube opens on a search for the game, so the button always leads somewhere.
- **Spoilers:** a hidden game stays hidden. A video's title is never shown, and its length only when the score may show: a
  game that went to overtime has a video twice as long. What YouTube puts around the video is out of our hands.

## 2. Research (25 Dec 2026): where the videos can come from

| Source | What it has | Why (not) |
|---|---|---|
| **The NBA on YouTube** | One video per game, about 15 to 18 min (27 to 40 for some; all 24 games of 21 to 23 Dec had one: hoopsnightly.com/video) | **Chosen.** The league's own, free, and opened in YouTube's own player |
| ESPN's scoreboard feed | A 72 s clip per game as MP4 and HLS, which our own players could play | Its list of allowed countries leaves out Iceland (`geoRestrictions`), and Disney's terms allow personal use in the US, no scripts and no copying (disneytermsofuse.com/english) |
| nba.com | The same highlights | No open way in for another app |
| Our own recording of a game being watched | Clips at ESPN's play times | Only games Rapt was playing; the TV has little storage |

- **Opening, not embedding:** an embedded YouTube player must identify the app in every request, have nothing drawn over it
  and be at least 200 px (developers.google.com/youtube/terms/required-minimum-functionality), and WebViews fail with error 153
  without that. On the TV the remote can't work it well. YouTube's app does all of it.
- **Finding the video:** YouTube's Data API with a free key: reading the channel's uploads costs 1 of 10,000 units a day
  (developers.google.com/youtube/v3/determine_quota_cost). The channel's RSS feed needs no key, but holds 15 videos and YouTube's
  robots.txt keeps programs out of it.

## 3. How

- `worker/src/highlights.js`: the `acct` Worker asks every 10 minutes for the channel's new uploads (key: the `YT_KEY` secret),
  reads the teams from the title, looks up the lengths (4 min to 1 h, so no Shorts) and keeps `{ id, away, home, at, seconds,
  longer }` for 30 days. `GET /v1/highlights?from&to` is open and knows nothing about who asks. No key: an empty list.
- `app/tv/js/highlights.js`, shared by the three apps: the first video of those two teams published 1.5 to 30 h after tip-off.
- The TV opens an intent for `com.google.android.youtube.tv`, else whatever takes the link (the add-ons' safe launcher).
- Tests: `worker/test/highlights.test.js`, `tests/highlights.js tv|desktop|phone <outdir>`.

## 4. Turning on the exact video

The owner makes a key at console.cloud.google.com (a project, enable YouTube Data API v3, Credentials > API key, restricted to
that API) and saves it as the repository secret `YT_KEY`. The next `accounts` deploy hands it to the Worker.

## 5. Only the real thing can tell

- The titles are read as the search engines show them ("RAPTORS at GRIZZLIES", "EXTENDED: WARRIORS at GRIZZLIES").
- Whether the TV's YouTube app opens a **search** link on the results or on its first page; video links are documented.
