import { el, geefBestand, knop, kaart, mut, meld, bevestigKnop, datumTekst, meervoud } from '../ui.js';
import { kleurKaart } from './kleuren.js';
import { nieuws } from './volgers.js';
import { maakBackup } from './backup.js';
import { bewaarFotos } from '../foto.js';
import { lees, leesFotos, reeksenTerug, wijzigBoek } from '../toestand.js';

export function tekenMeer(root, ctx) {
  const { t } = ctx, plek = el('div'), wacht = t.boeken.filter(b => b.zoeken).length;
  const bestand = el('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    if (!bestand.files[0]) return;
    let n, fotos; try { const json = await bestand.files[0].text(); n = lees(json); fotos = leesFotos(json); } catch { plek.replaceChildren(el('p', { class: 'fout' }, 'Dit is geen geldige back-up van Boekenkast.')); return; }
    plek.replaceChildren(el('p', {}, `Deze back-up heeft ${meervoud(n.boeken.length, 'boek', 'boeken')}. Terugzetten vervangt alles wat nu in de app staat (${meervoud(t.boeken.length, 'boek', 'boeken')}).`),
      bevestigKnop('Back-up terugzetten', async () => { let ok = true; try { await bewaarFotos(fotos); } catch { ok = false; } ctx.vervang(n); meld(ok ? 'Je back-up staat terug.' : 'Je boeken staan terug, maar je eigen coverfoto\'s bewaren lukte niet.'); }, { class: 'link' }));
  } });
  root.append(...[el('h1', {}, 'Meer'),
    kaart(el('h3', {}, 'Vrienden'), mut('Deel je kast met een code, en zie welke delen je vrienden nog missen.'), nieuws(ctx).length > 0 && el('p', {}, el('span', { class: 'merk heb' }, meervoud(nieuws(ctx).length, 'nieuwe volger', 'nieuwe volgers'))), knop(t.vrienden.length ? `Vrienden (${t.vrienden.length})` : 'Vrienden', () => ctx.open('vrienden'), { class: 'hoofd' })),
    kaart(el('h3', {}, 'Back-up'), mut(t.laatsteBackup ? `Laatste back-up: ${datumTekst(t.laatsteBackup)}.` : 'Nog geen back-up gemaakt.', ' Je boeken staan alleen op dit toestel. Verwijder je de app zonder back-up, dan ben je ze kwijt. De app herinnert je na 30 dagen.'),
      knop('Back-up maken', () => maakBackup(ctx), { class: 'hoofd' }), el('label', { class: 'link bestand' }, 'Back-up terugzetten', bestand), plek),
    kleurKaart(ctx),
    kaart(el('h3', {}, 'Reeksen'), mut('De app zoekt reeksen en deelnummers op bij Inventaire en Wikidata. Kies je daarna zelf een reeks, dan blijft jouw keuze staan.'),
      bevestigKnop('Alles opnieuw laten nakijken', async () => { ctx.wijzig(x => { for (const b of x.boeken) wijzigBoek(x, b.id, { reeksNa: false, reeksId: '' }); }, true); meld('Reeksen nakijken…'); const n = await ctx.vulReeksen(); ctx.teken(); meld(n === null ? 'Dat lukt nu niet. De app probeert het later opnieuw.' : n ? `${meervoud(n, 'boek', 'boeken')} aangepast.` : 'Alles klopte al.'); }, { class: 'link' }),
      t.boeken.some(b => b.vorig) && bevestigKnop('Mijn vorige reeksen terugzetten', () => { ctx.wijzig(reeksenTerug); meld('Je vorige reeksen staan terug.'); }, { class: 'link' })),
    ctx.beschadigd && kaart(el('h3', {}, 'Oude gegevens onleesbaar'), mut('De app kon je vorige gegevens niet lezen. Ze zijn apart bewaard.'), knop('Bestand delen', () => geefBestand('boekenkast-onleesbaar.txt', ctx.beschadigd, 'text/plain'), { class: 'link' })),
    wacht > 0 && kaart(el('h3', {}, 'Nog op te zoeken'), mut(`${meervoud(wacht, 'boek wacht', 'boeken wachten')} op gegevens. Dat gebeurt vanzelf als je internet hebt.`), knop('Nu opzoeken', async () => { meld('Bezig met opzoeken…'); const n = await ctx.vulAan(); meld(n ? `${meervoud(n, 'boek', 'boeken')} aangevuld.` : 'Er is niets nieuws gevonden.'); }, { class: 'link' })),
    kaart(el('h3', {}, 'Waarde van je boeken'), mut('De app zoekt de echte nieuwprijs bij Better World Books (via Open Library, omgerekend uit dollar) en bij Franse boeken de prijs van de Franse nationale bibliotheek. Is er geen nieuwprijs, dan de tweedehandsprijs. Lukt dat ook niet, dan een ruwe schatting, herkenbaar aan "ca.". In een Belgische winkel kan de prijs verschillen. Wat je zelf invult, blijft altijd staan.'),
      knop('Schattingen opnieuw opzoeken', async e => { const k = e.target; k.disabled = true; k.textContent = 'Bezig…'; const n = await ctx.vulPrijzen(true); meld(n ? `${meervoud(n, 'prijs', 'prijzen')} gevonden.` : 'Er zijn geen nieuwe prijzen gevonden.'); k.disabled = false; k.textContent = 'Schattingen opnieuw opzoeken'; }, { class: 'link' })),
    kaart(el('h3', {}, 'Privacy'), mut('Je lijsten blijven op dit toestel, tenzij je bij Vrienden zelf je kast deelt. Dan staan je titels, reeksen, covers en wishlist op een server van Google in België, leesbaar voor wie je code heeft. Voeg je iemand toe, dan ziet die persoon je naam en, als je zelf deelt, je code. Alleen de barcode of de titel die je zoekt, gaat naar Open Library, Inventaire, Wikidata, openBD, de Franse nationale bibliotheek, Apple of Google Books om het boek en de prijs op te zoeken. De dollarkoers komt van Frankfurter. Camerabeelden worden niet bewaard of verstuurd.'))].filter(Boolean));
}
