import { el, knop, kaart, mut, cover, meld, meervoud, veld, datumTekst } from '../ui.js';
import { bundel, leesjaar, naam, zetLees } from '../toestand.js';
import { verdeel } from '../periode.js';
import { staafkaart } from './grafiek.js';

export const balk = (deel, geheel) => el('div', { class: 'voortgang', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': geheel, 'aria-valuenow': Math.min(deel, geheel) }, el('i', { stijl: { width: `${Math.min(100, deel / geheel * 100)}%` } }));
const stand = { bereik: '1j', maat: 'aantal' };

/** Leesstatus, bladzijde, datum en score. Bewaart meteen en hertekent alleen zichzelf. */
export function leesKaart(ctx, id) {
  const vak = kaart(), zet = wat => { ctx.wijzig(t => zetLees(t, id, wat), true); teken(); };
  function teken() {
    const b = ctx.t.boeken.find(x => x.id === id), nu = b.gelezen ? 'ja' : b.pagina !== null ? 'bezig' : 'nee';
    const naar = { nee: { gelezen: false, gelezenOp: null, pagina: null }, bezig: { gelezen: false, gelezenOp: null, pagina: b.pagina ?? 0 }, ja: { gelezen: true, gelezenOp: ctx.vandaag(), pagina: null } };
    const pagina = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: b.pagina || '', placeholder: '0', onchange: () => {
      const s = pagina.value.trim(), n = s === '' ? 0 : /^\d{1,5}$/.test(s) ? Number(s) : NaN;
      if (Number.isNaN(n) || (b.paginas && n > b.paginas)) { meld(b.paginas ? `Vul een getal in van 0 tot ${b.paginas}.` : 'Vul een getal in.'); return; }
      zet({ pagina: n });
    } });
    const datum = el('input', { type: 'date', max: ctx.vandaag(), value: b.gelezenOp ?? '', onchange: () => { if (datum.value > ctx.vandaag()) { meld('Deze datum ligt in de toekomst.'); return; } zet({ gelezenOp: datum.value || null }); } });
    vak.replaceChildren(...[el('h3', {}, 'Lezen'),
      el('div', { class: 'seg', role: 'group', 'aria-label': 'Leesstatus' }, Object.entries({ nee: 'Niet gelezen', bezig: 'Bezig', ja: '✓ Gelezen' }).map(([k, t]) => knop(t, () => { if (k !== nu) zet(naar[k]); }, { 'aria-pressed': String(k === nu) }))),
      nu === 'bezig' && [veld(b.paginas ? `Op pagina (van ${b.paginas})` : 'Op pagina', pagina), b.paginas && b.pagina > 0 && balk(b.pagina, b.paginas)],
      nu === 'ja' && [veld('Uitgelezen op', datum), mut('Lang geleden gelezen? Maak de datum leeg, dan telt het niet mee in je leesoverzicht.')],
      nu !== 'nee' && el('div', { class: 'sterren', role: 'group', 'aria-label': 'Jouw score' }, [1, 2, 3, 4, 5].map(n => knop(n <= (b.score ?? 0) ? '★' : '☆', () => zet({ score: b.score === n ? null : n }), { 'aria-label': `${n} van 5 sterren`, 'aria-pressed': String(b.score === n) })))].flat().filter(Boolean));
  }
  teken();
  return vak;
}

export function tekenLezen(root, ctx) {
  const { t } = ctx, jaar = Number(ctx.vandaag().slice(0, 4)), dit = leesjaar(t.boeken, jaar), uniek = bundel(t.boeken).map(x => x.b);
  const bezig = uniek.filter(b => b.pagina !== null && !b.gelezen), uit = uniek.filter(b => b.gelezen), zonder = uit.filter(b => !b.gelezenOp).length;
  const doel = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Bv. 24', value: t.leesdoel ?? '', onchange: () => {
    const s = doel.value.trim();
    if (s !== '' && !/^[1-9]\d{0,3}$/.test(s)) { meld('Vul een aantal boeken in.'); return; }
    ctx.wijzig(x => { x.leesdoel = s === '' ? null : Number(s); }); meld(s === '' ? 'Leesdoel gewist.' : 'Leesdoel bewaard.');
  } });
  root.append(el('header', { class: 'hero' }, el('h1', {}, `Gelezen in ${jaar}`), el('div', { class: 'num' }, t.leesdoel ? `${dit.aantal} van ${t.leesdoel}` : String(dit.aantal)),
    el('p', {}, `${dit.aantal === 1 && !t.leesdoel ? 'boek' : 'boeken'} · ${dit.paginas.toLocaleString('nl-BE')} pagina's`),
    t.leesdoel && balk(dit.aantal, t.leesdoel), t.leesdoel && el('p', { class: 'betaald' }, dit.aantal >= t.leesdoel ? 'Doel gehaald!' : `Nog ${meervoud(t.leesdoel - dit.aantal, 'boek', 'boeken')} te gaan`)),
  kaart(el('h3', {}, 'Nu aan het lezen'), bezig.length ? bezig.map(b => knop([cover(b), el('span', {}, el('b', {}, naam(b)), el('small', {}, b.paginas ? `Pagina ${b.pagina} van ${b.paginas}` : `Pagina ${b.pagina}`), b.paginas && balk(b.pagina, b.paginas))], () => ctx.open(b.id), { class: 'boekrij' })) : mut('Open een boek en kies Bezig om bij te houden waar je zit.')),
  staafkaart({ titel: 'Uitgelezen', stand, woorden: ['in', 'met'], maten: { aantal: 'Boeken', som: "Pagina's" },
    data: bereik => verdeel(uit.filter(b => b.gelezenOp).map(b => ({ dag: b.gelezenOp, bedrag: b.paginas })), bereik, ctx.vandaag()),
    toonSom: n => `${n.toLocaleString('nl-BE')} pagina's`, asSom: n => n.toLocaleString('nl-BE'), kopSom: "Pagina's",
    leeg: 'Geen uitgelezen boeken in deze periode.', leegSom: "Van deze boeken is het aantal pagina's niet bekend.", zonder: n => `Van ${meervoud(n, 'boek', 'boeken')} is het aantal pagina's niet bekend.` }),
  kaart(el('h3', {}, `Leesdoel voor ${jaar}`), veld('Aantal boeken dit jaar', doel), zonder > 0 && mut(`${meervoud(zonder, 'gelezen boek heeft', 'gelezen boeken hebben')} geen datum en ${zonder === 1 ? 'telt' : 'tellen'} hier niet mee.`)));
}
