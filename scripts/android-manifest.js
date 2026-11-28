// Writes android.json, which the Google TV app checks to find new versions.
// Usage: node scripts/android-manifest.js <version> <build number> <out file>
const fs = require('fs');
const [, , version, code, out] = process.argv;
// speedUrl (optional): where the playback diagnosis' speed test downloads from; without it the app uses Cloudflare's
const speedUrl = process.env.TUNER_SPEED_URL || '';
// raptOff (optional, TUNER_RAPT_OFF=1): every TV starts in the Classic look from its next start, whatever it chose
// (app/tv/js/look.js). It can also be added to the latest release's android.json by hand, without a new build.
const raptOff = /^(1|true|yes)$/i.test(process.env.TUNER_RAPT_OFF || '');
fs.writeFileSync(out, JSON.stringify({ version, code: +code, url: `https://github.com/Burger-Nice/tuner/releases/download/v${version}/Tuner-TV.apk`, ...(speedUrl ? { speedUrl } : {}), ...(raptOff ? { raptOff: true } : {}) }, null, 2));
console.log(`android.json for ${version} (${code}) written to ${out}`);
