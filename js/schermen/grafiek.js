import { el, knop, kaart, mut, euro, meervoud } from '../ui.js';
import { BEREIK, aankopen, asTop } from '../periode.js';

const stuks = n => meervoud(n, 'boek', 'boeken');

/** Staafgrafiek per periode, in aantal boeken of in een som (euro, pagina's). Tik op een staaf voor die periode. */
export function staafkaart({ titel, stand, maten, data, toonSom, asSom, kopSom, leeg, leegSom, zonder: zonderTekst, woorden = ['voor', 'voor'] }) {
  const vak = kaart(), teken = () => vak.replaceChildren(...inhoud());
  const rij = (opties, sleutel, label) => el('div', { class: 'seg', role: 'group', 'aria-label': label }, Object.entries(opties).map(([k, t]) => knop(t, () => { stand[sleutel] = k; teken(); }, { 'aria-pressed': String(stand[sleutel] === k) })));
  function inhoud() {
    const { staven, som, aantal, zonder } = data(stand.bereik), opSom = stand.maat === 'som';
    const top = asTop(Math.max(...staven.map(s => s[stand.maat]))), as = n => (opSom ? asSom(n) : n.toLocaleString('nl-BE'));
    const groot = el('b', { class: 'groot' }), klein = el('span', { class: 'mut' });
    const totaal = () => { groot.textContent = opSom ? toonSom(som) : stuks(aantal); klein.textContent = opSom ? `${woorden[0]} ${stuks(aantal - zonder)}` : `${woorden[1]} ${toonSom(som)}`; };
    let gekozen = null;
    const balken = staven.map(s => {
      const b = el('button', { type: 'button', class: 'balk', 'aria-label': `${s.naam}: ${toonSom(s.som)}, ${stuks(s.aantal)}`, onclick: () => {
        gekozen?.removeAttribute('aria-pressed');
        if (gekozen === b) { gekozen = null; totaal(); return; }
        gekozen = b; b.setAttribute('aria-pressed', 'true');
        groot.textContent = opSom ? toonSom(s.som) : stuks(s.aantal); klein.textContent = `${s.naam}, ${opSom ? stuks(s.aantal) : toonSom(s.som)}`;
      } }, s[stand.maat] > 0 && el('i', { stijl: { height: `${Math.max(2, s[stand.maat] / top * 100)}%` } }));
      return b;
    });
    totaal();
    // Bij veel staven alleen enkele labels, zodat ze niet over elkaar vallen.
    const stap = Math.ceil(staven.length / 6), labels = staven.length <= 12 ? staven.map(s => s.kort) : [staven[0].kort, staven[Math.floor(staven.length / 2)].kort, staven.at(-1).kort];
    const druk = staven.length > 6 && staven.length <= 12;
    return [el('div', { class: 'grafkop' }, el('h3', {}, titel), rij(maten, 'maat', 'Wat tonen')), rij(BEREIK, 'bereik', 'Periode'), el('p', { class: 'aflees', 'aria-live': 'polite' }, groot, ' ', klein),
      top ? [el('div', { class: 'plot' }, el('span', { class: 'lijn', stijl: { bottom: '100%' } }, as(top)), top % 2 === 0 || opSom ? el('span', { class: 'lijn', stijl: { bottom: '50%' } }, as(top / 2)) : null, el('div', { class: 'balken' }, balken)),
        el('div', { class: `xas${staven.length > 12 ? ' ruim' : ''}`, 'aria-hidden': 'true' }, labels.map((l, i) => el('span', {}, druk && i % stap !== (staven.length - 1) % stap ? '' : l)))]
        : mut(aantal && opSom ? leegSom : leeg),
      opSom && zonder > 0 && top > 0 && mut(zonderTekst(zonder)),
      top > 0 && el('details', {}, el('summary', {}, 'Bekijk als tabel'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Periode'), el('th', {}, kopSom), el('th', {}, 'Boeken'))), el('tbody', {}, staven.filter(s => s.aantal).map(s => el('tr', {}, el('td', {}, s.naam), el('td', {}, toonSom(s.som)), el('td', {}, String(s.aantal)))))))].flat().filter(Boolean);
  }
  teken();
  return vak;
}

const stand = { bereik: '6m', maat: 'som' };
export const grafiek = ctx => staafkaart({ titel: 'Bijgekocht', stand, maten: { som: 'Kosten', aantal: 'Aantal' }, data: bereik => aankopen(ctx.t.boeken, bereik, ctx.vandaag()),
  toonSom: euro, asSom: n => `€ ${n.toLocaleString('nl-BE')}`, kopSom: 'Kosten', leeg: 'Geen aankopen in deze periode.', leegSom: 'Vul bij je boeken in wat je betaalde om je kosten te zien.',
  zonder: n => `${stuks(n)} zonder betaalde prijs, niet meegeteld in het bedrag.` });
