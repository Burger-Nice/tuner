// Which screen draws each part of the app, per look (design/brand-v7/rapt/BUILD-PLAN.md 1). Classic's screens are the
// app as it is; Rapt replaces them one section at a time, and every screen Rapt hasn't built yet stays Classic's, so
// each stage is usable. Rapt's own screens and top bar come from rapt/screens.js, loaded only when the look is Rapt
// (never imported here statically, so Classic never loads or preloads them).
import home from './screens/home.js';
import live from './screens/live.js';
import lib from './screens/lib.js';
import detail from './screens/detail.js';
import nbaHub from './screens/nba.js';
import game from './screens/game.js';
import team from './screens/team.js';
import search from './screens/search.js';
import saved from './screens/saved.js';
import account from './screens/account.js';
import first from './screens/first.js';
import { look } from './look.js';

export const CLASSIC = [home, live, lib('movie'), lib('series'), detail, nbaHub, game, team, search, saved, account, first];
// A look's list: its own screen where it has one by that name ({ home: … }), Classic's everywhere else (and any
// screen of its own that Classic doesn't have, after them).
export function screensFor(own = {}) {
  const names = new Set(CLASSIC.map((s) => s.name));
  return [...CLASSIC.map((s) => own[s.name] || s), ...Object.values(own).filter((s) => s && !names.has(s.name))];
}
// This start's look, beyond Classic: null in Classic (nothing to wait for), else a promise of { screens, bar } (bar:
// the look's top bar for router.js useBar, or null for Classic's).
export function lookParts(which = look) {
  if (which !== 'rapt') return null;
  return import('./rapt/screens.js').then((m) => ({ screens: screensFor(m.screens || {}), bar: m.bar || null }));
}
