#!/bin/sh
# Generates the test video and artwork that tests/mock-provider.js serves.
set -e
M=${1:-tests/media}
mkdir -p "$M/hls" "$M/replay" "$M/img"
ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=25 -f lavfi -i sine=frequency=440 -t 30 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 50 -c:a aac -f hls -hls_time 2 -hls_list_size 0 -hls_segment_filename "$M/hls/seg%d.ts" "$M/hls/index.m3u8"
# the archive (replays): the same clip, longer than a minute
ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=25 -f lavfi -i sine=frequency=440 -t 90 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 50 -c:a aac -f hls -hls_time 2 -hls_list_size 0 -hls_segment_filename "$M/replay/seg%d.ts" "$M/replay/index.m3u8"
# (a score bug with a running clock, 3RD 4:30 down to 4:11, for the clock test)
ffmpeg -loglevel error -y -f lavfi -i "smptebars=size=1280x720:rate=25,drawbox=x=340:y=600:w=600:h=52:color=0x101826:t=fill,drawtext=text='MEM 71   LAL 68   3RD 4\\:%{eif\\:30-floor(t)\\:d\\:2}':x=370:y=612:fontsize=30:fontcolor=white" -f lavfi -i sine=frequency=660 -t 20 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -f mpegts "$M/live.ts"
# The movie carries an English subtitle track, for testing the subtitle menu.
i=0; : > "$M/subs.srt"
while [ $i -lt 30 ]; do
  printf '%d\n00:00:%02d,000 --> 00:00:%02d,800\nSubtitle line %d\n\n' $((i+1)) $((i*2)) $((i*2+1)) $((i+1)) >> "$M/subs.srt"
  i=$((i+1))
done
ffmpeg -loglevel error -y -f lavfi -i testsrc=size=1280x720:rate=25 -f lavfi -i sine=frequency=330 -i "$M/subs.srt" -t 60 -map 0:v -map 1:a -map 2:s -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -c:s mov_text -metadata:s:s:0 language=eng -movflags +faststart "$M/movie.mp4"
# a 22:01 episode, small (320x180, 10 fps, a keyframe a second): Skip intro and Up next at the credits at real times
# (design/ui-v1/skip/SPEC.md 14; the fake TheIntroDB in mock-provider.js)
ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i sine=frequency=330 -t 1321 -c:v libx264 -preset ultrafast -crf 40 -g 10 -pix_fmt yuv420p -c:a aac -b:a 24k -ac 1 -movflags +faststart "$M/episode.mp4"
# a 30 s clip: the fake add-on's "still downloading" placeholder (design/ui-v1/addons/SPEC.md 12.11)
ffmpeg -loglevel error -y -f lavfi -i testsrc=size=1280x720:rate=25 -f lavfi -i sine=frequency=550 -t 30 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -movflags +faststart "$M/short.mp4"
cp "$M/live.ts" "$M/uhd.ts"
i=0
for c in 0x8a2be2 0xe0553a 0x2a9d8f 0xe9c46a 0x264653 0xf4a261 0x6d597a 0x3a86ff; do
  ffmpeg -loglevel error -y -f lavfi -i "color=c=$c:s=300x450" -frames:v 1 "$M/img/p$i.jpg"
  ffmpeg -loglevel error -y -f lavfi -i "color=c=$c:s=120x120" -frames:v 1 "$M/img/l$i.png"
  i=$((i+1))
done
ffmpeg -loglevel error -y -f lavfi -i "color=c=0x1d2a44:s=1280x720" -frames:v 1 "$M/img/bd.jpg"
# real faces for Who is that? (CI only: PEOPLE=1): NASA's portrait of the Apollo 11 crew (public domain), as a film
if [ -n "$PEOPLE" ] && curl -sfL -o "$M/people.jpg" "https://commons.wikimedia.org/wiki/Special:FilePath/Apollo%2011%20Crew.jpg?width=1280"; then
  ffmpeg -loglevel error -y -loop 1 -i "$M/people.jpg" -f lavfi -i sine=frequency=330 -t 120 -vf "scale=1280:-2,crop=1280:720:0:(ih-720)*0.25" -r 25 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -movflags +faststart "$M/people.mp4" || true
  node "$(dirname "$0")/who/people-film.js" "$M/people.json" || true
fi
echo "test media ready in $M"
