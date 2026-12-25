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
- **A video that was taken down** is skipped for the next one. With none left Rapt says so and opens YouTube's search with
  the title and year.
- The iPhone gives Play its own line, with Save and Trailer sharing the next. On the TV a series' full row shortens the Version pill
  to its quality (Play names the episode, the line under the episodes names the source).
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

## 5. Only the real thing can tell

- That the video opens in YouTube on the TV, the PC and the iPhone, and Back returns to the film.
- TMDB's real answer for `videos` with `season/1/videos` in one request.
