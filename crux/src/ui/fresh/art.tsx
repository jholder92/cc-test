// Pictures for the interface: 3D renders of everything you can build or hire, little faces
// for the team, and the chunky icons.
import type { ReactNode } from 'react';
import type { Appearance } from '../../character/appearance';
import { rgbCss } from '../common';
import { ATLAS } from './atlas';

export type PicKind = 'objects' | 'walls' | 'rooms' | 'people';
const A = ATLAS as Record<PicKind, { cols: number; rows: number; ids: string[] }>;
export const hasPic = (kind: PicKind, id: string) => A[kind].ids.includes(id);
/** One picture out of the sheet. It fills whatever box it is put in. */
export function Pic({ kind, id, className = '' }: { kind: PicKind; id: string; className?: string }) {
  const a = A[kind], i = a.ids.indexOf(id); if (i < 0) return <span className={`f-pic none ${className}`} />;
  const c = i % a.cols, r = Math.floor(i / a.cols), at = (n: number, of: number) => (of > 1 ? (n / (of - 1)) * 100 : 0);
  return <span className={`f-pic ${className}`} style={{ backgroundImage: `url(ui/${kind}.webp)`, backgroundSize: `${a.cols * 100}% ${a.rows * 100}%`, backgroundPosition: `${at(c, a.cols)}% ${at(r, a.rows)}%` }} />;
}

/** A small drawn face in somebody's own colours, looking how they feel. */
export function Face({ a, mood = 0.7, size = 52 }: { a: Appearance; mood?: number; size?: number }) {
  const skin = rgbCss(a.skin), hair = rgbCss(a.hair), top = rgbCss(a.topColor), long = ['long', 'ponytail', 'bun', 'braid', 'bob', 'waves', 'curly'].includes(a.hairStyle), bald = a.hairStyle === 'bald';
  const big = a.hairStyle === 'curly', k = (Math.max(0, Math.min(1, mood)) - 0.45) * 13, hat = a.headwear === 'beanie' || a.headwear === 'cap';
  return <svg className="f-face" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <defs><clipPath id="fc"><circle cx="24" cy="24" r="24" /></clipPath></defs>
    <g clipPath="url(#fc)">
      {!bald && (big ? <circle cx="24" cy="19" r="15.500" fill={hair} /> : long ? <path d="M10 40V20a14 14 0 0128 0v20z" fill={hair} /> : null)}
      {a.hairStyle === 'bun' && <circle cx="24" cy="6" r="5" fill={hair} />}
      <path d="M8 50c0-9 7-13 16-13s16 4 16 13z" fill={top} /><path d="M19.500 31h9v7a4.500 4.500 0 01-9 0z" fill={skin} /><path d="M19.500 34c3 2.500 6 2.500 9 0v2c-3 2-6 2-9 0z" fill="#000" opacity=".12" />
      <ellipse cx="24" cy="23" rx="10.500" ry="12" fill={skin} /><circle cx="13.600" cy="24" r="2.200" fill={skin} /><circle cx="34.400" cy="24" r="2.200" fill={skin} />
      {!bald && <path d="M13 22c-1-9 4-13.500 11-13.500S36 13 35 22c-1.500-3-3-5-5-6-4 1.500-9 1.500-12-.5-2.500 1.500-4 3.500-5 6.500z" fill={hair} />}
      {hat && <path d="M12.500 17.500C12.500 10 17 6.500 24 6.500s11.500 3.500 11.500 11c-7-2-16-2-23 0z" fill={rgbCss(a.headwearColor)} />}
      {a.facialHair !== 'none' && <path d={a.facialHair === 'moustache' ? 'M19 28.200c2-1.800 8-1.800 10 0-2 1.400-8 1.400-10 0z' : 'M13.800 25c.5 7 4.500 10.500 10.200 10.500S33.700 32 34.200 25c-1.500 2.500-3 3-5 3-3-.8-7-.8-10 0-2.400 0-4-.5-5.400-3z'} fill={hair} opacity={a.facialHair === 'stubble' ? 0.3 : 0.95} />}
      <circle cx="20" cy="22.500" r="1.700" fill="#26313d" /><circle cx="28" cy="22.500" r="1.700" fill="#26313d" />
      <path d={k < 0 ? 'M17.800 19.200l3.800 1M30.200 19.200l-3.800 1' : 'M17.800 19.600q2-1.500 4-.4M30.200 19.600q-2-1.500-4-.4'} stroke={a.facialHair !== 'none' && !bald ? hair : '#3a2c22'} strokeWidth="1.300" fill="none" strokeLinecap="round" />
      {a.glasses && <g fill="none" stroke="#26313d" strokeWidth="1.200"><circle cx="19.800" cy="22.800" r="3.600" /><circle cx="28.200" cy="22.800" r="3.600" /><path d="M23.400 22.500h1.200" /></g>}
      <path d={`M20 ${29.200 - k * 0.12}Q24 ${29.200 + k * 0.75} 28 ${29.200 - k * 0.12}`} stroke="#8d3f3a" strokeWidth="1.800" fill={k > 4 ? '#fff' : 'none'} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>;
}

const S = (d: string, w = 2.2) => <path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const F = (d: string, o = 1) => <path d={d} fill="currentColor" opacity={o} />;
export const GLYPH: Record<string, ReactNode> = {
  build: <>{F('M12.700 3.200c2.900-1.500 6.300-.9 8.400 1.300l-3 .7-.7 2.800-2.300 2.300-4.300-4.300z')}{F('M10.100 7.300l4.300 4.300-8.200 8.300a2.300 2.300 0 01-3.300 0l-1-1a2.300 2.300 0 010-3.300z', .7)}</>,
  team: <><circle cx="8.600" cy="8" r="3.900" fill="currentColor" />{F('M1.500 20c0-4.500 3-7 7.100-7s7.100 2.500 7.100 7z')}<circle cx="17" cy="9" r="3" fill="currentColor" opacity=".6" />{F('M17.500 20h5c0-4-2-6.300-5.500-6.300-.7 0-1.300.1-1.900.3 1.600 1.400 2.400 3.500 2.400 6z', .6)}</>,
  events: <>{F('M4 21L9.500 7.500l7 7z')}{S('M14 9.500c0-3 .5-5 2.500-6.500M16.500 11.500c2-1.500 3.500-1.800 5.500-1')}<circle cx="11" cy="3.500" r="1.500" fill="currentColor" opacity=".7" /><circle cx="20.500" cy="5.500" r="1.500" fill="currentColor" opacity=".7" /><circle cx="19" cy="17" r="1.500" fill="currentColor" opacity=".7" /></>,
  money: <><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M15.800 8.400c-.6-1.500-1.800-2.200-3.200-2.200-2 0-3.300 1.400-3.300 3.300 0 2.200 1.300 3.200 0 6.500-.2.600-.5 1-.8 1.400h7.600M8.500 12.400h5" stroke="var(--glyph-gap, #fff)" strokeWidth="1.900" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
  gym: <>{F('M2 11L12 3l10 8v2h-2.500v8h-15v-8H2z', .95)}<path d="M8.500 21l1.200-8h4.600l1.200 8z" fill="var(--glyph-gap, #fff)" /><circle cx="11.300" cy="15.300" r=".9" fill="currentColor" /><circle cx="13" cy="18" r=".9" fill="currentColor" /></>,
  back: S('M14.500 5l-7 7 7 7', 2.800), close: S('M6 6l12 12M18 6L6 18', 2.800), search: <><circle cx="10.500" cy="10.500" r="6.500" fill="none" stroke="currentColor" strokeWidth="2.400" />{S('M15.500 15.500L21 21', 2.600)}</>,
  undo: <>{S('M9 6L4 11l5 5', 2.500)}{S('M4.500 11h9.500a5.500 5.500 0 010 9h-2', 2.500)}</>, bin: <>{S('M4 7h16M9 7V4h6v3')}{F('M6 9h12l-1 12H7z')}</>,
  turn: <>{S('M19.500 9A8 8 0 104 14.500', 2.500)}{S('M20 3.500V9h-5.500', 2.500)}</>, lock: <>{S('M8 11V8a4 4 0 018 0v3', 2.400)}<rect x="5" y="10.500" width="14" height="10" rx="2.500" fill="currentColor" /></>,
  plus: S('M12 5v14M5 12h14', 2.800), minus: S('M5 12h14', 2.800), tick: S('M5 12.500l4.500 4.500L19 7.500', 3), sun: <><circle cx="12" cy="12" r="4.600" fill="currentColor" />{S('M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400')}</>,
  moon: F('M20 14.500A8.500 8.500 0 019.500 4a8.500 8.500 0 1010.500 10.500z'), dusk: <>{F('M5 15a7 7 0 0114 0z')}{S('M2 18.500h20M12 3v2M4 8l1.500 1.200M20 8l-1.500 1.200')}</>,
  heart: F('M12 20.500S3.500 15.500 3.500 9.300C3.500 6.300 5.700 4.500 8 4.500c1.700 0 3.200.9 4 2.400.8-1.500 2.300-2.400 4-2.400 2.300 0 4.500 1.800 4.500 4.800 0 6.200-8.500 11.200-8.500 11.200z'), bolt: F('M13.500 2L4.500 13.500H11L9.500 22 19.500 9.800H13z'), star: F('M12 2.500l2.900 6.100 6.600.9-4.800 4.600 1.200 6.700L12 17.600l-5.900 3.200 1.200-6.700L2.500 9.500l6.600-.9z'),
  flag: <>{S('M5.500 21.500V3', 2.400)}{F('M7 3.500h12.500l-2.800 4.300 2.800 4.200H7z')}</>, wall: <>{F('M5 21L7.500 3h9L19 21z', .85)}{[[10, 8], [13.800, 12], [10, 16]].map(([x, y]) => <circle key={y} cx={x} cy={y} r="1.500" fill="var(--glyph-gap, #fff)" />)}</>,
  door: <>{F('M5 21V4.500A1.500 1.500 0 016.500 3h11A1.500 1.500 0 0119 4.500V21z', .9)}<circle cx="15.200" cy="12.500" r="1.400" fill="var(--glyph-gap, #fff)" /></>, window: <><rect x="3.500" y="4" width="17" height="16" rx="1.500" fill="none" stroke="currentColor" strokeWidth="2.200" />{S('M12 4v16M3.500 12h17')}</>, part: <>{F('M2.500 7h19v11h-19z', .85)}<path d="M2.500 12.500h19M9 7v5.500M15.500 12.500V18" stroke="var(--glyph-gap, #fff)" strokeWidth="1.300" /></>,
  rubber: <>{F('M13.500 3.500l7 7-8 8h-5l-4-4z', .9)}{S('M8 21h12')}</>, land: <>{S('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', 2.500)}{S('M12 8.500v7M8.500 12h7', 2.200)}</>, roof: <>{F('M2 12L12 4l10 8-1.500 1.500L12 7l-8.500 6.500z')}{S('M12 21v-8M9 15.500L12 12.500l3 3', 2.300)}</>, copy: <><rect x="4" y="8" width="12" height="12" rx="2.500" fill="currentColor" />{S('M9 5h9a2 2 0 012 2v9', 2.200)}</>, brush: <>{F('M20.500 3.500c1 1 .8 2-.3 3.300l-6.500 7.400-3.500-3.500L17.500 4c1.200-1.200 2.200-1.300 3-.5z')}{F('M9 12l3.300 3.300c.3 3.500-3 5.500-8.300 5.200 1.500-1 1.800-2.400 2-4.500C6.200 13.700 7.500 12.200 9 12z', .7)}</>,
  target: <><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.200" /><circle cx="12" cy="12" r="3.600" fill="currentColor" /></>, home: S('M4 9V5a1 1 0 011-1h4M20 9V5a1 1 0 00-1-1h-4M4 15v4a1 1 0 001 1h4M20 15v4a1 1 0 01-1 1h-4', 2.300), megaphone: <>{F('M3 9.500h5L18 4v16L8 14.500H3z')}{S('M21 9.500v5M7 15l1.500 5.500')}</>, bank: <>{F('M2.500 9L12 3l9.500 6v1.500h-19zM2.500 19h19v2h-19z')}{S('M6 11.500v6.500M10 11.500v6.500M14 11.500v6.500M18 11.500v6.500')}</>, chart: S('M4 20V11M10 20V4M16 20v-7M21.500 20.500h-19', 2.600), tag: <>{F('M3 11.500V4a1 1 0 011-1h7.500L21 12.500 12.500 21z')}<circle cx="7.500" cy="7.500" r="1.600" fill="var(--glyph-gap, #fff)" /></>,
  cap: <>{F('M12 4L1.500 9 12 14l10.500-5z')}{F('M6 12.500v4c2.500 2.500 9.500 2.500 12 0v-4L12 15.500z', .7)}</>, cup: <>{F('M4 8h13v6.500A5.500 5.500 0 0111.500 20h-2A5.500 5.500 0 014 14.500z')}{S('M17 10h1.500a2.500 2.500 0 010 5H17M8 2.500v2.500M12.500 2.500v2.500')}</>, clash: F('M13 2l-2.500 6.500L16 9l-6 13 1.500-8L6 13.500z'), eye: <>{S('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z')}<circle cx="12" cy="12" r="3.200" fill="currentColor" /></>, bag: <>{F('M5 8h14l1 13H4z')}{S('M8.500 10V7a3.500 3.500 0 017 0v3')}</>, cal: <>{F('M3.500 6h17v14.500h-17z', .9)}{S('M8 3v4M16 3v4')}<path d="M3.500 10.500h17" stroke="var(--glyph-gap, #fff)" strokeWidth="1.500" /></>,
  gear: <><circle cx="12" cy="12" r="6.500" fill="none" stroke="currentColor" strokeWidth="3.600" />{S('M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100', 2.800)}</>, mail: <>{F('M3 5h18v14H3z', .9)}<path d="M4 6.500l8 6 8-6" stroke="var(--glyph-gap, #fff)" strokeWidth="1.700" fill="none" /></>, disk: <>{F('M4 3h13l4 4v14H4z', .9)}<path d="M8 4v5h7V4M8 20v-6h8v6" stroke="var(--glyph-gap, #fff)" strokeWidth="1.600" fill="none" /></>, deal: <>{F('M6 2.500h9l4 4v15H6z', .9)}<path d="M9 11h7M9 14.500h7M9 18h4" stroke="var(--glyph-gap, #fff)" strokeWidth="1.500" /></>, town: <>{F('M2 21V11l5-3 5 3v10z', .7)}{F('M13 21V6l4.500-3.500L22 6v15z')}<path d="M16 9.500h3M16 13h3M16 16.500h3" stroke="var(--glyph-gap, #fff)" strokeWidth="1.500" /></>, grow: S('M3 21h18M5 21v-5h3.500v5M10.300 21V11h3.500v10M15.500 21V5H19v16', 2.300), holds: <><circle cx="7" cy="7.500" r="4" fill="currentColor" /><circle cx="17" cy="12" r="3.300" fill="currentColor" opacity=".7" />{F('M4 17c2-2.500 6-2 7 .5s-1 4-3.500 4S2.500 19 4 17z')}</>,
};
export const Glyph = ({ n, className = '' }: { n: string; className?: string }) => <svg className={`f-g ${className}`} viewBox="0 0 24 24" aria-hidden="true">{GLYPH[n]}</svg>;
