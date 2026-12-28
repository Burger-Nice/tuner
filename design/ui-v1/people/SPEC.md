# Actors and directors (25 Dec 2026)

Asked: "when I press on a movie I can see the actors and director and then press them for a short description maybe and
then like be able to see movies they starr in". The same on the TV, Windows and iPhone, for films and series.

## What it does

1. **A title's page has a row of people**: a round photo (initials when there is none), the name, the part. Who directed it
   first (a series: who created it), then up to 20 of the cast in billing order. It replaces the line of names.
   The heading says who is in it ("Director and cast", "Creators and cast", "Cast").
   - TV: a film's row stands under the buttons (88 px faces), More like this under it; a series' under the episodes. A small line
     at the bottom says what is under the edge. The page slides up when the remote goes there: the picture dims, and what would
     stand half over the safe edge fades out. A long title takes that line first, then the size of the faces.
   - Windows and iPhone: over More like this. A series' row comes under its episodes there, so a line under Play says who is in it and goes to the row.
2. **A person's page**: the photo, the job, born (and died), where from, a biography of four or five lines (when there is
   more, it says so and a press opens it), then what they made. Known for (12, at most half of them) first over 10 titles, then Movies, Series, Directed, Wrote, newest
   first, and Coming up. A director's page has Directed first. Each poster says the year and who they played.
   - TV: a row each. The first screen has only the first of them; its heading says at the right what is under it ("Movies 11 · Series 10"). A lower row stands under the person's name. Beside the row's heading: a title or part the focused card had
     to cut, written out. Under every poster: the part, then the year and the rating (all three apps, every order); outside
    Movies and Series also which are series ("TV" on the TV's narrow cards). A row over 12 says where in it he is, and P- / P+
     jump a decade, which the row names. Over 24, a Sort button stands in the heading (Up from the row; P- and P+ move six in Top rated).
   - Windows and iPhone: Known for as a row, the rest as a grid behind chips (a plain heading when there is only one kind). Over 24
     titles there is an order: Newest, or Top rated (by the rating the card shows; those few have rated come last). Not "best known": that is
     what Known for shows. Scrolled down, the name, the chips and the order stand in a bar on top.
    On the iPhone the order is one button that opens a sheet, and in the bar its name stands small under the person's.
    Ratings are IMDb's, from the ratings file, as on a title's own page; one that isn't in it keeps TMDB's and comes last in Top rated.
    Behind the page: on Windows a film's picture on the right only, never behind the name; on the iPhone none.
   - A film he has watched has a check. A hold (right-click on Windows) on a poster has Home's menu.
3. **A film from there opens as anywhere else**; Back goes the whole way, with the place kept.

## In Search (28 Dec 2026)

Asked: "Also should be able to search for actors and shit too". Search finds actors and directors beside films, series and
channels, on the three apps and in Windows' Ctrl K; picking one opens their page. `js/findpeople.js` is the one rule:

- Looked up from three letters, 450 ms after the last one (Ctrl K 200 ms), in TMDB's `/search/person` (two pages), kept a day.
- Every word typed has to begin a word of the name, in any order, without accents (þ, ð, æ, ø too: "olafur" finds Ólafur). Someone
  found by another name ("the rock") only when nobody has the name itself, and then one famous one, from two words on. Those with neither a photo nor a title are left out.
- Nobody called that: misspelt, maybe. The first and last word typed and the first five letters of the longest are asked for instead, and known people whose
  name is a letter off (two in a long word) stand under "Did you mean", three at most, never over something that has the name. One person and nothing else found: the large card.
- The best known first. TMDB's own order isn't ("russell c" [gives Russell Crowe 17th](https://www.themoviedb.org/talk/61cacd30a284eb004237fab9)).
  The whole name typed out goes before that. Under each name the job and what they are known for, which tells two of one name apart.
- Where they stand (`place`): first, when nothing else has the name or it is typed out whole; else over the lists of films; last when a title is
  called exactly that ("heat"), or nobody known has the name. A film that is also a known person's name or surname ("ed wood", "cage"): the film, them, then the rest.
- When it is them he means, the best known is the top result (TV, Windows, iPhone), the others under it. Else a few stand as rows and more as
  a title page's row of faces (Windows), as three rows and See all (iPhone) or behind a People chip that has them all (TV, where the name is also offered over the keyboard).
- On Windows and iPhone the place is settled once per search, when the films have answered or after a second. People who come when the films
  have stood there for a second push nothing down: a line over the films, always as high, says "Looking for actors and directors…", then who came
  ("Freya Holt and 9 more", pressed to show them), that nobody has the name, or that TMDB didn't answer.
  On the TV the People chip turns while they are looked up; when he is already down in the results they only fill the chip's number.
- Ctrl K has the same order, three rows a group. The films wait up to 0.9 s for the people; people who come later go under them, so Enter
  never opens another row than the one he saw. Titles with the typed words in their name go before those an add-on found some other way.
- More than three beside others: faces in a row on Windows, the first three as rows on the iPhone, with See all for the whole list (All N people on the TV).
- Windows' Search from the keyboard: Down goes into the results, Up from the first comes back to the field, Enter opens the first result
  (once the answers are in, 2.5 s at most). The iPhone's Search key only puts the keyboard away.
- Nothing typed, on Windows and iPhone: Recent, the last eight people and films opened from Search (this device only, `searchOpened`), and Clear;
  popular films under it (Cinemeta's). Under three letters nothing is called "not found": it says to type more. On the TV a person opened from Search stands under Recent by name, and the chip opens their page.
- A film or series called exactly what is typed is the top result on all three; on Windows and iPhone a game being played goes before it.
- Without a TMDB key: only those the film search's own answers name; when nothing is found, what a key adds and a button to add it. TMDB not
  answering is said too, with Try again: as a card when nothing else is found, as a line where the people would stand otherwise.
  With films found and no key, the line shows only when nothing found has the name typed.

Not tried on the real TMDB: the test servers' people are made up.

Independent design reviews of Search: fourteen. The last (28 Dec 2026): TV 8.6, Windows 8.5, iPhone 8.5. What moved the score: a misspelt name still
finds the person, one steady line while people are looked up, known surnames right under a film of that name, air between the TV's rows. After it only
faults were fixed (Ctrl K puts the exact film first too, the focus stays on Try again, "and 1 more"). Left for later, from that review: at most six
films before people who stand last, "All N people" under the third on the iPhone, an Enter mark on Windows' top result.

## Which credits count (`people.js` `filmography`)

- One card per title; two parts in it are both named. Left out: talk shows, news and "Self" (unless that is all there is), and
  titles with neither a poster nor five ratings.
- Known for: how many people rated the title, times how big the part was (billing for films, episodes for series); never uncredited.
  IMDb weighs the same things (job, popularity, billing).
- A person is found by TMDB id, then IMDb id, then the exact name. Never somebody whose name only looks like it.

## Where it comes from

TMDB, with the owner's key: `/movie/{id}/credits`, `/tv/{id}?append_to_response=aggregate_credits`,
`/person/{id}?append_to_response=combined_credits`, kept 7 days. Biographies in English or none. Without a key: the names from the
title's own details, and the films Cinemeta's search gives for the name (no photo, no biography; the page says what a key adds). The same when TMDB doesn't answer: the page says what is missing, with Try again.
TMDB is only shown here: nothing from it goes into matching faces.

## For other features

`openPerson({ tmdb, imdb, name, photo })`, any of them may be missing: `app/tv/js/screens/person.js`, `app/desktop/person.js`,
`app/phone/person.js` (the last two are one file, copied). Over the player: Windows' steps aside by itself, the iPhone's closes first; the
TV's native player has to be closed by the caller.

## Research

- [Plex: a person's page](https://support.plex.tv/articles/discover-credits/): image and biography, Known for, then the whole filmography newest first.
  Here the filmography is split by films, series and directing, because one long row is slow with a remote.
- [IMDb: how Known for is chosen](https://help.imdb.com/article/imdb/discover-watch/known-for-title-selection/GNL2E4LJVKM9QLMD).
- [TMDB forum: combined credits](https://themoviedb.org/talk/630794fdc39266007f1943e2): sorting them by `popularity` gives odd results, so votes are used.

## Not known yet

Tried only against made-up people on the test servers. Not on the real TMDB or Cinemeta, a TV, a PC or an iPhone. 

## Design reviews

Fifteen, each by a new reviewer: `REVIEW-independent-1.md` and on. 6.9, 7.7, then 8.1 to 8.5 from the third on, with nothing broken
from the fourth on. The last one: TV 8.5, Windows 8.6, iPhone 8.6. After it only three texts changed (the birthplace beside the birth,
the day in Coming up, a brighter message on a half-filled page). Left from it: titles on two lines on Windows, the decade in the
iPhone's bar, the picture behind the TV's biography.
