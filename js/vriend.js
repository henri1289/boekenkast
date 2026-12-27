import { isIsbn } from './isbn.js';
import { norm } from './titel.js';
import { andereUitgave, bundel, maakBoek } from './toestand.js';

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

/** 'heb', 'wens' of 'nee': heeft deze vriend het boek al? Kijkt naar barcode, titel en reeks met deelnummer. */
export function vriendStatus(boeken, boek) {
  const z = isIsbn(boek.code) ? boeken.filter(b => b.code === boek.code) : [], alle = [...z, ...andereUitgave({ boeken }, { ...boek, id: null, code: null })];
  return alle.some(b => b.lijst === 'collectie') ? 'heb' : alle.length ? 'wens' : 'nee';
}

function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of s) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export const vingerafdruk = hash;
/** Zelfde sleutel voor hetzelfde boek bij elke vriend, zodat iedereen dezelfde "ik koop dit" ziet. */
export const koopSleutel = b => (norm(b.reeks) && b.deel !== null && b.deel !== undefined ? `r${hash(`${norm(b.reeks)}|${b.deel}`)}` : isIsbn(b.code) ? `i${b.code}` : `t${hash(norm(b.titel))}`);
