import { norm, raadSoort, splitsTitel } from './titel.js';

export const appleUrl = q => `https://itunes.apple.com/search?media=ebook&country=nl&limit=12&term=${encodeURIComponent(q)}`;
/** Zoekresultaten van Apple Books. Apple geeft ook boeken die er weinig mee te maken hebben: alle woorden van de titel moeten in de zoektekst staan, of omgekeerd. */
export function leesApple(json, q, kort) {
  const z = new Set(norm(q).split(' '));
  return (json?.results ?? []).filter(x => x.trackName).filter(x => {
    const t = norm(x.trackName.split(/\s*[:(]/)[0]).split(' '), alles = new Set(norm(`${x.trackName} ${x.artistName}`).split(' '));
    return t.every(w => z.has(w)) || [...z].every(w => alles.has(w));
  }).map(x => {
    const soort = raadSoort((x.genres ?? []).join(' '));
    return { titel: x.trackName, auteurs: (x.artistName ?? '').replace(/ & /g, ', '), uitgever: '', cover: /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(x.artworkUrl100 ?? '') ? x.artworkUrl100.replace('100x100bb', '400x600bb') : '', soort, ...splitsTitel(x.trackName, soort !== 'boek'), synopsis: kort(x.description) };
  });
}
