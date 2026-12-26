import { el, knop, kaart, mut, cover, veld } from '../ui.js';
import { leesCode } from '../isbn.js';
import { zoekTitel } from '../opzoek.js';
import { andereUitgave, filter, naam } from '../toestand.js';

/** Zoekveld voor een titel. Een ingetikt ISBN wordt behandeld als een scan. */
export function titelVeld(ctx, opCode) {
  const q = el('input', { type: 'search', id: 'titelzoek', autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Bv. Naruto 12', value: ctx.titel?.q ?? '' });
  return el('form', { class: 'zij', onsubmit: e => {
    e.preventDefault();
    const tekst = q.value.trim(), code = leesCode(tekst);
    if (code) { opCode(code); return; }
    if (tekst.length < 2) { q.focus(); return; }
    const z = ctx.titel = { q: tekst, bezig: true, status: '', lijst: [] };
    q.blur(); ctx.teken(); scrollTo(0, 0);
    zoekTitel(tekst, ctx.haal).then(r => { Object.assign(z, r, { bezig: false }); if (ctx.titel === z && !ctx.scan && ctx.opScan()) ctx.teken(); });
  } }, veld('Zoek op titel', q), el('button', { class: 'link' }, 'Zoek'));
}

const rij = (b, label, soort, kies) => knop([cover(b), el('span', {}, el('b', {}, naam(b)), b.auteurs && el('small', {}, b.auteurs), label && el('span', { class: `merk ${soort}` }, label))], kies, { class: 'boekrij' });

export function tekenTitels(root, ctx, opCode, kies) {
  const z = ctx.titel, eigen = filter(ctx.t.boeken, z.q, 'alles').slice(0, 12);
  const zelf = knop('Staat er niet bij: zelf invullen', () => ctx.open('nieuw'), { class: 'stil' });
  root.append(...[knop('‹ Terug naar scannen', () => ctx.ga('Scannen'), { class: 'terug' }), titelVeld(ctx, opCode),
    eigen.length > 0 && kaart(el('h3', {}, 'In je boekenkast'), eigen.map(b => rij(b, b.lijst === 'collectie' ? 'Heb je al' : 'Op je wishlist', b.lijst === 'collectie' ? 'heb' : 'wens', () => ctx.open(b.id)))),
    kaart(el('h3', {}, 'Gevonden boeken'),
      z.bezig ? el('p', { class: 'laadt', role: 'status' }, 'Zoeken…')
        : z.lijst.length ? z.lijst.map(b => { const a = andereUitgave(ctx.t, { ...b, code: null }), heb = a.some(x => x.lijst === 'collectie'); return rij(b, a.length ? (heb ? 'Waarschijnlijk heb je dit al' : 'Waarschijnlijk op je wishlist') : '', heb ? 'heb' : 'wens', () => kies(b)); })
          : mut(z.status === 'offline' ? 'Online zoeken lukt nu niet. Probeer later opnieuw of vul het boek zelf in.' : 'Niets gevonden. Probeer een kortere titel, of vul het boek zelf in.')),
    !z.bezig && zelf].filter(Boolean));
}
