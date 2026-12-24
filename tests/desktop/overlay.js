// The overlay page's clicks (app/desktop/overlay.js) in a plain browser: a press and a release with the controls redrawn
// in between is still one click. node tests/desktop/overlay.js   (PW=<a playwright with browsers>)
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
let n = 0, bad = 0;
const check = (name, ok, d = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(58)} ${d}`); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 500 } });
  await p.addInitScript(() => { window.got = []; window.tuner = { overlay: { name: 'main', onLayers: (f) => { window.layers = f; }, input: (e) => window.got.push(e), hits: () => {}, hold: () => {} }, mini: { drag: () => {} } }; });
  await p.goto(`file://${path.resolve(__dirname, '../../app/desktop/overlay.html')}`);
  const draw = (t) => p.evaluate((t) => window.layers({ html: `<div class="pass"><div style="position:fixed;left:0;top:400px;width:800px;height:100px"><span>${t}</span><button data-act="a" style="position:absolute;left:100px;top:20px;width:60px;height:40px"><i style="display:block;width:30px;height:30px"></i></button><button data-act="b" style="position:absolute;left:300px;top:20px;width:60px;height:40px">b</button></div></div>`, pictures: [{ id: 'p1', x: 0, y: 0, w: 800, h: 500 }], cursor: '' }), t);
  const got = async () => { const g = await p.evaluate(() => window.got.splice(0)); return g.filter((e) => /click|contextmenu/.test(e.type)).map((e) => `${e.kind}:${e.type}:${(e.path || [e.id]).join('.')}`).join(' '); };
  const is = async (name, want) => { const g = await got(); check(name, g === want, g === want ? '' : `got "${g}", wanted "${want}"`); };
  let t = 0; await draw(t++);
  await p.mouse.click(115, 435); await is('a click on a button', 'el:click:0.0.1.0');
  await p.mouse.move(115, 435); await p.mouse.down(); await draw(t++); await p.mouse.up(); await is('a click with a redraw under it', 'el:click:0.0.1.0');
  await p.mouse.move(115, 435); await p.mouse.down(); await p.mouse.move(320, 435); await p.mouse.up(); await is('pressed on one button, let go on another: neither', 'el:click:0.0');
  await p.mouse.move(115, 435); await p.mouse.down(); await p.mouse.move(400, 200); await p.mouse.up(); await is('pressed on a button, let go on the picture: nothing', '');
  await p.mouse.click(400, 200); await is('a click on the picture', 'pic:click:p1');
  await p.mouse.dblclick(400, 200); await is('a double click on the picture', 'pic:click:p1 pic:click:p1 pic:dblclick:p1');
  await p.mouse.click(400, 200, { button: 'right' }); await is('a right click on the picture', 'pic:contextmenu:p1');
  await b.close();
  console.log(`${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
