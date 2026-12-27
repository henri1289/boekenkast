import { zoekTitel } from './opzoek.js';
import { norm, splitsTitel } from './titel.js';
import { reeksLeden } from './wikidata.js';

const INV = 'https://inventaire.io/api/entities', OL = 'https://openlibrary.org/search.json';
const TAAL = { en: 'eng', fr: 'fre', nl: 'dut', ja: 'jpn' };
/** Reeksnaam zonder lidwoorden en voorzetsels: "Lord of the Mysteries" en "Lord of Mysteries" zijn dan gelijk. */
export const kern = s => norm(s).split(' ').filter(w => !/^(the|of|a|an|de|het|een|van|der|le|la|les|du|des)$/.test(w)).join(' ') || norm(s);
const achternaam = s => norm((s ?? '').split(',')[0]).split(' ').pop();
const json = async (haal, url) => { const r = await haal(url); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const coverVan = id => (id > 0 ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : '');

/** Alle genummerde delen volgens Inventaire, met de titel in de gewenste taal. */
async function vanInventaire(reeksId, namen, taal, haal) {
  let id = reeksId;
  if (!id) {
    const r = await json(haal, `https://inventaire.io/api/search?types=series&lang=en&limit=5&search=${encodeURIComponent(namen[0])}`);
    id = (r.results ?? []).find(x => namen.some(n => kern(n) === kern(x.label)))?.uri;
  }
  if (!id) return [];
  const wd = await reeksLeden(id, haal).catch(() => []), gehad = new Set(wd.map(x => x.deel));
  const delen = ((await json(haal, `${INV}/serie-parts?uri=${encodeURIComponent(id)}`)).parts ?? []).map(p => ({ uri: p.uri, deel: p.ordinal === undefined || p.ordinal === null || p.ordinal === '' ? NaN : Number(p.ordinal) })).filter(p => p.uri && p.deel >= 0 && p.deel < 1000 && !gehad.has(p.deel)).slice(0, 60);
  const uit = wd.map(x => ({ deel: x.deel, titel: (taal === 'nl' ? x.nl : '') || x.en || x.nl, en: x.en, werk: x.werk }));
  for (let i = 0; i < delen.length; i += 20) {
    const stuk = delen.slice(i, i + 20), e = (await json(haal, `${INV}/by-uris?uris=${stuk.map(p => encodeURIComponent(p.uri)).join('|')}`)).entities ?? {};
    for (const p of stuk) { const v = e[p.uri], l = v?.labels ?? {}, w = v?.claims?.['wdt:P648']?.find(x => /^OL\d+W$/.test(x)); uit.push({ deel: p.deel, titel: (taal === 'nl' ? l.nl : null) ?? l.en ?? l.mul ?? l.fromclaims ?? l.nl ?? '', en: l.en ?? l.mul ?? l.fromclaims ?? '', werk: w ? `/works/${w}` : '' }); }
  }
  return uit;
}

/** Delen die Open Library kent onder "Reeksnaam, Vol. 2" en dergelijke. */
async function vanOpenLibrary(namen, haal) {
  const uit = [];
  for (const n of namen) {
    const r = await json(haal, `${OL}?q=${encodeURIComponent(`title:"${n.replace(/["\\]/g, ' ')}"`)}&limit=100&fields=key,title,subtitle,author_name,cover_i,language`);
    for (const d of r.docs ?? []) {
      // Boxsets en bundels zijn geen los deel.
      if (/\b(bundle|collection|box|set|omnibus|compendium)\b|\d\s*[-–]\s*\d/i.test(d.title)) continue;
      let s = splitsTitel(d.title, true); if (s.deel === null && d.subtitle) { const x = splitsTitel(`${d.title}: ${d.subtitle}`); s = { reeks: d.title, deel: x.deel }; }
      if (s.deel !== null && namen.some(x => kern(x) === kern(s.reeks))) uit.push({ deel: s.deel, titel: d.title, auteurs: (d.author_name ?? []).slice(0, 3).join(', '), cover: coverVan(d.cover_i), werk: d.key ?? '', talen: d.language ?? [] });
    }
  }
  return uit;
}

/**
 * Zoekt de delen van een reeks die je nog niet hebt, op volgorde.
 * reeks: { naam, reeksId, titels, auteurs, bezit: Set van deelnummers, taal, soort }
 */
export async function zoekDelen({ naam, reeksId, titels, auteurs, bezit, taal, soort }, haal) {
  const namen = [...new Map([naam, ...titels.map(t => splitsTitel(t, soort !== 'boek').reeks)].filter(n => norm(n)).map(n => [norm(n), n])).values()].slice(0, 3);
  let fouten = 0; const probeer = p => p.catch(() => { fouten++; return []; });
  const [inv, ol] = await Promise.all([probeer(vanInventaire(reeksId, namen, taal, haal)), probeer(vanOpenLibrary(namen, haal))]);
  if (fouten === 2) return { status: 'offline', delen: [] };
  const eigen = achternaam(auteurs);
  // Per deel de beste uitgave: eerst dezelfde auteur, dan je taal, dan een cover. Zo krijg je de roman en niet de stripversie.
  // Dezelfde auteur kan in Japans of gewoon schrift staan; dat telt bijna als een match.
  const latijn = s => /\p{Script=Latin}/u.test(s), auteurPunt = d => (!eigen || !d.auteurs ? 0 : achternaam(d.auteurs) === eigen ? 8 : latijn(eigen) !== latijn(d.auteurs) ? 7 : 0);
  const score = d => auteurPunt(d) - (taal !== 'fr' && /\bT\.?\s?\d|\btome\b/i.test(d.titel) ? 3 : 0) + (d.talen.includes(TAAL[taal]) ? 3 : d.talen.length && TAAL[taal] ? -2 : 0) + (d.cover ? 2 : 0);
  const best = new Map(); for (const d of ol) if (!best.has(d.deel) || score(d) > score(best.get(d.deel))) best.set(d.deel, d);
  const uit = new Map();
  for (const p of inv) if (!uit.has(p.deel)) {
    const b = best.get(p.deel), genummerd = !p.titel || kern(p.titel).startsWith(kern(naam));
    uit.set(p.deel, { deel: p.deel, titel: genummerd ? b?.titel || p.titel || `${naam} ${p.deel}` : p.titel, auteurs: b && auteurPunt(b) > 0 ? b.auteurs : auteurs || b?.auteurs || '', cover: b?.cover ?? '', werk: p.werk || b?.werk || '', en: p.en });
  }
  for (const [n, b] of best) if (!uit.has(n)) uit.set(n, { deel: n, titel: b.titel, auteurs: b.auteurs || auteurs, cover: b.cover, werk: b.werk });
  const delen = [...uit.values()].filter(d => !bezit.has(d.deel)).sort((a, b) => a.deel - b.deel).slice(0, 60);

  // Covers die nog ontbreken: eerst allemaal samen op werknummer, dan enkele apart op titel.
  const kaal = () => delen.filter(d => !d.cover);
  const metWerk = kaal().filter(d => d.werk);
  if (metWerk.length) try {
    const r = await json(haal, `${OL}?q=${encodeURIComponent(`key:(${metWerk.map(d => `"${d.werk}"`).join(' OR ')})`)}&limit=60&fields=key,cover_i`);
    for (const x of r.docs ?? []) { const d = metWerk.find(y => y.werk === x.key); if (d) d.cover = coverVan(x.cover_i); }
  } catch { /* dan zonder cover */ }
  await Promise.all(kaal().slice(0, 6).map(async d => {
    // Lukt het niet in je eigen taal, dan met de Engelse titel: liever een Engelse cover dan geen.
    for (const titel of new Set([d.titel, d.en].filter(Boolean))) {
      const r = await zoekTitel(`${titel} ${eigen}`.trim(), haal), t = r.lijst.find(x => x.cover && norm(x.titel) === norm(titel));
      if (t) { d.cover = t.cover; d.werk ||= t.werk; return; }
    }
  }));
  return { status: delen.length ? 'gevonden' : fouten ? 'offline' : 'geen', delen };
}
