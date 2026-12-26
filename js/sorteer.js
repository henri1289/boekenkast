import { norm } from './titel.js';
import { bundel, naam, reeksen } from './toestand.js';

export const SORTEER = { reeks: 'Per reeks', datum: 'Laatst gekocht', naam: 'Naam A-Z', auteur: 'Per auteur', waarde: 'Hoogste waarde', betaald: 'Meest betaald', paginas: 'Meeste pagina\'s', score: 'Beste score', plaats: 'Per plaats' };
const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const op = (a, b) => a.localeCompare(b, 'nl', { numeric: true, sensitivity: 'base' });
const opNaam = (a, b) => op(naam(a.b), naam(b.b));

/** Geeft groepen { kop, items: [{ b, n }], ontbreekt? }. n = aantal exemplaren. */
export function sorteer(boeken, hoe) {
  if (hoe === 'datum') {
    // Elk exemplaar apart, want elk heeft een eigen aankoopdatum. Op de wishlist telt de dag van toevoegen.
    const dag = b => (b.lijst === 'wishlist' ? b.op : b.gekocht) || '', groepen = new Map();
    for (const b of [...boeken].sort((x, y) => dag(y).localeCompare(dag(x)) || y.id - x.id)) {
      const d = dag(b), kop = d ? `${MAAND[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : 'Zonder aankoopdatum';
      if (!groepen.has(kop)) groepen.set(kop, { kop, items: [] });
      groepen.get(kop).items.push({ b, n: 1, uit: !!b.uitgeleend });
    }
    return [...groepen.values()];
  }
  if (hoe === 'plaats') {
    // Elk exemplaar apart: twee exemplaren kunnen op een andere plaats staan.
    const g = new Map();
    for (const b of boeken) { const k = b.plaats.toLowerCase(); if (!g.has(k)) g.set(k, { kop: b.plaats || 'Geen plaats ingevuld', items: [] }); g.get(k).items.push({ b, n: 1, uit: !!b.uitgeleend }); }
    return [...g].sort(([a], [b]) => !a - !b || op(a, b)).map(([, x]) => ({ ...x, items: x.items.sort(opNaam) }));
  }
  const items = bundel(boeken);
  if (hoe === 'reeks') {
    const r = reeksen(items.map(x => x.b)), van = new Map(items.map(x => [x.b.id, x])), bij = b => van.get(b.id);
    // Elke reeks krijgt een eigen kop, ook met één boek: anders lijkt een net gemaakte reeks verdwenen.
    const los = r.los.map(bij).sort(opNaam);
    return [...r.reeksen.map(g => ({ kop: g.naam, reeks: true, items: g.boeken.map(bij), ontbreekt: g.ontbreekt })), ...(los.length ? [{ kop: r.reeksen.length ? 'Losse boeken' : '', items: los }] : [])];
  }
  const getal = f => (a, b) => (f(b.b) ?? -1) - (f(a.b) ?? -1) || opNaam(a, b);
  if (hoe === 'auteur') {
    const g = new Map();
    for (const x of items.sort(opNaam)) { const a = x.b.auteurs.split(',')[0].trim(), k = norm(a); if (!g.has(k)) g.set(k, { kop: a || 'Onbekende auteur', items: [] }); g.get(k).items.push(x); }
    return [...g].sort(([a], [b]) => !a - !b || op(a, b)).map(([, x]) => x);
  }
  return [{ kop: '', items: items.sort({ naam: opNaam, waarde: getal(b => b.waarde), betaald: getal(b => b.betaald), paginas: getal(b => b.paginas), score: getal(b => b.score) }[hoe]) }];
}
