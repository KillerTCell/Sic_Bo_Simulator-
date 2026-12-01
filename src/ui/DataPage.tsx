import { useMemo, useState } from 'react';
import { diceTotal } from '../engine/core';
import { sumDistribution } from '../engine/probability';
import { chiSquareGof } from '../rng/stats';
import { CSV_TEMPLATE, parseHistorical, type ImportResult } from '../providers/historical';
import { manualToCsv, validateManualEntry } from '../providers/manual';
import { downloadText } from '../storage/db';
import { BarChart } from './charts';
import { useApp, type Dataset } from './store';

export function FrequencyCheck({ totals, label }: { totals: number[]; label: string }) {
  const dist = sumDistribution();
  const n = totals.length;
  const obs = dist.map((d) => totals.filter((t) => t === d.total).length);
  const exp = dist.map((d) => d.probability * n);
  const gof = n >= 100 ? chiSquareGof(obs, exp) : null;
  return (
    <div>
      <h4>Observed vs expected totals — {label}</h4>
      <BarChart title="Observed share of each dice total" data={dist.map((d, i) => ({ label: String(d.total), value: n ? obs[i]! / n : 0 }))} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Dice total" />
      <p className="small muted">{n} rounds. Expected shares are the exact probabilities (1/216 … 27/216). {gof ? `Chi-square goodness-of-fit: χ² = ${gof.stat.toFixed(1)}, df = ${gof.df}, p = ${gof.p.toFixed(3)}. A small p would only suggest the data differ from fair dice; it can never tell you what the next roll will be.` : 'At least 100 rounds are needed for a meaningful test.'}</p>
      <p className="small muted"><b>Not a prediction system.</b> Because rolls are independent, observed “hot” or “cold” totals do not change the probability of any future round.</p>
    </div>
  );
}

function Import() {
  const app = useApp();
  const [res, setRes] = useState<ImportResult | null>(null);
  const [name, setName] = useState('');
  const [fileName, setFileName] = useState('');
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState('');

  const run = (fname: string, text: string) => { setRes(parseHistorical(fname, text)); setFileName(fname); setMsg(''); if (!name) setName(fname.replace(/\.[^.]+$/, '') || 'Imported data'); };
  const onFile = async (f: File | undefined) => { if (!f) return; run(f.name, await f.text()); };
  const save = async () => {
    if (!res || !res.records.length) return;
    const d: Dataset = { id: `D-${Date.now().toString(36)}`, name: name.trim() || 'Imported data', fileName, importedAt: new Date().toISOString(), provenance: 'user-supplied (unverified)', records: res.records, issueCount: res.issues.length };
    await app.saveDataset(d); setMsg(`Saved “${d.name}” with ${d.records.length} rounds.`); setRes(null); setPaste('');
  };
  return (
    <div className="card">
      <h2>Historical dataset import (Mode C)</h2>
      <p className="muted small">Required columns: roundId, timestamp (ISO 8601), casino, gameProfile, dice1, dice2, dice3, dataSource; table is optional. Records are validated, exact duplicates removed, conflicting round IDs rejected, and the original sequence preserved. Imported data is labelled <b>user-supplied (unverified provenance)</b> — this app cannot verify where it came from.</p>
      <div className="row">
        <label>CSV or JSON file<input type="file" accept=".csv,.json,text/csv,application/json" aria-label="Import file" data-testid="import-file" onChange={(e) => onFile(e.target.files?.[0])} /></label>
        <button onClick={() => downloadText('sicbo-import-template.csv', CSV_TEMPLATE, 'text/csv')}>Download CSV template</button>
      </div>
      <label style={{ marginTop: '.5rem' }}>…or paste CSV / JSON
        <textarea aria-label="Paste data" data-testid="import-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,dataSource" />
      </label>
      <div className="row"><button data-testid="import-parse" disabled={!paste.trim()} onClick={() => run('pasted.csv', paste)}>Validate pasted data</button></div>
      {msg && <p className="banner info" role="status" data-testid="import-msg">{msg}</p>}
      {res && (
        <div data-testid="import-result" style={{ marginTop: '.6rem' }}>
          <p><b>{res.records.length}</b> valid · <b>{res.rowsRejected}</b> rejected · <b>{res.duplicatesRemoved}</b> duplicates removed · {res.rowsRead} rows read</p>
          {res.issues.length > 0 && <div className="scroll"><table><thead><tr><th>Line</th><th>Severity</th><th>Problem</th></tr></thead><tbody>{res.issues.slice(0, 200).map((i, k) => <tr key={k}><td>{i.line || '–'}</td><td><span className={`pill ${i.severity === 'error' ? 'bad' : 'hist'}`}>{i.severity}</span></td><td>{i.message}</td></tr>)}</tbody></table></div>}
          <div className="row" style={{ marginTop: '.5rem' }}>
            <label>Dataset name<input aria-label="Dataset name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="primary" data-testid="import-save" disabled={!res.records.length} onClick={save}>Save {res.records.length} valid records</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Manual() {
  const app = useApp();
  const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [v, setV] = useState({ d1: '', d2: '', d3: '', observedAt: nowLocal(), casino: app.settings.manualCasino, gameProfile: app.settings.manualGame, table: '', notes: '' });
  const [errors, setErrors] = useState<string[]>([]);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const add = async () => {
    const r = validateManualEntry({ ...v, observedAt: v.observedAt ? new Date(v.observedAt).toISOString() : '' });
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    await app.saveManual({ id: `M-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, recordedAt: new Date().toISOString(), ...r.value });
    app.setSettings({ manualCasino: r.value.casino, manualGame: r.value.gameProfile });
    setV((s) => ({ ...s, d1: '', d2: '', d3: '', notes: '', observedAt: nowLocal() }));
  };
  const asDataset = async () => {
    const d: Dataset = {
      id: `D-${Date.now().toString(36)}`, name: `Manual log ${new Date().toISOString().slice(0, 10)}`, fileName: 'manual-observations', importedAt: new Date().toISOString(), provenance: 'user-supplied (unverified)', issueCount: 0,
      records: [...app.manual].sort((a, b) => a.observedAt.localeCompare(b.observedAt)).map((m, i) => ({ roundId: m.id, timestamp: m.observedAt, casino: m.casino, gameProfile: m.gameProfile, table: m.table, dice: m.dice, dataSource: 'manual observation (user-entered)', seq: i + 1 })),
    };
    await app.saveDataset(d);
  };
  return (
    <div className="card">
      <h2>Manual observation log (Mode D)</h2>
      <p className="muted small">Record dice you observed earlier. Entries are labelled as manually entered and are never treated as verified live data. Replaying them against virtual bets is retrospective, not prospective performance.</p>
      <div className="row">
        {(['d1', 'd2', 'd3'] as const).map((k, i) => <label key={k}>Die {i + 1}<input aria-label={`Observation die ${i + 1}`} data-testid={`obs-${k}`} inputMode="numeric" maxLength={1} style={{ width: '4rem' }} value={v[k]} onChange={set(k)} /></label>)}
        <label>Observed at<input type="datetime-local" aria-label="Observation date and time" value={v.observedAt} onChange={set('observedAt')} /></label>
        <label>Casino / venue<input aria-label="Observation casino" data-testid="obs-casino" value={v.casino} onChange={set('casino')} /></label>
        <label>Game profile<input aria-label="Observation game profile" data-testid="obs-game" value={v.gameProfile} onChange={set('gameProfile')} /></label>
        <label>Table<input aria-label="Observation table" value={v.table} onChange={set('table')} /></label>
      </div>
      <label>Round notes<textarea aria-label="Observation notes" value={v.notes} onChange={set('notes')} /></label>
      {errors.length > 0 && <ul className="banner err" role="alert" data-testid="obs-errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="row"><button className="primary" data-testid="obs-add" onClick={add}>Add observation</button></div>
      <h3 style={{ marginTop: '.8rem' }}>Recorded observations ({app.manual.length})</h3>
      {app.manual.length === 0 ? <div className="empty">No manual observations yet.</div> : (
        <>
          <div className="scroll"><table data-testid="obs-table"><thead><tr><th>Observed</th><th>Casino</th><th>Game</th><th>Dice</th><th>Total</th><th>Notes</th><th /></tr></thead>
            <tbody>{app.manual.map((m) => <tr key={m.id}><td>{new Date(m.observedAt).toLocaleString('en-AU')}</td><td>{m.casino}</td><td>{m.gameProfile}</td><td>{m.dice.join('-')}</td><td>{diceTotal(m.dice)}</td><td>{m.notes}</td><td><button className="ghost" aria-label={`Delete observation ${m.id}`} onClick={() => app.deleteManual(m.id)}>Delete</button></td></tr>)}</tbody></table></div>
          <div className="row" style={{ marginTop: '.5rem' }}>
            <button data-testid="obs-export" onClick={() => downloadText('manual-observations.csv', manualToCsv([...app.manual].reverse()), 'text/csv')}>Export CSV</button>
            <button onClick={asDataset}>Save log as replay dataset</button>
          </div>
        </>
      )}
    </div>
  );
}

export function DataPage() {
  const app = useApp();
  const [selected, setSelected] = useState('');
  const ds = app.datasets.find((d) => d.id === selected);
  const totals = useMemo(() => ds?.records.map((r) => diceTotal(r.dice)) ?? [], [ds]);
  return (
    <div className="grid">
      <h1 style={{ marginBottom: 0 }}>Data: historical import and manual observations</h1>
      <Import />
      <div className="card">
        <h2>Saved datasets</h2>
        {app.datasets.length === 0 ? <div className="empty" data-testid="no-datasets">No datasets yet. Import a file above.</div> : (
          <div className="xscroll"><table data-testid="dataset-table"><thead><tr><th>Name</th><th>Rounds</th><th>Imported</th><th>Provenance</th><th /></tr></thead>
            <tbody>{app.datasets.map((d) => (
              <tr key={d.id}><td>{d.name}</td><td>{d.records.length}</td><td>{new Date(d.importedAt).toLocaleString('en-AU')}</td><td><span className="pill hist">{d.provenance}</span></td>
                <td className="row"><button onClick={() => setSelected(d.id === selected ? '' : d.id)}>Frequency check</button><button className="danger" aria-label={`Delete dataset ${d.name}`} onClick={() => { if (selected === d.id) setSelected(''); app.deleteDataset(d.id); }}>Delete</button></td></tr>
            ))}</tbody></table></div>
        )}
        {ds && <div style={{ marginTop: '.8rem' }}><FrequencyCheck totals={totals} label={ds.name} /></div>}
      </div>
      <Manual />
    </div>
  );
}
