// The username (design/ui-v1/no-provider/SPEC.md 4): what Rapt calls you, and the letter in the corner on all three apps.
// In a Rapt account it follows you to every device (settings.name, one of the shared settings; acct.js displayName()); without
// one it stays on this device and joins the account made or signed in to later. It isn't a sign-in: that is the email.
import { store, settings, saveSettings, emit } from './state.js';
import * as acct from './account/acct.js';

export const MAX = 24;
export const clean = (s) => [...String(s || '').replace(/\s+/g, ' ').trim()].slice(0, MAX).join('').trim();
export const username = () => (acct.me() ? acct.displayName() : settings().name || '');
// its first letter or number; '' shows the person icon
export const initial = () => (username().match(/[\p{L}\p{N}]/u)?.[0] || '').toUpperCase();
export function setUsername(name) {
  const n = clean(name);
  if (acct.me()) { if (n) acct.setName(n); }
  else {
    saveSettings({ name: n });
    // (the oldest possible change: signing in to an account that has a name keeps the account's)
    store.set('settingsAt', { ...store.get('settingsAt', {}), name: 1 });
  }
  emit('username');
  return username();
}
