// Who is that? gives nothing away by itself (design/ui-v1/who/SPEC.md, No spoilers): who somebody plays and a face the app
// isn't sure of are shown only once asked for, one person at a time, and only while this title plays. Windows and the
// iPhone; the TV keeps the same two lists in its player (Who.java).
let title = '';
const parts = new Set(), guesses = new Set();
/** What is playing: another title starts with everything hidden again. */
export function playing(id) { if (id !== title) { title = id; parts.clear(); guesses.clear(); } }
export const showPart = (p) => parts.add(p.key);
export const showGuess = (p) => guesses.add(p.key);
/** Who they play, once asked for; '' until then. */
export const partOf = (p) => (parts.has(p.key) ? p.role || '' : '');
/** There is a part to ask for. */
export const hasPart = (p) => !!p.role && !parts.has(p.key);
/** m: { person, sure }: a guess nobody has asked to see. */
export const hidden = (m) => !m.sure && !guesses.has(m.person.key);
