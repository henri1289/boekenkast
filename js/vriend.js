import { isIsbn } from './isbn.js';
import { norm } from './titel.js';
import { bundel, maakBoek, voegToe } from './toestand.js';

const TEKENS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Willekeurige code van 10 tekens, zonder tekens die op elkaar lijken (I/1, O/0). */
export const maakCode = bytes => [...bytes].slice(0, 10).map(b => TEKENS[b % 32]).join('');
export const isCode = c => typeof c === 'string' && /^[A-HJ-NP-Z2-9]{10}$/.test(c);
export const toonCode = c => `${c.slice(0, 5)}-${c.slice(5)}`;
/** Haalt een code uit een geplakt bericht, met of zonder streepje. */
export function leesVriendcode(tekst) {
  const t = tekst.toUpperCase(), m = /(?:^|[^A-Z0-9])([A-HJ-NP-Z2-9]{5})[-\s]?([A-HJ-NP-Z2-9]{5})(?![A-Z0-9])/g;
  // Bij plakken in een invoerveld verdwijnen regeleinden: "ABCDE-FGHJKVoeg me toe". Met streepje weten we waar de code stopt.
  const met = /(?:^|[^A-Z0-9])([A-HJ-NP-Z2-9]{5})-([A-HJ-NP-Z2-9]{5})/.exec(t);
  if (met) return met[1] + met[2];
  const r = [...t.matchAll(m)].map(x => x[1] + x[2]); return r.length === 1 ? r[0] : null;
}

/** Wat vrienden te zien krijgen. Prijzen, notities, plaats, uitgeleend, leesgegevens en eigen foto's blijven hier. */
export const inpakken = t => JSON.stringify(bundel(t.boeken.filter(b => b.lijst === 'collectie')).concat(bundel(t.boeken.filter(b => b.lijst === 'wishlist'))).map(({ b, n }) => [b.titel, b.auteurs, b.reeks, b.deel, b.cover, b.lijst === 'wishlist' ? 1 : 0, b.code, b.soort, b.reeksId, n]));
/** Leest de kast van een vriend. Alles gaat door dezelfde controle als je eigen boeken. */
export function uitpakken(json) {
  const r = JSON.parse(json); if (!Array.isArray(r)) throw new Error('ongeldig');
  return r.filter(Array.isArray).slice(0, 20000).map((x, i) => ({ ...maakBoek({ id: i + 1, titel: x[0], auteurs: x[1], reeks: x[2], deel: x[3], cover: x[4], lijst: x[5] === 1 ? 'wishlist' : 'collectie', code: x[6], soort: x[7], reeksId: x[8] }), n: Number.isInteger(x[9]) && x[9] > 0 ? x[9] : 1 }));
}

/** Maakt een snelle vergelijker voor een kast. Die geeft per boek { status, b }: 'heb', 'wens' of 'nee', en het boek dat overeenkomt. Kijkt naar barcode, titel en reeks met deelnummer. */
export function vergelijk(boeken) {
  const code = new Map(), deel = new Map(), titel = new Map(), bij = (m, k, b) => { const l = m.get(k); if (l) l.push(b); else m.set(k, [b]); };
  const nr = b => b.deel ?? null;
  for (const b of boeken) { const r = norm(b.reeks), t = norm(b.titel); if (isIsbn(b.code)) bij(code, b.code, b); if (r && nr(b) !== null) bij(deel, `${r}|${b.deel}`, b); if (t) bij(titel, t, b); }
  return boek => {
    const r = norm(boek.reeks), t = norm(boek.titel), d = nr(boek);
    const alle = [...(isIsbn(boek.code) ? code.get(boek.code) ?? [] : []), ...(r && d !== null ? deel.get(`${r}|${d}`) ?? [] : []), ...(t ? titel.get(t) ?? [] : []).filter(b => nr(b) === null || d === null || b.deel === d)];
    const heb = alle.find(b => b.lijst === 'collectie');
    return { status: heb ? 'heb' : alle.length ? 'wens' : 'nee', b: heb ?? alle[0] ?? null };
  };
}
export const vriendStatus = (boeken, boek) => vergelijk(boeken)(boek).status;
/** Zet een boek van een vriend op je eigen wishlist of in je collectie. Een aankoopdatum krijgt het niet, zodat de grafiek blijft kloppen. Heb je die reeks al onder een andere naam, dan krijgt het jouw naam. */
export function neemOver(t, boek, info, op, lijst = 'wishlist') {
  const { klaar, ...i } = info ?? {}, reeks = (boek.reeksId && t.boeken.find(b => b.reeksId === boek.reeksId && b.reeks)?.reeks) || boek.reeks;
  return voegToe(t, { titel: boek.titel, auteurs: boek.auteurs, reeks, deel: boek.deel, cover: boek.cover, code: boek.code, soort: boek.soort, reeksId: boek.reeksId, werk: boek.werk, ...i, info: klaar === true }, lijst, op);
}

/** Leest wie jou volgt, nieuwste eerst. Een volger zonder code deelt zelf geen kast. */
export const leesVolgers = ruw => Object.entries(ruw && typeof ruw === 'object' ? ruw : {}).filter(([, x]) => x && typeof x === 'object')
  .map(([uid, x]) => ({ uid, naam: (typeof x.naam === 'string' && x.naam.trim().slice(0, 40)) || 'Iemand', code: isCode(x.code) ? x.code : '', bij: Number(x.bij) || 0 })).sort((a, b) => b.bij - a.bij).slice(0, 500);
export const volgSleutel = x => `${x.uid}|${x.code}`;
/** Volgers waarover je nog geen bericht zag: 'vriend' (jij volgt al), 'volg' (kan je terugvolgen) of 'zonder' (deelt geen kast). */
export const volgNieuws = (volgers, gezien, vriendcodes) => volgers.filter(x => (x.code ? !gezien.includes(volgSleutel(x)) : !gezien.some(g => g.startsWith(`${x.uid}|`))))
  .map(x => ({ ...x, soort: !x.code ? 'zonder' : vriendcodes.includes(x.code) ? 'vriend' : 'volg' }));

function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of s) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export const vingerafdruk = hash;
/** Zelfde sleutel voor hetzelfde boek bij elke vriend, zodat iedereen dezelfde "ik koop dit" ziet. */
export const koopSleutel = b => (norm(b.reeks) && b.deel !== null && b.deel !== undefined ? `r${hash(`${norm(b.reeks)}|${b.deel}`)}` : isIsbn(b.code) ? `i${b.code}` : `t${hash(norm(b.titel))}`);
