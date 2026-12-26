import { el, geefBestand, knop, meld } from '../ui.js';
import { alleFotos } from '../foto.js';
import { backupNodig, maakBestand } from '../toestand.js';

export async function maakBackup(ctx) {
  const dag = ctx.vandaag();
  if (!await geefBestand(`boekenkast-${dag}.json`, maakBestand({ ...ctx.t, laatsteBackup: dag, sinds: 0 }, alleFotos()), 'application/json')) return;
  ctx.wijzig(x => { x.laatsteBackup = dag; x.sinds = 0; });
  meld('Back-up gemaakt. Bewaar het bestand in Bestanden of iCloud.');
}

/** Herinnering bovenaan je collectie, of null als er geen nodig is. */
export function herinnering(ctx) {
  const reden = backupNodig(ctx.t, ctx.vandaag());
  if (!reden) return null;
  return el('section', { class: 'card let' }, el('h3', {}, 'Tijd voor een back-up'),
    el('p', { class: 'mut' }, reden === 'nooit' ? 'Je boeken staan alleen op dit toestel en je hebt nog geen back-up.' : `Je laatste back-up is ${reden} dagen oud en er is sindsdien iets veranderd.`),
    el('div', { class: 'twee' }, knop('Back-up maken', () => maakBackup(ctx), { class: 'hoofd' }),
      knop('Later', () => { const d = new Date(`${ctx.vandaag()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 7); ctx.wijzig(t => { t.stilTot = d.toISOString().slice(0, 10); }); }, { class: 'link' })));
}
