import { norm } from './titel.js';
import { bnfUrl, prijsUitBnF } from './opzoek.js';

export const BRONNAAM = { zelf: 'zelf ingevuld', bnf: 'winkelprijs volgens de Franse nationale bibliotheek', apple: 'prijs van de digitale editie bij Apple', google: 'prijs bij Google Books', schatting: 'schatting op basis van soort en taal' };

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

/** Zoekt een prijs in euro. Geeft altijd iets terug; bron 'schatting' als geen enkele dienst hem kent. */
export async function zoekPrijs(boek, haal) {
  const { code, titel } = boek;
  const probeer = async (url, lees) => { try { const r = await haal(url); return r.ok ? await lees(r) : null; } catch { return null; } };
  if (/^97[89]/.test(code ?? '')) {
    if (taalVan(code) === 'fr') { const p = await probeer(bnfUrl(code), async r => prijsUitBnF(await r.text())); if (goed(p)) return { waarde: p, bron: 'bnf' }; }
    const [apple, google] = await Promise.all([
      probeer(`https://itunes.apple.com/lookup?country=be&isbn=${code}`, async r => (await r.json()).results?.find(x => x.currency === 'EUR' && goed(x.price) && zelfdeTitel(x.trackName, titel))?.price),
      probeer(`https://www.googleapis.com/books/v1/volumes?country=BE&q=isbn:${code}`, async r => { const s = (await r.json()).items?.[0]?.saleInfo?.listPrice; return s?.currencyCode === 'EUR' ? s.amount : null; })]);
    if (goed(apple)) return { waarde: apple, bron: 'apple' };
    if (goed(google)) return { waarde: google, bron: 'google' };
  }
  return { waarde: schat(boek), bron: 'schatting' };
}
