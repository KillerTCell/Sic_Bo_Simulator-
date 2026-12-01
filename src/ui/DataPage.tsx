import { useMemo, useRef, useState } from 'react';
import { diceTotal } from '../engine/core';
import { sumDistribution } from '../engine/probability';
import { chiSquareGof } from '../rng/stats';
import { CSV_TEMPLATE, parseHistorical, type ImportResult } from '../providers/historical';
import { manualToCsv, validateManualEntry } from '../providers/manual';
import { downloadText } from '../storage/db';
import { BarChart } from './charts';
import { DieSvg } from './dice';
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

const VERIFY_TEXT = 'Source not independently verified';

function Import() {
  const app = useApp();
  const [res, setRes] = useState<ImportResult | null>(null);
  const [name, setName] = useState('');
  const [fileName, setFileName] = useState('');
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = (fname: string, text: string) => { setRes(parseHistorical(fname, text)); setFileName(fname); setMsg(''); if (!name) setName(fname.replace(/\.[^.]+$/, '') || 'Imported results'); };
  const onFile = async (f: File | undefined) => { if (!f) return; if (f.size > 5_000_000) { setRes(null); setMsg('That file is larger than 5 MB. Split it into smaller files.'); return; } run(f.name, await f.text()); };
  const save = async () => {
    if (!res || !res.records.length) return;
    const d: Dataset = { id: `D-${Date.now().toString(36)}`, name: name.trim() || 'Imported results', fileName, importedAt: new Date().toISOString(), provenance: 'user-supplied (unverified)', records: res.records, issueCount: res.issues.length };
    await app.saveDataset(d); setMsg(`Saved “${d.name}” with ${d.records.length} rounds.`); setRes(null); setPaste('');
  };
  return (
    <section className="card" aria-labelledby="imp-h">
      <h2 id="imp-h">Import Previous Results</h2>
      <p className="muted small">Add a list of past dice results (CSV or JSON) to replay against virtual bets. They are kept in this browser and always labelled “{VERIFY_TEXT}”.</p>
      <div className={`dropzone${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void onFile(e.dataTransfer.files?.[0]); }}>
        <p><b>Drag a CSV or JSON file here</b>, or</p>
        <button className="primary" onClick={() => input.current?.click()}>Choose a file</button>
        <input ref={input} className="sr-only" tabIndex={-1} type="file" accept=".csv,.json,text/csv,application/json" aria-label="Import file" data-testid="import-file" onChange={(e) => void onFile(e.target.files?.[0])} />
        <p className="small muted">Each row needs a round ID, a date and time, the casino, the game, and the three dice (1–6). <button className="link" onClick={() => downloadText('sicbo-import-template.csv', CSV_TEMPLATE, 'text/csv')}>Download an example template</button></p>
      </div>
      <details className="adv"><summary>Advanced import: paste text</summary>
        <label style={{ marginTop: '.5rem' }}>Paste CSV or JSON
          <textarea aria-label="Paste data" data-testid="import-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,dataSource" />
        </label>
        <div className="row"><button data-testid="import-parse" disabled={!paste.trim()} onClick={() => run('pasted.csv', paste)}>Check pasted data</button></div>
      </details>
      {msg && <p className="banner info" role="status" data-testid="import-msg">{msg}</p>}
      {res && (
        <div data-testid="import-result" className="preview">
          <h3>Preview</h3>
          <p><b>{res.records.length}</b> rounds ready to import · <b>{res.rowsRejected}</b> rows skipped · <b>{res.duplicatesRemoved}</b> duplicates removed · {res.rowsRead} rows read</p>
          {res.records.length > 0 && (
            <div className="xscroll"><table className="prev-table"><thead><tr><th>#</th><th>Date</th><th>Casino</th><th>Dice</th></tr></thead>
              <tbody>{res.records.slice(0, 6).map((r, i) => <tr key={i}><td>{i + 1}</td><td>{new Date(r.timestamp).toLocaleString('en-AU')}</td><td>{r.casino}</td><td><span className="mini">{r.dice.map((v, k) => <DieSvg key={k} value={v} tone="red" />)}</span></td></tr>)}</tbody></table></div>
          )}
          {res.issues.length > 0 && (
            <details open={!res.records.length}><summary>{res.issues.length} problem{res.issues.length === 1 ? '' : 's'} found</summary>
              <div className="scroll"><table><thead><tr><th>Line</th><th>Type</th><th>What is wrong</th></tr></thead><tbody>{res.issues.slice(0, 200).map((i, k) => <tr key={k}><td>{i.line || '–'}</td><td><span className={`pill ${i.severity === 'error' ? 'bad' : 'hist'}`}>{i.severity === 'error' ? 'Skipped' : 'Note'}</span></td><td>{i.message}</td></tr>)}</tbody></table></div>
            </details>
          )}
          <div className="row" style={{ marginTop: '.6rem' }}>
            <label>Name this set<input aria-label="Dataset name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="primary" data-testid="import-save" disabled={!res.records.length} onClick={save}>Save {res.records.length} rounds</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Pick one die value (1-6) with real dice instead of typing a number. */
function DicePicker({ label, value, onChange, testId }: { label: string; value: number | null; onChange: (v: number) => void; testId: string }) {
  return (
    <div className="dpick" role="radiogroup" aria-label={label} data-testid={testId}>
      <span className="dpick-l">{label}</span>
      <div className="dpick-row">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${label}: ${n}`} data-testid={`${testId}-${n}`} className={`dpick-b${value === n ? ' on' : ''}`} onClick={() => onChange(n)}>
            <DieSvg value={n} tone="ivory" />
          </button>
        ))}
      </div>
    </div>
  );
}

function Manual() {
  const app = useApp();
  const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [dice, setDice] = useState<(number | null)[]>([null, null, null]);
  const [v, setV] = useState({ observedAt: nowLocal(), casino: app.settings.manualCasino, gameProfile: app.settings.manualGame, table: '', notes: '' });
  const [errors, setErrors] = useState<string[]>([]);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const add = async () => {
    const r = validateManualEntry({ ...v, d1: String(dice[0] ?? ''), d2: String(dice[1] ?? ''), d3: String(dice[2] ?? ''), observedAt: v.observedAt ? new Date(v.observedAt).toISOString() : '' });
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    await app.saveManual({ id: `M-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, recordedAt: new Date().toISOString(), ...r.value });
    app.setSettings({ manualCasino: r.value.casino, manualGame: r.value.gameProfile });
    setDice([null, null, null]); setV((s) => ({ ...s, notes: '', observedAt: nowLocal() }));
  };
  const asDataset = async () => {
    const d: Dataset = {
      id: `D-${Date.now().toString(36)}`, name: `Entered results ${new Date().toISOString().slice(0, 10)}`, fileName: 'manual-observations', importedAt: new Date().toISOString(), provenance: 'user-supplied (unverified)', issueCount: 0,
      records: [...app.manual].sort((a, b) => a.observedAt.localeCompare(b.observedAt)).map((m, i) => ({ roundId: m.id, timestamp: m.observedAt, casino: m.casino, gameProfile: m.gameProfile, table: m.table, dice: m.dice, dataSource: 'manual observation (user-entered)', seq: i + 1 })),
    };
    await app.saveDataset(d);
  };
  return (
    <section className="card" aria-labelledby="man-h">
      <h2 id="man-h">Enter Dice Results</h2>
      <p className="muted small">Record dice you saw yourself. Entered results are labelled “entered by you” and are never treated as verified live data.</p>
      <div className="dpicks">
        {[0, 1, 2].map((i) => <DicePicker key={i} label={`Die ${i + 1}`} testId={`obs-d${i + 1}`} value={dice[i]!} onChange={(n) => setDice((d) => d.map((x, k) => (k === i ? n : x)))} />)}
        <div className="dpick-sum" aria-live="polite">{dice.every((d) => d) ? <>Total <b className="num">{dice.reduce<number>((a, b) => a + (b ?? 0), 0)}</b></> : <span className="muted small">Choose all three dice</span>}</div>
      </div>
      <details className="adv"><summary>More details (time, casino, notes)</summary>
        <div className="grid fit-230" style={{ marginTop: '.5rem' }}>
          <label>When you saw it<input type="datetime-local" aria-label="Observation date and time" value={v.observedAt} onChange={set('observedAt')} /></label>
          <label>Casino or venue<input aria-label="Observation casino" data-testid="obs-casino" value={v.casino} onChange={set('casino')} /></label>
          <label>Game<input aria-label="Observation game profile" data-testid="obs-game" value={v.gameProfile} onChange={set('gameProfile')} /></label>
          <label>Table<input aria-label="Observation table" value={v.table} onChange={set('table')} /></label>
        </div>
        <label style={{ marginTop: '.5rem' }}>Notes<textarea aria-label="Observation notes" value={v.notes} onChange={set('notes')} /></label>
      </details>
      {errors.length > 0 && <ul className="banner err" role="alert" data-testid="obs-errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="row" style={{ marginTop: '.6rem' }}><button className="primary" data-testid="obs-add" onClick={add}>Add result</button></div>
      <h3 style={{ marginTop: '.9rem' }}>Entered results ({app.manual.length})</h3>
      {app.manual.length === 0 ? <div className="empty">Nothing entered yet. Pick three dice above and press Add result.</div> : (
        <>
          <div className="scroll"><table data-testid="obs-table"><thead><tr><th>When</th><th>Casino</th><th>Game</th><th>Dice</th><th>Total</th><th>Notes</th><th /></tr></thead>
            <tbody>{app.manual.map((m) => <tr key={m.id}><td>{new Date(m.observedAt).toLocaleString('en-AU')}</td><td>{m.casino}</td><td>{m.gameProfile}</td><td><span className="mini">{m.dice.map((x, k) => <DieSvg key={k} value={x} tone="red" />)}</span><span className="sr-only">{m.dice.join('-')}</span></td><td>{diceTotal(m.dice)}</td><td>{m.notes}</td><td><button className="ghost" aria-label={`Delete observation ${m.id}`} onClick={() => app.deleteManual(m.id)}>Delete</button></td></tr>)}</tbody></table></div>
          <div className="row" style={{ marginTop: '.5rem' }}>
            <button data-testid="obs-export" onClick={() => downloadText('manual-observations.csv', manualToCsv([...app.manual].reverse()), 'text/csv')}>Export CSV</button>
            <button onClick={asDataset}>Use these for replay</button>
          </div>
        </>
      )}
    </section>
  );
}

export function DataPage() {
  const app = useApp();
  const [selected, setSelected] = useState('');
  const ds = app.datasets.find((d) => d.id === selected);
  const totals = useMemo(() => ds?.records.map((r) => diceTotal(r.dice)) ?? [], [ds]);
  return (
    <div className="grid">
      <div><h1 style={{ marginBottom: '.2rem' }}>Results Data</h1><p className="muted small" style={{ margin: 0 }}>Past results you can replay, and results you enter yourself. Simulated, imported and entered results are always kept separate and labelled.</p></div>
      <Import />
      <section className="card" aria-labelledby="sav-h">
        <h2 id="sav-h">Saved Results</h2>
        {app.datasets.length === 0 ? <div className="empty" data-testid="no-datasets">No saved results yet. Import a file above, or enter results below.</div> : (
          <div className="xscroll"><table data-testid="dataset-table"><thead><tr><th>Name</th><th>Rounds</th><th>Source</th><th>Imported</th><th>Verification</th><th /></tr></thead>
            <tbody>{app.datasets.map((d) => (
              <tr key={d.id}><td>{d.name}</td><td className="num">{d.records.length}</td><td>{d.records[0]?.casino ?? '–'}</td><td>{new Date(d.importedAt).toLocaleDateString('en-AU')}</td><td><span className="pill hist" title="Imported results cannot be checked against the casino">{VERIFY_TEXT}</span></td>
                <td><div className="row"><button onClick={() => setSelected(d.id === selected ? '' : d.id)}>Frequency check</button><button className="danger" aria-label={`Delete dataset ${d.name}`} onClick={() => { if (selected === d.id) setSelected(''); app.deleteDataset(d.id); }}>Delete</button></div></td></tr>
            ))}</tbody></table></div>
        )}
        {ds && <div style={{ marginTop: '.8rem' }}><FrequencyCheck totals={totals} label={ds.name} /></div>}
      </section>
      <Manual />
    </div>
  );
}
