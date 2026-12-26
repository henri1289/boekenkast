import { el, knop, meld } from './ui.js';
import { norm } from './titel.js';
import { SLEUTEL, exporteer, fotosInGebruik, leeg, lees, wensDelen, wijzigBoek } from './toestand.js';
import { zoekBoek, zoekTitel } from './opzoek.js';
import { laadFotos } from './foto.js';
import { zoekPrijs } from './prijs.js';
import { zoekInfo } from './info.js';
import { stopScan, tekenScan } from './schermen/scan.js';
import { tekenLijst } from './schermen/lijst.js';
import { tekenBoek } from './schermen/boek.js';
import { tekenReeks } from './schermen/reeks.js';
import { tekenLezen } from './schermen/lezen.js';
import { pasToe } from './schermen/kleuren.js';
import { tekenMeer } from './schermen/meer.js';

const $ = id => document.getElementById(id);
const SCHERMEN = { Collectie: (r, c) => tekenLijst(r, c, 'collectie'), Scannen: tekenScan, Wishlist: (r, c) => tekenLijst(r, c, 'wishlist'), Lezen: tekenLezen, Meer: tekenMeer };
let scherm = 'Collectie', open = null, plek = 0, infoBezig = null;

const ctx = {
  t: leeg(), scan: null, titel: null, beschadigd: null, teken,
  vandaag() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  // sinds telt wijzigingen na de laatste back-up; een back-up zelf zet hem in fn weer op 0.
  wijzig(fn, stil) { ctx.t.sinds++; fn(ctx.t); bewaar(); if (!stil) teken(); },
  vervang(t) { ctx.t = t; ctx.scan = null; bewaar(); pasToe(t.kleuren); teken(); },
  ga(s) { scherm = s; open = null; if (s === 'Scannen') ctx.scan = ctx.titel = null; teken(); scrollTo(0, 0); },
  open(id) { if (id !== null) plek = scrollY; open = id; teken(); scrollTo(0, id === null ? plek : 0); },
  scanNu() { ctx.ga('Scannen'); $('start-scan').click(); },
  haal: url => fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' }),
  opScan: () => scherm === 'Scannen' && open === null,
  async zoek(code) {
    const r = await zoekBoek(code, ctx.haal);
    vulIn(code, r); return r;
  },
  /** Zoekt een waarde voor boeken die er nog geen hebben. Met opnieuw = true ook voor schattingen. */
  async vulPrijzen(opnieuw) {
    let n = 0;
    for (const { id } of ctx.t.boeken.filter(b => !b.zoeken && (b.bron === '' || (opnieuw && b.bron === 'schatting')))) {
      const b = ctx.t.boeken.find(x => x.id === id); if (!b || !b.titel && !b.code) continue;
      const p = await zoekPrijs(b, ctx.haal), nu = ctx.t.boeken.find(x => x.id === id);
      // Intussen zelf ingevuld? Dan niet overschrijven.
      if (!nu || nu.bron !== b.bron) continue;
      if (p.bron !== 'schatting') n++;
      if (p.waarde !== nu.waarde || p.bron !== nu.bron) { wijzigBoek(ctx.t, id, p); bewaar(); }
    }
    ververs();
    return n;
  },
  /** Zet ontbrekende delen op de wishlist en zoekt er daarna covers bij. */
  async wensDelen(voorbeeld, delen) {
    let nieuw = [];
    ctx.wijzig(t => { nieuw = wensDelen(t, voorbeeld, delen, ctx.vandaag()); });
    for (const w of nieuw) {
      const { lijst } = await zoekTitel(`${w.reeks} vol ${w.deel}`, ctx.haal), r = lijst.find(x => x.deel === w.deel && norm(x.reeks) === norm(w.reeks)), nu = ctx.t.boeken.find(x => x.id === w.id);
      if (r && nu && !nu.cover) { wijzigBoek(ctx.t, w.id, { cover: r.cover, werk: r.werk, paginas: nu.paginas ?? r.paginas, jaar: nu.jaar ?? r.jaar }); bewaar(); }
    }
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
  async vulExtra() { await Promise.all([ctx.vulPrijzen(), ctx.vulInfo()]); },
  async vulAan() {
    let n = 0;
    for (const code of new Set(ctx.t.boeken.filter(b => b.zoeken && b.code).map(b => b.code))) {
      const r = await ctx.zoek(code);
      if (r.status === 'gevonden') n++;
      if (r.status === 'offline' && !navigator.onLine) break;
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
  for (const b of wacht) wijzigBoek(ctx.t, b.id, { ...(r.boek ?? {}), ...(b.titel ? { titel: b.titel } : {}), zoeken: false });
  if (wacht.length) bewaar();
}

function bewaar() {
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
  if (typeof open === 'string' && open.startsWith('reeks:')) tekenReeks(root, ctx, open.slice(6)); else if (open !== null) tekenBoek(root, ctx, open); else SCHERMEN[scherm](root, ctx);
  $('nav').replaceChildren(...Object.keys(SCHERMEN).map(s => knop(s, () => ctx.ga(s), { 'aria-current': s === scherm && open === null ? 'page' : null })));
}

try { laad(); } catch { setTimeout(() => meld('Deze browser laat geen opslag toe. Je boeken worden niet bewaard.')); }
pasToe(ctx.t.kleuren);
teken();
// Alleen opruimen als de boekenlijst goed gelezen is, anders zouden foto's onterecht verdwijnen.
laadFotos(ctx.beschadigd || !ctx.t.boeken.length ? null : fotosInGebruik(ctx.t)).then(n => { if (n) ververs(); }).catch(() => {});
ctx.vulAan();
addEventListener('online', () => ctx.vulAan());
addEventListener('storage', e => { if (e.key === SLEUTEL && open === null) { laad(); pasToe(ctx.t.kleuren); teken(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && scherm === 'Scannen' && !ctx.scan && open === null) teken(); });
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
