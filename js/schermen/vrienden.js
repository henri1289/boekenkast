import { bevestigKnop, cover, datumTekst, el, kaart, knop, meervoud, meld, mut, veld } from '../ui.js';
import { zoekDelen } from '../delen.js';
import { bundel, delenTekst, filter, naam } from '../toestand.js';
import { sorteer } from '../sorteer.js';
import { inpakken, koopSleutel, leesVriendcode, toonCode, vriendStatus } from '../vriend.js';
import { deelKast, haalKast, haalKopers, ik, kopers, stopDelen, vergeet, vriendKast, zetKoop, zetNaam } from '../online.js';
import { taalVanReeks } from './reeks.js';

const fout = e => meld(e?.status ? 'Dat lukte niet. Probeer het straks opnieuw.' : 'Geen verbinding. Probeer het opnieuw als je internet hebt.');
/** Schakelt een knop uit tot het werk klaar is, zodat dubbel tikken niets dubbel doet. */
const metWacht = async (k, werk) => { k.disabled = true; try { await werk(); } catch (e) { fout(e); } finally { k.disabled = false; } };
const dagVan = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function tekenVrienden(root, ctx) {
  const mijn = el('input', { type: 'text', autocomplete: 'nickname', maxlength: 40, placeholder: 'Bv. Lotte', value: ik.naam, onchange: () => { zetNaam(mijn.value); ctx.deelStraks(); } });
  const naamKlaar = () => { zetNaam(mijn.value); if (ik.naam) return true; meld('Vul eerst je naam in. Die zien je vrienden.'); mijn.focus(); return false; };
  const code = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCDE-FGHJK' });
  const stuur = async () => {
    const tekst = `Mijn Boekenkast-code: ${toonCode(ik.code)} \n\nVoeg me toe in de app via Meer, Vrienden.\nNog geen app? Open deze link in Safari en zet hem op je beginscherm:\n${location.origin}${location.pathname}`;
    try { if (navigator.share) { await navigator.share({ text: tekst }); return; } await navigator.clipboard.writeText(tekst); meld('Bericht gekopieerd. Plak het bij je vriend.'); } catch (e) { if (e?.name !== 'AbortError') meld(`Je code is ${toonCode(ik.code)}.`); }
  };
  const aan = nieuw => e => { if (naamKlaar()) metWacht(e.currentTarget, async () => { if (nieuw) await stopDelen(); await deelKast(inpakken(ctx.t), true); ctx.teken(); meld(nieuw ? 'Je hebt een nieuwe code. De oude werkt niet meer.' : 'Je kast is gedeeld. Stuur je code door.'); }); };
  const voegToe = e => {
    e.preventDefault(); if (!naamKlaar()) return;
    const c = leesVriendcode(code.value), k = e.target.querySelector('button');
    if (!c) { meld('Dit is geen geldige code. Ze heeft 10 tekens, zoals ABCDE-FGHJK.'); code.focus(); return; }
    if (c === ik.code) { meld('Dat is je eigen code.'); return; }
    if (ctx.t.vrienden.some(v => v.code === c)) { ctx.open(`vriend:${c}`); return; }
    metWacht(k, async () => { const v = await haalKast(c); if (!v) { meld('Geen kast gevonden met deze code. Kijk ze na, of vraag een nieuwe.'); return; } ctx.wijzig(t => { t.vrienden.push({ code: c, naam: v.naam }); }, true); haalKopers(c).catch(() => {}); ctx.teken(); meld(`${v.naam} is toegevoegd.`); });
  };
  const rij = v => { const k = vriendKast(v.code), wens = k?.boeken.filter(b => b.lijst === 'wishlist').length ?? 0; return knop([el('span', { class: 'bol', 'aria-hidden': 'true' }, [...(k?.naam ?? v.naam)][0]?.toUpperCase() ?? '?'), el('span', {}, el('b', {}, k?.naam ?? v.naam), el('small', {}, k ? `${meervoud(k.boeken.length - wens, 'boek', 'boeken')} · ${wens} op de wishlist` : 'Deelt nu geen kast'))], () => ctx.open(`vriend:${v.code}`), { class: 'boekrij vriendrij' }); };
  root.append(...[knop('‹ Terug', () => ctx.terug(), { class: 'terug' }), el('h1', {}, 'Vrienden'),
    kaart(veld('Jouw naam (zien je vrienden)', mijn)),
    ctx.t.vrienden.length > 0 && kaart(el('h3', {}, 'Mijn vrienden'), ctx.t.vrienden.map(rij)),
    kaart(el('h3', {}, 'Vriend toevoegen'), mut('Plak de code die je van een vriend kreeg.'), el('form', { class: 'zij', onsubmit: voegToe }, veld('Vriendencode', code), el('button', { class: 'link' }, 'Voeg toe'))),
    ik.code ? kaart(el('h3', {}, 'Mijn kast is gedeeld'), el('p', { class: 'code' }, toonCode(ik.code)), mut('Wie deze code heeft, ziet je titels, reeksen, covers en wishlist. Je prijzen, notities, foto’s en wie iets leende blijven privé.'), knop('Code doorsturen', stuur, { class: 'hoofd' }),
      bevestigKnop('Nieuwe code (oude werkt niet meer)', function (e) { aan(true)({ currentTarget: e?.currentTarget ?? {} }); }, { class: 'stil' }),
      bevestigKnop('Stoppen met delen', () => metWacht({}, async () => { await stopDelen(); ctx.teken(); meld('Je kast is niet meer gedeeld.'); }), { class: 'stil weg' }))
      : kaart(el('h3', {}, 'Mijn kast delen'), mut('Je krijgt een code die je aan vrienden geeft. Zij zien dan je titels, reeksen, covers en wishlist. Je prijzen, notities, foto’s en wie iets leende blijven privé. Je kunt altijd stoppen.'), knop('Delen aanzetten', aan(false), { class: 'hoofd' }))].filter(Boolean));
}

const stand = new Map();
export function tekenVriend(root, ctx, code) {
  const v = ctx.t.vrienden.find(x => x.code === code); if (!v) { ctx.terug(); return; }
  const k = vriendKast(code), st = stand.get(code) ?? { tab: 'wishlist', zoek: '' }; stand.set(code, st);
  const weg = bevestigKnop('Vriend verwijderen', () => { ctx.wijzig(t => { t.vrienden = t.vrienden.filter(x => x.code !== code); }, true); vergeet(code); ctx.terug(); meld(`${v.naam} is verwijderd.`); }, { class: 'stil weg' });
  const inhoud = el('div'), nieuws = el('p', { class: 'mut' });
  /** Knop "Ik koop dit", met wie het al koopt. De vriend zelf kan dit niet zien. */
  const koopVak = b => {
    const vak = el('div', { class: 'koop' }), s = koopSleutel(b);
    const teken = () => {
      const lijst = Object.entries(kopers(code)[s] ?? {}), ikke = lijst.some(([u]) => u === ik.uid), ander = lijst.filter(([u]) => u !== ik.uid).map(([, x]) => String(x?.naam ?? '').slice(0, 40)).filter(Boolean);
      vak.replaceChildren(...[ander.length > 0 && el('span', { class: 'merk wens' }, `${ander.join(', ')} koopt dit al`),
        knop(ikke ? '✓ Jij koopt dit' : 'Ik koop dit', e => { if (!ik.naam) { meld('Vul eerst je naam in bij Vrienden.'); return; } metWacht(e.currentTarget, async () => { await zetKoop(code, s, !ikke); teken(); }); }, { class: ikke ? 'link gekozen' : 'link', 'aria-pressed': String(ikke) })].filter(Boolean));
    };
    vak.teken = teken; teken(); return vak;
  };
  const rij = b => { const heb = vriendStatus(ctx.t.boeken, b) === 'heb'; return el('div', { class: 'volgrij' }, cover(b), el('div', {}, el('b', {}, naam(b)), el('small', {}, [b.reeks && b.deel !== null && `${b.reeks} ${String(b.deel).replace('.', ',')}`, b.auteurs].filter(Boolean).join(' · ')), heb && el('small', {}, 'Jij hebt dit zelf ook'), koopVak(b))); };
  const reeksVak = g => {
    const boeken = g.items.map(x => x.b), delen = boeken.map(b => b.deel).filter(d => d !== null), uit = el('div');
    const zoek = knop('Welke delen ontbreken nog?', () => metWacht(zoek, async () => {
      uit.replaceChildren(el('p', { class: 'laadt', role: 'status' }, 'Zoeken…'));
      const r = await zoekDelen({ naam: g.kop, reeksId: boeken.find(b => b.reeksId)?.reeksId ?? '', titels: boeken.map(b => b.titel), auteurs: boeken.find(b => b.auteurs)?.auteurs ?? '', bezit: new Set(delen), taal: taalVanReeks(boeken), soort: boeken[0].soort }, url => fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit' }));
      if (r.status === 'offline') { uit.replaceChildren(mut('Zoeken lukt nu niet.')); return; }
      const wens = k.boeken.filter(b => b.lijst === 'wishlist'), rijen = r.delen.map(d => { const b = { ...d, reeks: g.kop, code: null }, w = vriendStatus(wens, b) === 'wens', e = rij(b); if (w) e.querySelector('b').after(el('span', { class: 'merk wens' }, 'Op de wishlist')); return e; });
      const eerst = rijen.slice(0, 8), later = rijen.slice(8), meer = later.length > 0 && knop(`Toon nog ${meervoud(later.length, 'deel', 'delen')}`, () => meer.replaceWith(...later), { class: 'link' });
      uit.replaceChildren(...rijen.length ? [...eerst, meer].filter(Boolean) : [mut('Geen ontbrekende delen gevonden.')]);
    }), { class: 'link' });
    return kaart(el('h3', {}, g.kop), mut(delen.length ? `Heeft deel ${delenTekst([...new Set(delen)].sort((a, b) => a - b))}` : meervoud(boeken.length, 'boek', 'boeken')), g.ontbreekt?.length > 0 && el('p', { class: 'mis' }, `Mist ertussen: ${delenTekst(g.ontbreekt)}`), zoek, uit);
  };
  function teken() {
    const nu = vriendKast(code); if (!nu) { inhoud.replaceChildren(); return; }
    const bezit = nu.boeken.filter(b => b.lijst === 'collectie'), wens = nu.boeken.filter(b => b.lijst === 'wishlist');
    if (st.tab === 'wishlist') { inhoud.replaceChildren(wens.length ? kaart(wens.map(rij)) : kaart(mut(`${nu.naam} heeft niets op de wishlist. Kijk bij Reeksen welke delen nog ontbreken.`))); return; }
    if (st.tab === 'reeksen') { const g = sorteer(bezit, 'reeks').filter(x => x.reeks); inhoud.replaceChildren(...g.length ? g.map(reeksVak) : [kaart(mut('Nog geen reeksen in deze kast.'))]); return; }
    const plek = el('div'), vul = () => { const l = filter(bezit, st.zoek, 'alles'); plek.replaceChildren(...l.length ? sorteer(l, 'reeks').map(g => el('section', { class: 'reeks' }, g.kop && el('h2', {}, g.kop), el('div', { class: 'raster' }, g.items.map(({ b }) => el('div', { class: 'tegel' }, el('span', { class: 'omslag' }, cover(b), b.n > 1 && el('span', { class: 'merk keer' }, `${b.n}×`)), el('span', { class: 'onder' }, el('b', {}, naam(b)))))))) : [mut('Geen boeken gevonden.')]); };
    const zoek = el('input', { type: 'search', placeholder: `Zoek in de kast van ${nu.naam}`, 'aria-label': 'Zoeken', value: st.zoek, oninput: () => { st.zoek = zoek.value; vul(); } });
    inhoud.replaceChildren(zoek, plek); vul();
  }
  const tabs = Object.entries({ wishlist: 'Wishlist', reeksen: 'Reeksen', alles: 'Alles' }).map(([id, t]) => knop(t, () => { st.tab = id; tabs.forEach((x, i) => x.setAttribute('aria-pressed', String(['wishlist', 'reeksen', 'alles'][i] === id))); teken(); }, { 'aria-pressed': String(st.tab === id) }));
  const wens = k?.boeken.filter(b => b.lijst === 'wishlist').length ?? 0;
  root.append(...[knop('‹ Terug', () => ctx.terug(), { class: 'terug' }), el('h1', {}, k?.naam ?? v.naam), k ? mut(`${meervoud(k.boeken.length - wens, 'boek', 'boeken')} · ${wens} op de wishlist`, k.bij > 0 && ` · bijgewerkt ${datumTekst(dagVan(k.bij))}`) : kaart(mut(`${v.naam} deelt nu geen kast, of je hebt ze nog niet kunnen ophalen.`)), nieuws,
    k && el('div', { class: 'seg' }, tabs), inhoud, weg].filter(Boolean));
  teken();
  // Eerst de kopie tonen, dan vernieuwen. Alleen hertekenen als er echt iets veranderd is.
  if (!ctx.netOpgehaald(code)) Promise.all([haalKast(code), haalKopers(code)]).then(([n]) => { if (ctx.isOpen(`vriend:${code}`) && (n?.bij !== k?.bij || !n !== !k)) ctx.teken(); else inhoud.querySelectorAll('.koop').forEach(x => x.teken?.()); }).catch(e => { if (nieuws.isConnected) nieuws.textContent = e?.status === 401 ? '' : 'Geen verbinding: je ziet de laatst opgehaalde versie.'; });
}

/** Bij een scan: hebben je vrienden dit boek al? */
export function vriendenKaart(ctx, boek) {
  const l = ctx.t.vrienden.map(v => ({ v, k: vriendKast(v.code) })).filter(x => x.k); if (!l.length || (!boek.titel && !boek.code)) return null;
  return kaart(el('h3', {}, 'Je vrienden'), l.map(({ v, k }) => { const s = vriendStatus(k.boeken, boek), w = Object.values(kopers(v.code)[koopSleutel(boek)] ?? {}).length > 0;
    return knop([el('b', {}, k.naam), el('span', { class: `merk ${s === 'heb' ? 'heb' : s === 'wens' ? 'wens' : 'neutraal'}` }, s === 'heb' ? 'Heeft dit al' : s === 'wens' ? (w ? 'Wil dit, wordt al gekocht' : 'Wil dit graag') : 'Heeft dit nog niet')], () => ctx.open(`vriend:${v.code}`), { class: 'vriendstatus' }); }));
}
