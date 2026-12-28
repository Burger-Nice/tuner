# Trailers

Asked for on 25 Dec 2026: "with the highlights we can then use it to add like a watch trailer for the movies and shows and stuff,
if shows have trailers". **Not tried on the owner's TV, PC or iPhone, nor against the real TMDB** (section 5).

## 1. What it does

- A film's and a series' page has **Trailer** beside Save, on the TV, Windows and iPhone. It opens the video in YouTube, as the
  highlights do: the TV's YouTube app, the iPhone's (Safari without it), the browser on Windows.
- **No trailer known, no button.** Nothing on the page says that one is missing.
- Play keeps the focus and the bright button. Trailers never start by themselves.
- **A series:** the show's own trailer or its first season's, since a later one gives away what came before it. When only a later
  season's is known, the button says which: `Season 5 trailer`.
- **A video that was taken down** is skipped for the next one, but never for a later season's behind a button that only says Trailer.
  With none left Rapt says so, and a second later opens YouTube's search with the title and the year (or the season).
- A press says "Opening YouTube…". It also stops a film that was about to start ("Playing in 3 s").
- **A trailer is found a moment after the page opens**, so nothing he may be about to press moves: on the iPhone Play always has its own line
  and Trailer joins Save on the next; on the TV it comes after Save. All three
  ignore a press on it for the first half second after it joins a page already up: that one was meant for what stood there.
- Play pressed while a trailer is still opening wins: `cancelTrailer()`, called by Play, by Open in Infuse / VLC and by the player's 'vod-play'.
- On the TV a series' row that would pass the safe edge gives up words step by step (`fitRow`): "best of 2", then the episode and the
  source (Play and the line under the episodes say them), "web" or "Blu-ray", some room, then "4K DV" and "S5 trailer", then the size alone, the word Subtitles, last "from S1 · E1" after Watch again.
- The TV's Copies menu had a Trailer row (add-ons SPEC 5.5). It is gone: the button is the one place.

## 2. Research (25 Dec 2026)

- **Beside Play, not in a menu.** Plex moved it into the three-dot menu and a row further down; its users called it their most used
  button after Play and asked for it back (forums.plex.tv/t/trailer-button/945223).
- **A trailer, not a teaser.** Jellyfin takes TMDB's videos as they come and plays 15 s teasers though the trailer is listed
  (forum.jellyfin.org, "Teaser retrieved from TMDB instead of trailer"). So `rankVideos` orders them.
- **In YouTube, not embedded:** the highlights' reasons (`../highlights/SPEC.md` 2) hold here too.

| Source | What it says | Used |
|---|---|---|
| **TMDB** (the owner's key) | Every video with its type, language, `official`, size and date; seasons apart | First |
| **Cinemeta** | YouTube ids only. Inception has 3, Breaking Bad and Severance 1 (its real answers, read 25 Dec 2026) | Second, and all there is without a key |
| Add-ons, the provider (`youtube_trailer`) | An id or a link | Last |

## 3. Which video (`app/tv/js/trailers.js` `rankVideos`)

Later seasons last; English, then the title's own language, never another (the owner's English first rule); a trailer before a teaser;
TV spots, re-releases and the like after the main one; official ones first; 720p or better first; then the earliest, because later trailers
give more away.

- Is it still up? YouTube sends a 120 px wide picture for a video that's gone and a 320 px one otherwise. It is asked when he presses, so
  opening a page tells YouTube nothing. No answer within 1.5 s counts as up. It can't see a video blocked in one country.
- While Rapt isn't sure which film a provider's title is, only the provider's own trailer counts.
- `js/youtube.js` opens YouTube for both the highlights and the trailers.

## 4. Tests

`tests/trailers.js tv|desktop|phone <outdir>`, `tests/tv/drive.js <outdir> trailer-row` (the TV's fullest rows).

Independent reviews: `REVIEW-independent-1.md` (TV 7.6, Windows 8.0, iPhone 7.2; its Musts and Shoulds are all fixed), `REVIEW-independent-2.md`
(TV 8.2, Windows 9.0, iPhone 8.7; fixed likewise), `REVIEW-independent-3.md` (TV 8.8, Windows 9.1, iPhone 8.9; both Shoulds fixed, and Coulds 3, 4 and 7),
`REVIEW-independent-4.md` (TV 9.1, Windows 9.2, iPhone 8.7; its Should, Open in Infuse cancelling a trailer too, is fixed).
Together with the cast row, on the title pages: `REVIEW-independent-5.md` (TV 8.8, Windows 9.0, iPhone 8.5; both Shoulds fixed: less picture above
the words on the iPhone, `--dh`; and on Windows the keyboard goes along to the people), then `REVIEW-independent-6.md` (Windows 8.7, iPhone 8.9).

## 5. Only the real thing can tell

- That the video opens in YouTube on the TV, the PC and the iPhone, and Back returns to the film.
- TMDB's real answer for `videos` with `season/1/videos` in one request.
