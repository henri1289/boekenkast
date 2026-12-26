/** Vergelijkbare vorm: kleine letters, zonder accenten, leestekens of lidwoord vooraan. */
export const norm = s => (s ?? '').replace(/×/g, 'x').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|de|het|een|le|la|les|l) (?=.)/, '');

const DEEL = /^(.*?)[\s,.:;(\-–]*(?:\b(?:vol(?:ume)?|deel|tome|dl|bd|band|no|nr|issue)\b\.?|\bT(?=\.?\s?\d)\.?|#|巻|第)\s*(\d{1,4})\b/iu;
const LOS = /^(.*?\p{L}.*?)[\s,:(\-–]+(\d{1,3})\)?$/u;

const WOORD = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const UITGESCHREVEN = new RegExp(`^(.*?)[\\s,.:;(\\-–]*\\b(vol(?:ume)?\\.?|book|compendium|omnibus|part)\\s+(${WOORD.join('|')})\\b`, 'i');

/** "Mort (Discworld, #4)": de reeks staat tussen haakjes. */
const HAAKJES = /\S.*\(([^()]*\p{L}[^()]*?)[\s,;:]*(?:#|\b(?:book|vol(?:ume)?|deel|tome|no|nr)\b\.?)\s*(\d{1,3})\)\s*$/iu;

/** Haalt reeks en deelnummer uit een titel. Een los getal achteraan telt alleen met los = true. */
export function splitsTitel(titel, los = false) {
  const h = HAAKJES.exec(titel ?? '');
  if (h) return { reeks: h[1].replace(/\s+(novels?|series|serie)$/i, '').trim(), deel: Number(h[2]) };
  const u = UITGESCHREVEN.exec(titel ?? '');
  // Compendium en omnibus blijven in de reeksnaam: deel 1 daarvan is niet gewoon deel 1.
  if (u && u[1].trim()) return { reeks: `${u[1].trim()}${/^(comp|omni)/i.test(u[2]) ? ` ${u[2]}` : ''}`, deel: WOORD.indexOf(u[3].toLowerCase()) + 1 };
  const r = DEEL.exec(titel ?? '') ?? (los ? LOS.exec((titel ?? '').trim()) : null);
  return r && r[1].trim() ? { reeks: r[1].trim(), deel: Number(r[2]) } : { reeks: '', deel: null };
}

const MANGA = /manga|\bviz\b|kodansha|sh[uū]eisha|集英社|講談社|小学館|yen press|shonen jump|ki-oon|kurokawa|\bkana\b|\bpika\b|seven seas|tokyopop|crunchyroll/i;
const STRIP = /comic|graphic novel|bandes? dessin|stripverhaal|beeldverhaal|\bstrips?\b|marvel|\bdc\b|image comics|dark horse|dupuis|dargaud|lombard|standaard uitgeverij|delcourt|soleil/i;
export const raadSoort = tekst => (MANGA.test(tekst) ? 'manga' : STRIP.test(tekst) ? 'comic' : 'boek');
