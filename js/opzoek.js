import { appleUrl, leesApple } from './apple.js';
import { isNederlands, kbIsbnUrl, kbTitelUrl, leesKb, stammen } from './kb.js';
import { kortTekst } from './kort.js';
import { norm, raadSoort, splitsTitel } from './titel.js';

const schoon = s => (s ?? '').replace(/&#(\d+);/g, (_, n) => (n >= 128 && n < 160 ? '' : String.fromCodePoint(n))).replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]).replace(/[\u0080-\u009f]/g, '').replace(/\s+/g, ' ').trim();

function maak(titel, sub, auteurs, uitgever, cover, hint, vast = {}) {
  const soort = vast.soort ?? raadSoort(`${hint} ${uitgever}`), los = soort !== 'boek';
  let r = splitsTitel(titel, los);
  if (r.deel === null && sub) { const s = splitsTitel(`${titel}: ${sub}`); if (s.deel !== null) r = { reeks: titel, deel: s.deel }; }
  return { titel: schoon(titel), auteurs: schoon(auteurs), uitgever: schoon(uitgever), cover: cover ?? '', soort, reeks: schoon(vast.reeks || r.reeks), deel: vast.deel ?? r.deel };
}

/** Romans met een stripbewerking dragen ook enkele striplabels. Die tellen pas mee vanaf 10%. */
function stripHint(onderwerpen) {
  const o = onderwerpen.map(x => x.name).map(n => (/^nyt:graphic/.test(n) ? 'graphic novel' : n)), strip = o.filter(n => raadSoort(n) !== 'boek');
  return strip.length >= o.length * 0.1 ? strip.join(', ') : '';
}

function uitOpenLibrary(json) {
  const b = Object.values(json)[0];
  if (!b?.title) return null;
  const n = l => (l ?? []).map(x => x.name).join(', ');
  return maak(b.title, b.subtitle, (b.authors ?? []).slice(0, 3).map(a => a.name).join(', '), n(b.publishers), b.cover?.medium?.replace(/^http:/, 'https:'), stripHint(b.subjects ?? []));
}

function uitOpenBD(json) {
  const s = json?.[0]?.summary;
  if (!s?.title) return null;
  const code = json[0].onix?.DescriptiveDetail?.Subject?.find?.(x => x.SubjectSchemeIdentifier === '78')?.SubjectCode ?? '';
  const deel = /(?:巻|第)?\s*(\d{1,3})\s*巻?$/.exec(s.title) ?? /^(\d{1,3})$/.exec(s.volume ?? '');
  return maak(s.title, '', s.author, s.publisher, s.cover, `${s.series ?? ''}`, {
    ...(/79$/.test(code) || /コミック/.test(s.series ?? '') ? { soort: 'manga' } : {}),
    ...(deel ? { deel: Number(deel[1]), reeks: s.title.replace(/\s*(?:巻|第)?\s*\d{1,3}\s*巻?$/, '') || s.title } : {}) });
}

export const bnfUrl = c => `https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=unimarcxchange&query=${encodeURIComponent(`bib.isbn adj "${c}"`)}`;
/** Winkelprijs in euro uit een BnF-record, of null. Oude prijzen in frank tellen niet. */
export function prijsUitBnF(xml) {
  const m = /<mxc:datafield tag="010"[^>]*>(?:(?!<\/mxc:datafield>)[\s\S])*?code="d">\s*(\d+(?:[.,]\d+)?)\s*(?:EUR|€)/.exec(xml);
  return m ? Number(m[1].replace(',', '.')) : null;
}

/** Leest UNIMARC van de BnF. Kleine eigen lezer, want DOMParser bestaat niet in de tests. */
export function uitBnF(xml) {
  const rec = /<mxc:record[\s\S]*?<\/mxc:record>/.exec(xml)?.[0];
  if (!rec) return null;
  const velden = [...rec.matchAll(/<mxc:datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/mxc:datafield>/g)].map(v => ({ tag: v[1], sub: [...v[2].matchAll(/<mxc:subfield code="(\w)">([\s\S]*?)<\/mxc:subfield>/g)].map(s => [s[1], schoon(s[2])]) }));
  const een = (tag, code) => { for (const v of velden) if (tag.includes(v.tag)) for (const s of v.sub) if (s[0] === code) return s[1]; return ''; };
  const hoofd = een(['200'], 'a'), sub = een(['200'], 'i');
  if (!hoofd) return null;
  const nr = /\d+/.exec(een(['200'], 'h') || een(['461'], 'v')), reeks = een(['461'], 't');
  const auteurs = velden.filter(v => /^70[012]$/.test(v.tag)).map(v => { const g = c => v.sub.find(s => s[0] === c)?.[1] ?? ''; return `${g('b')} ${g('a')}`.trim(); }).filter(Boolean);
  const onderwerp = velden.filter(v => /^60[68]$/.test(v.tag)).flatMap(v => v.sub.map(s => s[1])).join(' ');
  const japans = een(['101'], 'c') === 'jpn' && /bandes? dessin|manga/i.test(onderwerp);
  const titel = `${hoofd}${een(['200'], 'h') ? ` ${een(['200'], 'h')}` : ''}${sub ? `: ${sub}` : ''}`;
  return maak(titel, '', [...new Set(auteurs)].slice(0, 3).join(', '), een(['210', '214'], 'c'), '', onderwerp, { ...(japans ? { soort: 'manga' } : {}), ...(nr ? { deel: Number(nr[0]), reeks: reeks || hoofd } : {}) });
}

function uitGoogle(json) {
  const v = json.items?.[0]?.volumeInfo;
  return v?.title ? maak(v.title, v.subtitle, (v.authors ?? []).join(', '), v.publisher, v.imageLinks?.thumbnail?.replace(/^http:/, 'https:'), (v.categories ?? []).join(' ')) : null;
}

const uitKb = b => ({ ...maak(b.titel, '', b.auteurs, b.uitgever, '', ''), paginas: b.paginas, jaar: b.jaar });
/** De bibliotheek heeft geen covers of samenvattingen; Apple Books vaak wel. Alleen bij dezelfde titel en auteur. */
async function metApple(boek, haal) {
  const kop = boek.titel.split(/\s*[:;(]/)[0], wie = norm(boek.auteurs.split(',')[0]).split(' ').pop(), vol = norm(boek.titel);
  if (!wie) return boek;
  const zoek = async q => { try { const r = await haal(appleUrl(q)); return r.ok ? leesApple(await r.json(), `${boek.titel} ${boek.auteurs}`, kortTekst).filter(x => norm(x.auteurs).split(' ').includes(wie) && (norm(x.titel) === vol || norm(x.titel) === norm(kop) || vol.startsWith(`${norm(x.titel)} `))) : []; } catch { return []; } };
  // Met de ondertitel erbij komt de Nederlandse uitgave boven; die herken je aan het ISBN in het adres van de cover.
  const lijst = await zoek(boek.titel), nl = x => /\/9789[04]\d{8}\D/.test(x.cover);
  if (!lijst.some(nl)) lijst.push(...await zoek(`${kop} ${wie}`));
  const a = lijst.find(nl) ?? lijst[0];
  return a ? { ...boek, cover: boek.cover || a.cover, synopsis: a.synopsis } : boek;
}

const BRONNEN = [
  { url: c => `https://openlibrary.org/api/books?bibkeys=ISBN:${c}&format=json&jscmd=data`, lees: async r => uitOpenLibrary(await r.json()) },
  { voor: c => c.startsWith('9784'), url: c => `https://api.openbd.jp/v1/get?isbn=${c}`, lees: async r => uitOpenBD(await r.json()) },
  { voor: isNederlands, url: kbIsbnUrl, lees: async (r, haal) => { const b = leesKb(await r.json())[0]; return b ? metApple(uitKb(b), haal) : null; } },
  { url: bnfUrl, lees: async r => uitBnF(await r.text()) },
  // Laatste poging: de gratis toegang van Google zit vaak aan zijn daglimiet, dus een fout telt hier als "niet gevonden".
  { extra: true, url: c => `https://www.googleapis.com/books/v1/volumes?q=isbn:${c}`, lees: async r => uitGoogle(await r.json()) },
];

/** Zoekt een ISBN op. 'offline' betekent: een bron was niet bereikbaar, probeer later opnieuw. */
export async function zoekBoek(code, haal) {
  let mislukt = false;
  for (const b of BRONNEN) {
    if (b.voor && !b.voor(code)) continue;
    try {
      const r = await haal(b.url(code));
      if (!r.ok) throw new Error(String(r.status));
      const boek = await b.lees(r, haal);
      if (boek) return { status: 'gevonden', boek };
    } catch { if (!b.extra) mislukt = true; }
  }
  return { status: mislukt ? 'offline' : 'onbekend' };
}

function uitZoek(d) {
  // Een werk heeft soms honderden uitgevers; alleen een korte lijst zegt iets over de soort.
  const u = d.publisher ?? [], hint = stripHint((d.subject ?? []).map(name => ({ name })));
  const b = maak(d.title, d.subtitle, (d.author_name ?? []).slice(0, 3).join(', '), '', d.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '', `${hint} ${u.length <= 4 ? u.join(' ') : ''}`);
  return { ...b, werk: d.key ?? '', paginas: d.number_of_pages_median ?? null, jaar: d.first_publish_year ?? null };
}

/** Zoekt boeken op titel (en auteur). Dubbels vallen weg; het resultaat met cover blijft. */
export async function zoekTitel(q, haal) {
  const r = await zoekLijst('q', q, 20, 12, haal);
  if (r.lijst.length > 2) return r;
  // Open Library kent van vertalingen vaak de ondertitel niet, en vindt dan niets.
  try { const a = await haal(appleUrl(q)); if (!a.ok) return r; const lijst = uniekeLijst([...r.lijst, ...leesApple(await a.json(), q, kortTekst)]); return { status: lijst.length ? 'gevonden' : r.status, lijst }; } catch { return r; }
}
/** Zoekt het boek bij een onbekende barcode. Met de auteur erbij vindt een tikfout soms niets, dan volstaat de titel. */
export async function zoekBijBarcode(titel, auteurs, haal) {
  const t = titel.trim(), a = auteurs.trim(), w = norm(a).split(' ').filter(x => x.length > 2);
  let r = await zoekTitel(`${t} ${a}`.trim(), haal);
  if (a && !r.lijst.length) r = await zoekTitel(t, haal);
  const punten = b => { const x = norm(b.titel), q = norm(t); return (x === q ? 4 : x.startsWith(q) ? 2 : 0) + (w.some(y => norm(b.auteurs).split(' ').includes(y)) ? 1 : 0); };
  return { ...r, lijst: [...r.lijst].sort((x, y) => punten(y) - punten(x)).slice(0, 6) };
}
const uniekeLijst = l => { const m = new Map(); for (const b of l) { const k = `${norm(b.titel)}|${norm(b.auteurs.split(',')[0])}`; if (!m.has(k) || (!m.get(k).cover && b.cover)) m.set(k, b); } return [...m.values()]; };
/** Zoekt in de Nederlandse bibliotheek, ook met een tikfout. Traag: haal moet een minuut geduld hebben. */
export async function zoekBibliotheek(q, haal, snel = haal) {
  if (!stammen(q).length) return { status: 'onbekend', lijst: [] };
  try {
    const r = await haal(kbTitelUrl(q)); if (!r.ok) throw new Error(String(r.status));
    const w = norm(q).split(' '), punten = b => { const t = new Set(norm(b.titel).split(' ')); return w.filter(x => t.has(x)).length - t.size / 100; };
    const lijst = uniekeLijst(leesKb(await r.json()).map(uitKb)).sort((a, b) => punten(b) - punten(a)).slice(0, 12);
    const top = await Promise.all(lijst.slice(0, 4).map(b => metApple(b, snel)));
    return { status: lijst.length ? 'gevonden' : 'onbekend', lijst: [...top, ...lijst.slice(4)] };
  } catch { return { status: 'offline', lijst: [] }; }
}
/** Zoekt alle boeken van een auteur; een deel van de naam volstaat. */
export const zoekAuteur = (q, haal) => zoekLijst('author', q, 80, 60, haal);

async function zoekLijst(veld, q, vraag, max, haal) {
  try {
    const r = await haal(`https://openlibrary.org/search.json?${veld}=${encodeURIComponent(q)}&limit=${vraag}&fields=key,number_of_pages_median,first_publish_year,title,subtitle,author_name,cover_i,publisher,subject`);
    if (!r.ok) throw new Error(String(r.status));
    const lijst = uniekeLijst(((await r.json()).docs ?? []).filter(d => d.title).map(uitZoek)).slice(0, max);
    return { status: lijst.length ? 'gevonden' : 'onbekend', lijst };
  } catch { return { status: 'offline', lijst: [] }; }
}
