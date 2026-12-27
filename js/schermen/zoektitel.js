import { el, knop, kaart, mut, cover, meervoud } from '../ui.js';
import { leesCode } from '../isbn.js';
import { zoekAuteur, zoekBibliotheek, zoekTitel } from '../opzoek.js';
import { norm } from '../titel.js';
import { andereUitgave, filter, naam, vanAuteur } from '../toestand.js';

let soort = 'titel';
/** Start een zoekopdracht op 'titel' of 'auteur' en toont de resultaten zodra ze er zijn. */
export function startZoek(ctx, q, op, bewaarVorige = !ctx.titel) {
  if (bewaarVorige) ctx.onthoud();
  soort = op;
  const z = ctx.titel = { q, soort: op, bezig: true, status: '', lijst: [], toon: 12 };
  ctx.teken(); scrollTo(0, 0);
  (op === 'auteur' ? zoekAuteur : zoekTitel)(q, ctx.haal).then(r => { Object.assign(z, r, { bezig: false }); if (ctx.titel === z && !ctx.scan && ctx.opScan()) ctx.teken(); });
}

/** Zoekt verder in de catalogus van de Koninklijke Bibliotheek en zet nieuwe boeken bij de resultaten. */
function zoekVerder(ctx, z) {
  z.verder = 'bezig'; ctx.teken();
  zoekBibliotheek(z.q, url => fetch(url, { signal: AbortSignal.timeout(65000), credentials: 'omit' }), ctx.haal).then(r => {
    const k = b => `${norm(b.titel)}|${norm(b.auteurs)}`, al = new Set(z.lijst.map(k)), nieuw = r.lijst.filter(b => !al.has(k(b)));
    z.lijst = [...nieuw, ...z.lijst]; z.toon += nieuw.length; z.verder = r.status === 'offline' ? 'fout' : nieuw.length ? 'klaar' : 'niets';
    if (ctx.titel === z && !ctx.scan && ctx.opScan() && !document.activeElement?.matches('input')) ctx.teken();
  });
}

/** Zoekveld met de keuze titel of auteur. Een ingetikt ISBN wordt behandeld als een scan. */
export function titelVeld(ctx, opCode) {
  const q = el('input', { type: 'search', id: 'titelzoek', autocomplete: 'off', enterkeyhint: 'search', value: ctx.titel?.q ?? '' }), tekst = el('span');
  const zoek = () => {
    const t = q.value.trim(), code = leesCode(t);
    if (code) { opCode(code); return; }
    if (t.length < 2) { q.focus(); return; }
    q.blur(); startZoek(ctx, t, soort);
  };
  const keuzes = Object.entries({ titel: 'Titel', auteur: 'Auteur' }).map(([k, l]) => knop(l, () => { soort = k; zet(); if (ctx.titel && ctx.titel.soort !== k && q.value.trim().length > 1) zoek(); else q.focus(); }, { 'data-soort': k }));
  const zet = () => { keuzes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.soort === soort))); tekst.textContent = soort === 'auteur' ? 'Zoek op auteur' : 'Zoek op titel'; q.placeholder = soort === 'auteur' ? 'Bv. Rick Riordan' : 'Bv. Naruto 12'; };
  zet();
  return el('div', { class: 'zoekvak' }, el('div', { class: 'seg', role: 'group', 'aria-label': 'Zoeken op' }, keuzes),
    el('form', { class: 'zij', onsubmit: e => { e.preventDefault(); zoek(); } }, el('label', { class: 'veld' }, tekst, q), el('button', { class: 'link' }, 'Zoek')));
}

const rij = (b, label, soort, kies) => knop([cover(b), el('span', {}, el('b', {}, naam(b)), b.auteurs && el('small', {}, b.auteurs), label && el('span', { class: `merk ${soort}` }, label))], kies, { class: 'boekrij' });

export function tekenTitels(root, ctx, opCode, kies) {
  const z = ctx.titel, opAuteur = z.soort === 'auteur', alles = opAuteur ? vanAuteur(ctx.t.boeken, z.q) : filter(ctx.t.boeken, z.q, 'alles');
  const eigen = [...alles].sort((a, b) => (opAuteur ? a.reeks.localeCompare(b.reeks, 'nl') || (a.deel ?? 0) - (b.deel ?? 0) : 0)).slice(0, opAuteur ? 30 : 12);
  const online = b => { const a = andereUitgave(ctx.t, { ...b, code: null }), heb = a.some(x => x.lijst === 'collectie'); return rij(b, a.length ? (heb ? 'Waarschijnlijk heb je dit al' : 'Waarschijnlijk op je wishlist') : '', heb ? 'heb' : 'wens', () => kies(b)); };
  const rest = z.lijst.length - z.toon;
  const zelf = knop('Staat er niet bij: zelf invullen', () => ctx.open('nieuw'), { class: 'stil' });
  root.append(...[knop(ctx.naarScanscherm() ? '‹ Terug naar scannen' : '‹ Terug', () => ctx.terug(), { class: 'terug' }), titelVeld(ctx, opCode),
    eigen.length > 0 && kaart(el('h3', {}, opAuteur ? `In je boekenkast (${alles.length})` : 'In je boekenkast'), eigen.map(b => rij(b, b.lijst === 'collectie' ? 'Heb je al' : 'Op je wishlist', b.lijst === 'collectie' ? 'heb' : 'wens', () => ctx.open(b.id)))),
    kaart(el('h3', {}, 'Gevonden boeken'),
      z.bezig ? el('p', { class: 'laadt', role: 'status' }, 'Zoeken…')
        : z.lijst.length ? [...z.lijst.slice(0, z.toon).map(online), rest > 0 && knop(`Toon nog ${meervoud(rest, 'boek', 'boeken')}`, () => { const y = scrollY; z.toon = Infinity; ctx.teken(); scrollTo(0, y); }, { class: 'link' })]
          : mut(z.status === 'offline' ? 'Online zoeken lukt nu niet. Probeer later opnieuw of vul het boek zelf in.' : opAuteur ? 'Geen boeken van deze auteur gevonden. Probeer alleen de achternaam.' : 'Niets gevonden. Probeer een kortere titel, of vul het boek zelf in.')),
    !z.bezig && !opAuteur && (z.verder === 'bezig' ? kaart(el('p', { class: 'laadt', role: 'status' }, 'Zoeken in de Nederlandse bibliotheek… Dit kan een minuut duren.'))
      : z.verder ? z.verder !== 'klaar' && mut(z.verder === 'fout' ? 'De Nederlandse bibliotheek antwoordt nu niet. Probeer het later opnieuw.' : 'Ook in de Nederlandse bibliotheek niets anders gevonden.')
        : knop('Nederlandstalig boek? Zoek verder', () => zoekVerder(ctx, z), { class: 'link' })),
    !z.bezig && zelf].filter(Boolean));
}
