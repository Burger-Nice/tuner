# Finding something to watch: Movies and Series (24 Dec 2026)

Asked: "in the movies and shows place, lets make it better like to find something you want to watch. like be able to
exclude genres, be able to pick multiple genres, and maybe some more cool, intuitive and qol things". No AI (dropped the
same day). The same on the TV, Windows and iPhone. It replaces the Filters of `home-final/SPEC.md` section 7.

## What it does

1. **Several genres at once.** Press a genre once: wanted (pink, a tick). `All of these` (the default) or `Any of these`
   shows up once two are wanted.
2. **Genres left out.** Press it again: left out (struck through, a no sign). A third press: off. The line over the
   genres says so. Reality, Soap and Talk shows are there for series, and Anime on both, so they can be left out too.
3. **The count while choosing**: the button says `Show 143 films`, or `No films match`, before the sheet closes.
4. **What is on is always on the page** as tags; a press takes one off; `Clear all`.
5. **The lists keep the filter**: Top rated with Comedy + Crime on is the top rated crime comedies.
6. **Moods**, one press each (Easy laughs, Edge of your seat, Hidden gems, Short and good …). Each is only a filter, so
   it can be changed after. Genres already left out and New to me stay.
7. **Surprise me**: one title from the list on screen, with its picture and what it's about: Open, Another one, Save. Never
   one already watched, marked not interested, or just offered.
8. **New to me** (hides watched films and started series), **Hidden gems** (7.2 and up, few votes), **Streaming on**
   (Netflix, Max …, the US lists).
9. When nothing matches all the genres: `Any of these genres` in one press.
10. Kept per kind on the device, also after a restart.

## Where

- TV: `Pick for me` (Surprise me, then the moods) and `Filters` in the header; the tags in the chip row after the lists,
  then his genres (on or off), then the rest. Scrolled, the band says it in words. Search and Jump are icons now.
- Windows: `Genres & filters` and `Surprise me` on the top line; the moods over the posters, the tags in their place when
  something is on (and no title of the day then: what matches comes first).
- iPhone: a line with `Filters` and `Surprise me`, and under it the moods or the tags.

## How

- `app/tv/js/browse.js`: the filter, TMDB's question, the count, the moods, Surprise me, the sheet's markup.
  `app/desktop/finder.js` = `app/phone/finder.js` (copied). Styles `app/tv/browse.css`.
- With a TMDB key everything but New to me is TMDB's `discover`, so counts are real and paging works. Without one (and on
  an add-on's list, Saved and History) it goes over what has loaded: `62 films so far`, no Hidden gems, no Streaming on.
- One genre alone is the shelf it was (Comedy without the dramas: home-final section 6's table). Two or more, or a genre
  left out, add nothing he didn't ask for beyond that.
- TMDB has Action & Adventure and Sci-Fi & Fantasy as one genre each for series, so they are one choice there. Anime is a
  keyword, so with `Any of these` it is always needed. The rating is TMDB's.

## Research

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
