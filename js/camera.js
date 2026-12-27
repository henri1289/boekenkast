import { leesBeeld } from './barcode.js';
import { eanKlopt } from './isbn.js';

// Androids hebben vaak meerdere lenzen achteraan, en de browser geeft soms een lens die niet kan scherpstellen.
const LENS = 'boekenkast-lens', android = () => /Android/.test(navigator.userAgent);
const onthouden = () => { try { return localStorage.getItem(LENS); } catch { return null; } };
const onthoud = id => { try { id ? localStorage.setItem(LENS, id) : localStorage.removeItem(LENS); } catch { /* dan zonder */ } };
const nummer = d => Number(/(\d+)(?!.*\d)/.exec(d.label)?.[1] ?? 99);
/** De camera's achteraan, de hoofdcamera eerst. */
export const achterCameras = lijst => lijst.filter(d => d.kind === 'videoinput' && /back|rear|environment|achter/i.test(d.label)).sort((a, b) => nummer(a) - nummer(b));
const sluit = s => s.getTracks().forEach(t => t.stop());
const kan = s => s.getVideoTracks()[0]?.getCapabilities?.() ?? null;
const steltScherp = s => { const k = kan(s); return !k || !!k.focusMode?.includes('continuous'); };
const idVan = s => s.getVideoTracks()[0]?.getSettings?.().deviceId;

async function openBeeld() {
  const vraag = welke => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...welke, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  const gewoon = { facingMode: { ideal: 'environment' } };
  if (!android()) return vraag(gewoon);
  const vast = onthouden();
  if (vast) try { return await vraag({ deviceId: { exact: vast } }); } catch (e) { if (e.name === 'NotAllowedError') throw e; onthoud(null); }
  let stroom = await vraag(gewoon);
  if (steltScherp(stroom)) return stroom;
  const eerste = idVan(stroom), rest = achterCameras(await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.deviceId !== eerste);
  if (!rest.length) return stroom;
  for (const d of rest) {
    sluit(stroom);
    try { stroom = await vraag({ deviceId: { exact: d.deviceId } }); } catch { continue; }
    if (steltScherp(stroom)) { onthoud(d.deviceId); return stroom; }
  }
  sluit(stroom); return vraag(gewoon);
}

/** De barcodelezer van Android zelf, als die er is. Die kan meer aan bij een onscherp beeld. */
async function eigenLezer() {
  try {
    if (!android() || !('BarcodeDetector' in window)) return null;
    const kent = await BarcodeDetector.getSupportedFormats(), formats = ['ean_13', 'upc_a'].filter(f => kent.includes(f));
    return formats.length ? new BarcodeDetector({ formats }) : null;
  } catch { return null; }
}
const eigenCode = async (lezer, video) => { try { for (const r of await lezer.detect(video)) { const c = r.rawValue.padStart(13, '0'); if (/^\d{13}$/.test(c) && eanKlopt(c)) return c; } } catch { /* dan onze eigen lezer */ } return null; };

function pixels(bron, bw, bh, max) {
  const s = Math.min(1, max / Math.max(bw, bh)), w = Math.round(bw * s), h = Math.round(bh * s);
  const doek = pixels.doek ??= document.createElement('canvas');
  if (doek.width !== w || doek.height !== h) { doek.width = w; doek.height = h; }
  const c = doek.getContext('2d', { willReadFrequently: true });
  c.drawImage(bron, 0, 0, w, h);
  return leesBeeld(c.getImageData(0, 0, w, h).data, w, h);
}

/** Start de camera in een video-element. Geeft een stopfunctie terug. Gooit een fout als de camera niet mag of kan. */
export async function startCamera(video, klaar) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('geen camera');
  const stroom = await openBeeld(), lezer = await eigenLezer();
  let bezig = true, timer;
  const stop = () => { bezig = false; clearTimeout(timer); stroom.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  try {
    const spoor = stroom.getVideoTracks()[0], zoom = android() ? kan(stroom)?.zoom : null;
    // Met zoom kan de telefoon verder weg blijven. Van te dichtbij kan een lens niet scherpstellen.
    spoor?.applyConstraints?.({ advanced: [{ focusMode: 'continuous' }, ...(zoom?.max >= 2 ? [{ zoom: 2 }] : [])] }).catch(() => {});
    video.srcObject = stroom; await video.play();
  } catch (e) { stop(); throw e; }
  let vorige = null;
  const kijk = async () => {
    if (!bezig) return;
    if (video.videoWidth) {
      const code = (lezer && await eigenCode(lezer, video)) || (bezig ? pixels(video, video.videoWidth, video.videoHeight, 1280) : null);
      if (!bezig) return;
      // Pas geloven als twee beelden na elkaar dezelfde code geven.
      if (code && code === vorige) { stop(); klaar(code); return; }
      if (code) vorige = code;
    }
    timer = setTimeout(kijk, 60);
  };
  kijk();
  if (android()) {
    const alle = achterCameras(await navigator.mediaDevices.enumerateDevices().catch(() => [])), nu = alle.findIndex(d => d.deviceId === idVan(stroom));
    if (alle.length > 1) stop.andereLens = () => onthoud(alle[(nu + 1) % alle.length].deviceId);
  }
  return stop;
}

/** Leest een barcode uit een foto, op enkele formaten. */
export async function leesFoto(bestand) {
  const url = URL.createObjectURL(bestand), img = new Image();
  try {
    img.src = url; await img.decode();
    for (const max of [1600, 1000, 2600]) { const c = pixels(img, img.naturalWidth, img.naturalHeight, max); if (c) return c; }
    return null;
  } finally { URL.revokeObjectURL(url); }
}
