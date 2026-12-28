# Rapt without a TV provider

Asked by the owner on 26 Dec 2026: no IPTV provider needed to get into the app, a welcoming first start, Stremio add-ons
suggested when they are really useful, and the letter in the corner from the person's Rapt username, not the provider's.

## Research

- Apple, [Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding): fast and optional, setup that
  isn't needed yet is postponed, and is easy to find later.
- Apple, [Managing accounts](https://developer.apple.com/design/human-interface-guidelines/managing-accounts): ask for a sign-in
  as late as possible, say what it gives; on a TV, let another device do the typing.
- Applicaster, [Do's and don'ts of FTUE](https://www.applicaster.com/resources/dos-and-donts-of-ftue): no login on the first
  screen of a streaming app, let people skip, get to the content fast, ask for one or two likes at most.

Where this departs: Rapt has no films or channels of its own to show first, so the page after the welcome says so and lists
what can be brought.

## 1. Welcome

"Good to have you here", Get started, and the account's two ways in (sign in, an invite). No account and no provider needed.
1.1 The pictures (`startart.js`) are drawn in code, the same on all three apps: no real poster or logo is used.

## 2. The setup page

Three cards, each can wait: Your NBA team (free, first), Films and series (through Stremio), Live TV (an IPTV provider). The
heading follows what is in (`noprov.js` `hubWords`): Bring what you have, Good start (only a team: nothing to watch yet, and it says
so), Ready to watch, You're all set. Costs are said on the cards. Go to Home is bright once something plays.

2.1 Films: I use Stremio (sign in) or I'm new to Stremio (2.2), or one add-on by its link. Signed in with no add-on that plays
films: said at once, with a way to look again. On Windows and iPhone a Stremio account made with Google, Apple or Facebook has
no password: `starter.js` `codeSheet` opens Stremio's own page with the link code the TV uses.

2.2 New to Stremio, four steps: an account, a paid service, an add-on that plays films, sign in. Rapt names no add-on that finds
copies (the app is public, and the owner's own links hold personal keys). The TV shows QR codes for steps 1 and 3.

## 3. Without a provider, in the app

`noprov.js` makes a session of its own (`useWithoutProvider`), so Home, Movies, Series, NBA, Saved and Search work. What is kept
(Saved, Continue watching, add-ons) moves to the provider added later (`carry`). Live is one page saying what it needs; a game says
"Add a provider to watch". Not now goes back to where it was asked for (`returnFrom`). A provider that refuses its login: its form
again, filled in but for the password, with why; Not now goes on without it.

## 4. The username

What Rapt calls you, and the letter in the corner (`username.js`); a grey person until there is one. Accounts still sign in by
email, and there is no unique name. With an account it is the account's display name and follows it.

## 5. Suggested add-ons

`suggest.js`, asked once after signing in to Stremio, only for one that is missing and adds something: today only Streaming Catalogs
(rows of what's on the streaming services), and only with an add-on that plays films and no TMDB key (which gives the same rows).
Left out: Cinemeta and OpenSubtitles (built in), a ratings add-on (Rapt has them), ones that need a setup of their own, and any that
finds copies. Only the add-on's plain public address, never the owner's configured link.

## As built

- All the words are in `noprov.js` `WORDS`. `app/desktop/starter.js` and `app/phone/starter.js` are one file, copied.
- Test: `tests/no-provider.js tv|desktop|phone <outdir>`.
- Sixteen independent design reviews; on the version of 26 Dec: TV 8.1, Windows 8.3, iPhone 8.2. What they still ask for: a button
  on the "Get a paid service" step, how to recognise an add-on that plays (its Configure page, not checked against Stremio's
  site), a shorter provider page, typing the provider's login on a phone for the TV.
- Not tried against the real Stremio sign-in page or a real provider.
