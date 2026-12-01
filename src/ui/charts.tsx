import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Dependency-free SVG charts that measure their container and draw at real pixel size, so text stays a readable 11-12px on a
 * phone and the chart fills the space on a desktop. Each chart has an accessible title/description, a tap/click readout (the
 * touch replacement for hover tooltips) and a collapsible table of the same values, so nothing is only available on hover.
 */
export const SERIES_COLOURS = ['#cfa84c', '#34b184', '#6fa8ff', '#c58bf2', '#f08a6a', '#6fd0d6', '#e4665f', '#a3b3cc'];

function niceTicks(lo: number, hi: number, n = 5): number[] {
  if (hi === lo) { hi = lo + 1; }
  const raw = (hi - lo) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+(Math.round(v / step) * step).toPrecision(12));
  return out;
}

/** Width of the element, kept current by a ResizeObserver (so charts resize on rotation, window resize and layout changes). */
function useWidth(): [RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => { const x = Math.floor(el.getBoundingClientRect().width); if (x > 0) setW((o) => (Math.abs(o - x) >= 1 ? x : o)); };
    read();
    if (typeof ResizeObserver === 'undefined') { addEventListener('resize', read); return () => removeEventListener('resize', read); }
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const FONT = 11.5;
const heightFor = (w: number) => (w < 380 ? 190 : w < 560 ? 220 : w < 800 ? 250 : 280);
const marginFor = (w: number, yLabel: boolean) => ({ l: (w < 420 ? 44 : 54) + (yLabel ? 14 : 0), r: 10, t: 10, b: 40 });

export interface Bar { label: string; value: number; colour?: string }

export function BarChart({ title, desc, data, yFormat = (v: number) => String(v), xLabel, yLabel, labelEvery = 1 }: {
  title: string; desc?: string; data: Bar[]; yFormat?: (v: number) => string; xLabel?: string; yLabel?: string; labelEvery?: number;
}) {
  const [ref, W] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const H = heightFor(W), M = marginFor(W, !!yLabel);
  const max = Math.max(0, ...data.map((d) => d.value)), min = Math.min(0, ...data.map((d) => d.value));
  const ticks = niceTicks(min, max, H < 220 ? 4 : 5);
  const lo = Math.min(min, ticks[0] ?? 0), hi = Math.max(max, ticks[ticks.length - 1] ?? 1);
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const bw = (W - M.l - M.r) / Math.max(1, data.length);
  // Thin the x labels so they never collide: at least `labelEvery`, more if the slot is narrower than the longest label.
  const longest = Math.max(1, ...data.map((d) => d.label.length));
  const every = Math.max(labelEvery, Math.ceil((longest * FONT * 0.6 + 6) / Math.max(1, bw)));
  const s = sel !== null ? data[sel] : undefined;
  return (
    <div ref={ref} className="chart-box">
      <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <title>{title}</title>{desc && <desc>{desc}</desc>}
        {ticks.map((t) => (<g key={t}><line className="grid" x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} /><text x={M.l - 6} y={y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>))}
        {data.map((d, i) => (
          <g key={i} onPointerDown={() => setSel(i === sel ? null : i)} style={{ cursor: 'pointer' }}>
            <rect x={M.l + i * bw} width={bw} y={M.t} height={H - M.t - M.b} fill="transparent" />{/* full-height hit area: easy to tap */}
            <rect x={M.l + i * bw + bw * 0.1} width={Math.max(1, bw * 0.8)} y={Math.min(y(d.value), y(0))} height={Math.abs(y(d.value) - y(0))} fill={d.colour ?? '#cfa84c'} rx={1.5} opacity={sel === null || sel === i ? 1 : 0.55}><title>{`${d.label}: ${yFormat(d.value)}`}</title></rect>
            {i % every === 0 && <text x={M.l + i * bw + bw / 2} y={H - M.b + 14} textAnchor="middle">{d.label}</text>}
          </g>
        ))}
        <line className="axis" x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} /><line className="axis" x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} />
        {xLabel && <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle">{xLabel}</text>}
        {yLabel && <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>}
      </svg>
      <p className="chart-readout small" role="status" aria-live="polite">{s ? <><b>{s.label}</b>: {yFormat(s.value)}</> : <span className="muted">Tap or click a bar to read its value.</span>}</p>
      <details className="chart-data"><summary>Show values as a table</summary>
        <div className="xscroll"><table><thead><tr><th>{xLabel ?? 'Item'}</th><th className="r">{yLabel ?? 'Value'}</th></tr></thead>
          <tbody>{data.map((d, i) => <tr key={i}><td>{d.label}</td><td className="r num">{yFormat(d.value)}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}

export interface Series { name: string; colour: string; points: { x: number; y: number }[] }

export function LineChart({ title, desc, series, yFormat = (v: number) => String(v), xFormat = (v: number) => String(v), xLabel, yLabel, yMin, yMax }: {
  title: string; desc?: string; series: Series[]; yFormat?: (v: number) => string; xFormat?: (v: number) => string; xLabel?: string; yLabel?: string; yMin?: number; yMax?: number;
}) {
  const [ref, W] = useWidth();
  const [selX, setSelX] = useState<number | null>(null);
  const H = heightFor(W), M = marginFor(W, !!yLabel);
  const xs = series.flatMap((s) => s.points.map((p) => p.x)), ys = series.flatMap((s) => s.points.map((p) => p.y));
  const x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 1);
  const rawLo = yMin ?? Math.min(...ys, 0), rawHi = yMax ?? Math.max(...ys, 1);
  const yt = niceTicks(rawLo, rawHi, H < 220 ? 4 : 5), xt = niceTicks(x0, x1, W < 420 ? 4 : 6).filter((t) => !/^(Round|Session)/.test(xLabel ?? '') || Number.isInteger(t));   // whole rounds / sessions only
  const lo = Math.min(rawLo, yt[0] ?? rawLo), hi = Math.max(rawHi, yt[yt.length - 1] ?? rawHi);
  const X = (v: number) => M.l + ((v - x0) / (x1 - x0 || 1)) * (W - M.l - M.r);
  const Y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const nearest = (s: Series, x: number) => s.points.reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b), s.points[0]!);
  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const v = x0 + ((clientX - r.left - M.l) / Math.max(1, W - M.l - M.r)) * (x1 - x0);
    setSelX(Math.min(x1, Math.max(x0, v)));
  };
  const sample = (() => {            // up to 12 evenly spaced x values for the table alternative
    const first = series[0]?.points ?? []; const step = Math.max(1, Math.ceil(first.length / 12));
    return first.filter((_, i) => i % step === 0 || i === first.length - 1).map((p) => p.x);
  })();
  return (
    <div ref={ref} className="chart-box">
      <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerMove={(e) => { if (e.buttons === 1 || e.pointerType === 'mouse') pick(e.clientX, e.currentTarget); }}>
        <title>{title}</title>{desc && <desc>{desc}</desc>}
        {yt.map((t) => (<g key={t}><line className="grid" x1={M.l} x2={W - M.r} y1={Y(t)} y2={Y(t)} /><text x={M.l - 6} y={Y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>))}
        {xt.map((t) => (<text key={t} x={X(t)} y={H - M.b + 14} textAnchor="middle">{xFormat(t)}</text>))}
        <line className="axis" x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} /><line className="axis" x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} />
        {series.map((s) => (
          <polyline key={s.name} fill="none" stroke={s.colour} strokeWidth={2} strokeLinejoin="round" points={s.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}><title>{s.name}</title></polyline>
        ))}
        {selX !== null && <g pointerEvents="none"><line x1={X(selX)} x2={X(selX)} y1={M.t} y2={H - M.b} stroke="#98a3b6" strokeDasharray="3 3" />{series.map((s) => { const p = nearest(s, selX); return <circle key={s.name} cx={X(p.x)} cy={Y(p.y)} r={3.5} fill={s.colour} />; })}</g>}
        {xLabel && <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle">{xLabel}</text>}
        {yLabel && <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>}
      </svg>
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.name} style={{ ['--c' as string]: s.colour }}>{s.name}</span>)}</div>}
      <p className="chart-readout small" role="status" aria-live="polite">
        {selX === null ? <span className="muted">Tap or drag across the chart to read values.</span>
          : <><b>{xLabel ? `${xLabel} ${xFormat(nearest(series[0]!, selX).x)}` : xFormat(nearest(series[0]!, selX).x)}</b>: {series.map((s) => `${series.length > 1 ? `${s.name} ` : ''}${yFormat(nearest(s, selX).y)}`).join(' · ')}</>}
      </p>
      <details className="chart-data"><summary>Show values as a table</summary>
        <div className="xscroll"><table><thead><tr><th>{xLabel ?? 'x'}</th>{series.map((s) => <th key={s.name} className="r">{series.length > 1 ? s.name : (yLabel ?? 'Value')}</th>)}</tr></thead>
          <tbody>{sample.map((x) => <tr key={x}><td>{xFormat(x)}</td>{series.map((s) => <td key={s.name} className="r num">{yFormat(nearest(s, x).y)}</td>)}</tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
