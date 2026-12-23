// Pictures for the interface: 3D renders of everything you can build or hire, the 3D icons,
// and the small signs that go on buttons.
import { ATLAS } from './atlas';
import { GLYPH } from './glyphs';
import { Svg, art } from '../look';

export type PicKind = 'objects' | 'walls' | 'rooms' | 'people' | 'icons';
const A: Record<PicKind, { cols: number; rows: number; ids: string[] }> = ATLAS;
export const hasPic = (kind: PicKind, id: string) => A[kind].ids.includes(id);
/** One picture out of the sheet. It fills whatever box it is put in. */
export function Pic({ kind, id, className = '' }: { kind: PicKind; id: string; className?: string }) {
  const a = A[kind], i = a.ids.indexOf(id); if (i < 0) return <span className={`f-pic none ${className}`} />;
  const c = i % a.cols, r = Math.floor(i / a.cols), at = (n: number, of: number) => (of > 1 ? (n / (of - 1)) * 100 : 0);
  return <span className={`f-pic ${className}`} style={{ backgroundImage: `url(${art('ui', kind)})`, backgroundSize: `${a.cols * 100}% ${a.rows * 100}%`, backgroundPosition: `${at(c, a.cols)}% ${at(r, a.rows)}%` }} />;
}

/** One of the toy-like 3D icons (modelled in blender/icons.py). */
export const Icon = ({ n, size, className = '' }: { n: string; size?: number; className?: string }) => <span className={`f-ico ${className}`} style={size ? { width: size, height: size } : undefined} aria-hidden="true"><Pic kind="icons" id={n} /></span>;
export type GlyphName = keyof typeof GLYPH;
/** A plain one-colour sign, for buttons and anything smaller than a thumbnail. */
export const Glyph = ({ n, className = '' }: { n: GlyphName; className?: string }) => <Svg className={`f-g ${className}`} viewBox="0 0 256 256" aria-hidden="true"><path d={GLYPH[n]} fill="currentColor" /></Svg>;
