// Eigen coverfoto's staan in IndexedDB, want localStorage is daar te klein voor. Een kopie in het geheugen maakt tekenen snel.
const fotos = new Map();
let db = null;
const vraag = r => new Promise((goed, fout) => { r.onsuccess = () => goed(r.result); r.onerror = () => fout(r.error); });
async function winkel(modus) {
  db ??= await new Promise((goed, fout) => { const r = indexedDB.open('boekenkast', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => goed(r.result); r.onerror = () => fout(r.error); });
  return db.transaction('fotos', modus).objectStore('fotos');
}
export const foto = sleutel => fotos.get(sleutel);
export const alleFotos = () => Object.fromEntries(fotos);

/** Laadt alle foto's. inGebruik ruimt foto's op die bij geen enkel boek meer horen; null slaat opruimen over. */
export async function laadFotos(inGebruik) {
  const w = await winkel('readonly'), [sleutels, waarden] = await Promise.all([vraag(w.getAllKeys()), vraag(w.getAll())]);
  sleutels.forEach((s, i) => { if (!inGebruik || inGebruik.has(s)) fotos.set(s, waarden[i]); });
  const weg = inGebruik ? sleutels.filter(s => !inGebruik.has(s)) : [];
  if (weg.length) { const x = await winkel('readwrite'); await Promise.all(weg.map(s => vraag(x.delete(s)))); }
  return fotos.size;
}
export async function bewaarFotos(nieuw) {
  const rijen = Object.entries(nieuw); if (!rijen.length) return;
  const w = await winkel('readwrite');
  await Promise.all(rijen.map(([s, v]) => vraag(w.put(v, s))));
  for (const [s, v] of rijen) fotos.set(s, v);
}

/** Verkleint een foto tot een cover van 400 bij 600, uit het midden geknipt, en bewaart hem. Geeft de sleutel terug. */
export async function maakFoto(bestand) {
  const url = URL.createObjectURL(bestand), img = new Image();
  try {
    img.src = url; await img.decode();
    const B = 400, H = 600, s = Math.max(B / img.naturalWidth, H / img.naturalHeight), b = img.naturalWidth * s, h = img.naturalHeight * s;
    const doek = document.createElement('canvas'); doek.width = B; doek.height = H;
    const c = doek.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, B, H); c.drawImage(img, (B - b) / 2, (H - h) / 2, b, h);
    const sleutel = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    await bewaarFotos({ [sleutel]: doek.toDataURL('image/jpeg', 0.8) });
    return sleutel;
  } finally { URL.revokeObjectURL(url); }
}
