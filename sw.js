const VERSIE = '155232ab93', BESTANDEN = ['./','./icons/icon-180.png','./icons/icon-512.png','./index.html','./js/apple.js','./js/barcode.js','./js/camera.js','./js/delen.js','./js/foto.js','./js/info.js','./js/inventaire.js','./js/isbn.js','./js/kb.js','./js/kleur.js','./js/kort.js','./js/main.js','./js/online.js','./js/opzoek.js','./js/periode.js','./js/prijs.js','./js/schermen/backup.js','./js/schermen/boek.js','./js/schermen/grafiek.js','./js/schermen/kleuren.js','./js/schermen/lezen.js','./js/schermen/lijst.js','./js/schermen/meer.js','./js/schermen/reeks.js','./js/schermen/scan.js','./js/schermen/volgers.js','./js/schermen/vrienden.js','./js/schermen/zoektitel.js','./js/sorteer.js','./js/titel.js','./js/toestand.js','./js/ui.js','./js/vriend.js','./js/wikidata.js','./manifest.webmanifest','./stijl.css'];
// De eerste regel wordt gemaakt door maak-versie.sh.
const NAAM = `boekenkast-${VERSIE}`, COVERS = 'covers-boekenkast';
const COVERHOSTS = ['covers.openlibrary.org', 'cover.openbd.jp', 'books.google.com', 'inventaire.io'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAAM).then(c => c.addAll(BESTANDEN.map(b => new Request(b, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('boekenkast-') && k !== NAAM).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// De app wacht met vernieuwen tot de gebruiker erop tikt.
self.addEventListener('message', e => { if (e.data === 'vernieuw') self.skipWaiting(); });

async function cover(verzoek) {
  const c = await caches.open(COVERS), oud = await c.match(verzoek.url);
  if (oud) return oud;
  try {
    const r = await fetch(verzoek.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok) { await c.put(verzoek.url, r.clone()).catch(() => {}); return r; }
  } catch { /* bron staat geen kopie toe: gewoon tonen */ }
  return fetch(verzoek);
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (COVERHOSTS.includes(url.hostname)) { e.respondWith(cover(e.request)); return; }
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(NAAM).then(async c =>
    (await c.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await c.match('./') : undefined) ?? fetch(e.request)));
});
