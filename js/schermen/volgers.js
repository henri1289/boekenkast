import { el, kaart, knop, meld, mut } from '../ui.js';
import { volgNieuws } from '../vriend.js';
import { haalKast, haalKopers, ik, volgers, zetGezien } from '../online.js';

export const bol = naam => el('span', { class: 'bol', 'aria-hidden': 'true' }, [...naam][0]?.toUpperCase() ?? '?');
export const nieuws = ctx => volgNieuws(volgers(), ik.gezien, ctx.t.vrienden.map(v => v.code));

/** Voegt iemand toe en laat die persoon weten dat je volgt. Geeft de kast terug, of null als die niet bestaat. */
export async function volg(ctx, code) {
  const v = await haalKast(code); if (!v) return null;
  if (!ctx.t.vrienden.some(x => x.code === code)) ctx.wijzig(t => { t.vrienden.push({ code, naam: v.naam }); }, true);
  zetGezien(volgers().filter(x => x.code === code));
  haalKopers(code).catch(() => {}); ctx.meldVolgen(); return v;
}
/** Knop om iemand terug te volgen. */
export const volgTerug = (ctx, x) => knop('Volg terug', async e => {
  const k = e.currentTarget; k.disabled = true;
  try { const v = await volg(ctx, x.code); if (v) { ctx.teken(); meld(`Jij en ${v.naam} zijn nu vrienden.`); } else meld(`${x.naam} deelt nu geen kast.`); } catch { meld('Geen verbinding. Probeer het opnieuw als je internet hebt.'); } finally { k.disabled = false; }
}, { class: 'link', 'aria-label': `${x.naam} terugvolgen` });

/** Berichtje over nieuwe volgers, of null als er niets nieuws is. */
export function volgKaart(ctx) {
  const l = nieuws(ctx); if (!l.length) return null;
  const klaar = x => { zetGezien([x]); ctx.teken(); };
  return kaart(el('h3', {}, l.length === 1 ? 'Nieuwe volger' : `${l.length} nieuwe volgers`), l.map(x => el('div', { class: 'volger' }, bol(x.naam), el('div', {}, el('b', {}, x.soort === 'vriend' ? `${x.naam} volgt jou nu ook` : `${x.naam} volgt jou`),
    mut(x.soort === 'vriend' ? 'Jullie zijn nu vrienden en zien elkaars boeken.' : x.soort === 'volg' ? 'Volg terug om ook die boeken te zien.' : `${x.naam} deelt zelf nog geen boeken, dus terugvolgen kan nog niet.`),
    el('div', { class: 'acties' }, x.soort === 'volg' && volgTerug(ctx, x), knop(x.soort === 'volg' ? 'Later' : 'Oké', () => klaar(x), { class: x.soort === 'volg' ? 'stil' : 'link' }))))));
}
