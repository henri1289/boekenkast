/** Klopt het controlecijfer van een EAN-13? */
export const eanKlopt = c => /^\d{13}$/.test(c) && [...c].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
/** 979-0 is bladmuziek (ISMN), geen boek-ISBN. */
export const isIsbn = c => eanKlopt(c ?? '') && /^(978|979(?!0))/.test(c);

/** Zet ISBN-10, ISBN-13, EAN-13 of UPC-A om naar 13 cijfers; null als het nummer niet klopt. */
export function leesCode(tekst) {
  const s = tekst.toUpperCase().replace(/^\s*(ISBN|EAN)(-1[03])?:?/, '').replace(/[\s\-‐-―.]/g, '');
  if (/^\d{9}[\dX]$/.test(s)) {
    if ([...s].reduce((t, d, i) => t + (d === 'X' ? 10 : +d) * (10 - i), 0) % 11) return null;
    const k = '978' + s.slice(0, 9);
    return k + (10 - [...k].reduce((t, d, i) => t + d * (i % 2 ? 3 : 1), 0) % 10) % 10;
  }
  const c = s.length === 12 ? '0' + s : s;
  return eanKlopt(c) ? c : null;
}
