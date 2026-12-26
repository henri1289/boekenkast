import { el, knop, kaart, mut, cover, meld, meervoud, veld, bevestigKnop } from '../ui.js';
import { bundel, filter, maakReeks, naam, reeksNamen, zelfdeReeks } from '../toestand.js';

export const reeksLijst = t => el('datalist', { id: 'reeksnamen' }, reeksNamen(t).map(n => el('option', { value: n })));
/** Leest een deelnummer; null bij leeg, undefined bij ongeldig. Halve delen zoals 4,5 mogen. */
export const leesDeel = s => { const v = s.trim().replace(',', '.'); return v === '' ? null : /^\d{1,5}(\.\d{1,2})?$/.test(v) ? Number(v) : undefined; };

/** Scherm om een reeks te maken (oud = '') of aan te passen. Er verandert niets tot je op Bewaren tikt. */
export function tekenReeks(root, ctx, oud) {
  const boeken = bundel(ctx.t.boeken).map(x => x.b), kies = new Map();
  if (oud) for (const b of boeken.filter(x => zelfdeReeks(x.reeks, oud)).sort((x, y) => (x.deel ?? Infinity) - (y.deel ?? Infinity))) kies.set(b.id, b.deel === null ? '' : String(b.deel).replace('.', ','));
  const titel = el('input', { type: 'text', autocomplete: 'off', list: 'reeksnamen', placeholder: 'Bv. Percy Jackson', value: oud });
  const zoek = el('input', { type: 'search', placeholder: 'Zoek een boek om toe te voegen', 'aria-label': 'Zoek een boek', oninput: () => tekenRest() });
  const inReeks = el('div'), rest = el('div'), van = id => boeken.find(b => b.id === id);
  const volgend = () => { const n = [...kies.values()].map(leesDeel).filter(x => typeof x === 'number'); return String(n.length ? Math.floor(Math.max(...n)) + 1 : 1); };
  function tekenIn() {
    inReeks.replaceChildren(...kies.size ? [...kies].map(([id, deel]) => {
      const b = van(id), d = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: deel, 'aria-label': `Deelnummer van ${naam(b)}`, oninput: () => kies.set(id, d.value) });
      return el('div', { class: 'reeksrij' }, cover(b), el('b', {}, naam(b)), el('label', { class: 'deelveld' }, 'Deel', d), knop('✕', () => { kies.delete(id); tekenIn(); tekenRest(); }, { class: 'kruis', 'aria-label': `${naam(b)} uit de reeks halen` }));
    }) : [mut('Nog geen boeken gekozen. Tik hieronder op de boeken die bij de reeks horen, in volgorde.')]);
  }
  function tekenRest() {
    const over = filter(boeken, zoek.value, 'alles').filter(b => !kies.has(b.id)).sort((a, b) => naam(a).localeCompare(naam(b), 'nl', { numeric: true })), toon = over.slice(0, 30);
    rest.replaceChildren(...toon.map(b => knop([cover(b), el('span', {}, el('b', {}, naam(b)), b.auteurs && el('small', {}, b.auteurs), b.reeks && el('small', {}, `Nu in: ${b.reeks}${b.deel === null ? '' : ` ${b.deel}`}`), b.lijst === 'wishlist' && el('small', {}, 'Wishlist')), el('span', { class: 'plus', 'aria-hidden': 'true' }, '+')], () => { kies.set(b.id, volgend()); tekenIn(); tekenRest(); }, { class: 'boekrij kiesrij', 'aria-label': `${naam(b)} toevoegen aan de reeks` })),
      ...(over.length > toon.length ? [mut(`En nog ${meervoud(over.length - toon.length, 'boek', 'boeken')}. Zoek op titel of auteur.`)] : over.length ? [] : [mut('Geen boeken gevonden.')]));
  }
  const bewaar = () => {
    const n = titel.value.trim(), keuze = [...kies].map(([id, d]) => ({ id, deel: leesDeel(d) })), fout = keuze.find(k => k.deel === undefined);
    if (!n) { meld('Geef je reeks een naam.'); titel.focus(); return; }
    if (!keuze.length) { meld('Kies minstens één boek voor deze reeks.'); return; }
    if (fout) { meld(`Vul bij "${naam(van(fout.id))}" een deelnummer in, of maak het leeg.`); return; }
    ctx.wijzig(t => maakReeks(t, n, keuze, oud), true); ctx.open(null); meld(oud ? 'Reeks aangepast.' : `Reeks "${n}" gemaakt.`);
  };
  root.append(...[knop('‹ Terug', () => ctx.open(null), { class: 'terug' }), el('h1', {}, oud ? 'Reeks aanpassen' : 'Reeks maken'), reeksLijst(ctx.t),
    kaart(veld('Naam van de reeks', titel), el('h3', { class: 'tussen' }, 'In deze reeks'), inReeks, knop('Bewaren', bewaar, { class: 'hoofd' })),
    kaart(el('h3', {}, 'Boeken toevoegen'), zoek, rest),
    oud && bevestigKnop('Reeks opheffen (boeken blijven)', () => { ctx.wijzig(t => maakReeks(t, '', [], oud), true); ctx.open(null); meld('Reeks opgeheven. Je boeken staan er nog.'); }, { class: 'stil weg' })].filter(Boolean));
  tekenIn(); tekenRest();
}
