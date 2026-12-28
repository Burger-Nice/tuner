// Account > NBA > When your team scores (design/ui-v1/score-lights/SPEC.md), with a native side that plays a Philips TV
// asking for a code: the choice, the phone sheet through its steps, connected, an event missed behind the TV's box, the glow, a
// TV with no lights. Then the phone's own page (res/raw/phone_page.html) against a pretend TV with the code 2468.
const fs = require('fs'), path = require('path');
module.exports = async ({ p, shot, key, log }) => {
  const ev = (f, a) => p.evaluate(f, a);
  const ok = (name, x) => { console.log(`${x ? 'PASS' : 'FAIL'} ${name}`); if (!x) process.exitCode = 1; };
  await p.addInitScript(() => {
    window.__asked = []; window.__tv = 'pair';
    const no = () => Promise.resolve({}), info = { version: 'test', code: 1, tv: true, lights: true };
    window.TUNER_NATIVE = {
      platform: 'android', ready: Promise.resolve(info), info: () => info, version: async () => 'test',
      updates: { status: () => ({ state: 'current' }), check() {}, install() {}, onStatus() {} },
      player: { play: no, stop: no, command: no, onEvent() {} }, reports: no, onBack() {}, onResume() {}, exit() {}, lastCause: no, lastPlay: no,
      lights: async (o) => { window.__asked.push(o); if (o.what === 'show' || o.what === 'flash') await new Promise((r) => setTimeout(r, 1500)); const s = o.what === 'find' ? window.__tv : o.what === 'show' && window.__refuse === o.way ? 'refused' : o.what === 'flash' && window.__fail ? 'none' : 'ok'; return { state: s, text: s === 'none' ? 'This TV doesn’t answer about its lights' : '' }; },
      phone: { start: async (o) => { window.__page = o; if (window.__noNet) throw Object.assign(new Error('no'), { code: 'network' }); return { address: '192.168.1.23:8790' }; }, stop: async () => { window.__page = null; }, network: async () => { window.__net = 1; return true; }, onEvent: async (f) => { window.__tell = f; return { remove() {} }; } },
    };
  });
  await p.reload(); await p.waitForTimeout(1200);
  await require('./signin.js')({ p, key });
  await p.waitForTimeout(2500);
  await ev(() => window.__tunerTest.go('account')); await p.waitForTimeout(900);
  await ev(() => document.querySelector('[data-g="nba"]').click()); await p.waitForTimeout(500);
  const val = () => ev(() => document.querySelector('[data-act="flash"] .av')?.textContent.trim());
  ok('off to start with, nothing to try', (await val()) === 'Off' && !(await ev(() => document.querySelector('[data-act="flashtry"]'))));
  const pick = async (n) => { await ev(() => document.querySelector('[data-screen="account"] [data-act="flash"]').focus()); await key('Enter'); await p.waitForTimeout(500); await ev((v) => document.querySelector(`.ov [data-v="${v}"]`).focus(), n); };
  await pick('lights'); await shot('menu');
  const glow = async () => { await ev(() => document.querySelector('.ad-full [data-act="glow"]').focus()); await key('Enter'); };
  const line = () => ev(() => document.querySelector('.ad-wait b')?.textContent || '');
  const tell = async (type) => { await ev((t) => window.__tell({ type: t }), type); await p.waitForTimeout(300); };
  await key('Enter'); await p.waitForTimeout(700); await log('phone sheet'); await shot('phone');
  ok('the phone sheet: a QR, the page is for the lights', await ev(() => !!document.querySelector('.qrbox svg') && window.__page?.kind === 'lights') && (await line()) === 'Waiting for your phone');
  await tell('visit'); await shot('phone-page-code'); ok('the page code asked first', (await line()) === 'Waiting for the page code');
  await tell('locked'); await shot('phone-locked'); ok('a new page code after too many wrong ones', (await ev(() => document.querySelector('.ad-full').textContent)).includes('type the new page code'));
  await tell('here'); await shot('phone-here'); ok('the phone is here', (await line()) === 'Waiting for your tap');
  await tell('asked'); await shot('phone-asked'); ok('the numbers are up', (await line()) === 'Waiting for the four numbers');
  await key('Enter'); await p.waitForTimeout(300); await shot('phone-help');
  ok('an OK by habit shows help and stops nothing', (await ev(() => document.querySelector('.sf-note')?.textContent || '')).includes('Unplug the TV') && !(await ev(() => document.querySelector('.ov [data-act="yes"]'))));
  await glow(); await p.waitForTimeout(400); await shot('phone-stop');
  ok('the glow while the numbers are up asks first', (await val()) !== 'Edge glow' && await ev(() => !!document.querySelector('.ov [data-act="yes"]') && !!document.querySelector('.ad-full')));
  await key('Escape'); await p.waitForTimeout(300); await key('Escape'); await p.waitForTimeout(400); await shot('phone-back');
  ok('Back asks first too', (await ev(() => document.querySelector('.ov [data-act="yes"]')?.textContent)) === 'Stop' && await ev(() => !!document.querySelector('.ad-full')));
  await key('Enter'); await p.waitForTimeout(300); ok('Keep connecting keeps the setup', (await line()) === 'Waiting for the four numbers' && !(await ev(() => document.querySelector('.ov [data-act="yes"]'))));
  await glow(); await p.waitForTimeout(400);   // (asked again: connecting meanwhile closes the question too)
  await tell('paired'); await p.waitForTimeout(200);
  const until = (t) => p.waitForFunction((x) => (document.querySelector('.ad-full')?.textContent || '').includes(x), t, { timeout: 12000 }).catch(() => {}), Q = 'Did the wall turn';
  const act = (a) => ev((x) => document.activeElement.dataset.act === x, a), has = (t) => ev((x) => (document.querySelector('.ad-full')?.textContent || '').includes(x), t), press = async (a) => { await ev((x) => document.querySelector(`.ad-full [data-act="${x}"]`).focus(), a); await key('Enter'); await p.waitForTimeout(400); };
  const showed = () => ev(() => window.__asked.filter((x) => x.what === 'show').map((x) => x.way).join());
  await shot('lights-count');
  ok('connected: the code page closes, a moment to look up, both colours named, OK starts at once', (await has('should turn blue, then gold')) && (await act('now')) && await ev(() => window.__page === null));
  await key('Enter'); await p.waitForTimeout(250); await shot('lights-showing'); await until(Q); await p.waitForTimeout(200); await shot('lights-ask');
  ok('then asks whether the lights changed; an OK by habit shows them again', (await showed()) === '0' && (await act('again')));
  const start = async () => { await until('Get ready'); await key('Enter'); await p.waitForTimeout(250); };
  await press('again'); await start(); await key('Enter'); await p.waitForTimeout(100); ok('an OK while they show asks for them once more', await has('Will show again')); await start(); await until(Q); ok('Show again shows the same way', (await showed()) === '0,0,0');
  await ev(() => { window.__refuse = 1; }); await press('no'); await until('try 3 of 3'); await start(); await until(Q);
  ok('No: the next way; one the TV refuses is passed over without a question', (await showed()) === '0,0,0,1,2' && await has('try 3 of 3'));
  await press('no'); await shot('lights-dark');
  ok('none of the ways: what to do, Try again in focus, the glow offered', (await has('The lights didn’t show the colours')) && (await act('retry')) && await ev(() => !!document.querySelector('.ad-full [data-act="glow"]')));
  await press('ok'); ok('closed there: Account says it isn’t working yet', (await val()) === 'Ambilight, not working yet');
  await ev(() => { window.__refuse = -1; document.querySelector('[data-act="flashtry"]').click(); }); await until('Get ready'); await start(); await until(Q); await press('no'); await until('try 2 of 3'); await shot('lights-another'); await start(); await until(Q);
  await press('yes'); await start(); await shot('lights-flashing'); await until('Did you see three'); await shot('lights-saw');
  const last = (n) => ev((i) => window.__asked.at(i), n);
  ok('Yes: that way is kept, and a real three-pointer follows', (await act('flash')) && (await last(-2)).what === 'keep' && (await last(-2)).way === 1 && !(await last(-2)).slow && (await last(-1)).what === 'flash');
  await press('dark'); await shot('lights-slower'); ok('no quick flash though the colours were seen: slower ones', (await has('Now slower flashes')) && (await last(-1)).slow === true && (await last(-1)).way === 1);
  await start(); await until('Did you see three'); await press('dark'); await shot('lights-missed'); ok('nor the slow ones: said, with the glow offered', await has('The flashes didn’t show') && await act('glow'));
  await press('retry'); await start(); await until(Q); await press('yes'); await start(); await until('Did you see three'); await press('ok3'); await shot('lights-works'); await key('Enter'); await p.waitForTimeout(400);
  ok('Done: the choice is on, the page closed', (await val()) === 'Ambilight' && await ev(() => !document.querySelector('.ov') && window.__asked.at(-1).what === 'flash'));
  await ev(() => { window.__fail = 1; document.querySelector('[data-act="flashtry"]').click(); }); await start(); await until('The TV’s lights didn’t answer');
  await ev(() => { window.__fail = 0; }); await press('retry'); await start(); await until('Did you see three');
  ok('one flash that failed doesn’t undo the way that was seen', (await last(-1)).what === 'flash' && await has('Did you see three'));
  const n = await ev(() => window.__asked.length); await press('flash'); await key('Escape'); await p.waitForTimeout(3500);
  ok('Back before it starts: no lights after the sheet is gone', (await ev(() => window.__asked.length)) === n && !(await ev(() => document.querySelector('.ad-full'))));
  ok('in Memphis’ colours', await ev(async () => { const { teamPalette } = await import('./tv/js/util.js'), c = teamPalette('MEM'), l = window.__asked.findLast((x) => x.what === 'flash'); return l.one === c.p && l.two === '#F5B112'; }));
  await p.waitForTimeout(500); await shot('on');
  await pick('edge'); await key('Enter'); await p.waitForTimeout(600);
  ok('the glow', (await val()) === 'Edge glow' && await ev(() => !!document.querySelector('.sf-edge')));
  await p.waitForTimeout(1500);
  ok('the glow goes again', await ev(() => !document.querySelector('.sf-edge')));
  await pick('lights'); await key('Enter'); await p.waitForTimeout(500); await tell('asked');
  await ev(() => { window.__tv = 'ok'; dispatchEvent(new Event('focus')); }); await p.waitForTimeout(600);
  await key('Escape'); await p.waitForTimeout(400);
  ok('connected behind the TV’s box, the event missed: found when Rapt is in front again', (await val()) === 'Ambilight, not working yet' && !(await ev(() => document.querySelector('.ad-full'))));
  // (missed the asked event too)
  await ev(() => { window.__tv = 'pair'; }); await pick('edge'); await key('Enter'); await p.waitForTimeout(300);
  await pick('lights'); await key('Enter'); await p.waitForTimeout(500); await tell('here');
  await ev(() => { window.__tv = 'ok'; dispatchEvent(new Event('focus')); }); await p.waitForTimeout(600);
  await key('Escape'); await p.waitForTimeout(400);
  ok('connected with every event missed: found too', (await val()) === 'Ambilight, not working yet' && !(await ev(() => document.querySelector('.ad-full'))));
  // a question stays while the phone only reloads, and goes when it moves on
  await ev(() => { window.__tv = 'pair'; }); await pick('lights'); await key('Enter'); await p.waitForTimeout(500); await tell('here');
  await glow(); await p.waitForTimeout(400); await tell('here');
  const asks = () => ev(() => !!document.querySelector('.ov [data-act="yes"]'));
  const kept = await asks(); await tell('asked');
  ok('the question stays through a reload, and goes when the phone moves on', kept && !(await asks()));
  await tell('paired'); await p.waitForTimeout(400); await key('Escape'); await p.waitForTimeout(400);
  await ev(() => { window.__tv = 'pair'; window.__noNet = true; });
  await pick('lights'); await key('Enter'); await p.waitForTimeout(600); await shot('phone-no-network');
  ok('no home network: says so', (await line()) === 'Ambilight isn’t connected');
  await key('Enter'); await p.waitForTimeout(200); ok('the TV’s network settings', await ev(() => window.__net === 1));
  await ev(() => { window.__noNet = false; dispatchEvent(new Event('focus')); }); await p.waitForTimeout(500);
  ok('coming back opens it once the TV is back on the network', (await line()) === 'Waiting for your phone' && await ev(() => !!document.querySelector('.qrbox svg')));
  await glow(); await p.waitForTimeout(500); await key('ArrowRight'); await key('Enter'); await p.waitForTimeout(500);
  ok('the glow from the phone sheet', (await val()) === 'Edge glow' && !(await ev(() => document.querySelector('.ad-full'))));
  await ev(() => { window.__tv = 'none'; });
  await pick('lights'); await key('Enter'); await p.waitForTimeout(700); await shot('no-lights');
  ok('no lights: the glow is offered, the choice unchanged', !!(await ev(() => document.querySelector('.ov [data-act="yes"]'))) && (await val()) === 'Edge glow');

  // ---------- the phone's page ----------
  const html = fs.readFileSync(path.join(__dirname, '../../android/app/src/main/res/raw/phone_page.html'), 'utf8');
  const dir = process.argv[2], ctx = await p.context().browser().newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const ph = await ctx.newPage(), sent = []; let tv = 'ok';
  await ph.route('http://192.168.1.23:8790/**', (r) => {
    const u = new URL(r.request().url()).pathname, b = r.request().postDataJSON?.() || {};
    if (r.request().method() === 'GET') return r.fulfill({ contentType: 'text/html', body: html.replace('__TOKEN__', u.slice(1)).replace('__KIND__', 'lights').replace('__TURN__', 'turn blue, then gold') });
    sent.push([u, b]);
    if (u === '/code' && b.code !== '482193') return r.fulfill({ status: 423, json: { error: 'x' } });
    if (u === '/code') return r.fulfill({ json: { token: 'Tok0en123' } });
    if (u.endsWith('/pair')) return r.fulfill(tv === 'ok' ? { json: { ok: true, state: 'ok' } } : { status: 409, json: { ok: false, state: 'none', error: 'The TV didn\'t answer' } });
    if (b.pin === '2468') return setTimeout(() => r.fulfill({ json: { ok: true, state: 'ok' } }), 700);
    return r.fulfill({ status: 409, json: { ok: false, state: 'pin', error: 'x' } });
  });
  const seen = () => ph.evaluate(() => [...document.querySelectorAll('section')].filter((x) => !x.hidden).map((x) => x.id).join());
  const pic = (n) => ph.screenshot({ path: path.join(dir, `phonepage-${n}.png`) });
  await ph.goto('http://192.168.1.23:8790/'); await ph.fill('#c', '111111'); await ph.waitForTimeout(300); await pic('locked');
  ok('phone: locked, it asks for the new code and takes it', (await ph.textContent('#ce')).includes('a new one') && await ph.isEnabled('#cb'));
  await ph.fill('#c', '482193'); await ph.waitForTimeout(300);
  ok('phone: the typed address and code lead to the lights', (await seen()) === 'lights'); await pic('1');
  tv = 'none'; await ph.click('#lb'); await ph.waitForTimeout(300); await pic('no-answer');
  ok('phone: no answer says so and can be tried again', (await seen()) === 'lights' && (await ph.textContent('#le')).includes('didn') && await ph.isEnabled('#lb'));
  tv = 'ok'; await ph.click('#lb'); await ph.waitForTimeout(300); ok('phone: asks for the numbers', (await seen()) === 'pin' && await ph.evaluate(() => document.activeElement.id === 'p')); await pic('2');
  await ph.type('#p', '1111'); await ph.waitForTimeout(300); await pic('wrong');
  ok('phone: a wrong code says so and empties the box', (await ph.textContent('#pe')).includes('didn’t match') && (await ph.inputValue('#p')) === '');
  await ph.click('#pn'); await ph.waitForTimeout(300); await ph.type('#p', '24'); await pic('typing'); await ph.type('#p', '68'); await ph.waitForTimeout(150); await pic('connecting'); await ph.waitForTimeout(700); await ph.waitForTimeout(300); await pic('3');
  ok('phone: the fourth number sends it, once', (await seen()) === 'lit' && sent.filter((x) => x[1].pin === '2468').length === 1);
  await ctx.close();
};
