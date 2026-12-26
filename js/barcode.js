import { eanKlopt } from './isbn.js';

// Breedtes van de vier strepen per cijfer (L-code). G is dezelfde code omgekeerd.
const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(p => [...p].map(Number));
const G = L.map(p => [...p].reverse());
const EERSTE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const MAX_FOUT = 1.5;

/** Zet een beeldrij om naar streepbreedtes, te beginnen met wit. Randen worden op deelpixels bepaald. */
function strepen(rij, half) {
  const n = rij.length, blok = Math.max(1, half >> 2), aantal = Math.ceil(n / blok);
  const lo = new Float32Array(aantal).fill(255), hi = new Float32Array(aantal);
  for (let i = 0; i < n; i++) { const b = (i / blok) | 0; if (rij[i] < lo[b]) lo[b] = rij[i]; if (rij[i] > hi[b]) hi[b] = rij[i]; }
  const drempel = new Float32Array(aantal), marge = new Float32Array(aantal);
  for (let b = 0; b < aantal; b++) {
    let l = 255, h = 0;
    for (let k = Math.max(0, b - 4); k <= Math.min(aantal - 1, b + 4); k++) { if (lo[k] < l) l = lo[k]; if (hi[k] > h) h = hi[k]; }
    drempel[b] = (l + h) / 2; marge[b] = h - l < 30 ? Infinity : (h - l) * 0.1;
  }
  const uit = []; let donker = false, vorige = 0, kruis = 0, teken = false;
  for (let i = 0; i < n; i++) {
    const b = (i / blok) | 0, d = rij[i] - drempel[b], nu = d < 0;
    if (i && nu !== teken) { const a = rij[i - 1] - drempel[b]; kruis = i - 1 + (a === d ? 0.5 : Math.min(1, Math.max(0, a / (a - d)))); }
    teken = nu;
    if (nu !== donker && Math.abs(d) > marge[b]) { uit.push(Math.max(0.01, kruis - vorige)); vorige = kruis; donker = nu; }
  }
  uit.push(n - vorige);
  return uit;
}

function besteCijfer(w, i, sets, dik) {
  // Even posities binnen de code zijn donker; dik corrigeert strepen die door onscherpte te breed of te smal lijken.
  const v = [0, 1, 2, 3].map(k => w[i + k] + ((i + k) % 2 ? -dik : dik)), som = v[0] + v[1] + v[2] + v[3];
  let best = null, fout = MAX_FOUT;
  for (const [naam, set] of sets) for (let c = 0; c < 10; c++) {
    let f = 0; for (let k = 0; k < 4; k++) f += Math.abs(v[k] * 7 / som - set[c][k]);
    if (f < fout) { fout = f; best = [naam, c]; }
  }
  return best;
}

function decodeer(w) {
  // w[i] met oneven i is donker.
  for (let s = 1; s + 58 < w.length; s += 2) {
    let totaal = 0; for (let k = 0; k < 59; k++) totaal += w[s + k];
    const m = totaal / 95;
    if (w[s - 1] < 4 * m || (s + 59 < w.length && w[s + 59] < 4 * m)) continue;
    const rand = [0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58];
    if (rand.some(k => w[s + k] < 0.3 * m || w[s + k] > 1.9 * m)) continue;
    let zwart = 0, wit = 0; for (const k of rand) (s + k) % 2 ? zwart += w[s + k] : wit += w[s + k];
    const dik = (zwart / 6 - wit / 5) / 2;
    let links = '', code = '', goed = true;
    for (let c = 0; c < 6 && goed; c++) { const r = besteCijfer(w, s + 3 + 4 * c, [['L', L], ['G', G]], dik); if (r) { links += r[0]; code += r[1]; } else goed = false; }
    for (let c = 0; c < 6 && goed; c++) { const r = besteCijfer(w, s + 32 + 4 * c, [['R', L]], dik); if (r) code += r[1]; else goed = false; }
    const eerste = EERSTE.indexOf(links);
    if (goed && eerste >= 0 && eanKlopt(eerste + code)) return eerste + code;
  }
  return null;
}

/** Zoekt een EAN-13 of UPC-A in één rij helderheden (0-255), in beide richtingen. */
export function leesRij(rij) {
  for (const deel of [32, 12]) {
    const w = strepen(rij, Math.max(8, (rij.length / deel) | 0));
    if (w.length % 2 === 0) w.push(0.01);
    const c = decodeer(w) ?? decodeer(w.reverse());
    if (c) return c;
  }
  return null;
}

/** Zoekt een barcode in RGBA-beeld. Twee lijnen moeten dezelfde code geven. */
export function leesBeeld(px, w, h) {
  const stemmen = new Map(), LIJNEN = 21;
  const licht = (x, y) => { const i = (y * w + x) * 4; return px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; };
  for (const [lang, kort, punt] of [[w, h, licht], [h, w, (a, b) => licht(b, a)]]) {
    for (let k = 0; k < LIJNEN; k++) {
      const plek = 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.042, y = Math.min(kort - 2, Math.max(1, Math.round(plek * kort)));
      const rij = new Float32Array(lang);
      for (let x = 0; x < lang; x++) rij[x] = (punt(x, y - 1) + punt(x, y) + punt(x, y + 1)) / 3;
      const c = leesRij(rij);
      if (!c) continue;
      const n = (stemmen.get(c) ?? 0) + 1; stemmen.set(c, n);
      if (n === 2) return c;
    }
  }
  return null;
}
