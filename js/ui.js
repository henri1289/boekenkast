import { foto } from './foto.js';
import { naam } from './toestand.js';

const $ = id => document.getElementById(id);

/** Maakt een element. Kinderen worden altijd tekst, nooit HTML. */
export function el(tag, eig = {}, ...kinderen) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'stijl') Object.assign(e.style, v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinderen.flat(3).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
export const knop = (tekst, onclick, eig = {}) => el('button', { type: 'button', onclick, ...eig }, tekst);
export const mut = (...t) => el('p', { class: 'mut' }, ...t);
export const kaart = (...k) => el('section', { class: 'card' }, ...k);
export const euro = n => n.toLocaleString('nl-BE', { style: 'currency', currency: 'EUR' });
export const meervoud = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
export const datumTekst = d => { const [j, m, g] = d.split('-').map(Number); return new Date(j, m - 1, g, 12).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' }); };
/** Leest "12,50" of "12.50"; null bij leeg, undefined bij ongeldig. */
export function leesPrijs(s) {
  const v = s.replace(/[€\s]/g, '').replace(',', '.');
  if (!v) return null;
  return /^\d{1,6}(\.\d{1,2})?$/.test(v) ? Number(v) : undefined;
}
export const prijsVeld = (waarde, eig = {}) => el('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off', value: waarde === null || waarde === undefined ? '' : waarde.toFixed(2).replace('.', ','), ...eig });
export const waardeTekst = b => (b.waarde === null ? 'Geen waarde' : `${b.bron === 'schatting' || b.bron === '' ? 'ca. ' : ''}${euro(b.waarde)}`);
export const veld = (label, invoer) => el('label', { class: 'veld' }, el('span', {}, label), invoer);

export function bevestigKnop(tekst, fn, eig = {}) {
  let zeker = false;
  const b = knop(tekst, () => { if (zeker) return fn(); zeker = true; b.textContent = 'Zeker? Tik nog eens.'; }, eig);
  return b;
}
let meldTimer;
export function meld(tekst) {
  const m = $('melding'); m.textContent = tekst; m.hidden = false;
  clearTimeout(meldTimer); meldTimer = setTimeout(() => { m.hidden = true; }, 5000);
}

/** Cover, of een gekleurde rug met de titel als er geen beeld is. */
export function cover(b) {
  let h = 0; for (const c of b.reeks || naam(b)) h = (h * 31 + c.codePointAt(0)) % 360;
  const nep = () => el('span', { class: 'cover nep', stijl: { background: `hsl(${h} 38% 34%)` }, 'aria-hidden': 'true' }, el('b', {}, b.reeks || naam(b)), b.deel !== null && b.deel !== undefined ? el('i', {}, String(b.deel)) : null);
  const src = foto(b.foto) ?? b.cover;
  if (!src) return nep();
  const img = el('img', { class: 'cover', src, alt: '', loading: 'lazy', onerror: () => img.replaceWith(nep()) });
  return img;
}

/** Deelt een bestand via iOS, of downloadt het. Geeft false als de gebruiker annuleert. */
export async function geefBestand(bestandsnaam, inhoud, type) {
  const bestand = new File([inhoud], bestandsnaam, { type });
  if (navigator.canShare?.({ files: [bestand] })) {
    try { await navigator.share({ files: [bestand] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(bestand), a = el('a', { href: url, download: bestandsnaam });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
