// A fake Philips TV for the Ambilight flash (design/ui-v1/score-lights/SPEC.md): JointSpace version 6 over https on 1926
// with the code and digest sign-in of an Android set, and nothing useful on http 1925 (404). It behaves as the library
// Home Assistant uses describes these sets: "internal" is ignored until an unknown mode is sent, and a write of colours
// takes the lights over. What happened to the lights: GET http://127.0.0.1:1924/_got; the code on "screen": /_pin; /_close is Back on the TV's
// code box, which drops the code, as the owner's set does (28 Dec 2026);
// /_off switches the lights off; /_clear forgets what they did; /_open?1 answers without a sign-in; /_reset forgets everything.
// Run: node tests/mock-philips.js   (needs openssl, for the TV's own certificate)
const http = require('http'), https = require('https'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const SHARED = Buffer.from('ZmVay1EQVFOaZhwQ4Kv81ypLAZNczV9sG4KkseXWn1NEk6cXmPKO/MCa9sryslvLCFMnNe4Z4CPXzToowvhHvA==', 'base64');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-philips-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-subj', '/CN=Philips TV', '-keyout', `${dir}/k.pem`, '-out', `${dir}/c.pem`], { stdio: 'ignore' });

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
let got, mode, config, users, asked, open, power, lamps;
const reset = () => { got = []; mode = 'internal'; config = { styleName: 'FOLLOW_VIDEO', isExpert: false, menuSetting: 'STANDARD' }; users = {}; asked = null; open = false; power = 'On'; lamps = { r: 9, g: 9, b: 9 }; };
reset();
const nonce = crypto.randomBytes(12).toString('hex');

function signedIn(req, extra) {
  const h = Object.fromEntries([...String(req.headers.authorization || '').matchAll(/(\w+)=(?:"([^"]*)"|([^\s,]+))/g)].map((m) => [m[1], m[2] ?? m[3]]));
  const key = users[h.username] || (extra && h.username === extra.id ? extra.key : null);
  if (!key || h.nonce !== nonce || h.uri !== req.url) return false;
  return h.response === md5(`${md5(`${h.username}:XTV:${key}`)}:${nonce}:${h.nc}:${h.cnonce}:auth:${md5(`${req.method}:${req.url}`)}`);
}
function tv(req, res, body) {
  const say = (code, o, head = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...head }); res.end(o == null ? '' : JSON.stringify(o)); };
  const who = () => say(401, null, { 'WWW-Authenticate': `Digest realm="XTV", nonce="${nonce}", algorithm=MD5, qop="auth"` });
  const p = req.url.replace(/^\/6\//, '');
  if (p === 'pair/request') {
    asked = { id: body.device.id, key: crypto.randomBytes(16).toString('hex'), stamp: Date.now(), pin: String(crypto.randomInt(0, 10000)).padStart(4, '0') };
    return say(200, { error_id: 'SUCCESS', error_text: 'Authorization required', auth_key: asked.key, timestamp: asked.stamp, timeout: 60 });
  }
  if (p === 'pair/grant') {
    if (!asked || !signedIn(req, asked)) return who();
    const sig = crypto.createHmac('sha1', SHARED).update(String(asked.stamp)).update(asked.pin).digest('base64');
    if (body.auth.pin !== asked.pin || body.auth.auth_signature !== sig) return say(200, { error_id: 'INVALID_PIN', error_text: 'Invalid pin' });
    users[asked.id] = asked.key; asked = null;
    return say(200, { error_id: 'SUCCESS', error_text: 'Pairing completed' });
  }
  if (!open && !signedIn(req)) return who();
  if (req.method === 'GET') return p === 'ambilight/mode' ? say(200, { current: mode }) : p === 'ambilight/currentconfiguration' ? say(200, config) : p === 'ambilight/power' ? say(200, { power }) : p === 'ambilight/processed' ? say(200, { layer1: { left: { 0: lamps, 1: lamps }, top: { 0: lamps } } })
    : p === 'ambilight/supportedstyles' ? say(200, { supportedStyles: [{ styleName: 'FOLLOW_VIDEO' }, { styleName: 'FOLLOW_COLOR' }] }) : say(404);
  got.push({ at: Date.now(), path: p, body });
  if (p === 'ambilight/cached') { mode = 'manual'; if (power === 'On') lamps = body; }
  else if (p === 'ambilight/power') power = body.power;
  else if (p === 'ambilight/mode') { if (body.current === 'internal_invalid') mode = 'internal'; else if (body.current !== 'internal') mode = body.current; }
  else if (p === 'ambilight/currentconfiguration') config = body;
  else return say(404);
  say(200, {});
}
const read = (f) => (req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { let o = {}; try { o = JSON.parse(b || '{}'); } catch {} f(req, res, o); }); };
https.createServer({ key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`) }, read(tv)).listen(1926);
http.createServer((req, res) => { res.writeHead(404); res.end(); }).listen(1925);
http.createServer(read((req, res, o) => {
  if (req.url === '/_reset') reset();
  if (req.url === '/_close') asked = null;
  if (req.url === '/_open') open = true;
  if (req.url === '/_off') power = 'Off';
  if (req.url === '/_clear') got = [];
  if (req.url === '/_config') config = o;
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(req.url === '/_pin' ? { pin: asked?.pin || '' } : { got, mode, config, power }));
})).listen(1924);
fs.rmSync(dir, { recursive: true, force: true });
console.log('fake Philips TV: https :1926, http :1925, what the lights did :1924/_got');
