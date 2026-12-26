// "Send a report now" (Account > About and reports) on the Windows app, in Chromium with stub.js, the real Sentry SDK and
// the fake ingest (tests/mock-sentry.js, :8791): it says Sending, then that the report is in, only once the server has it;
// pressing again doesn't send another; and it says so when the report didn't get through.
// Run: tests/tv/serve.sh; node tests/desktop/report-now.js <out>
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || '.tmp/desktop-report';
const APP = process.env.DESKTOP_URL || 'http://127.0.0.1:8777/desktop.html', INGEST = 'http://127.0.0.1:8791';
fs.mkdirSync(out, { recursive: true });
let fails = 0;
const check = (name, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(58)} ${d}`); };
(async () => {
  await fetch(`${INGEST}/_reset`); await fetch(`${INGEST}/_refuse?on=1`);
  const b = await chromium.launch({ args: ['--disable-web-security'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: path.join(__dirname, 'stub.js') });
  await p.addInitScript(() => { window.TUNER_TEST = 1; window.TUNER_REPORTS = { app: 'windows', release: '0.0.0-test', env: 'test', test: true, dsn: 'http://k@127.0.0.1:8791/1' }; });
  await p.goto(APP);
  await p.waitForSelector('[data-act="noacct"]'); await p.click('[data-act="noacct"]');
  await p.fill('#siServer', 'http://127.0.0.1:8899'); await p.fill('#siUser', 'demo'); await p.fill('#siPass', 'demo'); await p.click('#siGo');
  await p.waitForSelector('[data-act="done"]'); await p.click('[data-act="done"]'); await p.waitForTimeout(1500);
  await p.evaluate(() => window.__tunerTest.go('account')); await p.waitForTimeout(800);
  await p.click('[data-grp="about"]');
  const manual = async () => (await (await fetch(`${INGEST}/_got`)).json()).filter((x) => /"kind":"manual"/.test(x.bytes)).length;
  const says = async (re) => { for (let i = 0; i < 60; i++) { const t = await p.evaluate(() => { const e = document.querySelector('#toast'); return e.hidden ? '' : e.textContent; }); if (re.test(t)) return t; await p.waitForTimeout(200); } return ''; };
  const press = () => p.click('[data-act="reportnow"]');
  await press();
  check('a report the server refuses says it did not get through', await says(/didn't get through/));
  await fetch(`${INGEST}/_refuse?on=0`);
  await p.waitForTimeout(500);
  await press();
  check('a report the server has says it is in', await says(/report is in/));
  await p.screenshot({ path: path.join(out, 'sent.png') });
  check('the row under the button says it too', /report is in/.test(await p.textContent('[data-act="reportnow"]')));
  check('the server has it', (await manual()) === 1, String(await manual()));
  for (let i = 0; i < 5; i++) await press();
  await p.waitForTimeout(1500);
  check('pressing again sends no more', (await manual()) === 1, String(await manual()));
  check('and still says it is in', await says(/report is in/));
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); await fetch(`${INGEST}/_refuse?on=0`).catch(() => {}); process.exit(1); });
