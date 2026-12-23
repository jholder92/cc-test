// The craving bubbles: a white speech bubble with one clear picture in it, the same picture
// everywhere (over heads, in the HUD, in the Your town panel).
import { useRef } from 'react';
import type { Ctx } from './GameScreen';
import { Icon } from './common';
import { Svg, pixelText } from './look';
import { RAMPS } from '../world/heatmap';
import type { MapKind } from '../sim/footfall';
import { CRAVING_BY_ID, WEATHER } from '../content/town';
import { OBJ_BY_ID } from '../content/objects';
import { needScore, outside, town, weigh, type Weight } from '../sim/town';
import * as A from '../sim/actions';
import { audio } from '../audio/audio';

const s = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const ART: Record<string, [string, string]> = {
  // staff: what's bothering somebody on the team
  s_pay: ['#1c8a4c', `<circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M15.300 8.800c-.5-1.300-1.500-1.900-2.800-1.900-1.800 0-2.900 1.200-2.900 2.900 0 2 1.200 2.900 0 5.700-.2.500-.4.900-.7 1.200h6.700M9 12.500h4.500" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>`],
  s_break: ['#8a5a2b', `<path d="M4 9h12v5.500a5 5 0 01-5 5H9a5 5 0 01-5-5z" fill="currentColor"/><path d="M16 11h1.500a2.300 2.300 0 010 4.600H16M8 3v3M12 3v3" ${s}/>`],
  s_rest: ['#4b57b8', `<path d="M4 8h6l-6 7h6M13 4h5l-5 6h5M14.500 15h4l-4 5h4" ${s}/>`],
  s_clash: ['#c23a34', `<path d="M13.500 2L5 13.500h5.500L9 22l9.500-12.500H13z" fill="currentColor"/>`],
  food: ['#b5541c', `<path d="M4 9h11v5a5 5 0 01-5 5H9a5 5 0 01-5-5z" fill="currentColor"/><path d="M15 10.500h1.800a2.400 2.400 0 010 4.800H15" ${s}/><path d="M7.500 3.200c-.8 1 .8 1.700 0 3M11.300 3.200c-.8 1 .8 1.700 0 3" ${s}/><path d="M3 21.500h13" ${s}/>`],
  water: ['#1f7fc4', `<path d="M12 2.800c3.400 4.200 5.800 7.200 5.800 10.700a5.800 5.800 0 11-11.600 0C6.200 10 8.600 7 12 2.800z" fill="currentColor"/>`],
  toilet: ['#5b4bb5', `<path d="M5.500 3h4v8h-4z" fill="currentColor"/><path d="M4.500 12h14c0 3.600-2 5.700-4.600 6.500V21.500H8.600v-3.300C6 17 4.500 15 4.500 12z" fill="currentColor"/>`],
  seat: ['#8a5a2b', `<path d="M5.200 3.500a1.700 1.700 0 013.400 0V11H17a1.800 1.800 0 011.800 1.800V20a1.400 1.400 0 01-2.800 0v-4H8.200v4a1.400 1.400 0 01-2.900 0z" fill="currentColor"/>`],
  locker: ['#3c6478', `<path d="M6 10.500h12V20H6z" fill="currentColor"/><path d="M8.500 10.500V7.500a3.500 3.500 0 017 0v3" ${s}/>`],
  // side on, like a rack shot: heel loop, straps, black rubber, toe turned down to a point
  shoes: ['#d8394c', `<path d="M4.700 7.200C3.300 4.700 3.600 2.500 5 2.500s2 1.700 1.500 4" fill="none" stroke="#23272e" stroke-width="1.500" stroke-linecap="round"/><path d="M4.300 6l7-.9c.9 2.900 3.300 4.700 6.200 6.600 3.300 2.200 5.200 5.200 5 9.300-2.700-.2-5.200-1.200-7.500-2.700-2.600-1.600-4.700-1.500-6.700.3-2.400 1.700-5.700.6-6-2.400C2 12.600 3.900 9.500 4.300 6z" fill="currentColor"/><path d="M17.800 11.900c3.200 2.200 4.900 5.200 4.700 9.100-2.700-.2-5.200-1.200-7.500-2.700-2.600-1.600-4.700-1.500-6.700.3-2.400 1.700-5.700.6-6-2.400-.2-2 .3-3.800.9-5.600 2.900.7 4.700 2.700 5.200 5.300 2.300-1.200 4.500-.9 6.600.3.500-1.700 1.400-3.200 2.800-4.300z" fill="#23272e"/><path d="M12.600 7.600l-3.900 3.700M15.400 9.900l-3.500 3.900" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/>`],
  shower: ['#1c8f96', `<path d="M4 21V7a4 4 0 018 0" ${s}/><path d="M8 9.500h8" ${s}/><path d="M9 13v.500M12 13v2M15 13v.500M9 17v2M12 18.500v.500M15 16.500v2" ${s}/>`],
  easier: ['#2a8a4a', `<path d="M3 20h18L3 13z" fill="currentColor"/><path d="M12 3.500v6M9 7l3 3 3-3" ${s}/>`],
  harder: ['#b3261e', `<path d="M4 21L16 3l4 18z" fill="currentColor"/><path d="M6 10V4M3.300 6.500L6 3.700l2.700 2.800" ${s}/>`],
  // a new hold on the wall
  fresh: ['#a8328f', `<path d="M3 15.500c-.4-3.600 2.300-6.700 6.200-7 3.800-.3 6.900 1.600 8.700 4.300 1.800 2.800.8 6.700-2.700 8-3.200 1.200-11.700.9-12.200-5.300z" fill="currentColor"/><circle cx="9.800" cy="14.800" r="2" fill="#fff"/><path d="M18.200 1.500l1.200 3.100 3.100 1.200-3.100 1.200-1.200 3.100L17 7l-3.100-1.200L17 4.600z" fill="#f0a81c"/>`],
  space: ['#44546a', `<circle cx="7" cy="8" r="2.600" fill="currentColor"/><circle cx="17" cy="8" r="2.600" fill="currentColor"/><circle cx="12" cy="6.500" r="3" fill="currentColor"/><path d="M2.500 19c0-4 1.800-6.300 4.500-6.300.8 0 1.500.2 2.100.5M21.500 19c0-4-1.800-6.300-4.500-6.300-.8 0-1.500.2-2.100.5" ${s}/><path d="M7.500 20c0-4.600 1.500-8 4.500-8s4.500 3.400 4.500 8z" fill="currentColor"/>`],
  staff: ['#a36a00', `<path d="M4 17a8 8 0 0116 0z" fill="currentColor"/><path d="M3 20h18M12 9V6M10 5.500h4" ${s}/>`],
};
export const wantSvg = (id: string) => pixelText(`<svg viewBox="0 0 24 24" style="color:${ART[id]?.[0] ?? '#444'}">${ART[id]?.[1] ?? ''}</svg>`);
export const WantIcon = ({ id }: { id: string }) => <span className="wicon" dangerouslySetInnerHTML={{ __html: wantSvg(id) }} />;

/** What to do about it: the first thing on the list that can be built right now. */
export function answerWant(ctx: Ctx, id: string) {
  const c = CRAVING_BY_ID[id]; audio.play('click');
  const rack = id === 'shoes' && ctx.sim.st.objects.find((o) => o.type === 'shoe_rack' && (o.stock ?? 10) < 60);
  if (rack) { const r = A.buyShoes(ctx.sim, rack.id, 10); if (r.ok) { audio.play('cash'); ctx.toast('good', '10 more pairs on the rack'); } else ctx.toast('bad', r.reason ?? 'Not possible'); return; }
  if (c.panel) { ctx.openPanel(c.panel); return; }
  if (c.walls && !A.roomForWall(ctx.sim) && A.nextPlot(ctx.sim) !== null) { ctx.setTool({ kind: 'expand' }); ctx.openPanel(null); ctx.toast('info', 'Pick a plot next door', 'Two or three together make room for another wall.'); return; }
  if (c.walls) { ctx.build({ walls: c.walls }); return; }
  const t = c.build?.find((b) => A.unlockedObject(ctx.sim, b).ok);
  if (t) ctx.build({ object: t }); else if (c.build) ctx.toast('info', OBJ_BY_ID[c.build[0]].name, A.unlockedObject(ctx.sim, c.build[0]).reason);
}
/** Show everyone who wants this, all at once. */
export function showWho(ctx: Ctx, id: string) {
  let n = 0; for (const a of ctx.sim.agents) if (a.ai?.visit?.craves?.includes(id)) { a.want = id; a.wantT = 14; n++; }
  ctx.toast('info', n ? `${n} ${n === 1 ? 'person' : 'people'} here right now` : 'Nobody here right now', n ? 'Look for the bubbles.' : 'The people who asked have gone home.');
}
/** Go to where people were when they wanted it. */
export function showWhere(ctx: Ctx, id: string) {
  const at = town(ctx.sim.st).needs[id]?.at; if (!at) return;
  audio.play('click'); ctx.view.cam.focus(at.x, at.z, 14); showWho(ctx, id);
}
export const WEIGHTS: Record<Weight, { label: string; cls: string; tip: string }> = {
  now: { label: 'Fix this first', cls: 'warn', tip: 'It’s costing you happy visitors and new members' },
  soon: { label: 'Worth doing soon', cls: 'accent', tip: 'People notice, but they’ll live with it for now' },
  nice: { label: 'Nice to have', cls: '', tip: 'A small grumble. It can wait' },
};
export function answerLabel(ctx: Ctx, id: string) {
  const c = CRAVING_BY_ID[id];
  if (id === 'shoes' && ctx.sim.st.objects.some((o) => o.type === 'shoe_rack' && (o.stock ?? 10) < 60)) return `Buy 10 pairs (£${10 * A.SHOE_PAIR_COST})`;
  if (c.panel) return c.panel === 'staff' ? 'See staff' : 'See routes'; if (c.walls) { const p = A.nextPlot(ctx.sim); return A.roomForWall(ctx.sim) || p === null ? 'Add a wall' : `Make the gym bigger (from £${p.toLocaleString()})`; }
  const t = c.build?.find((b) => A.unlockedObject(ctx.sim, b).ok); return t ? `Build: ${OBJ_BY_ID[t].name}` : 'How do I get it?';
}

/** Top of the screen: the few things most people are missing. */
export function WantsStrip({ ctx }: { ctx: Ctx }) {
  const t = town(ctx.sim.st);
  if (!t.themes.length) return null;
  return <div className="wants" title="What most people want and can’t get">
    <span className="wl">People want</span>
    {t.themes.map((id) => ({ id, w: weigh(ctx.sim.st, id, t.needs[id] ?? { today: 0, before: 0, had: 0 }).level })).map(({ id, w }) => <button key={id} className={w === 'now' ? 'first' : ''} onClick={() => { audio.play('click'); showWho(ctx, id); ctx.openPanel('town', 'wants'); }} title={`${WEIGHTS[w].label}. ${CRAVING_BY_ID[id].fix}`}><WantIcon id={id} /><span>{CRAVING_BY_ID[id].name}</span><b>{Math.round(needScore(t.needs[id] ?? { today: 0, before: 0, had: 0 }))}</b></button>)}
  </div>;
}
export const temp = (v: number) => `${Math.round(v)}°`;
export function WeatherChip({ ctx, cls = 'chip' }: { ctx: Ctx; cls?: string }) {
  const st = ctx.sim.st, w = WEATHER[town(st).weather[0]];
  return <button className={cls} aria-label="Weather" title={`${w.name}. ${w.note}`} onClick={() => ctx.openPanel('town', 'today')}><i className="wx">{w.icon}</i><span>{temp(outside(st))}</span></button>;
}
export const ClipIcon = () => <Svg className="clip" viewBox="0 0 24 24"><path d="M14.500 2.800c3.400 0 5.300 2.500 5 5.700l-.9 8.200c-.3 2.900-2.200 4.700-5 4.700H9.300c-3 0-5-2.400-4.600-5.200L6 6.800c.4-2.500 2.200-4 4.600-4z" fill="none" stroke="#f3bd3c" strokeWidth="3" /><path d="M6.300 8.500L5.200 15" stroke="#fff0c2" strokeWidth="3.200" /></Svg>;

// ---------------------------------------------------------------- floor maps
const MAPS: [MapKind | null, string][] = [[null, 'Off'], ['busy', 'Busy'], ['mood', 'Mood']];
const setMap = (ctx: Ctx, k: MapKind | null) => { ctx.view.map = k; audio.play('click'); };
/** Desktop: a row of floor maps beside the camera buttons, with a key while one is showing. */
export function MapPicker({ ctx }: { ctx: Ctx }) {
  const k = ctx.view.map, r = k ? RAMPS[k] : null;
  return <div className="maps">{r && <MapKey k={k!} />}<div className="mapbar"><Icon name="eye" />{MAPS.map(([id, l]) => <button key={l} className={k === id ? 'on' : ''} title={id ? `${RAMPS[id].name}, shown on the floor` : 'No floor map'} onClick={() => setMap(ctx, id)}>{l}</button>)}</div></div>;
}
export const MapKey = ({ k }: { k: MapKind }) => <div className="mapkey"><b>{RAMPS[k].name}</b><span>{RAMPS[k].low}</span><i style={{ background: RAMPS[k].css }} /><span>{RAMPS[k].high}</span></div>;
/** Phone: one button that steps through them. */
export function MapButton({ ctx }: { ctx: Ctx }) {
  const i = MAPS.findIndex(([k]) => k === ctx.view.map), k = MAPS[i][0];
  return <>{k && <MapKey k={k} />}<button aria-label="Floor maps" className={k ? 'on' : ''} onClick={() => setMap(ctx, MAPS[(i + 1) % MAPS.length][0])}><Svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="3" fill="currentColor" /></Svg></button></>;
}
/** What the speakers just said, for a few seconds. */
export function Tannoy({ ctx }: { ctx: Ctx }) {
  const q = ctx.sim.tannoy, seen = useRef({ n: q?.n ?? 0, t: 0 });
  if (q && q.n !== seen.current.n) seen.current = { n: q.n, t: performance.now() };
  if (!q || !seen.current.t || performance.now() - seen.current.t > 7500) return null;
  return <div className="tannoy" key={q.n}><Svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L13 19V5L7.500 9.500z" fill="currentColor" /><path d="M16 9a4.200 4.200 0 010 6M18.600 6.500a8 8 0 010 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></Svg><span>{q.text}</span></div>;
}
