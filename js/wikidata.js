const URL_ = 'https://query.wikidata.org/sparql?format=json&query=';
const vraag = async (sparql, haal) => { const r = await haal(URL_ + encodeURIComponent(sparql)); if (!r.ok) throw new Error(String(r.status)); return (await r.json()).results?.bindings ?? []; };
const id = v => `wd:${v?.value?.split('/').pop() ?? ''}`;
const isWd = u => /^wd:Q\d+$/.test(u ?? '');

/** Deelnummers per "reeks|werk". Een boek kan in twee reeksen zitten, elk met een eigen nummer. */
export async function deelnummers(werken, haal) {
  const w = [...new Set(werken)].filter(isWd).slice(0, 100), uit = new Map();
  if (!w.length) return uit;
  for (const r of await vraag(`SELECT ?w ?s ?n WHERE { VALUES ?w { ${w.join(' ')} } ?w p:P179 ?x. ?x ps:P179 ?s; pq:P1545 ?n }`, haal)) uit.set(`${id(r.s)}|${id(r.w)}`, r.n?.value ?? '');
  return uit;
}

/** Alle genummerde boeken van een reeks: { uri, deel, en, nl, werk }. */
export async function reeksLeden(reeksId, haal) {
  if (!isWd(reeksId)) return [];
  const label = t => `OPTIONAL { ?w rdfs:label ?${t} FILTER(LANG(?${t}) = "${t}") }`, uit = new Map();
  for (const r of await vraag(`SELECT ?w ?n ?en ?nl ?mul ?ol WHERE { ?w p:P179 ?x. ?x ps:P179 ${reeksId}; pq:P1545 ?n. ${label('en')} ${label('nl')} ${label('mul')} OPTIONAL { ?w wdt:P648 ?ol } }`, haal)) {
    const deel = Number(r.n?.value);
    if (r.n?.value && deel >= 0 && deel < 1000 && !uit.has(deel)) uit.set(deel, { uri: id(r.w), deel, en: r.en?.value ?? r.mul?.value ?? '', nl: r.nl?.value ?? '', werk: /^OL\d+W$/.test(r.ol?.value ?? '') ? `/works/${r.ol.value}` : '' });
  }
  return [...uit.values()];
}
