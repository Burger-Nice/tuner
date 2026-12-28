# Who is that?

Pause a film or an episode and the actors in the picture get their names. Asked for on 25 Dec 2026. Section 8 says what has
not been tried on a real TV or PC.

## 1. What it does

- **Windows and the TV**: when a film or an episode has stood still for about half a second, the faces in the picture get a
  name and the part they play. A seek while paused looks again, Play takes the names away, and they come and go with the
  controls.
- **The button** (TV and Windows): a "Who is that?" pill stands in the buttons row while the picture is still, and on the TV ▲
  goes to it. It says what became of the picture: "Finding names…", "No clear face · See the cast", "Not sure who · See the cast", "No cast list"; with the names up, "See the cast". It opens the cast
  whatever it says, and Back returns to it.
- **The cast sheet**: the button or ▼ Options > Who is that? on the TV (opened while it plays, it pauses first), W or the button
  on Windows, the cast under the buttons of the paused player (upright), a Cast button (sideways) or Options > Cast on the iPhone. Who is in the picture first, then the cast. When nobody is named it says why:
  still looking, no faces in this picture, nobody could be named for sure, the TV doesn't share its picture, or faces can't be
  read on this TV. While it is up the whole picture moves beside it, smaller (TV, and Windows from 1020 px), so nobody in it is
  behind the list; it isn't dimmed, and the names go with the faces. On the iPhone the list opens under the picture, sideways
  beside it.
- **Where a name stands**: under its face with a line to it (a shorter line on the TV before it goes on the hair), else over it, else beside it, and for a face that fills the
  picture low on it. On the TV the focused person's name is outlined. Never on somebody else's face or another name: it stands
  further off on a longer line instead, then the parts are left out, and with no room at all the name is only in the list. On the TV the
  dim goes and the top scrim opens in the middle while names are up, so the faces are seen. "Possibly" is quieter than the name, and its edge is dashed.
- **The round photos** are cropped to the face once the app has read the photo; until then the upper part
  shows. The iPhone finds the face with a small detector of its own (`app/phone/facefind.js`, tracking.js, BSD): where a face is, never whose. Without a photo: initials. The photographers: on the person's page, the footer for the focused person on the TV, "Photo credits" at the
  end of the sheet on Windows and the iPhone, each opening the photo's own page with its licence.
- An episode's guests stay behind "Show this episode's guests": that list can give away who turns up.
- Picking someone opens their page (`design/ui-v1/people/SPEC.md`). The player closes first, its place kept, and Back from the
  page opens the film where it was left (`holdFilm` / `resumeFilm` in `app/tv/js/player.js`): paused on that picture with its names on the TV
  and Windows, the person he came from in the focus on the TV; the iPhone, which has no names, plays on.
- **The iPhone has the cast sheet only.** Copying a frame out of its web player isn't something to count on, and wasn't tried.
- Account > Playback > **Who is that? on pause** (`whoOnPause`, on from the start). Off, a pause looks at nothing; opening
  the sheet on a paused picture still does.
- Films and episodes only. Never live TV, games or replays.

## 2. The rules: why not TMDB's photos

- TMDB's own terms page refuses automated readers, so it was not read. Other developers quote it as barring TMDB's API and
  content in connection with machine learning and AI, and matching faces is that. **This feature asks TMDB for nothing.**
- Films: the cast from Wikidata (CC0) and photos from Wikimedia Commons. Most Commons licences ask for the photographer's
  name, so each photo's credit is in the sheet.
- Wikidata leaves out many supporting actors (26 Dec 2026: 10 of the 21 billed in Knives Out, 12 of 16 in The Holdovers), so a film's
  cast is filled in, and put in billing order, from the Cast section of its English Wikipedia article (CC BY-SA, credited).
- Series: the cast, the guests and the photos, some of them in the part, from TVmaze (CC BY-SA, credited in the sheet).
  Its guest lists have gaps, so who comes back in the season is looked for too (`regulars`): never listed, named only when recognised.
  TVmaze also fills in for a film's cast without a photo: the same name and birthday, or the only one of that name when a birthday isn't known.
- Everybody is looked at, in turn: the leads, this episode's guests, the rest of the main cast, the regulars (`who.js` `inTurn`). It
  stopped at 45 once, which left out most guests of a show with 40 leads.
- Not used: TheTVDB, whose API licence leaves its images out (https://www.thetvdb.com/tos).
- What those sites learn: the title's IMDb id and which photos were fetched. The paused picture and the faces' numbers never
  leave the device.
- **Open**: SFace's training pictures are not documented (opencv_zoo issue 313, unanswered), and such sets are often for
  research only. The model itself is Apache 2.0. Ask again if Rapt is ever sold.

## 3. How a face gets a name (`app/tv/js/who/`)

- `engine.js` (Windows) and `FaceMath.java` (TV) are the same sums: OpenCV's YuNet finds the faces, SFace turns each into 128
  numbers that are close for the same person. `tests/who/face-math.txt` holds both to the same answers.
- `cast.js` who is in it and their photos. `who.js` the photos' numbers, made on the device once and kept, and who is who.
- `match.js` the rule. The nearest of the cast must be near enough (`MAYBE`) and clearly nearer than the next (`GAP`), and
  nobody is in a picture twice. Near enough to be sure (`SURE`) and not a tiny face: the name. In between: "Possibly".
  Otherwise nothing, because a wrong name is worse than none.
- The cast's photos are read after a minute or so of play, so that the first pause has its names soon.

## 4. The devices

- **Windows**: `faces.js` copies the frame with mpv's `screenshot-to-file … video` (no subtitles or controls) and deletes the
  file at once; `faces-helper.js` runs onnxruntime-web in an Electron utility process, started when first needed.
- **TV**: `Who.java` copies the video plane with PixelCopy; `FaceReader.java` runs onnxruntime in its own process (`:faces`)
  that ends 45 s after its last question, or at once when the player closes. Its priority is waived, so when memory is short
  it goes before the app does. The page (`who/tv.js`) does the matching.
- The models come from `scripts/fetch-faces.js`, checked against their published SHA-256, at build time. Not in the repo.

## 5. Measured

25 Dec 2026, `tests/who/measure.js` on CI, with the real cast lists and photos (18 series and 20 films, chosen by name before
anything was run). `SURE` 0.45, `MAYBE` 0.363, `GAP` 0.06:

| Whose face it was | Faces | Named plainly | Said "Possibly" | Wrong |
|---|---|---|---|---|
| Actors in the part (TVmaze's stills), against their show's whole cast | 383 | 327 | 32 | 3 |
| The same actors, against the casts of films they are in | 13 | 9 | 2 | 0 |
| Someone who isn't in the cast at all (an extra) | 1,200 | 2 | 22 | 24 |
| Old film trailers' own frames | 7 | 4 | 0 | 0 |

Again on 26 Dec 2026 with the longer casts (everybody, the season's regulars, Wikipedia's cast sections; up to 86 people a title):
507 faces in the part, 430 named plainly, 42 "Possibly", 3 plainly wrong and 1 "Possibly"; 1,200 who aren't in the cast: 2 named,
27 "Possibly". More faces were tried and named, and the wrong ones stay as rare.

Who has a photo, by their place in the billing (`tests/who/cover.js`, 15 films against their Wikipedia article), before and after:
6th to 10th 79 % and 87 %, 11th to 20th 75 % and 91 %, later 65 % and 96 %. In 13 episodes everybody in the main cast has one, and the guests 100 % (first
five), 84 % (next five), 77 % (to the twentieth), 52 % (later ones, mostly one-scene parts).

- The 3 wrong in the first row: an actor taken for his twin brother, and two small children whose picture there is of the older
  actress who took over their part.
- **Stills are kinder than a paused film**: sharp, lit and facing the camera. The trailers are the honest test and there were only
  7, because Wikimedia limits how fast it can be asked. Expect fewer names on real films. How often is not known.
- The cast: all 38 were found. Of each cast's first ten, nearly everyone has a photo.
  Few films have the billing order on Wikidata, so the best known come first.

## 6. Tests

- `tests/who/engine-test.js` and `FaceMathTest`: the sums and the rule for a name.
- `tests/who/app.js desktop|phone|tv <outdir>`: the app's part, with the sites and the engine played by the test.
- `tests/make-media.sh` with `PEOPLE=1` (CI): NASA's portrait of the Apollo 11 crew as a film, played on the emulator and on Windows
  as the film whose real cast has most of them (`tests/who/people-film.js`: For All Mankind). 25 Dec 2026: all three named on the TV. Who was named is reported, not checked: the sites can refuse.
- The emulator: a photo with a face, a paused film copied and looked at, the names drawn and taken away.
- `tests/who/measure.js` (workflow `who-measure`): real photos and film frames, section 5.

## 6b. No spoilers (Biggi, 26 Dec 2026)

A cast list can give a twist away: a character's name says who somebody really is. The app can't know when, so it is careful by
itself, on all three apps:

- **Who they play is not said.** The names are the actors'. "Show character" on somebody's row says it, for that one only
  (TV: ▶ on the row; the iPhone: "Character" under the photo). It stays shown while the same title plays.
- **Only who is in the picture is listed.** "Show full cast" brings the rest; an episode's guests are asked for once more after that.
  The iPhone can't read its picture, so it shows no cast until "See the cast" is pressed.
- **A face it isn't sure of has no name**, nor a photo: "Show a guess" says "Possibly …". Until then that person isn't missing from
  the full cast, and their row there doesn't light the face either: by elimination it would say the same.
- The search goes by name, the photo credits name only people on screen in the list, and a person's page opened from a paused film
  doesn't say who they play in it, nor on that film's poster, unless it was asked for.

Films' and series' own pages keep the characters: people open those to see who is in it. Rules: `app/tv/js/who/asked.js`
(Windows, iPhone), `Who.java` (TV).

## 7. Design reviews

Independent reviewer, out of 10, 25 Dec 2026:

| | TV | Windows | iPhone |
|---|---|---|---|
| First | 6.5 | 7.9 | 7.1 |
| Second | 7.3 | 7.8 | 7.3 |
| Third | 7.6 | 8.0 | 7.2 |
| Fourth | | | 7.5 |
| Fifth | 7.8 | 8.4 | 8.0 |
| Sixth | 8.4 | 8.3 | 7.9 |
| Seventh | 8.4 | 8.6 | 7.9 |
| Eighth | 8.7 | 8.5 | 8.1 |
| Ninth | 8.5 | 8.6 | 8.2 |
| Tenth | | 8.4 | 7.8 |
| Eleventh | | 8.7 | 8.0 |
| Twelfth | | 8.6 | 8.1 |
| Thirteenth | | 8.6 | 8.2 |
| Fourteenth | | 8.6 | 8.0 |
| Fifteenth | | 8.6 | 8.2 |
| Sixteenth | 8.3 | 8.7 | |
| Seventeenth | 8.2 | 8.6 | – |
| Eighteenth | 8.3 | 8.5 | – |
| Nineteenth | 8.3 | 8.6 | – |
| Twentieth | 8.2 | | |
| Twenty-first | 8.3 | | |
| Twenty-second | 8.4 | | |
| Twenty-third | 8.3 | | |
| Twenty-fourth (no spoilers) | 8.2 | 7.7 | |
| Twenty-fifth | | 8.1 | |
| Twenty-sixth | | 8.4 | |
| Twenty-seventh | | 8.4 | |
| Twenty-eighth | | 8.3 | |
| Twenty-ninth | 8.2 | 8.2 | |
| Thirtieth | | **8.5** | |
| Thirty-first | 8.2 | | |
| Thirty-second | 8.3 | | |
| Thirty-third | 8.2 | | |
| Thirty-fourth | **8.6** | | |

After the Windows release (0.4.301) the owner said the list took a while to close. W opened another list on top of the one
that was up, and each needed its own Esc. Now the key that opens one of the player's menus closes it, another menu takes its
place, and playing on or the mini player closes the list.

The twentieth led to a person's page that says who they are without a TMDB key (Wikidata's own words and the birthday), the
time in the picture when the TV looks again, quiet buttons while a face is picked, one name for the list, and who somebody is
where no part is written down.

The twenty-first led to Back returning to where the film was paused after another moment was looked at, one ring (the list's),
the heading that stays when the list is scrolled, fewer keys, and a subtitle that stays unless a name stands on it.

The twenty-second led to another moment being offered while somebody in the picture is still unknown, the name of the row in
focus dark on chalk with the others stepped back, the heading of the rows as the title once the list is scrolled, three keys
under the names, plain words for "No cast list", and Back showing what was found where the film was paused at once. The cast's
photos are read ahead after a minute and a half of play, which a jump in the film no longer counts as.

The twenty-third led to names that keep their dark ground while another one is meant, the times on the buttons that look at another
moment, air between the count and the photo's credit, the panel without a cast list beside the picture like every other, "No cast
list" said for six seconds, and the keys always shown while a film is paused.

The twenty-fourth was the first of the no-spoilers version. On Windows it led to another moment being offered while a face has no
name, with the way back to where the film was paused, a "?" by that face, "Show character" and "Show a guess" that look like
buttons, a revealed character by the name in the picture too, who somebody is where no part is written down, and one block for
the sources and the credits. (Its person page with the character was an older picture; the page doesn't give the part.)

On the TV it led to "Show character" by its own key (▲) on a name in the picture, the list opening on that name, a revealed character by
the name beside the list too, one order for the keys, a turning mark while the cast is on its way, and the picture's top in line
with the list's.

The twenty-fifth led to a "?" by every face Windows doesn't know, before the list is open too; the row in focus plain to see and its name
dark on chalk with the others left as they are; where nobody was recognised, said with the time; an eye for "Show character" in
the full cast until its row is meant; and "Hide" for the full cast.

The twenty-sixth led to one name for it on Windows (the button, the key and the list all say "Who is that?"; the cast is the full
list), "Character" in words in the full cast, the search under the list so nothing moves, a line from a "?" to its face, and no
"+10 s" over a paused picture, where a name may stand.

The twenty-seventh led to the face itself, cut from the paused picture, in the row of somebody Windows isn't sure of (a "?" is only for a
face it doesn't know), "Show character" in the same words at rest, a way back that looks like one, one size for the headings,
and "President of the US" where the whole of it was cut.

The TV took over the same three before its next review: the button says "Who is that?", the face it isn't sure of is cut from the
paused picture, and "Nobody recognised" is the word for it everywhere.

The twenty-eighth led to the film's own face beside the photo of a guess, so the two can be compared, the faces nobody could name shown in the
list with the other moments under them, "Looking at 0:21…" at once, a button that looks open while its list is, "Not sure · Show a
guess" on the picture, and a picture as wide as its half of a small window.

The first led to the TV's button, the larger photos and the words for each state. The second led to Back returning to the
button, the count, the places of the names, the photos cropped to the face, the undimmed picture and the credits' own row.
The third led to the iPhone's Cast button, the button's words, the line from a name beside its face, names kept off faces nobody
could name, and the subtitle hidden behind the TV's list.
The fourth led to the iPhone's list opening under the picture, the film standing still meanwhile, and the word about the player
closing at the top. Then Biggi asked for at least 8.5 on every app: the way back to the film, the cast on the paused iPhone, the photos' own pages,
"7 more" under the TV's list, and a real photograph of people in the tests on CI, so that a reviewer sees real faces.
The fifth led to names never on another face, the undimmed faces on the TV, the quieter button and steadier foot there; the close
button, the words and the empty state on Windows; two rows of the cast and the line about names on the iPhone.
The sixth led to names under the chin rather than on the hair (TV), never across the body under somebody else's face, the
button saying "See the cast" once the names are up, round buttons that stay round in a small window, an arrow on Windows' names,
the iPhone's photos cropped to the face, its list's own Close, whole names and parts, and the photographer on the person's page.
The seventh led to the TV's picture staying bright while the names are looked for, smaller names beside its list and five people in it
instead of four, "couldn't make out a face" in place of "no faces", tighter photos, eight of the cast on the paused iPhone and a word
about where faces get names, and one way of saying the film keeps its place.
The eighth led to one name for the list (Cast) on every app, the iPhone's heading in one line and its faces on the page's margins,
names that grow with the window on Windows and no shading beside its list, and the part in the film on a person's page.
The ninth led to a Play button on the iPhone's picture while the list is open, all of a short cast on its paused screen and why there
are no names there, whole letters in Windows' small names, a reason on the button when nobody was named, and room around the TV's photos.
The tenth led to the iPhone's picture staying in view while the faces are scrolled, the people with a photo first there and clearer words,
and on Windows a name lower on the chest before it goes over the head, a turning ring while it looks, and the count.
The eleventh led to the iPhone's picture without its shade while the cast is under it and the same large faces in its list, larger photos of
the people in the picture and the count of faces nobody could name on Windows, and the part in the film on every person's page.
The twelfth led to Play on the iPhone's picture once its buttons are scrolled away, words there that say what a tap does, a bright picture
sideways too, and on Windows an arrow on every name again and quiet names that can still be read.
The thirteenth led to the iPhone's title and time staying under the pinned picture, a word that these are everyone in it and not just the
scene, a darker button sideways and a third row that peeks in; on Windows the buttons clear of the picture's edge in a small window.
The fourteenth led to 10 seconds back on the iPhone's pinned picture, one cast list instead of two for a short cast, a search in a long one,
and the word that the iPhone can't name the faces under the heading; on Windows a picture that always ends above the buttons beside
the list, and two buttons for another moment when no face was found.
The fifteenth led to people with photos first among the iPhone's eight too, "See all" at the end, a count and a clear button in the
search; on Windows the search as well, and the picture beside the list in line with the bar. (People without a photo go last on the
iPhone on purpose: there the faces are matched by eye.)

The sixteenth led to the TV's two rows for another moment when nobody is found, a screenful at a time with left and right, a ring while it
looks, and a word about faces nobody could name; on Windows to plates as tall as their words, names a little to the side before far below.
The seventeenth led to going straight onto a name in the TV's picture (▲ from the buttons, ◀▶ to the next face, OK opens the person), a
list of 316 dp instead of 384 with a larger picture beside it, one height for a long list with what is above it named beside the title,
"10 s earlier" and "10 s later" side by side, and the face in the photo on the person's page; on Windows to a stronger "In this picture",
larger parts, a search hint that can be read, and names in the middle over their line.
The eighteenth led to the keys under the names on the TV always saying that they can be picked, an arrow on them, a dark edge round the
picked one's ring, solid buttons on a bright picture, the list opening on "10 s earlier" when nobody was named and a "?" at a face
nobody could name; on Windows to names without parts beside the list, the answer over the search box, and Tab showing the focus.
The nineteenth asks of the TV: the ring clear of the words, names that stay solid when another has the focus, no subtitle behind the keys,
one ▲ from the pause to the names, and the row of the list that stands empty. Nothing major. Not done yet.

The thirty-first (TV) led to: the names standing there at once after Back from somebody's page (what was found is kept, not looked for
again), "as Captain Reyes" for a character, the picked name dark on chalk on the picture as beside the list, the same key hiding a
character again, "Not sure" on the picture as in the list with "Show a guess" under it when picked, the face from the film at the row's
end so the names stay in line, the keys said in every paused state, a line where the full cast wasn't found, and the photo credit whole.

The thirty-second (TV) led to: Back from the list always on "Who is that?", names that stay put when a button's label would have moved
them (the keys' line says what the button does), the buttons gone while a name is picked, and "Show full cast"
in line with the names. Left: ▲ on the picture and ▶ in the list for a character (each is the free key there).

The thirty-third (TV) found ▲ on a name in the picture one press past the way up to it, so a character could be given away by accident:
who they play is now asked for in the list only (▶ on the row), as on Windows, and the picked name keeps its place and size.

The thirty-fourth (TV, the released version) found nothing major. Left for later: a name between two people leaning under the wrong one, the
focus staying on the other moment once names are found there, one wording for the sources, and a moment of "Finding names…" after a person's page.

**Windows first (26 Dec):** the owner chose to release Windows now and the TV once it reaches 8.5. The TV's part is left out of its app: built
only with `-PwhoTv` (the build workflow's `who` input, for the emulator test), which also brings the library and the models.

**On the TV too (28 Dec):** the owner chose to release it on Windows and the TV together, the TV at 8.3 (it reached 8.6 before it went out). CI's builds always pass `-PwhoTv` now; the
workflow's `who` input is gone.

**The iPhone waits too:** the owner wants its part once it is ready. It is built, tested and switched off (`CAST_HERE` in `app/phone/player.js`).

## 8. Not known yet

- **The owner's TV**: whether it lets an app copy a paused 4K HDR or Dolby Vision picture, what its colours do to the
  matching, and how long it takes. If it refuses, the sheet says so and lists the cast.
- **The owner's PC**: HDR films there.
- A dark scene, a face from the side, heavy make-up or a cartoon: mostly no name.

## Research

- YuNet and SFace, licences and accuracy: https://github.com/opencv/opencv_zoo
- The open question about SFace's training data: https://github.com/opencv/opencv_zoo/issues/313
- TVmaze's API, licence and rate limits: https://www.tvmaze.com/api
- Wikidata's licence: https://www.wikidata.org/wiki/Wikidata:Licensing
- Reusing Commons photos: https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia
- TMDB's terms, as others quote them: https://github.com/tijlk/qmdb/issues/23
- PixelCopy: https://developer.android.com/reference/android/view/PixelCopy
