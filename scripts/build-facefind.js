// Builds app/vendor/facefind.js, for the iPhone app only (app/phone/facefind.js): where the face is in a photo, so a round
// one can be cropped to it. tracking.js's Viola-Jones detector and its face data (BSD, npm `tracking`): it finds a face,
// it can't tell whose. Runs after `npm install` (postinstall) and from build-web.js when the file is missing.
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..'), out = path.join(root, 'app', 'vendor', 'facefind.js'), from = path.join(root, 'node_modules', 'tracking', 'build');
if (!fs.existsSync(from)) { console.warn('build-facefind: tracking is not installed (npm install), skipped'); process.exit(0); }
fs.mkdirSync(path.dirname(out), { recursive: true });
const licence = fs.readFileSync(path.join(root, 'node_modules', 'tracking', 'LICENSE.md'), 'utf8').replace(/\*\//g, '');
fs.writeFileSync(out, `/*\n${licence}\n*/\n${['tracking-min.js', 'data/face-min.js'].map((f) => fs.readFileSync(path.join(from, f), 'utf8')).join('\n;')}`);
console.log(`facefind.js: ${Math.round(fs.statSync(out).size / 1024)} KB`);
