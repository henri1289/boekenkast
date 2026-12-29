import { el, knop, kaart, mut, cover, meld, veld, prijsVeld, leesPrijs, meervoud, euro, waardeTekst } from '../ui.js';
import { leesCode, isIsbn } from '../isbn.js';
import { BRONNAAM, zoekPrijs } from '../prijs.js';
import { andereUitgave, koop, naam, voegExemplaar, voegToe, wijzigBoek, zoekCode } from '../toestand.js';
import { tekenTitels, titelVeld } from './zoektitel.js';
import { vriendenKaart } from './vrienden.js';
import { leesFoto, startCamera } from '../camera.js';
import { zoekBijBarcode } from '../opzoek.js';

let stop = null, beurt = 0, langer = false;
export function stopScan() { beurt++; stop?.(); stop = null; }

function verwerk(ctx, code) {
  stopScan();
  navigator.vibrate?.(60);
  const { status } = zoekCode(ctx.t, code);
  if (ctx.titel) ctx.onthoud();
  ctx.titel = null;
  ctx.scan = { code, bezig: false, uitslag: null, titel: '', auteurs: '', prijs: '', waarde: null, waardeVeld: null };
  if (status === 'nieuw' && isIsbn(code)) {
    const s = ctx.scan; s.bezig = true;
    ctx.zoek(code).then(async r => {
      s.bezig = false; s.uitslag = r;
      if (ctx.scan === s && ctx.opScan()) ctx.teken();
      if (r.boek && !s.net) zoekWaarde(ctx, s);
    });
  }
  ctx.teken();
}

async function zoekWaarde(ctx, s) {
  const voor = s.uitslag, w = await zoekPrijs({ ...voor.boek, code: s.code }, ctx.haal);
  // Intussen een ander boek gekozen? Dan hoort deze waarde daar niet bij.
  if (s.uitslag !== voor) return;
  s.waarde = w;
  // Alleen de tekst bijwerken: opnieuw tekenen zou het toetsenbord sluiten.
  if (s.waardeVeld) s.waardeVeld.textContent = waardeZin(s);
}

/** Een boek gekozen uit de zoekresultaten: zelfde scherm als na een scan, maar zonder barcode. */
function kiesTitel(ctx, boek) {
  ctx.onthoud();
  ctx.scan = { code: null, bezig: false, uitslag: { status: 'gevonden', boek }, titel: '', prijs: '', waarde: null, waardeVeld: null };
  ctx.teken(); scrollTo(0, 0);
  zoekWaarde(ctx, ctx.scan);
}

/** Onbekende barcode, vaak een nieuwe uitgave: zoek het boek op titel en koppel het aan deze barcode. */
function opTitel(ctx, s) {
  const herteken = () => { if (ctx.scan === s && ctx.opScan() && !s.net) { const y = scrollY; ctx.teken(); scrollTo(0, y); } };
  document.activeElement?.blur(); const z = s.titels = { bezig: true, status: '', lijst: [] }; herteken();
  zoekBijBarcode(s.titel, s.auteurs, ctx.haal).then(r => { if (s.titels !== z) return; Object.assign(z, r, { bezig: false }); herteken(); });
}
function kiesBij(ctx, s, boek) { s.eerst = s.uitslag; s.uitslag = { status: 'gevonden', boek }; s.waarde = null; ctx.teken(); scrollTo(0, 0); zoekWaarde(ctx, s); }
const titelResultaten = (ctx, s) => { const z = s.titels; return !z ? null : z.bezig ? el('p', { class: 'laadt', role: 'status' }, 'Zoeken…')
  : z.lijst.length ? [el('h3', { class: 'tussen' }, 'Tik op jouw boek'), z.lijst.map(b => knop([cover(b), el('span', {}, el('b', {}, naam(b)), b.auteurs && el('small', {}, b.auteurs))], () => kiesBij(ctx, s, b), { class: 'boekrij' })), mut('Staat het er niet bij? Bewaar het dan met wat je zelf invulde.')]
    : mut(z.status === 'offline' ? 'Zoeken lukt nu niet. Probeer het straks opnieuw.' : 'Niets gevonden. Kijk de titel na, of bewaar het boek zoals het is.'); };

const waardeZin = s => (s.waarde ? `Waarde: ${waardeTekst(s.waarde)} (${BRONNAAM[s.waarde.bron]})` : 'Waarde opzoeken…');

async function open(ctx, vak, uitleg) {
  stopScan();
  const mijn = beurt, video = el('video', { playsinline: true, muted: true, 'aria-label': 'Camerabeeld' });
  video.muted = true;
  vak.replaceChildren(video, el('div', { class: 'richt', 'aria-hidden': 'true' }), knop('Stop', () => ctx.teken(), { class: 'stop' }));
  uitleg.textContent = /Android/.test(navigator.userAgent) ? 'Hou de telefoon op 25 cm van de barcode. Wazig? Ga wat verder weg.' : 'Hou de barcode op 15 à 20 cm, plat in het kader.';
  try {
    const s = await startCamera(video, c => verwerk(ctx, c));
    if (mijn !== beurt) { s(); return; }
    stop = s;
    if (s.andereLens) vak.append(knop('Andere lens', () => { s.andereLens(); open(ctx, vak, uitleg); }, { class: 'stop lens' }));
  } catch (e) {
    if (mijn !== beurt) return;
    ctx.teken();
    meld(e.name === 'NotAllowedError' ? 'De camera is geblokkeerd. Sta hem toe in Instellingen, of gebruik een foto.' : 'De camera start niet. Gebruik een foto of tik het nummer in.');
  }
}

function resultaat(ctx) {
  const { scan: s, t } = ctx, { status, boeken } = s.code ? zoekCode(t, s.code) : { status: 'nieuw', boeken: [] };
  const gevonden = s.uitslag?.boek, bestaand = boeken.find(b => b.lijst === 'collectie') ?? boeken[0];
  const boek = bestaand ?? { ...(gevonden ?? { titel: '', reeks: '', deel: null, auteurs: '', cover: '' }), code: s.code };
  const kop = { heb: ['heb', 'Heb je al', 'Dit boek staat in je collectie.'], wishlist: ['wens', 'Staat op je wishlist', 'Je hebt het nog niet in je collectie.'],
    gedeeld: ['wens', 'Barcode al gebruikt', 'Losse nummers van een reeks delen vaak dezelfde barcode. Kijk na of je dit nummer hebt.'], nieuw: ['nieuw', 'Heb je nog niet', 'Deze barcode staat niet in je collectie of wishlist.'] }[s.net ? 'heb' : status];
  const anders = gevonden && !bestaand && !s.net ? andereUitgave(t, boek) : [];
  if (!s.code) {
    kop[2] = 'Deze titel staat niet in je collectie of wishlist.';
    if (anders.length) { const heb = anders.some(b => b.lijst === 'collectie'); kop.splice(0, 3, 'wens', heb ? 'Waarschijnlijk heb je dit al' : 'Waarschijnlijk op je wishlist', 'De titel komt overeen. Scan de barcode voor zekerheid over de uitgave.'); }
  }
  else if (status === 'nieuw' && anders.length && anders.every(b => b.lijst === 'wishlist')) kop.splice(0, 3, 'wens', 'Waarschijnlijk op je wishlist', 'De titel komt overeen, maar deze barcode kent de app nog niet.');
  const keer = boeken.filter(b => b.lijst === 'collectie').length;
  if (status === 'heb' && keer > 1) { kop[1] = `Heb je al ${keer} keer`; kop[2] = 'Al deze exemplaren staan in je collectie.'; }
  if (s.net) { kop[1] = s.net === 'wishlist' ? 'Op je wishlist gezet' : 'Toegevoegd aan je collectie'; kop[2] = 'Bewaard op dit toestel.'; }
  const rij = b => knop([cover(b), el('span', {}, el('b', {}, naam(b)), b.auteurs && el('small', {}, b.auteurs), b.betaald !== null && el('small', {}, `${b.lijst === 'wishlist' ? 'Winkelprijs' : 'Betaald'}: ${euro(b.betaald)}`), b.waarde !== null && el('small', {}, `Waarde: ${waardeTekst(b)}`), el('small', {}, b.lijst === 'wishlist' ? 'Wishlist' : 'Collectie'))], () => ctx.open(b.id), { class: 'boekrij' });
  const terug = ctx.vanResultaten() ? knop('‹ Terug naar de resultaten', () => ctx.terug(), { class: 'terug' }) : null;
  const uit = [...(terug ? [terug] : []), el('section', { class: `uitslag ${kop[0]}`, role: 'status' }, el('h1', {}, kop[1]), el('p', {}, kop[2]))];
  const vrienden = s.bezig ? null : vriendenKaart(ctx, { ...boek, code: s.code }); if (vrienden && !s.net) uit.push(vrienden);
  const volgende = s.code ? knop('Volgende scannen', () => ctx.scanNu(), { class: 'hoofd' })
    : knop('Nog een titel zoeken', () => { ctx.ga('Scannen'); document.getElementById('titelzoek').focus(); }, { class: 'hoofd' });

  if (s.net) { const b = t.boeken.find(x => x.id === s.id); if (b) uit.push(kaart(rij(b), mut('Tik op het boek om een coverfoto, pagina\'s of iets anders aan te vullen.'))); uit.push(...(ctx.vanResultaten() ? [knop('Terug naar de resultaten', () => ctx.terug(), { class: 'hoofd' })] : []), volgende); if (ctx.vanResultaten()) volgende.className = 'link'; return uit; }
  if (boeken.length) uit.push(kaart(boeken.map(rij)));
  if (status === 'heb') {
    uit.push(volgende, knop('Nog een exemplaar toevoegen', () => { let n; ctx.wijzig(x => { n = voegExemplaar(x, bestaand.id, ctx.vandaag()); }, true); ctx.open(n.id); meld('Exemplaar toegevoegd. Vul in wat je betaalde.'); }, { class: 'link' }));
    return uit;
  }
  if (status === 'wishlist') {
    uit.push(knop('Gekocht', () => { s.net = 'collectie'; s.id = bestaand.id; ctx.wijzig(x => koop(x, bestaand.id, ctx.vandaag())); }, { class: 'hoofd' }), knop('Volgende scannen', () => volgende.click(), { class: 'link' }));
    return uit;
  }

  if (anders.length) uit.push(el('section', { class: 'card let' }, el('h3', {}, !s.code ? 'In je boekenkast' : anders.every(b => b.lijst === 'wishlist') ? 'Op je wishlist' : 'Let op: misschien heb je dit al'), s.code && mut('Zelfde titel of deel, maar met een andere of geen barcode. Dat kan een andere uitgave of taal zijn.'),
    anders.map(b => [rij(b), s.code && !b.code && knop('Dit is hetzelfde boek: barcode koppelen', () => {
      // Met een barcode kan de app een echte prijs zoeken, dus een schatting mag opnieuw.
      ctx.wijzig(x => wijzigBoek(x, b.id, { code: s.code, ...(b.cover ? {} : { cover: gevonden.cover }), ...(b.bron === 'schatting' ? { waarde: null, bron: '' } : {}), info: false })); ctx.vulExtra(); meld('Barcode gekoppeld.');
    }, { class: 'link' })])));
  const titel = el('input', { type: 'text', value: s.titel, autocomplete: 'off', oninput: () => { s.titel = titel.value; } });
  const auteurs = el('input', { type: 'text', value: s.auteurs, autocomplete: 'off', oninput: () => { s.auteurs = auteurs.value; } });
  const prijs = prijsVeld(null, { value: s.prijs, oninput: () => { s.prijs = prijs.value; } });
  const al = el('input', { type: 'checkbox', checked: langer, onchange: () => { langer = al.checked; } });
  if (gevonden) s.waardeVeld = mut(waardeZin(s));
  const zet = lijst => () => {
    const p = leesPrijs(prijs.value);
    if (p === undefined) { meld('Vul de prijs in als 12,50.'); prijs.focus(); return; }
    if (!gevonden && !isIsbn(s.code) && !titel.value.trim()) { meld('Vul eerst een titel in, met het nummer erbij.'); titel.focus(); return; }
    s.net = lijst;
    ctx.wijzig(x => { s.id = voegToe(x, { ...gevonden, ...(gevonden ? {} : { titel: titel.value, auteurs: auteurs.value, soort: isIsbn(s.code) ? 'boek' : 'comic' }), code: s.code, betaald: p, ...s.waarde, gekocht: lijst === 'collectie' && !langer ? ctx.vandaag() : null, zoeken: !gevonden && isIsbn(s.code) && s.uitslag?.status !== 'onbekend' }, lijst, ctx.vandaag()).id; });
    ctx.vulExtra();
  };
  uit.push(kaart(
    gevonden ? el('div', { class: 'boekrij' }, cover(boek), el('span', {}, el('b', {}, naam(boek)), boek.auteurs && el('small', {}, boek.auteurs), boek.uitgever && el('small', {}, boek.uitgever)))
      : s.bezig ? el('p', { class: 'laadt' }, 'Boekgegevens opzoeken…')
        : [mut(s.uitslag?.status === 'offline' ? 'Opzoeken lukt nu niet. Je kunt het boek wel bewaren; de app zoekt de gegevens later op.' : 'Deze barcode is niet bekend, misschien is het een nieuwe uitgave. Tik de titel in, dan zoekt de app het boek.'),
          el('form', { onsubmit: e => { e.preventDefault(); if (!titel.value.trim()) { meld('Vul eerst de titel in.'); titel.focus(); return; } opTitel(ctx, s); } }, veld('Titel', titel), veld('Auteur (mag leeg)', auteurs), el('button', { class: 'link' }, 'Zoek dit boek')), titelResultaten(ctx, s)],
    s.code && el('small', { class: 'mut' }, `Barcode ${s.code}`), s.eerst && gevonden && knop('Toch een ander boek', () => { s.uitslag = s.eerst; s.eerst = null; s.waarde = s.waardeVeld = null; ctx.teken(); }, { class: 'stil' }), gevonden && s.waardeVeld, veld('Winkelprijs of wat je betaalde in € (mag leeg)', prijs),
    el('label', { class: 'vink' }, al, 'Ik heb dit al langer (niet in de grafiek)'),
    el('div', { class: 'twee' }, knop('Toevoegen', zet('collectie'), { class: 'hoofd' }), knop('Wishlist', zet('wishlist'), { class: 'link' }))),
  s.code ? knop('Niet bewaren, volgende scannen', () => volgende.click(), { class: 'stil' }) : knop('Terug naar de resultaten', () => ctx.terug(), { class: 'stil' }));
  return uit;
}

export function tekenScan(root, ctx) {
  if (ctx.scan) { root.append(...resultaat(ctx)); return; }
  if (ctx.titel) { tekenTitels(root, ctx, c => verwerk(ctx, c), b => kiesTitel(ctx, b)); return; }
  const uitleg = mut('Je ziet meteen of je het boek al hebt.'), vak = el('div', { class: 'camera' });
  vak.append(knop('Scan een barcode', () => open(ctx, vak, uitleg), { id: 'start-scan', class: 'hoofd' }));
  const foto = el('input', { type: 'file', accept: 'image/*', onchange: async () => {
    const f = foto.files[0]; if (!f) return;
    meld('Foto bekijken…');
    let c = null; try { c = await leesFoto(f); } catch { /* geen leesbare foto */ }
    foto.value = '';
    if (c) { document.getElementById('melding').hidden = true; verwerk(ctx, c); } else meld('Geen barcode gevonden. Neem de foto recht en van dichterbij, zonder schaduw.');
  } });
  const nummer = el('input', { type: 'text', id: 'nummer', inputmode: 'numeric', autocomplete: 'off', placeholder: '978…' });
  const n = ctx.t.boeken.filter(b => b.lijst === 'collectie').length;
  root.append(el('h1', {}, 'Heb ik dit al?'), uitleg, vak, kaart(titelVeld(ctx, c => verwerk(ctx, c))),
    kaart(el('h3', {}, 'Lukt scannen niet?'),
      el('label', { class: 'link bestand' }, 'Foto van de barcode', foto),
      el('form', { class: 'zij', onsubmit: e => { e.preventDefault(); const c = leesCode(nummer.value); if (c) verwerk(ctx, c); else { meld('Dit nummer klopt niet. Kijk de cijfers onder de barcode na.'); nummer.focus(); } } }, veld('Nummer onder de barcode of ISBN', nummer), el('button', { class: 'link' }, 'Zoek')),
      knop('Boek zonder barcode toevoegen', () => ctx.open('nieuw'), { class: 'stil' })),
    mut(n ? `${meervoud(n, 'boek', 'boeken')} in je collectie.` : 'Je collectie is nog leeg. Scan je eerste boek.'));
}
