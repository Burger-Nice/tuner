// Rapt's screens and top bar (design/brand-v7/rapt/BUILD-PLAN.md 1, 3): loaded by looks.js only when the look is Rapt.
// Each stage adds what it has built, by the Classic screen's name it replaces ({ home: raptHome, … }); every screen
// not named here stays Classic's. bar: Rapt's top bar ({ html(ctx) }, router.js useBar), null for Classic's.
// Stage 2: the menu and Home; the notice (ui.js's toast) takes Rapt's style.
import { bar as menu } from './menu.js';
import home from './home.js';
import './launch.js';   // (js/launch.js loads it itself in Rapt; named here so the build preloads it with the look)

export const screens = { home };
export const bar = menu;
