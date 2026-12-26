import { el, knop, kaart, mut, cover, meld, meervoud, veld, bevestigKnop } from '../ui.js';
import { zoekDelen } from '../delen.js';
import { zoekReeksen } from '../inventaire.js';
import { taalVan } from '../prijs.js';
import { bundel, filter, maakReeks, naam, reeksNamen, voegToe, zelfdeReeks } from '../toestand.js';

export const reeksLijst = t => el('datalist', { id: 'reeksnamen' }, reeksNamen(t).map(n => el('option', { value: n })));
/** Leest een deelnummer; null bij leeg, undefined bij ongeldig. Halve delen zoals 4,5 mogen. */
export const leesDeel = s => { const v = s.trim().replace(',', '.'); return v === '' ? null : /^\d{1,5}(\.\d{1,2})?$/.test(v) ? Number(v) : undefined; };

/** Taal van een reeks: volgens de barcodes, of anders herkend aan Nederlandse woorden in de titels. */
export const taalVanReeks = leden => leden.map(b => taalVan(b.code)).find(Boolean) ?? (leden.some(b => /\b(de|het|een|van|der)\b/i.test(b.titel) && !/\b(the|of|and)\b/i.test(b.titel)) ? 'nl' : '');

/** Scherm om een reeks te maken (oud = '') of aan te passen. Er verandert niets tot je op Bewaren tikt. */
export function tekenReeks(root, ctx, oud) {
  let boeken = bundel(ctx.t.boeken).map(x => x.b), kies = new Map();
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
  // Delen die je nog niet hebt. Toevoegen gebeurt meteen, los van de knop Bewaren.
  const volgende = el('div'), langer = el('input', { type: 'checkbox' });
  async function tekenVolgende() {
    const leden = [...kies.keys()].map(van), taal = taalVanReeks(leden), auteurs = leden.find(b => b.auteurs)?.auteurs ?? '', soort = leden[0]?.soort ?? 'boek';
    const bezit = new Set([...kies.values()].map(leesDeel).filter(x => typeof x === 'number')), haal = url => fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit' });
    let reeksId = leden.find(b => b.reeksId)?.reeksId ?? '';
    volgende.replaceChildren(el('p', { class: 'laadt', role: 'status' }, 'Volgende delen zoeken…'));
    // Jouw reeksnaam kan anders zijn dan die van Inventaire, dus herkennen we de reeks aan de boeken zelf.
    if (!reeksId) try { reeksId = [...(await zoekReeksen(leden.slice(0, 8), haal)).values()].find(x => x.reeksId)?.reeksId ?? ''; } catch { /* dan op naam */ }
    const r = await zoekDelen({ naam: oud, reeksId, titels: leden.map(b => b.titel), auteurs, bezit, taal, soort }, haal);
    if (!volgende.isConnected) return;
    if (!r.delen.length) { volgende.replaceChildren(mut(r.status === 'offline' ? 'Zoeken lukt nu niet. Probeer het later opnieuw.' : 'Geen andere delen gevonden. Zoek het deel op titel bij Scannen, of voeg het zelf toe.')); return; }
    const rij = d => {
      const zet = lijst => () => {
        let n; ctx.wijzig(t => { n = voegToe(t, { titel: d.titel, auteurs: d.auteurs, cover: d.cover, werk: d.werk, reeks: oud, deel: d.deel, soort, reeksId, reeksNa: true, gekocht: lijst === 'collectie' && !langer.checked ? ctx.vandaag() : null }, lijst, ctx.vandaag()); }, true);
        boeken = bundel(ctx.t.boeken).map(x => x.b); kies.set(n.id, String(d.deel).replace('.', ',')); tekenIn(); tekenRest(); ctx.vulExtra();
        doos.replaceChildren(el('p', { class: 'klaarrij' }, `✓ ${d.titel} staat ${lijst === 'collectie' ? 'in je collectie' : 'op je wishlist'}.`));
      };
      const doos = el('div', { class: 'volgrij' }, cover({ ...d, reeks: oud }), el('div', {}, el('b', {}, d.titel), el('small', {}, `Deel ${String(d.deel).replace('.', ',')}${d.auteurs ? ` · ${d.auteurs}` : ''}`),
        el('div', { class: 'twee smal' }, knop('Toevoegen', zet('collectie'), { class: 'hoofd', 'aria-label': `${d.titel} toevoegen aan je collectie` }), knop('Wishlist', zet('wishlist'), { class: 'link', 'aria-label': `${d.titel} op je wishlist zetten` }))));
      return doos;
    };
    const eerst = r.delen.slice(0, 6), later = r.delen.slice(6), meer = later.length > 0 && knop(`Toon nog ${meervoud(later.length, 'deel', 'delen')}`, () => { meer.replaceWith(...later.map(rij)); }, { class: 'link' });
    volgende.replaceChildren(...[el('label', { class: 'vink' }, langer, 'Ik heb deze al langer (niet in de grafiek)'), ...eerst.map(rij), meer].filter(Boolean));
  }
  root.append(...[knop('‹ Terug', () => ctx.open(null), { class: 'terug' }), el('h1', {}, oud ? 'Reeks aanpassen' : 'Reeks maken'), reeksLijst(ctx.t),
    kaart(veld('Naam van de reeks', titel), el('h3', { class: 'tussen' }, 'In deze reeks'), inReeks, knop('Bewaren', bewaar, { class: 'hoofd' })),
    oud && kaart(el('h3', {}, 'Delen die je nog niet hebt'), volgende),
    kaart(el('h3', {}, oud ? 'Uit je boekenkast toevoegen' : 'Boeken toevoegen'), zoek, rest),
    oud && bevestigKnop('Reeks opheffen (boeken blijven)', () => { ctx.wijzig(t => maakReeks(t, '', [], oud), true); ctx.open(null); meld('Reeks opgeheven. Je boeken staan er nog.'); }, { class: 'stil weg' })].filter(Boolean));
  tekenIn(); tekenRest(); if (oud) tekenVolgende();
}
