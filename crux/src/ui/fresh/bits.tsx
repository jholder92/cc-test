// Small shared pieces of the new interface.
import { Svg } from '../look';
import type { ReactNode } from 'react';
import { audio } from '../../audio/audio';
import { Glyph, type GlyphName } from './art';

export const tap = (fn: () => void) => () => { audio.play('click'); fn(); };
/** Minus, a value, plus. The buttons are big enough for a thumb. */
export function Step({ value, down, up, noDown, noUp, label }: { value: ReactNode; down: () => void; up: () => void; noDown?: boolean; noUp?: boolean; label: string }) {
  return <span className="f-step"><button aria-label={`Less: ${label}`} disabled={noDown} onClick={tap(down)}><Glyph n="minus" /></button><b>{value}</b><button aria-label={`More: ${label}`} disabled={noUp} onClick={tap(up)}><Glyph n="plus" /></button></span>;
}
/** A round gauge with an icon in the middle. */
export function Ring({ v, icon, color, size = 40 }: { v: number; icon: GlyphName; color: string; size?: number }) {
  const r = 17, c = 2 * Math.PI * r;
  return <span className="f-ring" style={{ width: size, height: size, color }}><Svg viewBox="0 0 40 40"><circle cx="20" cy="20" r={r} fill="none" stroke="var(--f-track)" strokeWidth="4.500" /><circle cx="20" cy="20" r={r} fill="none" stroke="currentColor" strokeWidth="4.500" strokeLinecap="round" strokeDasharray={`${Math.max(0.01, Math.min(1, v)) * c} ${c}`} transform="rotate(-90 20 20)" /></Svg><Glyph n={icon} /></span>;
}
export const moodColor = (v: number) => (v > 0.6 ? 'var(--f-good)' : v > 0.42 ? 'var(--f-warn)' : 'var(--f-bad)');
export function Seg<T extends string>({ on, set, items }: { on: T; set: (t: T) => void; items: [T, string, GlyphName?][] }) {
  return <div className="f-seg" role="tablist">{items.map(([id, label, icon]) => <button key={id} role="tab" aria-selected={on === id} className={on === id ? 'on' : ''} onClick={tap(() => set(id))}>{icon && <Glyph n={icon} />}<span>{label}</span></button>)}</div>;
}
