import { isIsbn } from './isbn.js';
import { norm, splitsTitel } from './titel.js';
import { deelnummers } from './wikidata.js';

const BASIS = 'https://inventaire.io';
const label = e => { const l = e?.labels ?? {}; return (l.nl ?? l.mul ?? l.en ?? l.fromclaims ?? '').replace(/[\s-]*(?:\(?(?:serie|series|reeks|boekenserie|boeken|books|novels|romans)\)?)$/i, '').trim(); };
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

/** Titelvormen om op te zoeken: volledig, zonder haakjes ("Mort (Discworld Novel)") en zonder ondertitel. */
export const titelVormen = t => [...new Set([t, t.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').trim(), t.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').split(/\s*[:;]\s/)[0].trim()])].filter(x => norm(x).length > 2);

/** Zoekt een werk op titel. Alleen goed als de auteur in de omschrijving staat en de titel in een van de talen klopt: "Mort" heet er "Dunne Hein". */
async function opTitel(b, haal) {
  const achternaam = norm(b.auteurs.split(',')[0]).split(' ').pop(), vormen = titelVormen(b.titel);
  if (!achternaam) return null;
  for (const v of vormen) {
    const r = await haal(`${BASIS}/api/search?types=works&lang=nl&limit=10&search=${encodeURIComponent(v)}`);
    if (!r.ok) throw new Error(String(r.status));
    const kandidaten = ((await r.json()).results ?? []).filter(x => x.uri && ` ${norm(x.description)} `.includes(` ${achternaam} `));
    if (!kandidaten.length) continue;
    const werken = await pak(kandidaten.map(x => x.uri), haal), goed = new Set(vormen.map(norm));
    const w = kandidaten.find(x => { const e = werken.get(x.uri); return [x.label, ...Object.values(e?.labels ?? {}), ...Object.values(e?.aliases ?? {}).flat()].some(l => goed.has(norm(l))); });
    if (w) return { uri: w.uri, beeld: beeld(w.image) };
  }
  return null;
}

/** De hoofdreeks van een werk: Mort zit in "Discworld" en in de deelreeks "Death", die zelf bij Discworld hoort. */
function hoofdreeks(werk, reeksen) {
  const ids = werk?.claims?.['wdt:P179'] ?? [];
  return ids.find(i => ids.some(j => j !== i && reeksen.get(j)?.claims?.['wdt:P179']?.includes(i))) ?? ids[0] ?? null;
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
  const reeksen = await pak([...werken.values()].flatMap(w => w.claims?.['wdt:P179'] ?? []), haal);
  // Bij veel reeksen staat het nummer niet bij het boek, maar in de lijst van de reeks.
  // Eerst Wikidata, want dat kent ook nummers van boeken in twee reeksen; voor de rest de lijst van Inventaire.
  const mist = [...werken].filter(([, w]) => eerste(w, 'wdt:P1545') === null && hoofdreeks(w, reeksen));
  const nummers = await deelnummers(mist.map(([u]) => u), haal).catch(() => new Map());
  const zonder = new Set(mist.map(([u, w]) => [u, hoofdreeks(w, reeksen)]).filter(([u, s]) => !nummers.has(`${s}|${u}`)).map(([, s]) => s));
  for (const id of zonder) try {
    const r = await haal(`${BASIS}/api/entities/serie-parts?uri=${encodeURIComponent(id)}`);
    if (r.ok) for (const p of (await r.json()).parts ?? []) if (!nummers.has(`${id}|${p.uri}`)) nummers.set(`${id}|${p.uri}`, p.ordinal);
  } catch { /* dan zonder nummer */ }
  for (const b of boeken) {
    const w = werkVan.get(b.id), werk = werken.get(w.uri), id = hoofdreeks(werk, reeksen), naam = label(reeksen.get(id)), nr = getal(eerste(werk, 'wdt:P1545') ?? nummers.get(`${id}|${w.uri}`));
    const inTitel = splitsTitel(b.titel, b.soort !== 'boek').deel;
    // Een ander nummer in de titel, of een bundel met meerdere delen: dan klopt de koppeling niet voor dit boek.
    const goed = naam && !(inTitel !== null && nr !== null && inTitel !== nr) && !/compendium|omnibus|box ?set|vizbig|3-in-1/i.test(b.titel);
    uit.set(b.id, { reeks: goed ? naam : '', deel: goed ? nr ?? inTitel : null, reeksId: goed ? id : '', cover: w.beeld || beeld(werk?.image?.url) });
  }
  return uit;
}
