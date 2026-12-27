const MAX = 700;
/** Maakt van een ruwe beschrijving korte, leesbare tekst: geen opmaak, links of lijstjes, afgekapt op een zin. */
export function kortTekst(ruw) {
  let s = (typeof ruw === 'string' ? ruw : ruw?.value ?? '').replace(/\r/g, '');
  s = s.split(/\n\s*-{3,}|\n\s*(?:also )?contain(?:s|ed in)\b/i)[0]
    .replace(/<br\s*\/?>|<\/p>/gi, ' ').replace(/<[^>]*>/g, '').replace(/^\s*\[\d+\]:.*$/gm, '').replace(/\(?\[([^\]]*)\]\s*[([][^)\]]*[)\]]\)?/g, '$1')
    .replace(/https?:\/\/\S+/g, '').replace(/&(amp|quot|#39|nbsp);/g, (_, n) => ({ amp: '&', quot: '"', '#39': "'", nbsp: ' ' })[n]).replace(/[*_#>]{1,}/g, '').replace(/\s+/g, ' ').trim();
  if (s.length <= MAX) return s;
  const kort = s.slice(0, MAX), eind = Math.max(kort.lastIndexOf('. '), kort.lastIndexOf('! '), kort.lastIndexOf('? '));
  return eind > MAX / 3 ? kort.slice(0, eind + 1) : `${kort.slice(0, kort.lastIndexOf(' '))}…`;
}
