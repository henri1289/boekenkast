import { el, knop, kaart, mut, euro, meervoud } from '../ui.js';
import { BEREIK, aankopen, asTop } from '../periode.js';

const stand = { bereik: '6m', maat: 'som' };
const stuks = n => meervoud(n, 'boek', 'boeken');

/** Staafgrafiek van aankopen. Tik op een staaf voor het bedrag van die dag of maand. */
export function grafiek(ctx) {
  const vak = kaart(), teken = () => vak.replaceChildren(...inhoud());
  const rij = (opties, sleutel, label) => el('div', { class: 'seg', role: 'group', 'aria-label': label }, Object.entries(opties).map(([k, t]) => knop(t, () => { stand[sleutel] = k; teken(); }, { 'aria-pressed': String(stand[sleutel] === k) })));
  function inhoud() {
    const { staven, som, aantal, zonder } = aankopen(ctx.t.boeken, stand.bereik, ctx.vandaag()), geld = stand.maat === 'som';
    const top = asTop(Math.max(...staven.map(s => s[stand.maat]))), as = n => (geld ? `€ ${n.toLocaleString('nl-BE')}` : n.toLocaleString('nl-BE'));
    const groot = el('b', { class: 'groot' }), klein = el('span', { class: 'mut' });
    const totaal = () => { groot.textContent = geld ? euro(som) : stuks(aantal); klein.textContent = geld ? `voor ${stuks(aantal - zonder)}` : `voor ${euro(som)}`; };
    let gekozen = null;
    const balken = staven.map(s => {
      const b = el('button', { type: 'button', class: 'balk', 'aria-label': `${s.naam}: ${euro(s.som)}, ${stuks(s.aantal)}`, onclick: () => {
        gekozen?.removeAttribute('aria-pressed');
        if (gekozen === b) { gekozen = null; totaal(); return; }
        gekozen = b; b.setAttribute('aria-pressed', 'true');
        groot.textContent = geld ? euro(s.som) : stuks(s.aantal); klein.textContent = `${s.naam}, ${geld ? stuks(s.aantal) : euro(s.som)}`;
      } }, s[stand.maat] > 0 && el('i', { stijl: { height: `${Math.max(2, s[stand.maat] / top * 100)}%` } }));
      return b;
    });
    totaal();
    // Bij veel staven alleen enkele labels, zodat ze niet over elkaar vallen.
    const stap = Math.ceil(staven.length / 6), labels = staven.length <= 12 ? staven.map(s => s.kort) : [staven[0].kort, staven[Math.floor(staven.length / 2)].kort, staven.at(-1).kort];
    const druk = staven.length > 6 && staven.length <= 12;
    return [el('div', { class: 'grafkop' }, el('h3', {}, 'Bijgekocht'), rij({ som: 'Kosten', aantal: 'Aantal' }, 'maat', 'Wat tonen')), rij(BEREIK, 'bereik', 'Periode'), el('p', { class: 'aflees', 'aria-live': 'polite' }, groot, ' ', klein),
      top ? [el('div', { class: 'plot' }, el('span', { class: 'lijn', stijl: { bottom: '100%' } }, as(top)), top % 2 === 0 || geld ? el('span', { class: 'lijn', stijl: { bottom: '50%' } }, as(top / 2)) : null, el('div', { class: 'balken' }, balken)),
        el('div', { class: `xas${staven.length > 12 ? ' ruim' : ''}`, 'aria-hidden': 'true' }, labels.map((l, i) => el('span', {}, druk && i % stap !== (staven.length - 1) % stap ? '' : l)))]
        : mut(aantal && geld ? 'Vul bij je boeken in wat je betaalde om je kosten te zien.' : 'Geen aankopen in deze periode.'),
      geld && zonder > 0 && top > 0 && mut(`${stuks(zonder)} zonder betaalde prijs, niet meegeteld in het bedrag.`),
      top > 0 && el('details', {}, el('summary', {}, 'Bekijk als tabel'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Periode'), el('th', {}, 'Kosten'), el('th', {}, 'Boeken'))), el('tbody', {}, staven.filter(s => s.aantal).map(s => el('tr', {}, el('td', {}, s.naam), el('td', {}, euro(s.som)), el('td', {}, String(s.aantal)))))))].flat().filter(Boolean);
  }
  teken();
  return vak;
}
