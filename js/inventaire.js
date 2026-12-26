import { isIsbn } from './isbn.js';
import { norm, splitsTitel } from './titel.js';

const BASIS = 'https://inventaire.io';
const label = e => { const l = e?.labels ?? {}; return (l.nl ?? l.mul ?? l.en ?? l.fromclaims ?? '').replace(/[\s-]*(?:\(?(?:serie|series|reeks|boekenserie)\)?)$/i, '').trim(); };
const eerste = (e, p) => e?.claims?.[p]?.[0] ?? null;
const beeld = u => (/^\/img\/entities\/[a-f0-9]{40}$/.test(u ?? '') ? `${BASIS}${u.replace('/entities/', '/entities/300x450/')}` : '');

/** Haalt entiteiten op, per 20 tegelijk. Volgt doorverwijzingen, zodat je op de gevraagde naam kunt opzoeken. */
async function pak(uris, haal) {
  const uit = new Map(), lijst = [...new Set(uris.filter(Boolean))];
  for (let i = 0; i < lijst.length; i += 20) {
    const deel = lijst.slice(i, i + 20), r = await haal(`${BASIS}/api/entities/by-uris?uris=${deel.map(encodeURIComponent).join('|')}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    for (const u of deel) { const e = j.entities?.[u] ?? j.entities?.[j.redirects?.[u]]; if (e) uit.set(u, e); }
  }
  return uit;
}

/** Zoekt een werk op titel. Alleen goed als de titel gelijk is en de auteur in de omschrijving staat. */
async function opTitel(b, haal) {
  const achternaam = norm(b.auteurs.split(',')[0]).split(' ').pop(), titel = norm(b.titel);
  if (!achternaam || titel.length < 3) return null;
  const r = await haal(`${BASIS}/api/search?types=works&lang=nl&limit=5&search=${encodeURIComponent(b.titel)}`);
  if (!r.ok) throw new Error(String(r.status));
  const w = ((await r.json()).results ?? []).find(x => norm(x.label) === titel && ` ${norm(x.description)} `.includes(` ${achternaam} `));
  return w ? { uri: w.uri, beeld: beeld(w.image) } : null;
}

const getal = s => { const n = Number(String(s ?? '').replace(',', '.')); return s !== null && s !== undefined && s !== '' && Number.isFinite(n) && n >= 0 && n < 1e5 ? n : null; };

/** Geeft per boek-id { reeks, deel, reeksId, cover }. Lege velden = niet gevonden. Gooit een fout zonder internet. */
export async function zoekReeksen(boeken, haal) {
  const uitgaven = await pak(boeken.map(b => (isIsbn(b.code) ? `isbn:${b.code}` : null)), haal), werkVan = new Map(), uit = new Map();
  for (const b of boeken) {
    const e = uitgaven.get(`isbn:${b.code}`), w = eerste(e, 'wdt:P629');
    werkVan.set(b.id, w ? { uri: w, beeld: beeld(e.image?.url) } : (splitsTitel(b.titel, b.soort !== 'boek').deel === null ? await opTitel(b, haal) : null) ?? { uri: null, beeld: beeld(e?.image?.url) });
  }
  const werken = await pak([...werkVan.values()].map(w => w.uri), haal);
  const reeksen = await pak([...werken.values()].map(w => eerste(w, 'wdt:P179')), haal);
  for (const b of boeken) {
    const w = werkVan.get(b.id), werk = werken.get(w.uri), id = eerste(werk, 'wdt:P179'), naam = label(reeksen.get(id)), nr = getal(eerste(werk, 'wdt:P1545'));
    const inTitel = splitsTitel(b.titel, b.soort !== 'boek').deel;
    // Een ander nummer in de titel, of een bundel met meerdere delen: dan klopt de koppeling niet voor dit boek.
    const goed = naam && !(inTitel !== null && nr !== null && inTitel !== nr) && !/compendium|omnibus|box ?set|vizbig|3-in-1/i.test(b.titel);
    uit.set(b.id, { reeks: goed ? naam : '', deel: goed ? nr ?? inTitel : null, reeksId: goed ? id : '', cover: w.beeld || beeld(werk?.image?.url) });
  }
  return uit;
}
