// Account > NBA > When your team scores (design/ui-v1/score-lights/SPEC.md), with a native side that plays a Philips TV
// asking for the code 2468: the choice, a wrong code, the right one by the remote's number keys, the glow, a TV with no lights.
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
      lights: async (o) => { window.__asked.push(o); const s = o.what === 'find' ? window.__tv : o.what === 'code' ? (o.pin === '2468' ? 'ok' : 'pin') : 'ok'; return { state: s, text: s === 'none' ? 'This TV doesn’t answer about its lights' : '' }; },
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
  await key('Enter'); await p.waitForTimeout(700); await log('code sheet'); await shot('code');
  for (const d of '1111') await key(d); await p.waitForTimeout(300); await log('wrong code'); await shot('code-wrong');
  ok('a wrong code asks again', (await ev(() => document.querySelector('.sf-line')?.textContent)).includes('didn’t match'));
  // the D-pad: 2 4 6 8 from New code (bottom right)
  await ev(() => document.querySelector('.sf-keys [data-act="2"]').focus()); await key('Enter');
  await key('ArrowLeft'); await key('ArrowDown'); await key('Enter');
  await key('ArrowRight', 2); await key('Enter');
  await key('ArrowLeft'); await key('ArrowDown'); await key('Enter');
  await p.waitForTimeout(500);
  ok('the right code by the D-pad: on, and flashed', (await val()) === 'Ambilight' && await ev(() => window.__asked.some((o) => o.what === 'code' && o.pin === '2468') && window.__asked.at(-1).what === 'flash'));
  ok('in Memphis’ colours', await ev(async () => { const { teamPalette } = await import('./tv/js/util.js'), c = teamPalette('MEM'), l = window.__asked.at(-1); return l.one === c.p && l.two === '#F5B112'; }));
  await p.waitForTimeout(500); await shot('on');
  await pick('edge'); await key('Enter'); await p.waitForTimeout(600);
  ok('the glow', (await val()) === 'Glow at the edge' && await ev(() => !!document.querySelector('.sf-edge')));
  await p.waitForTimeout(1500);
  ok('the glow goes again', await ev(() => !document.querySelector('.sf-edge')));
  await ev(() => { window.__tv = 'none'; });
  await pick('lights'); await key('Enter'); await p.waitForTimeout(700); await shot('no-lights');
  ok('no lights: the glow is offered, the choice unchanged', !!(await ev(() => document.querySelector('.ov [data-act="yes"]'))) && (await val()) === 'Glow at the edge');
};
