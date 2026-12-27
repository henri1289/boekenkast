import { bnfUrl, zoekTitel } from './opzoek.js';
import { norm } from './titel.js';
import { taalVan, zelfdeTitel } from './prijs.js';

const MAX = 700;
/** Maakt van een ruwe beschrijving korte, leesbare tekst: geen opmaak, links of lijstjes, afgekapt op een zin. */
export function kortTekst(ruw) {
  let s = (typeof ruw === 'string' ? ruw : ruw?.value ?? '').replace(/\r/g, '');
  s = s.split(/\n\s*-{3,}|\n\s*(?:also )?contain(?:s|ed in)\b/i)[0]
    .replace(/<br\s*\/?>|<\/p>/gi, ' ').replace(/<[^>]*>/g, '').replace(/^\s*\[\d+\]:.*$/gm, '').replace(/\(?\[([^\]]*)\]\s*[([][^)\]]*[)\]]\)?/g, '$1')
    .replace(/https?:\/\/\S+/g, '').replace(/[*_#>]{1,}/g, '').replace(/&(amp|quot|#39|nbsp);/g, (_, n) => ({ amp: '&', quot: '"', '#39': "'", nbsp: ' ' })[n]).replace(/\s+/g, ' ').trim();
  if (s.length <= MAX) return s;
  const kort = s.slice(0, MAX), eind = Math.max(kort.lastIndexOf('. '), kort.lastIndexOf('! '), kort.lastIndexOf('? '));
  return eind > MAX / 3 ? kort.slice(0, eind + 1) : `${kort.slice(0, kort.lastIndexOf(' '))}…`;
}
const jaarUit = s => { const m = /\b(1[4-9]\d\d|20\d\d)\b/.exec(s ?? ''); return m ? Number(m[1]) : null; };
const pag = n => (Number.isInteger(n) && n > 0 && n < 20000 ? n : null);

/** Bladzijden en samenvatting uit een BnF-record. */
export function infoUitBnF(xml) {
  const v = tag => new RegExp(`tag="${tag}"[^>]*>(?:(?!</mxc:datafield>)[\\s\\S])*?code="a">([^<]*)`).exec(xml)?.[1] ?? '';
  return { paginas: pag(Number(/(\d+)\s*(?:p\b|pages)/.exec(v('215'))?.[1])), synopsis: kortTekst(v('330')) };
}

/** Zoekt samenvatting, bladzijden en jaar. klaar = false als een bron onbereikbaar was, dan later opnieuw. */
export async function zoekInfo({ code, titel, werk }, haal) {
  const uit = { synopsis: '', paginas: null, jaar: null, klaar: true }, isbn = /^97[89]/.test(code ?? '');
  const pak = async (url, lees, extra) => { try { const r = await haal(url); if (!r.ok) { if (r.status !== 404) throw new Error(); return null; } return await lees(r); } catch { if (!extra) uit.klaar = false; return null; } };
  const json = r => r.json();
  if (isbn) {
    const d = Object.values(await pak(`https://openlibrary.org/api/books?bibkeys=ISBN:${code}&format=json&jscmd=details`, json) ?? {})[0]?.details;
    if (d) { uit.paginas = pag(d.number_of_pages); uit.jaar = jaarUit(d.publish_date); uit.synopsis = kortTekst(d.description); werk = d.works?.[0]?.key ?? werk; }
  }
  if (!uit.synopsis && /^\/works\/OL\d+W$/.test(werk ?? '')) uit.synopsis = kortTekst((await pak(`https://openlibrary.org${werk}.json`, json))?.description);
  if (isbn && taalVan(code) === 'fr' && (!uit.synopsis || !uit.paginas)) { const b = await pak(bnfUrl(code), async r => infoUitBnF(await r.text())); if (b) { uit.paginas ??= b.paginas; uit.synopsis ||= b.synopsis; } }
  if (isbn && !uit.synopsis) { const a = await pak(`https://itunes.apple.com/lookup?country=be&isbn=${code}`, json, true); uit.synopsis = kortTekst(a?.results?.find(x => zelfdeTitel(x.trackName, titel))?.description); }
  return uit;
}

/** Zoals zoekInfo, maar zoekt het boek op titel en auteur als de barcode ontbreekt of niets oplevert. */
export async function zoekInfoOpTitel(b, haal) {
  const uit = await zoekInfo(b, haal);
  if (uit.synopsis || !b.titel) return uit;
  const r = await zoekTitel(`${b.titel} ${(b.auteurs ?? '').split(',')[0]}`.trim(), haal), naam = s => norm((s ?? '').split(',')[0]).split(' ').pop();
  // Liefst exact dezelfde titel. Een titel die er maar op lijkt, telt alleen bij dezelfde auteur en nooit voor een deel van een reeks.
  const w = r.lijst.find(x => norm(x.titel) === norm(b.titel)) ?? r.lijst.find(x => (b.deel ?? null) === null && naam(b.auteurs) && naam(x.auteurs) === naam(b.auteurs) && zelfdeTitel(x.titel, b.titel));
  if (r.status === 'offline') uit.klaar = false;
  if (!w) return uit;
  const extra = w.werk ? await zoekInfo({ werk: w.werk, titel: b.titel }, haal) : { synopsis: '', klaar: true };
  return { synopsis: extra.synopsis, paginas: uit.paginas ?? w.paginas, jaar: uit.jaar ?? w.jaar, werk: w.werk, klaar: uit.klaar && extra.klaar };
}
