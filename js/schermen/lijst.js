import { el, knop, mut, cover, euro, meervoud, meld, bevestigKnop, veld, kaart, datumTekst, waardeTekst } from '../ui.js';
import { grafiek } from './grafiek.js';
import { herinnering } from './backup.js';
import { volgKaart } from './volgers.js';
import { SOORTEN, delenTekst, filter, naam, opWishlist, totalen } from '../toestand.js';
import { SORTEER, sorteer } from '../sorteer.js';

const kies = { collectie: { zoek: '', soort: 'alles', lees: 'alles' }, wishlist: { zoek: '', soort: 'alles', lees: 'alles' } };
const LEES = { alles: 'Alle boeken', nee: 'Nog te lezen', bezig: 'Bezig met lezen', ja: 'Gelezen', uit: 'Uitgeleend' }, BEWAARD = 'boekenkast-sortering';
const kiesSorteer = v => { try { if (v) localStorage.setItem(BEWAARD, v); const s = localStorage.getItem(BEWAARD); return Object.hasOwn(SORTEER, s ?? '') ? s : 'reeks'; } catch { return v ?? 'reeks'; } };

function onderschrift(b, hoe) {
  if (b.zoeken) return 'Gegevens volgen nog';
  if (hoe === 'datum' && b.lijst === 'collectie') return `${b.gekocht ? `${datumTekst(b.gekocht)}, ` : ''}${b.betaald === null ? 'prijs onbekend' : euro(b.betaald)}`;
  if (hoe === 'betaald') return b.betaald === null ? 'Niet ingevuld' : `Betaald ${euro(b.betaald)}`;
  if (hoe === 'paginas') return b.paginas ? meervoud(b.paginas, 'pagina', "pagina's") : 'Onbekend';
  if (hoe === 'score') return b.score ? '★'.repeat(b.score) + '☆'.repeat(5 - b.score) : 'Geen score';
  const prijs = b.lijst === 'wishlist' && b.betaald !== null ? euro(b.betaald) : waardeTekst(b);
  // Staat het deelnummer niet in de titel, dan tonen we het hier.
  return hoe === 'reeks' && b.reeks && b.deel !== null && !new RegExp(`(^|\\D)0*${b.deel}(\\D|$)`).test(b.titel) ? `Deel ${String(b.deel).replace('.', ',')} · ${prijs}` : prijs;
}
const tegel = (ctx, { b, n, uit }, hoe) => knop([el('span', { class: 'omslag' }, cover(b), n > 1 && el('span', { class: 'merk keer' }, `${n}×`), b.gelezen && el('span', { class: 'merk heb klaar' }, '✓', el('span', { class: 'sr' }, ' gelezen')), uit && el('span', { class: 'merk wens uit' }, 'Uitgeleend')),
  el('span', { class: 'onder' }, el('b', {}, naam(b)), el('small', {}, onderschrift(b, hoe)))], () => ctx.open(b.id), { class: 'tegel' });

function ontbreekt(ctx, g) {
  const al = opWishlist(ctx.t, g.items[0].b.reeks), nog = g.ontbreekt.filter(d => !al.has(d)), wens = g.ontbreekt.filter(d => al.has(d));
  const zet = () => { ctx.wensDelen(g.items[0].b, nog); meld(`${meervoud(nog.length, 'deel', 'delen')} op je wishlist gezet.`); };
  const tekst = nog.length === 1 ? `Zet deel ${nog[0]} op je wishlist` : `Zet ${nog.length} delen op je wishlist`;
  return el('div', { class: 'gemist' }, el('p', { class: 'mis' }, `Ontbreekt: ${delenTekst(g.ontbreekt)}`), wens.length > 0 && mut(`Al op je wishlist: ${delenTekst(wens)}`),
    nog.length > 0 && (nog.length > 5 ? bevestigKnop(tekst, zet, { class: 'link' }) : knop(tekst, zet, { class: 'link' })));
}

function inhoud(ctx, lijst, alle, hoe) {
  const k = kies[lijst], gekozen = filter(alle, k.zoek, k.soort, k.lees);
  if (!gekozen.length) return [mut('Geen boeken gevonden met deze keuze.')];
  // Ontbrekende delen alleen tonen als de hele reeks in beeld is, niet bij een deelselectie.
  const volledig = new Map(sorteer(alle, 'reeks').filter(g => g.reeks).map(g => [g.kop, g.items.length]));
  return sorteer(gekozen, hoe).map(g => el('section', { class: 'reeks' },
    g.kop && el('h2', {}, g.kop, el('small', {}, g.reeks ? meervoud(g.items.length, 'deel', 'delen') : meervoud(g.items.length, 'boek', 'boeken'), g.reeks && knop('Aanpassen', () => ctx.open(`reeks:${g.kop}`), { class: 'aanpas', 'aria-label': `Reeks ${g.kop} aanpassen` }))),
    lijst === 'collectie' && g.ontbreekt?.length > 0 && volledig.get(g.kop) === g.items.length && ontbreekt(ctx, g),
    el('div', { class: 'raster' }, g.items.map(x => tegel(ctx, x, hoe)))));
}

export function tekenLijst(root, ctx, lijst) {
  const alle = ctx.t.boeken.filter(b => b.lijst === lijst), k = kies[lijst], w = totalen(alle), wens = lijst === 'wishlist';
  root.append(el('header', { class: 'hero' }, el('h1', {}, wens ? 'Wishlist' : 'Mijn collectie'),
    el('div', { class: 'num' }, euro(wens ? w.winkel : w.waarde)),
    el('p', {}, [meervoud(w.aantal, 'boek', 'boeken'), !wens && w.gelezen && `${w.gelezen} gelezen`, w.geschat && `${w.geschat} geschat`, w.zonder && `${w.zonder} zonder waarde`].filter(Boolean).join(' · ')),
    !wens && w.aantal > 0 && el('p', { class: 'betaald' }, `Zelf betaald: ${euro(w.betaald)}${w.onbetaald ? ` (${w.onbetaald} niet ingevuld)` : ''}`),
    knop('Scan een boek', () => ctx.scanNu(), { class: 'hoofd' })));
  const volg = !wens && volgKaart(ctx); if (volg) root.append(volg);
  if (!alle.length) {
    root.append(kaart(el('h3', {}, wens ? 'Je wishlist is leeg' : 'Je collectie is leeg'), mut(wens ? 'Scan een boek in de winkel en tik op Wishlist.' : 'Scan een boek om te beginnen.')));
    return;
  }
  const plek = el('div'), ververs = () => plek.replaceChildren(...inhoud(ctx, lijst, alle, kiesSorteer()));
  const zoek = el('input', { type: 'search', placeholder: 'Zoek titel, reeks of auteur', 'aria-label': 'Zoeken', value: k.zoek, oninput: () => { k.zoek = zoek.value; ververs(); } });
  const knoppen = Object.entries({ alles: 'Alles', ...SOORTEN }).map(([id, t]) => knop(t, () => { k.soort = id; knoppen.forEach(b => b.setAttribute('aria-pressed', b === knoppen[Object.keys({ alles: 1, ...SOORTEN }).indexOf(id)])); ververs(); }, { 'aria-pressed': String(k.soort === id) }));
  if (!wens) root.append(...[herinnering(ctx), grafiek(ctx)].filter(Boolean));
  const keuze = (opties, nu, label, bij) => { const s = el('select', { onchange: () => { bij(s.value); ververs(); } }, Object.entries(opties).map(([v, t]) => el('option', { value: v, selected: v === nu }, t))); return veld(label, s); };
  const sort = { ...SORTEER, ...(wens ? { datum: 'Laatst toegevoegd', betaald: 'Hoogste winkelprijs' } : {}) };
  root.append(...[zoek, el('div', { class: 'seg' }, knoppen), el('div', { class: 'twee keuzes' }, keuze(sort, kiesSorteer(), 'Sorteer op', kiesSorteer), !wens && keuze(LEES, k.lees, 'Toon', v => { k.lees = v; })), !wens && knop('+ Reeks maken', () => ctx.open('reeks:'), { class: 'link' }), plek].filter(Boolean));
  ververs();
}
