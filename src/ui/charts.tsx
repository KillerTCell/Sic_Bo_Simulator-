/** Minimal dependency-free SVG charts. Each has an accessible title/description. */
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

const W = 640, H = 260, M = { l: 54, r: 12, t: 12, b: 38 };

export interface Bar { label: string; value: number; colour?: string }

export function BarChart({ title, desc, data, yFormat = (v: number) => String(v), xLabel, yLabel, labelEvery = 1 }: {
  title: string; desc?: string; data: Bar[]; yFormat?: (v: number) => string; xLabel?: string; yLabel?: string; labelEvery?: number;
}) {
  const max = Math.max(0, ...data.map((d) => d.value)), min = Math.min(0, ...data.map((d) => d.value));
  const ticks = niceTicks(min, max);
  const lo = Math.min(min, ticks[0] ?? 0), hi = Math.max(max, ticks[ticks.length - 1] ?? 1);
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const bw = (W - M.l - M.r) / Math.max(1, data.length);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <title>{title}</title>{desc && <desc>{desc}</desc>}
      {ticks.map((t) => (<g key={t}><line className="grid" x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} /><text x={M.l - 6} y={y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>))}
      {data.map((d, i) => (
        <g key={i}>
          <rect x={M.l + i * bw + bw * 0.1} width={bw * 0.8} y={Math.min(y(d.value), y(0))} height={Math.abs(y(d.value) - y(0))} fill={d.colour ?? '#cfa84c'} rx={1.5}><title>{`${d.label}: ${yFormat(d.value)}`}</title></rect>
          {i % labelEvery === 0 && <text x={M.l + i * bw + bw / 2} y={H - M.b + 14} textAnchor="middle">{d.label}</text>}
        </g>
      ))}
      <line className="axis" x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} /><line className="axis" x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} />
      {xLabel && <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle">{xLabel}</text>}
      {yLabel && <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>}
    </svg>
  );
}

export interface Series { name: string; colour: string; points: { x: number; y: number }[] }

export function LineChart({ title, desc, series, yFormat = (v: number) => String(v), xFormat = (v: number) => String(v), xLabel, yLabel, yMin, yMax }: {
  title: string; desc?: string; series: Series[]; yFormat?: (v: number) => string; xFormat?: (v: number) => string; xLabel?: string; yLabel?: string; yMin?: number; yMax?: number;
}) {
  const xs = series.flatMap((s) => s.points.map((p) => p.x)), ys = series.flatMap((s) => s.points.map((p) => p.y));
  const x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 1);
  const rawLo = yMin ?? Math.min(...ys, 0), rawHi = yMax ?? Math.max(...ys, 1);
  const yt = niceTicks(rawLo, rawHi), xt = niceTicks(x0, x1, 6).filter((t) => !/^(Round|Session)/.test(xLabel ?? '') || Number.isInteger(t));   // whole rounds / sessions only
  const lo = Math.min(rawLo, yt[0] ?? rawLo), hi = Math.max(rawHi, yt[yt.length - 1] ?? rawHi);
  const X = (v: number) => M.l + ((v - x0) / (x1 - x0 || 1)) * (W - M.l - M.r);
  const Y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <title>{title}</title>{desc && <desc>{desc}</desc>}
        {yt.map((t) => (<g key={t}><line className="grid" x1={M.l} x2={W - M.r} y1={Y(t)} y2={Y(t)} /><text x={M.l - 6} y={Y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>))}
        {xt.map((t) => (<text key={t} x={X(t)} y={H - M.b + 14} textAnchor="middle">{xFormat(t)}</text>))}
        <line className="axis" x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} /><line className="axis" x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} />
        {series.map((s) => (
          <polyline key={s.name} fill="none" stroke={s.colour} strokeWidth={2} strokeLinejoin="round" points={s.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}><title>{s.name}</title></polyline>
        ))}
        {xLabel && <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle">{xLabel}</text>}
        {yLabel && <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>}
      </svg>
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.name} style={{ ['--c' as string]: s.colour }}>{s.name}</span>)}</div>}
    </div>
  );
}
