import { BRONNAAM } from '../prijs.js';
import { el, knop, kaart, mut, cover, meld, veld, prijsVeld, leesPrijs, bevestigKnop, datumTekst, euro, meervoud } from '../ui.js';
import { maakFoto } from '../foto.js';
import { leesDeel, reeksLijst } from './reeks.js';
import { ookBij } from './vrienden.js';
import { leesKaart } from './lezen.js';
import { SOORTEN, STATEN, exemplaren, naam, verwijder, voegExemplaar, voegToe, wijzigBoek, zetLees } from '../toestand.js';

/** Samenvatting, bladzijden en jaar. Ontbreken de bladzijden, dan kun je ze hier meteen invullen. */
function infoKaart(ctx, b, klaar, geprobeerd) {
  const p = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Bv. 192' });
  const vraag = !b.paginas && (b.info || geprobeerd) && el('form', { class: 'zij', onsubmit: e => {
    e.preventDefault();
    const n = /^\d{1,5}$/.test(p.value.trim()) ? Number(p.value) : 0;
    if (!n || n > 20000) { meld("Vul het aantal pagina's in, bijvoorbeeld 192."); p.focus(); return; }
    ctx.wijzig(t => zetLees(t, b.id, { paginas: n }), true); p.blur(); klaar(); meld("Aantal pagina's bewaard.");
  } }, veld("Aantal pagina's (niet gevonden)", p), el('button', { class: 'link' }, 'Bewaar'));
  return kaart(el('h3', {}, 'Over dit boek'), (b.paginas || b.jaar) && el('p', { class: 'feiten' }, [b.paginas && meervoud(b.paginas, 'pagina', "pagina's"), b.jaar && `uitgegeven in ${b.jaar}`].filter(Boolean).join(' · ')), vraag,
  b.synopsis ? el('p', {}, b.synopsis) : mut(b.info ? 'Geen samenvatting gevonden. Je kunt er hieronder zelf een invullen.' : geprobeerd ? 'Info ophalen lukt nu niet. De app probeert het later opnieuw.' : 'Info opzoeken…'));
}

function exemplaarKaart(ctx, b) {
  const alle = exemplaren(ctx.t, b);
  return kaart(el('h3', {}, alle.length > 1 ? `Je hebt ${alle.length} exemplaren` : 'Heb je dit boek meer dan één keer?'),
    alle.length > 1 && alle.map((x, i) => knop([`Exemplaar ${i + 1}${x.id === b.id ? ' (dit)' : ''}`, el('small', {}, [x.uitgeleend && `bij ${x.uitgeleend}`, x.gekocht && datumTekst(x.gekocht), x.betaald !== null && euro(x.betaald)].filter(Boolean).join(' · ') || 'Geen datum of prijs')], () => ctx.open(x.id), { class: 'exemplaar', disabled: x.id === b.id })),
    knop('Nog een exemplaar toevoegen', () => { let n; ctx.wijzig(t => { n = voegExemplaar(t, b.id, ctx.vandaag()); }, true); ctx.open(n.id); meld('Exemplaar toegevoegd. Vul in wat je betaalde.'); }, { class: 'link' }));
}

/** Wie heeft dit exemplaar? Bewaart meteen en hertekent alleen zichzelf. */
function leenKaart(ctx, id) {
  const vak = kaart(), zet = wat => { ctx.wijzig(t => wijzigBoek(t, id, wat), true); teken(); };
  function teken() {
    const b = ctx.t.boeken.find(x => x.id === id), wie = el('input', { type: 'text', autocomplete: 'off', placeholder: 'Naam' });
    vak.replaceChildren(...b.uitgeleend ? [el('h3', {}, `Uitgeleend aan ${b.uitgeleend}`), b.uitgeleendOp && mut(`Sinds ${datumTekst(b.uitgeleendOp)}`), knop('Ik heb het terug', () => { zet({ uitgeleend: '', uitgeleendOp: null }); meld('Welkom terug, boek.'); }, { class: 'link' })].filter(Boolean)
      : [el('h3', {}, 'Uitlenen'), el('form', { class: 'zij', onsubmit: e => { e.preventDefault(); if (!wie.value.trim()) { meld('Vul in aan wie je het uitleent.'); wie.focus(); return; } zet({ uitgeleend: wie.value.trim(), uitgeleendOp: ctx.vandaag() }); } }, veld('Aan wie?', wie), el('button', { class: 'link' }, 'Uitlenen'))]);
  }
  teken();
  return vak;
}

export function tekenBoek(root, ctx, id) {
  const nieuw = id === 'nieuw', b = nieuw ? { titel: ctx.titel?.soort === 'titel' ? ctx.titel.q : '', auteurs: ctx.titel?.soort === 'auteur' ? ctx.titel.q : '', reeks: '', deel: null, soort: 'boek', betaald: null, waarde: null, bron: '', gekocht: ctx.vandaag(), notitie: '', cover: '', lijst: 'collectie', code: null, paginas: null, jaar: null, synopsis: '', plaats: '', staat: '' } : { ...ctx.t.boeken.find(x => x.id === id) };
  if (!nieuw && !b.id) { ctx.open(null); return; }
  const wens = b.lijst === 'wishlist';
  const inv = (w, eig = {}) => el('input', { type: 'text', autocomplete: 'off', value: w ?? '', ...eig });
  const v = { titel: inv(b.titel), auteurs: inv(b.auteurs), reeks: inv(b.reeks, { list: 'reeksnamen', placeholder: 'Bv. Percy Jackson' }), deel: inv(b.deel === null ? '' : String(b.deel).replace('.', ','), { inputmode: 'decimal' }), betaald: prijsVeld(b.betaald), waarde: prijsVeld(b.waarde, { placeholder: nieuw ? 'Automatisch' : '0,00' }), gekocht: el('input', { type: 'date', max: ctx.vandaag(), value: b.gekocht ?? '' }), notitie: el('textarea', { rows: 2, value: b.notitie }),
    paginas: inv(b.paginas, { inputmode: 'numeric' }), jaar: inv(b.jaar, { inputmode: 'numeric' }), synopsis: el('textarea', { rows: 5, value: b.synopsis }) };
  const heel = i => (i.value.trim() === '' ? null : /^\d{1,5}$/.test(i.value.trim()) ? Number(i.value) : undefined);
  const meer = el('details', { open: nieuw || !b.titel || !b.auteurs });
  const soort = el('select', {}, Object.entries(SOORTEN).map(([k, t]) => el('option', { value: k, selected: k === b.soort }, t)));
  const staat = el('select', {}, Object.entries(STATEN).map(([k, t]) => el('option', { value: k, selected: k === b.staat }, t)));
  const plaatsen = [...new Set(ctx.t.boeken.map(x => x.plaats).filter(Boolean))].sort(), plaats = inv(b.plaats, { list: 'plaatsen', placeholder: 'Bv. zolder' });
  const bewaar = lijst => () => {
    const betaald = leesPrijs(v.betaald.value), waarde = leesPrijs(v.waarde.value), deel = leesDeel(v.deel.value);
    if (!v.titel.value.trim() && !b.code) { meld('Vul een titel in.'); meer.open = true; v.titel.focus(); return; }
    for (const [p, i] of [[betaald, v.betaald], [waarde, v.waarde]]) if (p === undefined) { meld('Vul de prijs in als 12,50.'); i.focus(); return; }
    if (v.gekocht.value > ctx.vandaag()) { meld('De aankoopdatum ligt in de toekomst.'); v.gekocht.focus(); return; }
    if (deel === undefined) { meld('Vul bij deel een getal in.'); meer.open = nieuw; v.deel.focus(); return; }
    for (const [i, l] of [[v.paginas, "pagina's"], [v.jaar, 'jaar']]) if (heel(i) === undefined) { meld(`Vul bij ${l} een getal in.`); meer.open = true; i.focus(); return; }
    const wat = { titel: v.titel.value, auteurs: v.auteurs.value, reeks: v.reeks.value, deel, soort: soort.value, betaald, waarde, notitie: v.notitie.value.trim(), paginas: heel(v.paginas) || null, jaar: heel(v.jaar) || null, synopsis: v.synopsis.value.trim(), plaats: plaats.value.trim(), staat: staat.value };
    if (lijst === 'collectie') wat.gekocht = wens ? ctx.vandaag() : v.gekocht.value || null; else wat.gekocht = null;
    if (waarde !== b.waarde) wat.bron = waarde === null ? '' : 'zelf';
    // Een schatting hangt af van titel en soort: opnieuw bepalen als die wijzigen.
    else if (['schatting', 'uitgave', ''].includes(b.bron) && (soort.value !== b.soort || v.titel.value !== b.titel)) { wat.waarde = null; wat.bron = ''; }
    // Zelf ingevuld: later niet meer overschrijven met opgezochte gegevens.
    if (v.titel.value.trim() && v.titel.value !== b.titel) wat.zoeken = false;
    // Alleen echte wijzigingen bewaren: intussen kunnen gegevens opgezocht zijn.
    if (!nieuw) for (const k of Object.keys(wat)) if (wat[k] === b[k]) delete wat[k];
    ctx.wijzig(t => { nieuw ? voegToe(t, { ...wat, foto: eigenFoto }, lijst, ctx.vandaag()) : wijzigBoek(t, id, { ...wat, lijst }); }, true);
    ctx.vulExtra(); ctx.open(null); meld(lijst !== b.lijst && !nieuw ? (lijst === 'collectie' ? 'Verhuisd naar je collectie.' : 'Verhuisd naar je wishlist.') : 'Bewaard.');
  };
  const reeksVelden = el('div', { class: 'breed' }, veld('Reeks', v.reeks), veld('Deel', v.deel));
  const reeksKaart = () => kaart(el('h3', {}, 'Reeks'), el('form', { onsubmit: e => {
    e.preventDefault();
    const reeks = v.reeks.value.trim(), deel = leesDeel(v.deel.value);
    if (deel === undefined) { meld('Vul bij deel een getal in.'); v.deel.focus(); return; }
    if (!reeks && deel !== null) { meld('Vul ook de naam van de reeks in.'); v.reeks.focus(); return; }
    ctx.wijzig(t => zetLees(t, id, { reeks, deel, reeksNa: true }), true); Object.assign(b, { reeks, deel }); tekenFoto();
    document.activeElement?.blur(); meld(reeks ? `Staat nu in de reeks "${reeks}"${deel === null ? '' : ` als deel ${v.deel.value.trim()}`}.` : 'Uit de reeks gehaald.');
  } }, reeksVelden, el('button', { class: 'link' }, 'Reeks bewaren')), reeksLijst(ctx.t));
  const basis = [veld('Titel', v.titel), veld('Auteur', v.auteurs), nieuw && [reeksVelden, reeksLijst(ctx.t)], veld('Soort', soort), el('div', { class: 'twee' }, veld("Pagina's", v.paginas), veld('Jaar', v.jaar)), veld('Samenvatting', v.synopsis)];
  if (!nieuw) meer.append(el('summary', {}, 'Titel en boekinfo aanpassen'), ...basis.filter(Boolean));
  const nuBoek = () => ctx.t.boeken.find(x => x.id === id);
  let lees = !nieuw && !wens ? leesKaart(ctx, id) : null, eigenFoto = '';
  const verversInfo = geprobeerd => { const nu = nuBoek(); if (!nu || !vak.isConnected) return; const n = infoKaart(ctx, nu, () => verversInfo(true), geprobeerd); vak.replaceWith(n); vak = n; if (nu.paginas && !v.paginas.value) v.paginas.value = nu.paginas; if (lees) { const l = leesKaart(ctx, id); lees.replaceWith(l); lees = l; } };
  let vak = nieuw ? null : infoKaart(ctx, b, () => verversInfo(true));
  // Eigen coverfoto: meteen bewaren, en alleen de cover vervangen zodat ingevulde velden blijven staan.
  const beeld = el('div', { class: 'beeld' }), fotoVak = el('div');
  const tekenFoto = () => {
    const nu = nieuw ? { ...b, titel: v.titel.value || 'Nieuw boek', foto: eigenFoto } : nuBoek(), heeft = nu.foto || nu.cover;
    beeld.replaceChildren(...(nieuw && !eigenFoto ? [] : [cover(nu)]));
    const kies = el('input', { type: 'file', accept: 'image/*', onchange: async () => {
      const f = kies.files[0]; if (!f) return;
      meld('Foto verwerken…');
      try { const s = await maakFoto(f); if (nieuw) eigenFoto = s; else ctx.wijzig(t => zetLees(t, id, { foto: s }), true); tekenFoto(); meld('Coverfoto bewaard.'); } catch { meld('Deze foto kon niet bewaard worden. Probeer een andere.'); }
    } });
    fotoVak.replaceChildren(...[el('label', { class: `${heeft ? 'stil' : 'link'} bestand` }, heeft ? 'Andere coverfoto kiezen' : 'Coverfoto toevoegen', kies), !heeft && mut('Leg het boek recht en laat de cover het beeld vullen.'),
      nu.foto && knop('Eigen foto wissen', () => { if (nieuw) eigenFoto = ''; else ctx.wijzig(t => zetLees(t, id, { foto: '' }), true); tekenFoto(); }, { class: 'stil' })].filter(Boolean));
  };
  tekenFoto();
  if (!nieuw && !b.info && !b.zoeken) ctx.vulInfo().then(() => verversInfo(true));
  root.append(...[knop('‹ Terug', () => ctx.open(null), { class: 'terug' }),
    el('header', { class: 'kop' }, beeld, el('div', {}, el('h1', {}, nieuw ? 'Boek toevoegen' : naam(b)), !nieuw && mut(wens ? 'Op je wishlist' : 'In je collectie', b.op && ` sinds ${datumTekst(b.op)}`), !nieuw && ookBij(ctx, b), !nieuw && b.auteurs && el('p', { class: 'auteurs' }, b.auteurs.split(',').map(a => a.trim()).filter(Boolean).map(a => knop(a, () => ctx.naarAuteur(a), { class: 'auteur', 'aria-label': `Meer boeken van ${a}` }))), b.uitgever && mut(b.uitgever), b.code && mut(`Barcode ${b.code}`))),
    fotoVak, wens && !nieuw && knop('Gekocht', bewaar('collectie'), { class: 'hoofd' }),
    lees, !nieuw && vak, !nieuw && reeksKaart(), !wens && !nieuw && leenKaart(ctx, id), !wens && !nieuw && exemplaarKaart(ctx, b),
    kaart(!nieuw && el('h3', {}, wens ? 'Prijs en notitie' : 'Prijs, plaats en notitie'), nieuw && basis, el('div', { class: 'twee' }, veld(wens ? 'Prijs in de winkel (€)' : 'Zelf betaald (€)', v.betaald), veld('Waarde (€)', v.waarde)),
      mut(b.waarde !== null && BRONNAAM[b.bron] ? `Waarde: ${BRONNAAM[b.bron]}. Je kunt ze aanpassen.` : 'Laat waarde leeg, dan zoekt of schat de app ze.'),
      !wens && [veld('Gekocht op', v.gekocht), mut('Weet je het niet meer? Maak de datum leeg, dan telt het boek niet mee in de grafiek.')], !wens && el('div', { class: 'twee' }, veld('Plaats', plaats), veld('Staat', staat)), el('datalist', { id: 'plaatsen' }, plaatsen.map(p => el('option', { value: p }))), veld('Notitie', v.notitie), !nieuw && meer,
      nieuw ? el('div', { class: 'twee' }, knop('Toevoegen', bewaar('collectie'), { class: 'hoofd' }), knop('Wishlist', bewaar('wishlist'), { class: 'link' })) : knop('Bewaren', bewaar(b.lijst), { class: wens ? 'link' : 'hoofd' })),
    !nieuw && !wens && knop('Naar wishlist verplaatsen', bewaar('wishlist'), { class: 'stil' }),
    !nieuw && bevestigKnop('Verwijderen', () => { ctx.wijzig(t => verwijder(t, id), true); ctx.scan = null; ctx.open(null); meld('Verwijderd.'); }, { class: 'stil weg' })].filter(Boolean));
}
