export const BEREIK = { '1m': '1M', '6m': '6M', '1j': '1J', alles: 'Alles' };
const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const twee = n => String(n).padStart(2, '0');
const terug = (dag, n) => new Date(Date.parse(`${dag}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

/** Aankopen in euro per periode. */
export const aankopen = (boeken, bereik, vandaag) => verdeel(boeken.filter(b => b.lijst === 'collectie' && b.gekocht).map(b => ({ dag: b.gekocht, bedrag: b.betaald })), bereik, vandaag);

/** Verdeelt { dag, bedrag } over staven. Een staaf is een dag (1m), een maand, of een jaar bij lange geschiedenis. */
export function verdeel(items, bereik, vandaag) {
  const k = items.filter(b => b.dag <= vandaag), staven = [];
  const maand = (j, m) => { const x = j * 12 + m, jj = Math.floor(x / 12), mm = x % 12; staven.push({ sleutel: `${jj}-${twee(mm + 1)}`, kort: MND[mm], naam: `${MND[mm]} ${jj}` }); };
  const [j, m] = [Number(vandaag.slice(0, 4)), Number(vandaag.slice(5, 7)) - 1];
  if (bereik === '1m') for (let i = 29; i >= 0; i--) { const d = terug(vandaag, i), n = `${Number(d.slice(8))} ${MND[Number(d.slice(5, 7)) - 1]}`; staven.push({ sleutel: d, kort: n, naam: n }); }
  else {
    const eerste = k.reduce((s, b) => (b.dag < s ? b.dag : s), vandaag);
    const sinds = (j - Number(eerste.slice(0, 4))) * 12 + m - (Number(eerste.slice(5, 7)) - 1) + 1;
    if (bereik === 'alles' && sinds > 24) for (let y = Number(eerste.slice(0, 4)); y <= j; y++) staven.push({ sleutel: String(y), kort: String(y), naam: String(y) });
    else for (let i = (bereik === '6m' ? 6 : bereik === '1j' ? 12 : Math.max(6, sinds)) - 1; i >= 0; i--) maand(j, m - i);
  }
  const op = new Map(staven.map(s => [s.sleutel, Object.assign(s, { cent: 0, aantal: 0, zonder: 0 })]));
  for (const b of k) { const s = op.get(b.dag.slice(0, staven[0].sleutel.length)); if (!s) continue; s.aantal++; if (b.bedrag === null) s.zonder++; else s.cent += Math.round(b.bedrag * 100); }
  const tel = v => staven.reduce((n, s) => n + s[v], 0), som = tel('cent') / 100;
  for (const s of staven) { s.som = s.cent / 100; delete s.cent; }
  return { staven, som, aantal: tel('aantal'), zonder: tel('zonder') };
}

/** Rond bovengrens voor de as. */
export function asTop(max) {
  if (max <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map(f => f * p).find(t => t >= max);
}
