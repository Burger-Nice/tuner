# Game highlights

Asked for on 25 Dec 2026: the provider keeps no recordings, "but we could also have like a highlights instead".
The finder was tried against the real YouTube on 25 Dec 2026 (22 videos, every one its game's). **Not tried on the owner's TV, PC
or iPhone** (section 5). Reviewed independently: `REVIEW-independent-1.md`, `REVIEW-independent-2.md`,
`REVIEW-independent-3.md`, `REVIEW-independent-4.md`.

## 1. What it does

- A finished game has **Highlights**: on its page, on your team's big card in the NBA tab, on Home's game line, and in a
  game card's menu.
- **It leads when there is nothing else to watch** (`highlightsLead`: no replay found and the provider keeps no recordings of any
  channel): the main button reads "Highlights on YouTube" and has the focus, and what could only be a dead end is left out
  (Pick the channel, Rewatch, From tip-off, the Replays tab). With a replay, the replay leads and Highlights comes after.
- It opens the NBA's own video of that game in YouTube: the TV's YouTube app, the iPhone's (Safari without it), the
  browser on Windows. When the NBA has put up a normal and an extended cut, it asks which:
  with their lengths, or for a hidden game "the main plays" and "more plays".
- When the video isn't known, YouTube opens on a search for the game. For a hidden game Rapt asks first ("Not now" has the focus):
  a search's titles, pictures and lengths can give the result away.
- When Rapt has looked and the video isn't there, no button promises it. For a hidden game the main button is "Check again" beside
  "Highlights not up yet" (its own page has when it checked, and Search YouTube, which asks first); the page looks again every 10 minutes while
  it is open, and the button is Highlights again once the video is up. With the score showing, or 30 hours after tip-off ("No highlights found"),
  the main button is "Search YouTube".
- "Check provider" looks for the full game; when nothing is found, it lists the provider's videos that name one of the teams, if there are any.
- A question takes no answer in its first 400 ms (the second half of a double press).
- The hidden game's page puts what to do (watch first, then reveal) right by those two buttons. The provider's full game is a quiet row of its own.
- A double-click is one press (800 ms), and doesn't close the question that the first one opened.
- The video is looked up as soon as its button leads on a page, so the press opens it at once. A press that comes first joins
  that lookup: it gives up after 5 s, says so while it looks, and opens nothing once he has gone to another page. When it fails
  for a hidden game he can try again or search.
- **After a hidden game's own video was opened** Rapt still shows nothing by itself (opening isn't having watched), but *Reveal
  score* takes the second place beside Highlights on Home, in the NBA tab, on the team's page and on the game's page. It asks first.
- A hidden finished game's page has no tabs that all show the same card: the TV has the two teams' pages there instead.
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

- Once he has opened a hidden game's highlights (or accepted a search for them), Reveal score stands beside them and always asks; the game page
  stays one step away: hold OK on the TV's card, a tap on the teams on the iPhone, the ⋯ on Windows.
- What he has opened (`hlOpened`) stays on the device: it is a hint, not something seen, so it does not follow the account. What he
  reveals does, and the question says so. The first time a hidden game goes to YouTube, Rapt says once that its shield does not reach there.
- When the list can't be reached, Try again leads and has the focus, since it gives nothing away; the search is last. From 30 h after
  tip-off no video is expected any more, and the question says so.

## 4. Turning on the exact video

The owner makes a key at console.cloud.google.com (a project, enable YouTube Data API v3, Credentials > API key, restricted to
that API) and saves it as the repository secret `YT_KEY`. The next `accounts` deploy hands it to the Worker.

## 5. Only the real thing can tell

- The titles were read right on 25 Dec 2026 ("RAPTORS at GRIZZLIES | FULL GAME HIGHLIGHTS | December 23, 2026", "EXTENDED: …"); without
  "full game highlights" a title is no game ("INSANE OT ENDING Trail Blazers at Celtics" would give the end away). CI's `accounts`
  job checks it again at every run (`scripts/check-highlights.js`).
- Whether the TV's YouTube app opens a **search** link on the results or on its first page; video links are documented.
