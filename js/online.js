import { isCode, leesVolgers, maakCode, uitpakken, vingerafdruk, volgSleutel } from './vriend.js';

// Publieke gegevens van het Firebase-project. Wat iemand mag, staat in firebase/regels.json.
const SLEUTEL = 'AIzaSyBS4cDSf5cZu5dOoMpSlSkClJubIZk7E_4', DB = 'https://boekenkast-1f0ee-default-rtdb.europe-west1.firebasedatabase.app';
const PLEK = 'boekenkast-online', TIJD = { '.sv': 'timestamp' };
const lees = (k, anders) => { try { return JSON.parse(localStorage.getItem(k)) ?? anders; } catch { return anders; } };
const zet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* geen plaats: dan zonder kopie */ } };

export const ik = Object.assign({ uid: '', refresh: '', code: '', naam: '', laatst: '', gevolgd: {}, gezien: [] }, lees(PLEK, {}));
const bewaar = wat => { Object.assign(ik, wat); zet(PLEK, ik); };
export const zetNaam = naam => bewaar({ naam: naam.trim().slice(0, 40) });

const vraag = async (url, opties = {}) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin', ...opties });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(d?.error?.message ?? d?.error ?? String(r.status)), { status: r.status });
  return d;
};
const post = (url, d) => vraag(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

let token = '', tot = 0, bezig = null;
/** Meldt dit toestel anoniem aan, of vernieuwt de aanmelding. Er is geen e-mail of wachtwoord. */
function meldAan() {
  if (token && Date.now() < tot) return Promise.resolve(token);
  return bezig ??= (async () => {
    if (ik.refresh) try {
      const r = await post(`https://securetoken.googleapis.com/v1/token?key=${SLEUTEL}`, { grant_type: 'refresh_token', refresh_token: ik.refresh });
      bewaar({ uid: r.user_id, refresh: r.refresh_token }); token = r.id_token; tot = Date.now() + (Number(r.expires_in) - 120) * 1000; return token;
    } catch (e) { if (e.status !== 400) throw e; }
    const r = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${SLEUTEL}`, { returnSecureToken: true });
    // Een nieuwe aanmelding kan een oude kast niet meer bijwerken, dus die code vervalt.
    bewaar({ uid: r.localId, refresh: r.refreshToken, code: '', laatst: '' }); token = r.idToken; tot = Date.now() + (Number(r.expiresIn) - 120) * 1000; return token;
  })().finally(() => { bezig = null; });
}
const db = async (pad, opties) => { const t = await meldAan(); return vraag(`${DB}/${pad}.json?auth=${t}`, opties); };
const schrijf = (pad, d) => db(pad, { method: 'PUT', body: JSON.stringify(d) });
const wis = pad => db(pad, { method: 'DELETE' });

/** Zet je kast online onder een nieuwe code, of werkt ze bij. Doet niets als er niets veranderd is. */
export async function deelKast(data, nieuw) {
  if (!nieuw && !ik.code) return false;
  const af = vingerafdruk(`${ik.naam}|${data}`);
  if (!nieuw && af === ik.laatst) return false;
  await meldAan();
  const code = nieuw ? maakCode(crypto.getRandomValues(new Uint8Array(10))) : ik.code;
  if (!code) return false;
  await schrijf(`kasten/${code}`, { eigenaar: ik.uid, naam: ik.naam, bij: TIJD, data });
  bewaar({ code, laatst: af }); return true;
}
/** Haalt je kast weg voor iedereen. */
export async function stopDelen() {
  const c = ik.code; if (!c) return;
  await wis(`koopt/${c}`); await wis(`volgers/${c}`); await wis(`kasten/${c}`); bewaar({ code: '', laatst: '', gezien: [] }); zet(VOLG, null);
}

const VOLG = 'boekenkast-volgers';
/** Wie jou volgt, zoals laatst opgehaald. */
export const volgers = () => (ik.code ? leesVolgers(lees(VOLG, {})) : []);
export async function haalVolgers() { const c = ik.code; if (!c) return; const r = await db(`volgers/${c}`); if (c === ik.code) zet(VOLG, r); }
/** Onthoudt dat je het bericht over deze volgers zag. */
export const zetGezien = l => { const nu = volgers(); bewaar({ gezien: [...new Set([...ik.gezien.filter(g => nu.some(x => g.startsWith(`${x.uid}|`))), ...l.map(volgSleutel)])] }); };

let volgRij = Promise.resolve();
/** Laat iedereen die je volgt weten dat je volgt, met je naam en, als je deelt, je code. Wie je niet meer volgt, wordt afgemeld. Wat mislukt, volgt de volgende keer. */
export const meldVolgen = codes => (volgRij = volgRij.then(async () => {
  const weg = Object.keys(ik.gevolgd).filter(c => !codes().includes(c)), staat = () => `${ik.uid}|${ik.naam}|${ik.code}`;
  if (!weg.length && (!ik.naam || codes().every(c => ik.gevolgd[c] === staat()))) return;
  await meldAan();
  const doe = async (c, werk, waarde) => { try { await werk(); const { [c]: _, ...rest } = ik.gevolgd; bewaar({ gevolgd: waarde ? { ...rest, [c]: waarde } : rest }); } catch (e) { if (!e.status) throw e; } };
  for (const c of weg) await doe(c, () => wis(`volgers/${c}/${ik.uid}`), null);
  if (ik.naam) for (const c of codes()) { const s = staat(); if (ik.gevolgd[c] !== s) await doe(c, () => schrijf(`volgers/${c}/${ik.uid}`, { naam: ik.naam, bij: TIJD, ...(ik.code ? { code: ik.code } : {}) }), s); }
}).catch(() => {}));

const kopie = new Map(), koopt = new Map(), PRE = 'boekenkast-vriend-';
/** De laatst opgehaalde kast van een vriend, ook zonder internet. */
export function vriendKast(code) {
  if (!kopie.has(code)) { const k = lees(PRE + code, null); try { kopie.set(code, k ? { naam: k.naam, bij: k.bij, boeken: uitpakken(k.data) } : null); } catch { kopie.set(code, null); } }
  return kopie.get(code);
}
export const vergeet = code => { kopie.delete(code); koopt.delete(code); zet(PRE + code, null); };
/** Haalt de kast van een vriend op. Null als die niet (meer) deelt; dan verdwijnt ook de kopie hier. */
export async function haalKast(code) {
  if (!isCode(code)) return null;
  const k = await db(`kasten/${code}`);
  if (!k || typeof k.data !== 'string') { vergeet(code); return null; }
  const v = { naam: String(k.naam).slice(0, 40), bij: Number(k.bij) || 0, boeken: uitpakken(k.data) };
  kopie.set(code, v); zet(PRE + code, { naam: v.naam, bij: v.bij, data: k.data }); return v;
}
/** Wie koopt wat voor deze vriend: { boeksleutel: { uid: { naam } } }. */
export const kopers = code => koopt.get(code) ?? {};
export async function haalKopers(code) { const k = (await db(`koopt/${code}`)) ?? {}; koopt.set(code, k); return k; }
export async function zetKoop(code, sleutel, aan) {
  await meldAan(); const pad = `koopt/${code}/${sleutel}/${ik.uid}`;
  await (aan ? schrijf(pad, { naam: ik.naam, bij: TIJD }) : wis(pad)); return haalKopers(code);
}
