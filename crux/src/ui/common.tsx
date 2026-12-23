// Shared UI helpers: formatting, icons, small widgets and app settings.
import { Svg } from './look';
import { useState, type ReactNode } from 'react';
import type { Settings } from '../sim/types';

export const money = (v: number) => (v < 0 ? '-£' : '£') + Math.abs(Math.round(v)).toLocaleString();
export const moneyK = (v: number) => Math.abs(v) >= 100000 ? (v < 0 ? '-£' : '£') + (Math.abs(v) / 1000).toFixed(0) + 'k' : money(v);
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const clock = (minute: number) => { const m = Math.floor(minute) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const sumVals = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

export function Stars({ v, size = 13 }: { v: number; size?: number }) {
  const full = Math.floor(v + 0.25);
  return <span className="stars" style={{ fontSize: size }} title={`${v.toFixed(2)} stars`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < full ? '' : 'off'}>★</span>)}</span>;
}

export function Bar({ v, color }: { v: number; color?: string }) {
  const c = color ?? (v > 0.66 ? 'var(--good)' : v > 0.4 ? 'var(--warn)' : 'var(--bad)');
  return <div className="bar"><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: c }} /></div>;
}

export function StatLine({ label, v, text, color }: { label: string; v: number; text?: string; color?: string }) {
  return <div className="statline"><span className="muted">{label}</span><Bar v={v} color={color} /><span style={{ textAlign: 'right' }}>{text ?? pct(v)}</span></div>;
}

const P = (d: string) => <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />;
export const ICONS: Record<string, ReactNode> = {
  select: P('M5 3l14 8-6 2-2 6z'),
  build: <>{P('M3 21h18')}{P('M5 21V9l7-5 7 5v12')}{P('M10 21v-6h4v6')}</>,
  wall: <>{P('M4 20L8 4h8l4 16z')}<circle cx="10" cy="9" r="1.2" fill="currentColor" /><circle cx="14" cy="13" r="1.4" fill="currentColor" /><circle cx="10.5" cy="16" r="1.1" fill="currentColor" /></>,
  undo: <>{P('M9 7L4.5 11.5 9 16')}{P('M5 11.5h9a5 5 0 010 10h-2')}</>,
  zone: <>{P('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4z')}{P('M13 13h7v7h-7z')}</>,
  partition: <>{P('M3 12h7M14 12h7')}{P('M10 8v8M14 8v8')}</>,
  expand: <>{P('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</>,
  remove: <>{P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}</>,
  move: <>{P('M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3')}</>,
  finance: <>{P('M4 20V10M10 20V4M16 20v-7M22 20H2')}</>,
  staff: <>{P('M16 20v-1a4 4 0 00-8 0v1')}<circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />{P('M20 20v-1a3 3 0 00-2-2.8M17 4.5a3 3 0 010 6')}</>,
  people: <>{P('M17 20v-1a5 5 0 00-10 0v1')}<circle cx="12" cy="7" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" /></>,
  grow: <>{P('M3 20h18M5 20v-5h4v5M10 20V10h4v10M15 20V5h4v15')}</>,
  contracts: <>{P('M7 3h8l4 4v14H7z')}{P('M15 3v4h4M10 12h6M10 16h6')}</>,
  routes: <>{P('M6 21c0-6 12-6 12-12V3')}<circle cx="6" cy="21" r="0.5" />{P('M15 6l3-3 3 3')}</>,
  rep: P('M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'),
  programme: <>{P('M4 6h16v14H4z')}{P('M4 10h16M9 3v4M15 3v4')}</>,
  town: <>{P('M3 21V11l5-3 5 3v10M13 21V6l4-3 4 3v15M2 21h20')}{P('M7 14h2M7 17.5h2M16.5 9h1.500M16.5 13h1.500M16.5 17h1.500')}</>,
  goals: <>{P('M5 21V4')}{P('M5 4h12l-2 4 2 4H5')}</>,
  settings: <><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />{P('M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1')}</>,
  save: <>{P('M5 3h11l3 3v15H5z')}{P('M8 3v5h7V3M8 21v-7h8v7')}</>,
  messages: <>{P('M4 5h16v11H8l-4 4z')}</>,
  ropes: <>{P('M8 3c0 6 8 6 8 12s-4 6-4 6')}{P('M5 3h6')}<circle cx="12" cy="21" r="1.2" fill="currentColor" /></>,
  hang: <>{P('M3 7h18v5H3z')}{P('M7 9.5h2M11 9.5h2M15 9.5h2')}{P('M5 12v4M19 12v4')}</>,
  pause: <>{P('M8 5v14M16 5v14')}</>,
  play: <path d="M7 5l12 7-12 7z" fill="currentColor" />,
  eye: <>{P('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z')}<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" /></>,
};
export const Icon = ({ name }: { name: string }) => <Svg viewBox="0 0 24 24">{ICONS[name]}</Svg>;

// ------------------------------------------------------------------ settings
const SKEY = 'crux.settings';
export const defaultSettings: Settings = { music: 0.45, sfx: 0.7, ambience: 0.6, quality: 'high', edgeScroll: false, autosave: true, showGrid: false, renderer: 'auto', ...(document.documentElement.dataset.look === 'pixel' ? { look: 'pixel' as const } : {}) }; // a page marked data-look="pixel" opens as pixel art
/** High graphics until somebody picks something else. Settings saved before `picked` existed only held the old default. */
export function loadSettings(): Settings { try { const s = { ...defaultSettings, ...JSON.parse(localStorage.getItem(SKEY) ?? '{}') }; return s.picked ? s : { ...s, quality: defaultSettings.quality }; } catch { return { ...defaultSettings }; } }
export function saveSettings(s: Settings) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }

export function Slider({ label, value, min, max, step = 1, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="col" style={{ gap: 2 }}>
      <span className="row"><span className="muted">{label}</span><span className="spacer" /><b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt ? fmt(value) : value}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

/** Deleting a save can't be undone, so it asks once. */
export function DeleteSave({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return <button className="btn small danger" onBlur={() => setSure(false)} onClick={(e) => { e.stopPropagation(); if (sure) { setSure(false); onDelete(); } else setSure(true); }}>{sure ? 'Delete for good?' : 'Delete'}</button>;
}

export function initials(name: string) { return name.split(' ').map((s) => s[0]).join('').slice(0, 2); }
export function rgbCss(c: [number, number, number]) { return `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`; }
