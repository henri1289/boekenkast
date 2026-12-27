import { isIsbn } from './isbn.js';
import { geldig } from './kleur.js';
import { norm } from './titel.js';

export const SLEUTEL = 'boekenkast';
export const SOORTEN = { boek: 'Boek', manga: 'Manga', comic: 'Comic' };
/** Verhoog dit als de herkenning van reeksen beter wordt: boeken zonder reeks of deelnummer worden dan nog eens nagekeken. */
export const REEKSVERSIE = 2;
/** Zelfde idee voor prijzen: schattingen worden dan opnieuw opgezocht. Wat je zelf invulde, blijft. */
export const PRIJSVERSIE = 2;
export const leeg = () => ({ v: 1, volgend: 1, boeken: [], laatsteBackup: null, leesdoel: null, sinds: 0, stilTot: null, kleuren: null, reeksVersie: REEKSVERSIE, prijsVersie: PRIJSVERSIE, vrienden: [] });

export const STATEN = { '': 'Niet ingevuld', nieuw: 'Als nieuw', goed: 'Goed', gebruikt: 'Gebruikt', beschadigd: 'Beschadigd' };

const tekst = (x, max = 500) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const getal = (x, max) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max ? x : null);
const BRONNEN = ['zelf', 'winkel', 'tweedehands', 'uitgave', 'bnf', 'apple', 'google', 'schatting'];
export const isDag = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));
const isFoto = s => typeof s === 'string' && /^f[a-z0-9]{1,40}$/.test(s);
/** Maakt van losse gegevens altijd een volledig, geldig boek. */
export const maakBoek = b => ({
  id: b.id, code: /^\d{13}$/.test(b.code ?? '') ? b.code : null, titel: tekst(b.titel), auteurs: tekst(b.auteurs), uitgever: tekst(b.uitgever),
  reeks: tekst(b.reeks), deel: getal(b.deel, 99999), soort: Object.hasOwn(SOORTEN, b.soort) ? b.soort : 'boek', cover: /^https:\/\//.test(b.cover ?? '') ? b.cover : '',
  betaald: getal(b.betaald, 1e6), waarde: getal(b.waarde, 1e6), bron: BRONNEN.includes(b.bron) ? b.bron : '', gekocht: isDag(b.gekocht) ? b.gekocht : null,
  notitie: tekst(b.notitie, 5000), lijst: b.lijst === 'wishlist' ? 'wishlist' : 'collectie', op: tekst(b.op, 10), zoeken: b.zoeken === true,
  synopsis: tekst(b.synopsis, 3000), paginas: getal(b.paginas, 20000) || null, jaar: getal(b.jaar, 2200) || null, werk: /^\/works\/OL\d+W$/.test(b.werk ?? '') ? b.werk : '', info: b.info === true, foto: isFoto(b.foto) ? b.foto : '',
  // reeksNa: Inventaire heeft dit boek nagekeken, of jij hebt de reeks daarna zelf gekozen. vorig: de reeks van voor het nakijken.
  reeksNa: b.reeksNa === true, reeksId: /^(wd:Q\d+|inv:[a-f0-9]{32})$/.test(b.reeksId ?? '') ? b.reeksId : '', vorig: b.vorig && typeof b.vorig === 'object' ? { reeks: tekst(b.vorig.reeks), deel: getal(b.vorig.deel, 99999) } : null, gelezen: b.gelezen === true,
  gelezenOp: b.gelezen === true && isDag(b.gelezenOp) ? b.gelezenOp : null, pagina: b.gelezen === true || !Number.isInteger(b.pagina) ? null : getal(b.pagina, 20000), score: [1, 2, 3, 4, 5].includes(b.score) ? b.score : null,
  uitgeleend: tekst(b.uitgeleend, 100), uitgeleendOp: tekst(b.uitgeleend) && isDag(b.uitgeleendOp) ? b.uitgeleendOp : null, plaats: tekst(b.plaats, 100), staat: Object.hasOwn(STATEN, b.staat ?? '') ? b.staat ?? '' : '',
});

/** Leest opgeslagen tekst. Gooit een fout als het geen geldige boekenkast is. */
export function lees(json) {
  const t = JSON.parse(json);
  if (t?.v !== 1 || !Array.isArray(t.boeken) || t.boeken.some(b => !b || typeof b !== 'object')) throw new Error('ongeldig');
  const boeken = t.boeken.map((b, i) => ({ ...maakBoek(b), id: i + 1 }));
  if ((t.prijsVersie ?? 1) < PRIJSVERSIE) for (const b of boeken) if (['schatting', 'apple', 'google'].includes(b.bron)) b.bron = '';
  if ((t.reeksVersie ?? 1) < REEKSVERSIE) for (const b of boeken) if (!b.reeks || (b.reeksId && b.deel === null)) { b.reeksNa = false; if (b.reeksId) b.reeks = b.reeks.replace(/ boeken$/, ''); }
  return { v: 1, volgend: boeken.length + 1, boeken, laatsteBackup: isDag(t.laatsteBackup) ? t.laatsteBackup : null,
    leesdoel: Number.isInteger(t.leesdoel) && t.leesdoel > 0 && t.leesdoel < 1e4 ? t.leesdoel : null, sinds: Number.isInteger(t.sinds) && t.sinds >= 0 ? t.sinds : 1, stilTot: isDag(t.stilTot) ? t.stilTot : null, kleuren: geldig(t.kleuren) ? { hoofd: t.kleuren.hoofd, tweede: t.kleuren.tweede } : null, reeksVersie: REEKSVERSIE, prijsVersie: PRIJSVERSIE,
    vrienden: (Array.isArray(t.vrienden) ? t.vrienden : []).filter(v => /^[A-HJ-NP-Z2-9]{10}$/.test(v?.code ?? '')).map(v => ({ code: v.code, naam: tekst(v.naam, 40) || 'Vriend' })) };
}
export const exporteer = t => JSON.stringify({ app: 'boekenkast', ...t });
export const fotosInGebruik = t => new Set(t.boeken.map(b => b.foto).filter(Boolean));
/** Een back-up bevat ook de eigen coverfoto's die in gebruik zijn. */
export const maakBestand = (t, fotos) => { const nodig = fotosInGebruik(t); return JSON.stringify({ app: 'boekenkast', ...t, fotos: Object.fromEntries(Object.entries(fotos).filter(([s]) => nodig.has(s))) }); };
/** Haalt alleen geldige foto's uit een back-up; oudere back-ups hebben er geen. */
export const leesFotos = json => Object.fromEntries(Object.entries(JSON.parse(json).fotos ?? {}).filter(([s, v]) => isFoto(s) && typeof v === 'string' && v.length < 1e6 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)));

export function voegToe(t, gegevens, lijst, op) {
  const b = maakBoek({ ...gegevens, lijst, op, id: t.volgend++ });
  t.boeken.push(b); return b;
}
export function wijzigBoek(t, id, wat) { const i = t.boeken.findIndex(b => b.id === id); if (i >= 0) t.boeken[i] = maakBoek({ ...t.boeken[i], ...wat, id }); }
/** Van wishlist naar collectie; de winkelprijs wordt wat je betaalde. */
export const koop = (t, id, op) => wijzigBoek(t, id, { lijst: 'collectie', gekocht: op });
export function verwijder(t, id) { t.boeken = t.boeken.filter(b => b.id !== id); }
export const naam = b => b.titel || (b.code ? `ISBN ${b.code}` : 'Zonder titel');

/** Boeken met dezelfde sleutel zijn exemplaren van hetzelfde boek. Een barcode zonder ISBN volstaat niet: losse nummers delen die. */
const sleutel = b => (isIsbn(b.code) ? b.code : b.titel ? `${norm(b.titel)}|${norm(b.reeks)}|${b.deel}` : `id${b.id}`);
export const exemplaren = (t, b) => t.boeken.filter(x => x.lijst === b.lijst && sleutel(x) === sleutel(b));
/** Voegt exemplaren samen tot { b, n, uit }, in de volgorde van de lijst. uit = minstens één uitgeleend. */
export function bundel(boeken) {
  const m = new Map();
  for (const b of boeken) { const k = sleutel(b), x = m.get(k); if (x) { x.n++; x.uit ||= !!b.uitgeleend; } else m.set(k, { b, n: 1, uit: !!b.uitgeleend }); }
  return [...m.values()];
}
/** Nog een exemplaar van hetzelfde boek, met een eigen prijs en datum. */
export function voegExemplaar(t, id, op) { const b = t.boeken.find(x => x.id === id); return voegToe(t, { ...b, betaald: null, gekocht: op, notitie: '', uitgeleend: '', uitgeleendOp: null, plaats: '', staat: '' }, 'collectie', op); }
/** Leesstatus, bladzijde en score gelden voor alle exemplaren samen. */
export function zetLees(t, id, wat) { const b = t.boeken.find(x => x.id === id); if (b) for (const x of t.boeken.filter(y => sleutel(y) === sleutel(b))) wijzigBoek(t, x.id, wat); }
export const zelfdeReeks = (a, b) => !!norm(a) && norm(a) === norm(b);
/** Alle reeksnamen, elk één keer. */
export const reeksNamen = t => { const m = new Map(); for (const b of t.boeken) if (norm(b.reeks) && !m.has(norm(b.reeks))) m.set(norm(b.reeks), b.reeks); return [...m.values()].sort((a, b) => a.localeCompare(b, 'nl', { sensitivity: 'base' })); };
/** Zet de gekozen boeken in een reeks. Met oud worden boeken die niet meer gekozen zijn eruit gehaald. Geldt voor alle exemplaren. */
export function maakReeks(t, reeks, keuze, oud = '') {
  // Eerst alle exemplaren opzoeken: de sleutel van een boek zonder barcode hangt mee af van zijn reeks.
  const werk = keuze.map(({ id, deel }) => { const k = sleutel(t.boeken.find(b => b.id === id)); return { deel, ids: t.boeken.filter(b => sleutel(b) === k).map(b => b.id) }; });
  if (oud) for (const b of t.boeken.filter(x => zelfdeReeks(x.reeks, oud))) wijzigBoek(t, b.id, { reeks: '', deel: null, reeksNa: true });
  for (const { ids, deel } of werk) for (const id of ids) wijzigBoek(t, id, { reeks, deel, reeksNa: true });
}
/** Verwerkt wat Inventaire vond. Dat gaat voor op de huidige reeks. Geeft het aantal gewijzigde boeken terug. */
export function verwerkReeksen(t, gevonden) {
  let n = 0; const zonder = [], nieuweNaam = new Map();
  const zet = (b, reeks, deel, extra = {}) => { const anders = b.reeks !== reeks || b.deel !== deel; if (anders) n++; wijzigBoek(t, b.id, { reeksNa: true, ...extra, ...(anders ? { reeks, deel, vorig: { reeks: b.reeks, deel: b.deel } } : {}) }); };
  for (const [id, g] of gevonden) {
    const b = t.boeken.find(x => x.id === id);
    if (!b || b.reeksNa) continue;
    const cover = !b.cover && g.cover ? { cover: g.cover } : {};
    if (!g.reeks) { zonder.push(id); wijzigBoek(t, id, { reeksNa: true, ...cover }); continue; }
    // Dezelfde reeks die jij na het nakijken een andere naam gaf, houdt jouw naam.
    const zelfde = t.boeken.find(x => x.reeksNa && x.reeksId === g.reeksId && x.reeks), naam = b.reeksId === g.reeksId && b.reeks ? b.reeks : zelfde?.reeks ?? g.reeks;
    if (norm(b.reeks)) { const k = norm(b.reeks); nieuweNaam.set(k, (nieuweNaam.get(k) ?? new Set()).add(naam)); }
    zet(b, naam, g.deel ?? b.deel, { reeksId: g.reeksId, ...cover });
  }
  // Boeken die Inventaire niet kent, verhuizen mee met hun reeks. Zo valt die niet in twee stukken uiteen.
  for (const id of zonder) { const b = t.boeken.find(x => x.id === id), s = nieuweNaam.get(norm(b.reeks)); if (s?.size === 1) zet(b, [...s][0], b.deel); }
  return n;
}
/** Zet de reeksen van voor het nakijken terug. */
export function reeksenTerug(t) { for (const b of t.boeken.filter(x => x.vorig)) wijzigBoek(t, b.id, { ...b.vorig, vorig: null, reeksId: '', reeksNa: true }); }
/** Uitgelezen boeken en bladzijden in een jaar; exemplaren tellen één keer. */
export function leesjaar(boeken, jaar) {
  const l = bundel(boeken).map(x => x.b).filter(b => b.gelezenOp?.startsWith(`${jaar}-`));
  return { aantal: l.length, paginas: l.reduce((s, b) => s + (b.paginas ?? 0), 0) };
}
/** 'nooit', het aantal dagen sinds de laatste back-up, of null als er geen herinnering nodig is. */
export function backupNodig(t, vandaag) {
  if (!t.sinds || (t.stilTot && t.stilTot > vandaag)) return null;
  if (!t.laatsteBackup) return t.boeken.length >= 5 ? 'nooit' : null;
  const dagen = Math.round((Date.parse(vandaag) - Date.parse(t.laatsteBackup)) / 864e5);
  return dagen >= 30 ? dagen : null;
}
/** Zet ontbrekende delen op de wishlist en geeft de nieuwe boeken terug. Wat er al op staat, wordt overgeslagen. */
export function wensDelen(t, voorbeeld, delen, op) {
  const al = opWishlist(t, voorbeeld.reeks);
  return delen.filter(d => !al.has(d)).map(deel => voegToe(t, { titel: `${voorbeeld.reeks} ${deel}`, reeks: voorbeeld.reeks, deel, soort: voorbeeld.soort, auteurs: voorbeeld.auteurs }, 'wishlist', op));
}
export const opWishlist = (t, reeks) => new Set(t.boeken.filter(b => b.lijst === 'wishlist' && norm(b.reeks) === norm(reeks)).map(b => b.deel));

/** Wat weten we over een gescande code? 'gedeeld' = geen ISBN, dus misschien een ander nummer van dezelfde reeks. */
export function zoekCode(t, code) {
  const zelfde = t.boeken.filter(b => b.code === code);
  if (!zelfde.length) return { status: 'nieuw', boeken: [] };
  if (!isIsbn(code)) return { status: 'gedeeld', boeken: zelfde };
  return { status: zelfde.some(b => b.lijst === 'collectie') ? 'heb' : 'wishlist', boeken: zelfde };
}

/** Boeken met dezelfde titel, of hetzelfde deel van dezelfde reeks, maar een andere barcode. */
export function andereUitgave(t, boek) {
  const titel = norm(boek.titel), reeks = norm(boek.reeks);
  return t.boeken.filter(b => b.id !== boek.id && !(b.code && b.code === boek.code) && (
    (reeks && boek.deel !== null && norm(b.reeks) === reeks && b.deel === boek.deel)
    || (titel && norm(b.titel) === titel && (b.deel === null || boek.deel === null || b.deel === boek.deel))));
}

/** Groepeert per reeks (minstens 1 deel) met ontbrekende delen ertussen; de rest staat in los. */
export function reeksen(boeken) {
  const groepen = new Map(), los = [];
  for (const b of boeken) {
    const k = norm(b.reeks);
    if (!k) { los.push(b); continue; }
    if (!groepen.has(k)) groepen.set(k, { naam: b.reeks, boeken: [] });
    groepen.get(k).boeken.push(b);
  }
  const op = (a, b) => a.localeCompare(b, 'nl', { numeric: true, sensitivity: 'base' });
  for (const g of groepen.values()) {
    g.boeken.sort((a, b) => (a.deel ?? Infinity) - (b.deel ?? Infinity) || op(a.titel, b.titel));
    const delen = new Set(g.boeken.map(b => b.deel).filter(Number.isInteger)), lo = Math.min(...delen), hi = Math.max(...delen);
    g.ontbreekt = [];
    if (delen.size > 1 && hi - lo <= 300) for (let d = lo + 1; d < hi; d++) if (!delen.has(d)) g.ontbreekt.push(d);
  }
  return { reeksen: [...groepen.values()].sort((a, b) => op(a.naam, b.naam)), los: los.sort((a, b) => op(naam(a), naam(b))) };
}

/** Kort een lijst delen in: 2, 4-6. */
export function delenTekst(delen) {
  const uit = [];
  for (let i = 0; i < delen.length; i++) { let j = i; while (delen[j + 1] === delen[j] + 1) j++; uit.push(j === i ? `${delen[i]}` : j === i + 1 ? `${delen[i]}, ${delen[j]}` : `${delen[i]}-${delen[j]}`); i = j; }
  return uit.join(', ');
}

const LEESFILTER = { alles: () => true, ja: b => b.gelezen, nee: b => !b.gelezen, bezig: b => b.pagina !== null, uit: b => !!b.uitgeleend };
export const filter = (boeken, zoek, soort, lees = 'alles') => {
  const woorden = norm(zoek).split(' ').filter(Boolean), cijfers = zoek.replace(/[\s-]/g, '');
  return boeken.filter(b => (soort === 'alles' || b.soort === soort) && LEESFILTER[lees](b) && (!zoek.trim() || (cijfers.length > 5 && b.code?.includes(cijfers)) || (woorden.length > 0 && woorden.every(w => norm(`${b.titel} ${b.reeks} ${b.auteurs} ${b.deel ?? ''} ${b.plaats} ${b.uitgeleend}`).includes(w)))));
};
const som = (boeken, f) => boeken.reduce((s, b) => s + Math.round((f(b) ?? 0) * 100), 0) / 100;
export const totalen = boeken => ({ aantal: boeken.length, waarde: som(boeken, b => b.waarde), betaald: som(boeken, b => b.betaald), winkel: som(boeken, b => b.betaald ?? b.waarde),
  zonder: boeken.filter(b => b.waarde === null).length, geschat: boeken.filter(b => b.waarde !== null && (b.bron === 'schatting' || b.bron === '')).length, gelezen: boeken.filter(b => b.gelezen).length, onbetaald: boeken.filter(b => b.betaald === null).length });
/** Boeken van een auteur. Alle ingetikte woorden moeten in de naam staan. */
export const vanAuteur = (boeken, q) => { const w = norm(q).split(' ').filter(Boolean); return w.length ? boeken.filter(b => w.every(x => norm(b.auteurs).includes(x))) : []; };
