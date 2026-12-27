import { norm } from './titel.js';

/** Open gegevens van de Koninklijke Bibliotheek: kent bijna alle Nederlandstalige boeken. */
const kbUrl = vraag => `https://data.bibliotheken.nl/sparql?query=${encodeURIComponent(`PREFIX s:<http://schema.org/> PREFIX r:<http://www.w3.org/2000/01/rdf-schema#> ${vraag}`)}`;
export const isNederlands = code => /^9789[04]/.test(code ?? '');
const EXTRA = 'OPTIONAL { ?b s:author/s:name ?a } OPTIONAL { ?b s:numberOfPages ?p } OPTIONAL { ?b s:publication ?u . OPTIONAL { ?u r:label ?l } OPTIONAL { ?u s:startDate ?j } }';

/** Oudere boeken staan er met hun ISBN van tien cijfers in. */
export function isbn10(code) {
  const c = code.slice(3, 12), som = [...c].reduce((s, x, i) => s + Number(x) * (10 - i), 0), r = (11 - (som % 11)) % 11;
  return c + (r === 10 ? 'X' : r);
}
export const kbIsbnUrl = code => kbUrl(`SELECT DISTINCT ?b ?n ?a ?p ?l ?j WHERE { VALUES ?i { "${code}" "${isbn10(code)}" } ?b s:isbn ?i ; s:name ?n . ${EXTRA} } LIMIT 30`);

/** De bibliotheek antwoordt een browser met een gewone lijst [{ b, n, … }]; met een aparte header zou het het SPARQL-formaat zijn. We lezen allebei.
 * Voegt de rijen per boek samen; een boek met twee auteurs geeft twee rijen. */
export function leesKb(json) {
  const m = new Map();
  for (const x of Array.isArray(json) ? json : json?.results?.bindings ?? []) {
    const w = k => String(x[k]?.value ?? x[k] ?? ''), b = m.get(w('b')) ?? { titel: w('n').replace(/\s+([:;])\s+/g, '$1 ').trim(), auteurs: [], uitgever: /^[^:]*:\s*(.+?)\.?\s*(?:\[?©?\d{4}.*)?$/.exec(w('l'))?.[1] ?? '', paginas: Number(w('p')) > 0 && Number(w('p')) < 20000 ? Number(w('p')) : null, jaar: Number(/\d{4}/.exec(w('j'))?.[0]) || null };
    if (w('a') && !b.auteurs.includes(w('a')) && b.auteurs.length < 3) b.auteurs.push(w('a'));
    if (b.titel) m.set(w('b'), b);
  }
  return [...m.values()].map(b => ({ ...b, auteurs: b.auteurs.join(', ') }));
}

/** Woorden om op te zoeken: het eerste en de twee langste, zonder hun laatste letters. Zo hindert een tikfout op het einde niet. */
export function stammen(q) {
  const w = norm(q).split(' ').filter(x => x.length > 2), eerste = w.shift(); if (!eerste) return [];
  return [...new Set([eerste, ...w.filter(x => x.length > 3).sort((a, b) => b.length - a.length).slice(0, 2)].map(x => (x.length > 8 ? x.slice(0, -2) : x.length > 4 ? x.slice(0, -1) : x)))];
}
/** Zoekt op een stuk van de titel. Dit duurt tot een minuut, dus alleen als iemand erom vraagt. */
export const kbTitelUrl = q => kbUrl(`SELECT ?b ?n ?a ?p ?l ?j WHERE { { SELECT DISTINCT ?b ?n WHERE { ?b s:isbn ?i ; s:name ?n . FILTER(${stammen(q).map(x => `CONTAINS(LCASE(?n),"${x}")`).join(' && ')}) } LIMIT 30 } ${EXTRA} } LIMIT 120`);
