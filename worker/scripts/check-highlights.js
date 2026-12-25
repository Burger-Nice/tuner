// The highlights' finder against the real YouTube (src/highlights.js), into a database in memory: nothing is deployed or
// kept. Needs YT_KEY; prints what it found, never the key. CI's accounts job runs it: node --no-warnings scripts/check-highlights.js
import { makeD1 } from '../test/d1.js';
import { refreshHighlights } from '../src/highlights.js';

if (!process.env.YT_KEY) { console.log('::warning title=YouTube key::there is no YT_KEY secret: the button opens a search'); process.exit(0); }
const titles = new Map();
const env = { DB: makeD1(), YT_KEY: process.env.YT_KEY, YT_FETCH: async (u, o) => {
  const r = await fetch(u, o);
  if (!r.ok) { const e = (await r.clone().json().catch(() => ({}))).error; console.log(`YouTube answered ${r.status} ${e?.details?.[0]?.reason || e?.errors?.[0]?.reason || ''}`); return r; }
  for (const x of (await r.clone().json()).items || []) if (x.snippet) titles.set(x.contentDetails?.videoId, x.snippet.title);
  return r;
} };
try {
  const n = await refreshHighlights(env);
  const rows = (await env.DB.prepare('SELECT * FROM highlights ORDER BY at').all()).results;
  for (const r of rows) console.log(`${new Date(r.at).toISOString().slice(0, 16)} ${r.away}@${r.home} ${Math.round(r.seconds / 60)} min${r.longer ? ' longer' : ''} ${r.id} | ${titles.get(r.id)}`);
  const kept = new Set(rows.map((r) => r.id));
  console.log(`\nLeft out, though the title says highlights or has two teams:`);
  for (const [id, t] of titles) if (!kept.has(id) && /highlight|\b(at|vs\.?)\b/i.test(t)) console.log(`  ${id} | ${t}`);
  console.log(`::notice title=YouTube key::works: ${n} games' videos among ${titles.size} uploads`);
  if (!n) process.exitCode = 1;
} catch (e) { console.log(`::error title=YouTube key::${e.message}`); process.exitCode = 1; }
