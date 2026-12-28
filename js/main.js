import { el, knop, meld } from './ui.js';
import { SLEUTEL, exporteer, fotosInGebruik, leeg, lees, verwerkReeksen, wensDelen, wijzigBoek, zelfdeReeks } from './toestand.js';
import { zoekBoek } from './opzoek.js';
import { isNederlands } from './kb.js';
import { laadFotos } from './foto.js';
import { zoekReeksen } from './inventaire.js';
import { zoekPrijs } from './prijs.js';
import { zoekInfo } from './info.js';
import { startZoek } from './schermen/zoektitel.js';
import { stopScan, tekenScan } from './schermen/scan.js';
import { tekenLijst } from './schermen/lijst.js';
import { tekenBoek } from './schermen/boek.js';
import { zoekDelen } from './delen.js';
import { taalVanReeks, tekenReeks } from './schermen/reeks.js';
import { tekenLezen } from './schermen/lezen.js';
import { inpakken } from './vriend.js';
import { deelKast, haalKast, haalKopers, haalVolgers, ik, meldVolgen } from './online.js';
import { nieuws } from './schermen/volgers.js';
import { tekenVriend, tekenVriendboek, tekenVrienden } from './schermen/vrienden.js';
import { pasToe } from './schermen/kleuren.js';
import { tekenMeer } from './schermen/meer.js';

const $ = id => document.getElementById(id);
const SCHERMEN = { Collectie: (r, c) => tekenLijst(r, c, 'collectie'), Scannen: tekenScan, Wishlist: (r, c) => tekenLijst(r, c, 'wishlist'), Lezen: tekenLezen, Meer: tekenMeer };
let scherm = 'Collectie', open = null, vorige = [], infoBezig = null, reeksBezig = null, prijsBezig = null, deelKlok = 0;
const opgehaald = new Map();

const ctx = {
  t: leeg(), scan: null, titel: null, beschadigd: null, teken,
  vandaag() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  // sinds telt wijzigingen na de laatste back-up; een back-up zelf zet hem in fn weer op 0.
  wijzig(fn, stil) { ctx.t.sinds++; fn(ctx.t); bewaar(); if (!stil) teken(); },
  vervang(t) { ctx.t = t; ctx.scan = null; vorige = []; bewaar(); pasToe(t.kleuren); teken(); },
  /** Onthoudt het huidige scherm met zoekresultaten en scrollplaats, zodat Terug er precies naar terugkeert. */
  onthoud() { vorige.push({ scherm, open, scan: ctx.scan, titel: ctx.titel, y: scrollY }); if (vorige.length > 40) vorige.shift(); },
  /** Gaat een stap terug. Schermen van een boek dat intussen verwijderd is, worden overgeslagen. */
  terug() {
    const bestaat = id => ctx.t.boeken.some(b => b.id === id);
    let v; do v = vorige.pop(); while (v && ((typeof v.open === 'number' && !bestaat(v.open)) || (v.scan?.id && !bestaat(v.scan.id))));
    if (v) { scherm = v.scherm; open = v.open; ctx.scan = v.scan; ctx.titel = v.titel; } else open = null;
    teken(); scrollTo(0, v?.y ?? 0);
  },
  vanResultaten: () => !!vorige.at(-1)?.titel && vorige.at(-1).open === null && !vorige.at(-1).scan,
  naarScanscherm: () => { const v = vorige.at(-1); return !v || (v.scherm === 'Scannen' && v.open === null && !v.scan && !v.titel); },
  ga(s) { vorige = []; scherm = s; open = null; if (s === 'Scannen') ctx.scan = ctx.titel = null; teken(); scrollTo(0, 0); },
  open(id) { if (id === null) { ctx.terug(); return; } ctx.onthoud(); open = id; teken(); scrollTo(0, 0); },
  naarAuteur(a) { ctx.onthoud(); scherm = 'Scannen'; open = null; ctx.scan = null; startZoek(ctx, a, 'auteur', false); },
  isOpen: id => open === id,
  /** Hoogstens een keer per minuut dezelfde kast ophalen. */
  netOpgehaald(code) { const nu = Date.now(), net = nu - (opgehaald.get(code) ?? 0) < 60000; if (!net) opgehaald.set(code, nu); return net; },
  deelStraks() { if (!ik.code) return; clearTimeout(deelKlok); deelKlok = setTimeout(() => deelKast(inpakken(ctx.t)).catch(() => {}), 4000); },
  async haalVrienden() { for (const v of ctx.t.vrienden) try { if (ctx.netOpgehaald(v.code)) continue; await haalKast(v.code); await haalKopers(v.code); } catch { opgehaald.delete(v.code); } },
  meldVolgen: () => meldVolgen(() => ctx.t.vrienden.map(v => v.code)),
  /** Kijkt of iemand je nieuw volgt. Geeft true als er iets opgehaald is. */
  async haalVolgers() { if (!ik.code || ctx.netOpgehaald('volgers')) return false; try { await haalVolgers(); return true; } catch { opgehaald.delete('volgers'); return false; } },
  async kijkVolgers() { const voor = nieuws(ctx).length; if (await ctx.haalVolgers() && nieuws(ctx).length !== voor) { ververs(); tekenNav(); } },
  scanNu() { ctx.ga('Scannen'); $('start-scan').click(); },
  haal: url => fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' }),
  opScan: () => scherm === 'Scannen' && open === null,
  async zoek(code) {
    const r = await zoekBoek(code, ctx.haal);
    vulIn(code, r); return r;
  },
  /** Zoekt een waarde voor boeken die er nog geen hebben. Met opnieuw = true ook voor schattingen. */
  vulPrijzen(opnieuw) {
    return prijsBezig ??= (async () => {
      let n = 0; const gehad = new Set(), kies = b => !gehad.has(b.id) && !b.zoeken && (b.titel || b.code) && (b.bron === '' || (opnieuw && b.bron === 'schatting'));
      for (let b; (b = ctx.t.boeken.find(kies));) {
        gehad.add(b.id);
        const p = await zoekPrijs(b, ctx.haal), nu = ctx.t.boeken.find(x => x.id === b.id);
        // Intussen zelf ingevuld? Dan niet overschrijven.
        if (!nu || nu.bron !== b.bron) continue;
        if (p.bron && p.bron !== 'schatting') n++;
        if (p.waarde !== nu.waarde || p.bron !== nu.bron) { wijzigBoek(ctx.t, b.id, p); bewaar(); }
        if (gehad.size % 5 === 0) ververs();
      }
      ververs();
      return n;
    })().finally(() => { prijsBezig = null; });
  },
  /** Zet ontbrekende delen op de wishlist en zoekt er daarna covers bij. */
  async wensDelen(voorbeeld, delen) {
    let nieuw = [];
    ctx.wijzig(t => { nieuw = wensDelen(t, voorbeeld, delen, ctx.vandaag()); });
    // Zoek de echte titels en covers erbij: deel 5 van Discworld heet Sourcery, niet "Discworld 5".
    const leden = ctx.t.boeken.filter(x => zelfdeReeks(x.reeks, voorbeeld.reeks) && !nieuw.some(n => n.id === x.id)), haal = url => fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit' });
    const r = await zoekDelen({ naam: voorbeeld.reeks, reeksId: leden.find(x => x.reeksId)?.reeksId ?? '', titels: leden.map(x => x.titel), auteurs: voorbeeld.auteurs, bezit: new Set(leden.map(x => x.deel)), taal: taalVanReeks(leden), soort: voorbeeld.soort }, haal).catch(() => ({ delen: [] }));
    for (const w of nieuw) {
      const d = r.delen.find(x => x.deel === w.deel), nu = ctx.t.boeken.find(x => x.id === w.id);
      if (d && nu && nu.titel === w.titel) wijzigBoek(ctx.t, w.id, { titel: d.titel, auteurs: d.auteurs, cover: d.cover, werk: d.werk, reeksNa: true });
    }
    bewaar();
    await ctx.vulExtra();
  },
  /** Haalt samenvatting, bladzijden en jaar op en vult alleen lege velden. */
  vulInfo() {
    return infoBezig ??= (async () => {
      const gehad = new Set();
      for (let b; (b = ctx.t.boeken.find(x => !x.info && !x.zoeken && !gehad.has(x.id)));) {
        gehad.add(b.id);
        const { klaar, ...i } = await zoekInfo(b, ctx.haal), nu = ctx.t.boeken.find(x => x.id === b.id);
        if (!nu || (nu.code !== b.code)) continue;
        wijzigBoek(ctx.t, b.id, { info: klaar, synopsis: nu.synopsis || i.synopsis, paginas: nu.paginas ?? i.paginas, jaar: nu.jaar ?? i.jaar }); bewaar();
        if (!klaar && !navigator.onLine) break;
      }
    })().finally(() => { infoBezig = null; });
  },
  /** Kijkt reeksen en ontbrekende covers na bij Inventaire. Geeft het aantal gewijzigde boeken, of null zonder internet. */
  vulReeksen() {
    return reeksBezig ??= (async () => {
      const wacht = ctx.t.boeken.filter(b => !b.reeksNa && !b.zoeken && b.titel);
      if (!wacht.length) return 0;
      // Per 20 boeken. Valt het internet weg, dan telt wat al gevonden is; de rest volgt bij de volgende keer openen.
      const gevonden = new Map(), haal = url => fetch(url, { signal: AbortSignal.timeout(25000), credentials: 'omit' });
      let af = true;
      for (let i = 0; i < wacht.length && af; i += 20) {
        try { for (const [id, g] of await zoekReeksen(wacht.slice(i, i + 20), haal)) gevonden.set(id, g); } catch { af = false; }
      }
      // Onbekende boeken pas afvinken als alles nagekeken is: misschien verhuizen ze nog mee met hun reeks.
      if (!af) for (const [id, g] of gevonden) if (!g.reeks) gevonden.delete(id);
      const n = verwerkReeksen(ctx.t, gevonden);
      if (n) ctx.t.sinds++;
      bewaar(); ververs();
      return af || n ? n : null;
    })().catch(() => null).finally(() => { reeksBezig = null; });
  },
  async vulExtra() { await Promise.all([ctx.vulPrijzen(), ctx.vulInfo(), ctx.vulReeksen()]); },
  async vulAan() {
    let n = 0;
    for (const code of new Set(ctx.t.boeken.filter(b => b.zoeken && b.code).map(b => b.code))) {
      const r = await ctx.zoek(code);
      if (r.status === 'gevonden') n++;
      if (r.status === 'offline' && !navigator.onLine) break;
    }
    // Nederlandstalige boeken die vroeger niet gevonden werden: alleen lege velden aanvullen.
    for (const b of ctx.t.boeken.filter(x => !x.zoeken && !x.auteurs && isNederlands(x.code)).slice(0, 10)) {
      const { boek } = await zoekBoek(b.code, ctx.haal); if (!boek?.auteurs) continue;
      for (const nu of ctx.t.boeken.filter(x => x.code === b.code && !x.auteurs)) wijzigBoek(ctx.t, nu.id, { auteurs: boek.auteurs, titel: nu.titel || boek.titel, uitgever: nu.uitgever || boek.uitgever, cover: nu.cover || boek.cover, paginas: nu.paginas ?? boek.paginas, jaar: nu.jaar ?? boek.jaar, synopsis: nu.synopsis || boek.synopsis, reeksNa: nu.reeksNa && !!nu.reeks });
      bewaar(); ververs(); n++;
    }
    await ctx.vulExtra();
    return n;
  },
};

/** Hertekent na werk op de achtergrond, maar nooit terwijl iemand typt of scant. */
function ververs() { if (open === null && scherm !== 'Scannen' && !document.activeElement?.matches('input')) { const y = scrollY; teken(); scrollTo(0, y); } }

/** Vult boeken aan die eerder zonder gegevens bewaard zijn. */
function vulIn(code, r) {
  if (r.status === 'offline') return;
  const wacht = ctx.t.boeken.filter(b => b.zoeken && b.code === code);
  for (const b of wacht) wijzigBoek(ctx.t, b.id, { ...(r.boek ?? {}), ...(b.titel ? { titel: b.titel } : {}), ...(b.auteurs ? { auteurs: b.auteurs } : {}), zoeken: false });
  if (wacht.length) bewaar();
}

function bewaar() {
  ctx.deelStraks();
  try { localStorage.setItem(SLEUTEL, exporteer(ctx.t)); } catch { setTimeout(() => meld('Bewaren lukt niet: de opslag is vol of geblokkeerd. Maak nu een back-up bij Meer.')); }
}
function laad() {
  const s = localStorage.getItem(SLEUTEL);
  ctx.beschadigd = localStorage.getItem(`${SLEUTEL}-beschadigd`);
  if (s === null) return;
  try { ctx.t = lees(s); } catch { ctx.beschadigd = s; try { localStorage.setItem(`${SLEUTEL}-beschadigd`, s); } catch { /* geen plaats */ } ctx.t = leeg(); setTimeout(() => meld('Je gegevens waren onleesbaar. Kijk bij Meer.')); }
}

function teken() {
  stopScan();
  const root = $('app'); root.replaceChildren();
  if (open === 'vrienden') tekenVrienden(root, ctx); else if (typeof open === 'string' && open.startsWith('vriend:')) tekenVriend(root, ctx, open.slice(7)); else if (typeof open === 'string' && open.startsWith('vriendboek:')) tekenVriendboek(root, ctx, Number(open.slice(11))); else if (typeof open === 'string' && open.startsWith('reeks:')) tekenReeks(root, ctx, open.slice(6)); else if (open !== null) tekenBoek(root, ctx, open); else SCHERMEN[scherm](root, ctx);
  tekenNav();
}
function tekenNav() {
  const n = nieuws(ctx).length;
  $('nav').replaceChildren(...Object.keys(SCHERMEN).map(s => knop(s === 'Meer' && n ? [s, el('span', { class: 'teller', 'aria-label': n === 1 ? '1 nieuwe volger' : `${n} nieuwe volgers` }, String(n))] : s, () => ctx.ga(s), { 'aria-current': s === scherm && open === null ? 'page' : null })));
}

try { laad(); } catch { setTimeout(() => meld('Deze browser laat geen opslag toe. Je boeken worden niet bewaard.')); }
pasToe(ctx.t.kleuren);
teken();
// Alleen opruimen als de boekenlijst goed gelezen is, anders zouden foto's onterecht verdwijnen.
laadFotos(ctx.beschadigd || !ctx.t.boeken.length ? null : fotosInGebruik(ctx.t)).then(n => { if (n) ververs(); }).catch(() => {});
ctx.vulAan();
ctx.deelStraks();
ctx.haalVrienden();
ctx.meldVolgen();
ctx.kijkVolgers();
ctx.vulReeksen().then(n => { if (n) meld(`Reeksen nagekeken: ${n} ${n === 1 ? 'boek' : 'boeken'} aangepast.`); });
addEventListener('online', () => { ctx.vulAan(); ctx.deelStraks(); ctx.haalVrienden(); ctx.meldVolgen(); ctx.kijkVolgers(); });
addEventListener('storage', e => { if (e.key === SLEUTEL && open === null) { laad(); pasToe(ctx.t.kleuren); teken(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && scherm === 'Scannen' && !ctx.scan && open === null) teken(); });
// Een app op het beginscherm wordt vaak niet opnieuw gestart: ook bij terugkomen kijken.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { ctx.meldVolgen(); ctx.kijkVolgers(); } });
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  let nieuw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (nieuw) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const toon = () => { if (reg.waiting && navigator.serviceWorker.controller) $('balk').replaceChildren(el('span', {}, 'Er is een nieuwe versie.'), knop('Vernieuwen', () => { nieuw = true; reg.waiting.postMessage('vernieuw'); })); };
    toon();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') toon(); }); });
  }).catch(() => {});
}
