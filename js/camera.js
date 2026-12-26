import { leesBeeld } from './barcode.js';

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
  const stroom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  let bezig = true, timer;
  const stop = () => { bezig = false; clearTimeout(timer); stroom.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  try {
    stroom.getVideoTracks()[0]?.applyConstraints?.({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    video.srcObject = stroom; await video.play();
  } catch (e) { stop(); throw e; }
  let vorige = null;
  const kijk = () => {
    if (!bezig) return;
    if (video.videoWidth) {
      const code = pixels(video, video.videoWidth, video.videoHeight, 1280);
      // Pas geloven als twee beelden na elkaar dezelfde code geven.
      if (code && code === vorige) { stop(); klaar(code); return; }
      if (code) vorige = code;
    }
    timer = setTimeout(kijk, 60);
  };
  kijk();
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
