// Small SVG charts for the management panels. Thin marks, recessive axes,
// hover crosshair + tooltip, single y-axis per chart.
import { useState, useRef } from 'react';

const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)'];

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const fmtShort = (v: number, money: boolean, span = Infinity) => {
  if (span < 3000 && Math.abs(v) >= 1000) { const t = Math.round(v).toLocaleString(); return money ? (v < 0 ? '-£' + t.replace('-', '') : '£' + t) : t; }
  if (span < 3) return v.toFixed(2);
  const s = Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(0)}k` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  return money ? (v < 0 ? '-£' + s.replace('-', '') : '£' + s) : s;
};

export function LineChart({ data, labels, height = 140, money = false, color = SERIES[0], name = '', zero = true }: { data: number[]; labels: string[]; height?: number; money?: boolean; color?: string; name?: string; zero?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const W = 480, H = height, pl = 44, pr = 10, pt = 10, pb = 22;
  if (data.length < 2) return <div className="muted" style={{ height: H, display: 'flex', alignItems: 'center' }}>Not enough history yet — check back after a few days.</div>;
  let lo = zero ? Math.min(0, ...data) : Math.min(...data), hi = Math.max(...data);
  if (hi === lo) hi = lo + 1;
  const top = niceMax(hi - Math.min(lo, 0)) + Math.min(lo, 0);
  if (!zero) { const pad = (hi - lo) * 0.1; lo -= pad; hi += pad; } else hi = top;
  const x = (i: number) => pl + (i / (data.length - 1)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ticks = [lo, (lo + hi) / 2, hi];
  const step = Math.max(1, Math.ceil(data.length / 6));
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseLeave={() => setHover(null)} onMouseMove={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * W;
        setHover(Math.max(0, Math.min(data.length - 1, Math.round(((px - pl) / (W - pl - pr)) * (data.length - 1)))));
      }}>
        {ticks.map((t, i) => <g key={i}><line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.07)" /><text x={pl - 6} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--text-3)">{fmtShort(t, money, hi - lo)}</text></g>)}
        {lo < 0 && <line x1={pl} x2={W - pr} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.25)" />}
        {labels.map((l, i) => i % step === 0 ? <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-3)">{l}</text> : null)}
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && <><line x1={x(hover)} x2={x(hover)} y1={pt} y2={H - pb} stroke="rgba(255,255,255,.25)" /><circle cx={x(hover)} cy={y(data[hover])} r="4.5" fill={color} stroke="var(--panel)" strokeWidth="2" /></>}
        <rect x={pl} y={pt} width={W - pl - pr} height={H - pt - pb} fill="transparent" />
      </svg>
      {hover !== null && <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover]) / H) * 100}%` }}>{labels[hover]} · {name} <b>{money ? '£' + Math.round(data[hover]).toLocaleString() : Number.isInteger(data[hover]) ? data[hover] : data[hover].toFixed(2)}</b></div>}
    </div>
  );
}

/** Grouped bars: income vs expenses per period. */
export function BarPair({ a, b, labels, names, height = 150 }: { a: number[]; b: number[]; labels: string[]; names: [string, string]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 480, H = height, pl = 44, pr = 10, pt = 10, pb = 22;
  const n = a.length;
  if (!n) return <div className="muted">No data yet.</div>;
  const hi = niceMax(Math.max(1, ...a, ...b));
  const gw = (W - pl - pr) / n;
  const bw = Math.min(14, (gw - 6) / 2);
  const y = (v: number) => pt + (1 - v / hi) * (H - pt - pb);
  const step = Math.max(1, Math.ceil(n / 8));
  const barPath = (x0: number, v: number) => {
    const y0 = y(v), yb = y(0), r = Math.min(4, bw / 2, yb - y0);
    if (yb - y0 < 0.5) return '';
    return `M${x0},${yb}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${yb}Z`;
  };
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="legend"><span><i style={{ background: SERIES[0] }} />{names[0]}</span><span><i style={{ background: SERIES[1] }} />{names[1]}</span></div>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseLeave={() => setHover(null)}>
          {[0, hi / 2, hi].map((t, i) => <g key={i}><line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.07)" /><text x={pl - 6} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--text-3)">{fmtShort(t, true)}</text></g>)}
          {a.map((v, i) => {
            const cx = pl + gw * i + gw / 2;
            return <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={pl + gw * i} y={pt} width={gw} height={H - pt - pb} fill={hover === i ? 'rgba(255,255,255,.04)' : 'transparent'} />
              <path d={barPath(cx - bw - 1, v)} fill={SERIES[0]} />
              <path d={barPath(cx + 1, b[i])} fill={SERIES[1]} />
              {i % step === 0 && <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-3)">{labels[i]}</text>}
            </g>;
          })}
        </svg>
        {hover !== null && <div className="tip" style={{ left: `${((pl + gw * hover + gw / 2) / W) * 100}%`, top: `${(y(Math.max(a[hover], b[hover])) / H) * 100}%` }}>{labels[hover]} · {names[0]} <b>£{Math.round(a[hover]).toLocaleString()}</b> · {names[1]} <b>£{Math.round(b[hover]).toLocaleString()}</b> · Net <b className={a[hover] - b[hover] >= 0 ? 'good' : 'bad'}>£{Math.round(a[hover] - b[hover]).toLocaleString()}</b></div>}
      </div>
    </div>
  );
}

/** Horizontal breakdown bars (single series, sorted), values labelled. */
export function Breakdown({ items, money = true, color = SERIES[0] }: { items: [string, number][]; money?: boolean; color?: string }) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i[1])));
  return (
    <div className="col" style={{ gap: 5 }}>
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 70px', alignItems: 'center', gap: 8 }} title={`${k}: ${money ? '£' : ''}${Math.round(v).toLocaleString()}`}>
          <span className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
          <div style={{ height: 8, background: 'var(--panel-3)', borderRadius: 4 }}><div style={{ width: `${(Math.abs(v) / max) * 100}%`, height: '100%', background: color, borderRadius: 4 }} /></div>
          <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money ? '£' : ''}{Math.round(v).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}
