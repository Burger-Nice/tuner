module.exports = async ({ p, key }) => {
  await p.waitForFunction(() => !document.getElementById('app').classList.contains('l-on'), null, { timeout: 15000 }); await p.waitForTimeout(300);
  // (the welcome's Get started, Live TV on the setup page, then Type it here)
  if (await p.evaluate(() => !!document.querySelector('[data-act="noacct"]'))) { await key('Enter'); await p.evaluate(() => localStorage.setItem('tuner.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('tuner.settings') || '{}'), nbaTeam: 'MEM', newHere: false })) ?? localStorage.setItem('tuner.settingsAt', JSON.stringify({ nbaTeam: 1 }))); await p.evaluate(() => document.querySelector('[data-act="hubtv"]').click()); await p.waitForTimeout(300); }
  await key('Enter'); await key('Enter'); await p.keyboard.type('http://127.0.0.1:8899'); await key('Enter');
  await key('Enter'); await p.keyboard.type('demo'); await key('Enter');
  await key('Enter'); await p.keyboard.type('demo'); await key('Enter');
  await key('Enter'); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('[data-screen="first"]:not([hidden]) [data-act="done"]')?.click());   // (the setup page's Go to Home)
};
