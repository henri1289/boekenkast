export const STANDAARD = { hoofd: '#111111', tweede: '#e02f35' };
export const THEMAS = { 'Zwart en rood': STANDAARD, 'Zwart en wit': { hoofd: '#111111', tweede: '#ffffff' }, 'Zwart en blauw': { hoofd: '#111111', tweede: '#4da3ff' }, 'Zwart en groen': { hoofd: '#111111', tweede: '#3ecf8e' }, 'Zwart en oranje': { hoofd: '#111111', tweede: '#ff8a3d' }, 'Rood en wit': { hoofd: '#a3161d', tweede: '#ffffff' }, 'Blauw en oranje': { hoofd: '#14284b', tweede: '#ff9f45' }, 'Paars en geel': { hoofd: '#4a1d3f', tweede: '#ffc94a' } };

export const isKleur = k => typeof k === 'string' && /^#[0-9a-f]{6}$/i.test(k);
export const geldig = k => isKleur(k?.hoofd) && isKleur(k?.tweede);
const rgb = k => [1, 3, 5].map(i => parseInt(k.slice(i, i + 2), 16));
export const meng = (a, b, deel) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * deel).toString(16).padStart(2, '0')).join('')}`; };
const licht = k => { const [r, g, b] = rgb(k).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Contrast volgens WCAG: 1 is onzichtbaar, 21 is zwart op wit. */
export const contrast = (a, b) => { const x = licht(a), y = licht(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const tekstOp = k => (contrast(k, '#ffffff') >= 4.5 ? '#ffffff' : '#000000');
/** Schuift een kleur stap voor stap naar wit of zwart tot hij genoeg opvalt tegen de achtergrond. */
function zichtbaar(k, achter, min) {
  const naar = licht(achter) > 0.18 ? '#000000' : '#ffffff';
  for (let d = 0; d <= 1; d += 0.05) { const m = meng(k, naar, d); if (contrast(m, achter) >= min) return m; }
  return naar;
}

/** Rekent uit twee gekozen kleuren alle kleuren van de app uit, zodat tekst altijd leesbaar blijft. */
export function thema({ hoofd, tweede }, donker) {
  const card = donker ? '#1e1e20' : '#ffffff', bg = donker ? '#0c0c0d' : '#f3f3f4';
  // In het donker krijgt een (bijna) zwarte kopbalk een tint lichter, anders verdwijnt hij in de achtergrond.
  const hero = donker ? zichtbaar(hoofd, bg, 1.25) : hoofd, heroInk = tekstOp(hero);
  const sun = contrast(tweede, hero) >= 3 ? tweede : heroInk;
  // Knoppen en staven: de hoofdkleur als die opvalt op een kaart, anders de tweede.
  const btn = contrast(hoofd, card) >= 3 ? hoofd : contrast(tweede, card) >= 3 ? tweede : zichtbaar(hoofd, card, 3);
  const staaf = contrast(tweede, card) >= 3 ? tweede : btn;
  return { '--hero': hero, '--heroink': heroInk, '--sun': sun, '--sunink': tekstOp(sun), '--btn': btn, '--btnink': tekstOp(btn), '--staaf': staaf, '--accent': zichtbaar(staaf, bg, 4.5) };
}
