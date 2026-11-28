// Your team: all 30 teams, and None (no hero game, no alert). Opened from Account > NBA and the first-run choices.
// (Moved here from screens/account.js so any look's screens can open it.)
import { esc } from './util.js';
import { emit, saveSettings } from './state.js';
import { favTeam } from './games.js';
import { openOverlay, scrollList } from './ui.js';

const TEAMS = window.NBA.TEAMS;
export function teamSheet(done) {
  const cur = favTeam() || 'none';
  const row = (v, l) => `<div class="lr fx" tabindex="-1" data-act="${v}"><span class="rd${v === cur ? ' on' : ''}"></span><span class="grow">${esc(l)}</span></div>`;
  const ov = openOverlay(`<div class="sheet"><h3>Your team</h3><div class="sheet-body"><div class="inner" data-col>${row('none', 'None')}${TEAMS.map((t) => row(t.abbr, `${t.city} ${t.name}`)).join('')}</div></div></div>`, {
    focusSel: `[data-act="${cur}"]`,
    onClick: (abbr) => { ov.close(); saveSettings({ nbaTeam: abbr }); emit('nba'); done?.(abbr); },
  });
  scrollList(ov.el);
}
