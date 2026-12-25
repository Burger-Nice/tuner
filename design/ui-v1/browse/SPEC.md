# Finding something to watch: Movies and Series (24 Dec 2026)

Asked: "in the movies and shows place, lets make it better like to find something you want to watch. like be able to
exclude genres, be able to pick multiple genres, and maybe some more cool, intuitive and qol things". No AI (dropped the
same day). The same on the TV, Windows and iPhone. It replaces the Filters of `home-final/SPEC.md` section 7.

## What it does

1. **Several genres at once.** Press a genre once: wanted (pink, a tick). `All of these` (the default) or `Any of these`
   shows up once two are wanted.
2. **Genres left out.** Press it again: left out (struck through, a no sign). A third press: off. Held (hold OK,
   right-click, long press): left out at once. `Always leave these out` keeps them out after Clear all, a mood and Home's
   See all (per kind). The line over the genres says how. Reality, Soap and Talk shows are there for series, and Anime on both, so they can be left out too.
3. **The count while choosing**: the button says `Show 143 films`, or `No films match`, before the sheet closes.
   When all of them find fewer than 10, the other choice says what it would give: `Any of these: 53 films`.
4. **What is on is always on the page** as tags; a press takes one off; `All of` / `Any of` is one too;
   `Clear all`.
5. **The lists keep the filter**: Top rated with Comedy + Crime on is the top rated crime comedies.
6. **Moods**, one press each (Easy laughs, Edge of your seat, Hidden gems, Short and good …): lists of real titles picked by
   hand, see "The moods" below. A mood is one tag; any filter narrows it. Genres he left out himself and New to me stay
   (but Scare me doesn't leave out horror), the rest starts afresh.
7. **Surprise me**: one title from the list on screen, with its picture and what it's about: Open, Another one, Save. Never
   one already watched, marked not interested, or just offered.
8. **New to me** (hides watched films and started series), **Streaming on**
   (Netflix, Max …, the US lists).
9. When nothing matches all the genres: `Any of these genres` in one press.
10. Kept per kind on the device, also after a restart.

## Where

- TV: `Pick for me` (Surprise me, then all the moods, two across), `Genres & filters`, Sort (Jump is in it) and Search in
  the header. The chip row: the lists | three moods, or Clear all, the mood that's on and the tags | his genres and the rest.
  Scrolled, the band says the filter in words, and the title's rating, its genres (the wanted first) and its plot.
- Windows: `Genres & filters` and `Surprise me` on the top line; over the posters the moods, or the tags
  and the moods in a menu (and no title
  of the day while something is on: what matches comes first).
- iPhone: one line: `Filters`, `Surprise me`, the tags, the moods; the filter in words over the posters.

## How

- `app/tv/js/browse.js`: the filter, TMDB's question, the count, the moods, Surprise me, the sheet's markup.
  `app/desktop/finder.js` = `app/phone/finder.js` (copied). Styles `app/tv/browse.css`.
- With a TMDB key everything but New to me is TMDB's `discover`, so counts are real and paging works. Without one (and on
  an add-on's list, Saved and History) it goes over what has loaded: `62 films so far`, no Streaming on.
- Nothing is left out behind his back (Comedy used to drop the dramas), but for talk shows and the news in series lists
  with a filter, which would top them all; the sheet says so.
- TMDB has Action & Adventure and Sci-Fi & Fantasy as one genre each for series, so they are one choice there. Anime is a
  keyword, so with `Any of these` it is always needed. The rating is TMDB's.

## The moods (25 Dec 2026)

Asked, after trying them on the PC: "how does the app know what is what mood. how is moana and dune hidden gems … make it
better please like actually work". They were rules over TMDB (genres, rating, length), and Hidden gems was "7.2 and up, at most
1,500 votes, the most popular first", which is exactly a blockbuster in its first days. No rule over genres can tell a mood.

- Now each is a list picked one by one: `scripts/moods.txt` (a title and its year per line; add or take out lines there),
  then `node scripts/build-moods.js <ratings.json>` (the file of the `ratings` release) finds each in IMDb's ratings and writes
  `app/tv/js/moods-data.js`. Films: 11 moods of 86 to 130 titles; series: 9 of 67 to 129. New: Feel-good, Comfort shows.
- The build refuses a hidden gem rated under 7.0 (series 7.4), with more than 100,000 IMDb votes, or newer than two years.
  Everything else is rated 6 or more. `tests/moods-test.js` checks the lists.
- `js/moods.js`: the list, its order (Popular: shuffled anew each day, what he has watched last; Top rated; New), and
  Cinemeta's picture, length and plot, 24 titles at a time. No TMDB key needed. A title Cinemeta doesn't answer for shows by name.
- No Streaming on while a mood is on (the lists don't know). Short and good drops what turns out longer than 1 h 45.
- Home's Hidden gems row had the same fault (7.5 and up, 150 to 1,500 votes); it uses the same lists.
- The lists don't grow by themselves: a new film is in a mood once it's added and released.

## Research

- Netflix's moods and microgenres come from people who watch and tag the titles by hand
  (npr.org/sections/alltechconsidered/2014/01/02/259128268). → picked by hand, not by rule. **Departure**: one
  curated list per mood, not tags on everything.
- What others call a hidden gem: highly rated and few ratings (thumbscore.net/blog-hidden-gems). → that, plus an age
  limit, because every new film has few ratings.

- TMDB `discover`: `with_genres`, `with_watch_providers` take a comma for all and a pipe for any
  (developer.themoviedb.org/reference/discover-movie).
- Applied filters are always shown on the page, not only as a number; 28% of sites get this wrong
  (baymard.com/blog/how-to-design-applied-filters). → the tags.
- People put on 5 or 6 filters, some 10; more than one of a kind must be possible, in one visit
  (baymard.com/research-articles/allow-applying-of-multiple-filter-values). Baymard says any-of within a kind.
  **Departure**: all-of is the default here, because a film has several genres at once (a shirt has one colour) and
  Home's blends already mean both. Any-of is one press, and offered when all-of finds nothing.
- Leaving genres out is a standing ask at Trakt, Plex and Jellyfin (forums.trakt.tv/t/40672, forums.plex.tv/t/68760).
- Netflix dropped its shuffle button in early 2023 for low use (tomsguide.com, comicbook.com, Feb 2023). → Surprise me here
  picks inside the filter he set, shows what it is first, and doesn't start playing.

## Checked

Three independent design reviews: 7, 7 and 7.4 of 10 (last: TV 7.4, Windows 7.6, iPhone 7.1). After the first: moods no longer add
up, tags and moods together, All of / Any of on the page. After the second: Always leave these out, hold to leave out, the
moods on the TV's page, the band's rating and plot, the iPhone's row. After the third (not scored
again): the TV's chip row in groups, Windows' moods in a menu, focus on the way out of an empty list, the wrong "No films
match" after Clear all. The hand-picked moods (25 Dec) came after the reviews.
Tests: `tests/browse.js`, `tests/tv/browse.js`, `tests/moods-test.js`. All
against the fake TMDB; not tried on a real TV, PC, iPhone or the real TMDB.
