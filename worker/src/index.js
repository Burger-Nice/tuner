// airglow accounts: the Worker's entry. The routes are in router.js (the main module may export only handlers).
import { handle } from './router.js';
import { housekeeping } from './cron.js';
import { refreshHighlights } from './highlights.js';

export default {
  fetch: (req, env) => handle(req, env),
  scheduled: (ev, env, ctx) => ctx.waitUntil(ev.cron === '17 4 * * *' ? housekeeping(env) : refreshHighlights(env)),
};
