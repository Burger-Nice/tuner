# When your team scores

The lights behind the owner's Philips TV (55OLED810/12, Google TV) flash in Grizzlies colours as he sees them score.
Asked for on 24 Dec 2026. First tried on the TV on 28 Dec 2026: it answers an app on itself and asks for its code; the
flash itself hasn't been seen there yet (section 5).

## 1. What it does

- Account > NBA > **When your team scores**: Off (the start), **Ambilight**, or **Edge glow**. **Try the flash** below
  it plays a three-pointer at once, with no game needed.
- One pulse for each point (1, 2 or 3), in the team's two colours in turn, 0.5 s each. Two pulses a second is under the
  three a second that can harm people with photosensitive epilepsy (WCAG 2.3.1).
- It works on a live game and on a channel's replay of one. Not on a full-game video, which has no clock.
- TV only. The setting stays on the device and isn't synced; so does the code the TV gave (the Keystore store, `Secret`).

## 2. When (`Cheer.java`)

- A basket is due when the moment on screen reaches the play's `wallclock` in ESPN's play list. The moment on screen is now
  − the synced delay − the lag from pauses and stalls (live), or `airedOffset` + the position (a replay): what Sync and the
  score on the picture already use.
- **Never before the picture**: an early flash gives the shot away. So it is 1.5 s after the moment, and it stays off on a
  channel that hasn't been matched with Sync score (the 60 s start is a guess); the player says so once.
- A basket that ESPN sends late still counts for 8 s, then it is dropped. While this is on, ESPN is read about every 10 s
  instead of 15. A channel that runs only a little behind the arena can get ahead of ESPN: then baskets are missed, not early.
- A jump of 10 s or more is quiet; a rewind plays its baskets again. Rewound inside the live stream: off until Back to live
  (the lag doesn't count that).
- Reading the clock off the picture (PR 5) would replace the hand-matched delay, and nothing here has to change for it.

## 3. The lights (`Ambilight.java`, `Lights.java`)

- Philips TVs answer a control protocol, JointSpace version 6, on their network address: https on 1926 after a one-time code
  shown on the screen, or on some sets http on 1925 with none. Rapt runs on the TV, so it asks `127.0.0.1` and then the TV's
  own home address, never another device. The TV signs its own certificate, so that isn't checked (this device only).
- **The code is typed on a phone** (28 Dec 2026). The TV shows its four numbers in a box of its own, which takes the remote's
  keys, and closing it cancels them, so a keypad on the TV can't work. The protocol is made for this: whoever pairs is
  normally a phone, beside a TV that shows the numbers. Rapt's phone page (`PhonePage.java`, kind `lights`) is open before
  the box appears: scan the QR, tap Show the numbers on the TV (`/<token>/pair`), type them (`/<token>/pin`). The native
  side does all of it, because the app's page can be asleep behind the box; the page hears `asked` and `paired`, and asks
  the lights once more when Rapt is in front again in case it missed that. No phone page: the glow is offered.
- A flash: read `ambilight/currentconfiguration`; write one colour to `ambilight/cached` and set `ambilight/mode` to
  `manual`; the pulses; then `internal` (follow the picture). Android sets can ignore `internal` and act on a mode they don't
  know, so `internal_invalid` follows when the mode reads back wrong; a style other than FOLLOW_VIDEO is set again.
- **Three ways to give a colour, and the owner says which one he saw** (28 Dec 2026: connected, and nothing flashed). A Philips
  set can answer 200 to a way it then ignores, and the maker's protocol has no answer that proves the wall lit up. So after
  the code, and from Try the flash, Rapt holds each of the team's two colours for 1.8 s and asks "Did the lights change
  colour?". No: the next way. `Ambilight.java` `play`: 0 colour, then mode `manual`; 1 mode `expert`, the colour before and
  after it; 2 the TV's own one-colour style (`FOLLOW_COLOR` or `Lounge light`, `MANUAL_HUE`). The one that was seen is kept
  with the code and the games use it (a sheet closed halfway keeps what was there). A count of 3 comes first, so he can look
  up, and the colours are named for whoever can't tell them apart. Colours seen but no quick flash: a second for each point instead of half (`slow`).
- Lights that are switched off (`ambilight/power`) are switched on for the flash and off again after it.
- None of the ways seen: one `lights-dark` report for each, with codes and names only (way, style, power, mode, whether the
  TV says its lamps took the colour).
- A lamp can't show grey, only a paler light, so the team's colour goes out at full strength in the same hue (`Cheer.lamp`).
- The sheet draws no colours while it asks: Ambilight follows the picture, so a glow drawn on the screen could tint the wall
  and earn a false Yes. The little TV says the colour's name, or lights a dot for each flash. Its glow comes once the lights work.

## 4. The glow (`Glow.java`)

- The same pulses along the picture's four edges, a seventh of the height deep, under every panel. It needs no code and no
  protocol. Ambilight takes its colours from the picture's edge, so the wall should follow by itself.
- It is what the app offers when the lights don't answer.

## 5. What only the TV can answer

1. ~~Does it answer an app on itself?~~ Yes (28 Dec 2026).
2. ~~Where does it show the code?~~ Over Rapt, holding the remote; closing it cancels the code. Still open: do the numbers
   stay up while a phone sends them?
   And which of the three ways does it take (section 3)?
3. Does Ambilight follow the glow, and fast enough for half-second pulses?
4. How quickly do the lights take a colour, and do they go back to following the picture?
5. How far behind his picture is ESPN's play list on his provider?

## 6. Research (24 Dec 2026)

- [Home Assistant's Philips TV integration](https://www.home-assistant.io/integrations/philips_js/): version 6 needs a code;
  some sets use https on 1926 and others http on 1925; one light with a fixed colour, off means the TV follows the video.
- [ha-philipsjs 3.3.1](https://pypi.org/project/ha-philipsjs/), the library under it: the requests, the signature, the digest
  sign-in and the "internal" fault above are taken from its source.
- [An Ambilight + Hue app that runs on the TV](https://github.com/johnfromul/Philips-Ambilight-HUE-Android-TV-Google-TV):
  its README pairs the app with the TV over JointSpace and lists the OLED808 and OLED909 as tested. Its technical notes
  couldn't be opened, so the address it uses isn't confirmed. The OLED810 isn't on its list.
- [ha-philipsjs 3.3.1](https://pypi.org/project/ha-philipsjs/) (read again 28 Dec 2026): some sets take the colours only while
  already in `expert`, Android sets misreport their mode, and `ambilight/power` is separate from the style.
- [Home Assistant's light](https://github.com/home-assistant/core/blob/dev/homeassistant/components/philips_js/light.py): a fixed
  colour goes out as cached + `manual` / `expert`, or as a style with `colorSettings` (way 2's shape).
- [An owner's report](https://github.com/home-assistant/core/issues/55406): on a 55PUS7101 `expert` lit the lights and `manual` did not.
- The Ambilight + Hue app's notes, now read: a request whose headers and body came in separate writes got 200 and did
  nothing on its TV. Checked with OkHttp 2.7.5, which Android's own client is built from: ours go out in one write.
- Against: [another controller's README](https://github.com/victormantuaneli/philips-ambilight-controller) says 1925 and 1926
  are closed on recent Google TV builds, and goes through adb. That is why there is a second way (section 4).

## 7. Tests

`CheerTest` (never early, once each, late answers, jumps, colours, the pulse rate), `AmbilightTest` (RFC 7616's example, the
signature), `tests/tv/score-flash.js` (the settings, the phone sheet, and the phone's own page against a
pretend TV), `PhonePageTest`, and on the emulator the whole path against
`tests/mock-philips.js`, a fake TV on 1926 with its own certificate, code and sign-in. The fake is made from the same
library, so it shows that Rapt speaks that protocol, not that this TV does.
