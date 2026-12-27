import { norm } from './titel.js';
import { bnfUrl, prijsUitBnF } from './opzoek.js';

export const BRONNAAM = { '': 'voorlopige schatting, de app zoekt later opnieuw', zelf: 'zelf ingevuld', winkel: 'nieuwprijs bij Better World Books, omgerekend uit dollar', tweedehands: 'tweedehandsprijs bij Better World Books, want nieuw is er geen prijs', uitgave: 'nieuwprijs van een Engelse uitgave, want dit boek heeft geen barcode', bnf: 'winkelprijs volgens de Franse nationale bibliotheek', apple: 'prijs van de digitale editie bij Apple', google: 'prijs bij Google Books', schatting: 'schatting op basis van soort en taal' };

/** Taal volgens het begin van het ISBN. */
export function taalVan(code) {
  const c = code ?? '';
  if (/^(978[01]|9798)/.test(c)) return 'en';
  if (/^(9782|97910)/.test(c)) return 'fr';
  if (/^(97890|97894)/.test(c)) return 'nl';
  return c.startsWith('9784') ? 'ja' : '';
}

// Ruwe nieuwprijzen in euro, gekozen door de bouwer. Geen marktgegevens.
const RICHT = { manga: { en: 11, fr: 8, nl: 10, ja: 4, '': 10 }, comic: { en: 18, fr: 14, nl: 10, ja: 8, '': 15 }, boek: { en: 13, fr: 12, nl: 22, ja: 8, '': 15 } };
export function schat({ code, soort, titel }) {
  if (soort === 'comic' && code && !/^97[89]/.test(code)) return 5; // los nummer
  if (soort !== 'boek' && /compendium/i.test(titel)) return 50;
  if (soort !== 'boek' && /omnibus|vizbig|deluxe|absolute|3-in-1/i.test(titel)) return soort === 'manga' ? 20 : 40;
  return RICHT[soort][taalVan(code)];
}

/** Bronnen geven soms een ander boek terug; dan telt de prijs niet. */
export function zelfdeTitel(a, b) {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
}
const goed = p => typeof p === 'number' && p > 0 && p < 10000;

// Ongeveer de koers van eind 2026; alleen gebruikt als de koersdienst niet antwoordt.
const NOODKOERS = 1.07;
let koers = null;
/** Hoeveel dollar een euro waard is, een keer per sessie opgehaald (Europese Centrale Bank via Frankfurter). */
async function dollarPerEuro(haal) {
  koers ??= (async () => { const r = await haal('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD'), k = r.ok ? (await r.json()).rates?.USD : null; if (!(k > 0.5 && k < 2)) throw new Error('koers'); return k; })();
  try { return await koers; } catch { koers = null; return NOODKOERS; }
}

/** Prijs van een ISBN bij Better World Books, via Open Library: nieuw, anders tweedehands, anders de marktprijs. Null als er geen is. */
async function winkelprijs(isbn, haal) {
  const r = await haal(`https://openlibrary.org/prices.json?isbn=${isbn}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  const b = (await r.json()).betterworldbooks ?? {}, dollar = x => { const n = Number(String(x ?? '').replace(/[^0-9.]/g, '')); return goed(n) ? n : null; };
  const nieuw = dollar(b.new_price), oud = dollar(b.used_price) ?? dollar(b.market_price);
  if (nieuw === null && oud === null) return null;
  return { waarde: Math.round((nieuw ?? oud) / await dollarPerEuro(haal) * 100) / 100, bron: nieuw !== null ? 'winkel' : 'tweedehands' };
}

/** Voor een boek zonder barcode: de nieuwprijs van een Engelse uitgave van hetzelfde werk. */
async function prijsVanWerk(werk, haal) {
  const r = await haal(`https://openlibrary.org${werk}/editions.json?limit=50`);
  if (!r.ok) throw new Error(String(r.status));
  const punten = e => (/paperback|softcover|mass market/i.test(e.physical_format ?? '') ? 2 : /hardcover/i.test(e.physical_format ?? '') ? 0 : 1);
  const lijst = ((await r.json()).entries ?? []).filter(e => (e.languages ?? []).every(l => l.key === '/languages/eng') && !/audio|cd|kindle|ebook|e-book|electronic/i.test(e.physical_format ?? ''))
    .map(e => ({ isbn: (e.isbn_13 ?? []).find(i => taalVan(i) === 'en'), p: punten(e) })).filter(e => e.isbn).sort((x, y) => y.p - x.p).slice(0, 4);
  for (const e of lijst) { const p = await winkelprijs(e.isbn, haal); if (p?.bron === 'winkel') return { waarde: p.waarde, bron: 'uitgave' }; }
  return null;
}

/** Zoekt een prijs in euro. Geeft altijd iets terug: 'schatting' als geen dienst hem kent, '' als een dienst onbereikbaar was en het later opnieuw moet. */
export async function zoekPrijs(boek, haal) {
  const { code, titel } = boek, isbn = /^97[89]/.test(code ?? '');
  let mislukt = false;
  const probeer = async (url, lees) => { try { const r = await haal(url); return r.ok ? await lees(r) : null; } catch { return null; } };
  if (isbn && taalVan(code) === 'fr') { const p = await probeer(bnfUrl(code), async r => prijsUitBnF(await r.text())); if (goed(p)) return { waarde: p, bron: 'bnf' }; }
  try {
    const nederlands = /\b(de|het|een|van)\b/i.test(titel) && !/\b(the|of|and)\b/i.test(titel);
    const p = isbn ? await winkelprijs(code, haal) : /^\/works\/OL\d+W$/.test(boek.werk ?? '') && !nederlands ? await prijsVanWerk(boek.werk, haal) : null;
    if (p) return p;
  } catch { mislukt = true; }
  if (isbn) {
    const [apple, google] = await Promise.all([
      probeer(`https://itunes.apple.com/lookup?country=be&isbn=${code}`, async r => (await r.json()).results?.find(x => x.currency === 'EUR' && goed(x.price) && zelfdeTitel(x.trackName, titel))?.price),
      probeer(`https://www.googleapis.com/books/v1/volumes?country=BE&q=isbn:${code}`, async r => { const s = (await r.json()).items?.[0]?.saleInfo?.listPrice; return s?.currencyCode === 'EUR' ? s.amount : null; })]);
    if (goed(apple)) return { waarde: apple, bron: 'apple' };
    if (goed(google)) return { waarde: google, bron: 'google' };
  }
  return { waarde: schat(boek), bron: mislukt ? '' : 'schatting' };
}
