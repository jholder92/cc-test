// The phone interface: one status strip, one tab bar, and everything else in a sheet
// that slides up from the bottom and gets out of the way while you build.
import { Svg } from './look';
import { growReady, moveOn } from '../sim/growth';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ctx, Tool } from './GameScreen';
import type { PanelId } from './hud';
import { Solid } from './hud';
import { Icon, clock, moneyK } from './common';
import { DAYS } from '../sim/types';
import { gymCapacity } from '../sim/daily';
import { metric } from '../sim/progress';
import { canUndo } from '../sim/undo';
import { EVENT_BY_ID } from '../content/progression';
import { WALL_BY_ID } from '../content/walls';
import { BuzzMeter } from './fun';
import { audio } from '../audio/audio';
import { town } from '../sim/town';
import { CHALLENGES } from '../content/town';
import { MapButton, WantsStrip, WeatherChip } from './wants';

function useMedia(q: string) {
  const [on, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); f(); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}
/** phone-sized in either direction */
export const useCompact = () => useMedia('(max-width: 960px), (max-height: 480px)');
export const useCoarse = () => useMedia('(pointer: coarse)');

const tap = (fn: () => void) => () => { audio.play('click'); fn(); };

/** Money, time and speed on one line; the health of the gym on the next. */
export function StatusStrip({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx, st = sim.st;
  const guests = sim.agents.filter((a) => a.kind === 'customer').length, cap = Math.round(gymCapacity(sim)), sat = metric(st, 'satisfaction');
  const speeds = [1, 3, 8, 20], e = sim.events[0];
  const next = e ? undefined : st.events.find((q) => q.status === 'booked' && q.day === st.day && q.hour * 60 > st.minute);
  const done = st.objectives.filter((o) => o.done).length, ch = town(st).challenge, move = moveOn(st);
  const chip = (label: string, body: ReactNode, p: PanelId, cls = '') => <button key={label} aria-label={label} className={`mchip ${cls}`} onClick={tap(() => ctx.openPanel(p))}>{body}</button>;
  return (
    <div className="mstrip">
      <div className="mrow">
        <button className={`mmoney ${st.money < 0 ? 'bad' : ''}`} onClick={tap(() => ctx.openPanel('finance'))}>{st.sandbox?.infiniteMoney || st.cheatMoney ? '£∞' : moneyK(st.money)}</button>
        <span className="mtime"><b>{clock(st.minute)}</b><i>{DAYS[st.day % 7].slice(0, 3)}, day {st.day + 1}</i></span>
        <span className="mspeed">
          <button aria-label={sim.paused ? 'Play' : 'Pause'} className={sim.paused ? 'on' : ''} onClick={tap(() => { sim.paused = !sim.paused; })}>
            <Svg viewBox="0 0 24 24" width="17" height="17">{sim.paused ? <path d="M8 5l12 7-12 7z" fill="currentColor" /> : <path d="M8.500 5v14M15.500 5v14" stroke="currentColor" strokeWidth="3.200" strokeLinecap="round" />}</Svg>
          </button>
          <button aria-label="Change speed" onClick={tap(() => { sim.paused = false; sim.speed = speeds[(speeds.indexOf(sim.speed) + 1) % speeds.length]; })}>{sim.speed}×</button>
        </span>
      </div>
      <div className="mrow chips">
        <WeatherChip ctx={ctx} cls="mchip" /><BuzzMeter ctx={ctx} cls="mchip" />
        {chip('Climbers', <><Icon name="people" /><span className={guests > cap ? 'warn' : ''}>{guests}<em>/{cap}</em></span></>, 'people')}
        {chip('Satisfaction', <><span className={`mood ${sat >= 0.7 ? 'g' : sat >= 0.5 ? 'm' : 'b'}`} />{sat > 0 ? `${Math.round(sat * 100)}%` : '–'}</>, 'rep')}
        {chip('Reputation', <><span className="star">★</span>{st.reputation.toFixed(1)}</>, 'rep')}
        {st.objectives.length > 0 && chip('Goals', <><Icon name="goals" />{done}<em>/{st.objectives.length}</em></>, 'goals')}
      </div>
      {e && <button className="mlive" onClick={tap(() => { if (sim.byId.has(e.star)) ctx.view.followAgent(e.star); else if (e.venue) { ctx.view.cam.follow = null; ctx.view.cam.focus(e.venue.x - e.venue.nx, e.venue.z - e.venue.nz); } })}><span className="dotlive" /><b>{e.name}</b><span>{e.now || e.label}</span><u>Watch</u></button>}
      <WantsStrip ctx={ctx} />
      {!e && ch && (ch.status !== 'booked' || ch.day === st.day) && <button className="mlive" onClick={tap(() => ctx.openPanel('town', 'today'))}><span className="dotlive" /><b>{ch.status === 'offer' ? 'Challenge' : CHALLENGES[ch.kind].title}</b><span>{ch.status === 'offer' ? `${CHALLENGES[ch.kind].title}: take it on?` : ch.status === 'running' && ch.need > 1 ? `${ch.done} of ${ch.need}` : `today at ${clock(ch.minute)}`}</span></button>}
      {!e && !ch && move && st.day >= (st.flags.moveHush ?? 0) && <button className="mlive" onClick={tap(() => { st.flags.moveHush = st.day + 2; ctx.openPanel('grow', 'building'); })}><b>Ready for a bigger gym</b><span>{move.next.name}</span><u>See it</u></button>}
      {next && <button className="mlive soft" onClick={tap(() => ctx.openPanel('programme'))}><span className="dotlive off" /><b>{next.hour}:00</b><span>{EVENT_BY_ID[next.type].name}</span></button>}
    </div>
  );
}

export type MobileSheet = 'more' | null;
export function TabBar({ ctx, active, go }: { ctx: Ctx; active: string | null; go: (id: 'build' | 'walls' | 'routes' | 'staff' | 'more') => void }) {
  const st = ctx.sim.st;
  const dot = st.messages.some((m) => !m.read) || st.contracts.some((c) => c.status === 'offer') || growReady(st);
  const tabs: ['build' | 'walls' | 'routes' | 'staff' | 'more', string, ReactNode][] = [
    ['build', 'Build', <Solid name="hammer" />], ['walls', 'Walls', <Solid name="draft" />], ['routes', 'Routes', <Solid name="hold" />], ['staff', 'Staff', <Solid name="person" />],
    ['more', 'Manage', <Svg viewBox="0 0 24 24"><g fill="currentColor"><rect x="3.500" y="3.500" width="7.200" height="7.200" rx="2" /><rect x="13.300" y="3.500" width="7.200" height="7.200" rx="2" /><rect x="3.500" y="13.300" width="7.200" height="7.200" rx="2" /><rect x="13.300" y="13.300" width="7.200" height="7.200" rx="2" /></g></Svg>],
  ];
  return <nav className="mtabs">{tabs.map(([id, label, icon]) => <button key={id} className={active === id ? 'on' : ''} onClick={tap(() => go(id))}>{icon}<span>{label}</span>{id === 'more' && dot && <i className="dot" />}</button>)}</nav>;
}

/** Everything that isn't a tab, as big tiles. */
export function MoreSheet({ ctx, open, tool, layout }: { ctx: Ctx; open: (p: PanelId) => void; tool: (t: Tool) => void; layout: () => void }) {
  const st = ctx.sim.st, undoable = canUndo(ctx.sim);
  const P: [PanelId, string, string, boolean?][] = [
    ['town', 'town', 'Your town', town(st).challenge?.status === 'offer'], ['finance', 'finance', 'Finance'], ['programme', 'programme', 'Events'], ['people', 'people', 'Climbers'], ['grow', 'grow', 'Grow', growReady(st)],
    ['contracts', 'contracts', 'Contracts', st.contracts.some((c) => c.status === 'offer')], ['rep', 'rep', 'Reputation'], ['goals', 'goals', 'Goals'], ['messages', 'messages', 'Messages', st.messages.some((m) => !m.read)],
  ];
  const tile = (key: string, icon: string, label: string, fn: () => void, dot = false, off = false) => <button key={key} className="mtile" disabled={off} onClick={tap(fn)}><Icon name={icon} /><span>{label}</span>{dot && <i className="dot" />}</button>;
  return <div className="msheetbody">
    <h4>Run the gym</h4>
    <div className="mgrid">{P.map(([id, icon, label, dot]) => tile(id, icon, label, () => open(id), dot))}</div>
    <h4>Change the building</h4>
    <div className="mgrid">
      {tile('rooms', 'zone', 'Rooms', layout)}
      {tile('expand', 'expand', 'Buy land', () => tool({ kind: 'expand' }))}
      {tile('remove', 'remove', 'Remove', () => tool({ kind: 'remove' }))}
      {tile('undo', 'undo', 'Undo', ctx.undo, false, !undoable)}
    </div>
    <h4>Game</h4>
    <div className="mgrid">{tile('save', 'save', 'Save', () => open('save'))}{tile('settings', 'settings', 'Settings', () => open('settings'))}</div>
  </div>;
}

/** A panel that slides up over the lower part of the screen. Drag the top down to close it, up to fill the screen. */
export function Sheet({ onClose, children, title, size = 'mid' }: { onClose: () => void; children: ReactNode; title?: ReactNode; size?: 'mid' | 'auto' }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ y: number; t: number; full: boolean } | null>(null);
  const [full, setFull] = useState(false);
  const move = (dy: number) => { if (box.current) { box.current.style.transition = 'none'; box.current.style.transform = `translateY(${Math.max(full ? 0 : -40, dy)}px)`; } };
  const start = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button, input, select')) return; from.current = { y: e.clientY, t: performance.now(), full }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const drag = (e: React.PointerEvent) => { if (from.current) move(e.clientY - from.current.y); };
  const end = (e: React.PointerEvent) => {
    const f = from.current; from.current = null; if (!f || !box.current) return;
    const dy = e.clientY - f.y, v = dy / Math.max(1, performance.now() - f.t);
    box.current.style.transition = ''; box.current.style.transform = '';
    if (dy > 110 || (v > 0.55 && dy > 24)) { if (full && dy < 240 && v < 1.2) setFull(false); else onClose(); }
    else if (dy < -40) setFull(true);
  };
  return (
    <div ref={box} className={`msheet ${size} ${full ? 'full' : ''}`}>
      <div className="mgrab" onPointerDown={start} onPointerMove={drag} onPointerUp={end} onPointerCancel={end}><i />{title && <h3>{title}</h3>}<button className="mclose" aria-label="Close" onClick={onClose}>✕</button></div>
      {children}
    </div>
  );
}

/** Replaces the tab bar while something is being placed: what it is, what it costs, and a confirm button. */
export function PlaceBar({ ctx, hintRef, ready, rotate, confirm, cancel }: { ctx: Ctx; hintRef: React.RefObject<HTMLDivElement | null>; ready: boolean; rotate: () => void; confirm: () => void; cancel: () => void }) {
  const t = ctx.tool;
  if (t.kind === 'select') return null;
  const place = t.kind === 'object' || t.kind === 'wall' || t.kind === 'blueprint' || t.kind === 'move';
  const how = t.kind === 'carry' ? 'Tap where you want them' : t.kind === 'wall' ? 'Tap to place, or drag to draw a longer wall' : place ? 'Drag to move it' : t.kind === 'zone' ? 'Drag over the floor to paint' : t.kind === 'partition' ? 'Tap the edge of a square' : t.kind === 'expand' ? 'Tap a plot next to your building' : t.kind === 'remove' ? 'Tap something to pick it' : 'Drag a box round what you want to copy';
  const def = t.kind === 'wall' ? WALL_BY_ID[t.type] : null;
  return (
    <div className="mplace">
      <div className="mplacetext"><div ref={hintRef} className="mhint">{' '}</div><span>{how}</span></div>
      {def && t.kind === 'wall' && <div className="mstep"><button aria-label="Narrower" onClick={tap(() => ctx.setTool({ ...t, width: Math.max(Math.ceil(def.minW), t.width - 1) }))}>−</button><b>{t.width} m</b><button aria-label="Wider" onClick={tap(() => ctx.setTool({ ...t, width: Math.min(def.maxW, t.width + 1) }))}>+</button></div>}
      <div className="mbtns">
        <button className="mbtn" onClick={tap(cancel)}>{place || t.kind === 'carry' ? 'Cancel' : 'Done'}</button>
        {t.kind !== 'carry' && <button className="mbtn icon" aria-label="Undo" disabled={!canUndo(ctx.sim)} onClick={ctx.undo}><Icon name="undo" /></button>}
        {place && <button className="mbtn icon" aria-label="Rotate" onClick={tap(rotate)}><Svg viewBox="0 0 24 24" width="22" height="22"><path d="M19 8a8 8 0 10.900 6M19.500 3.500V8.500h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></Svg></button>}
        {(place || t.kind === 'remove') && <button className={`mbtn go ${t.kind === 'remove' ? 'danger' : ''}`} disabled={!ready} onClick={confirm}>{t.kind === 'remove' ? 'Remove' : t.kind === 'move' ? 'Move here' : 'Build'}</button>}
      </div>
    </div>
  );
}

/** Straighten the view, and a way back when you get lost. */
export function ViewButtons({ ctx }: { ctx: Ctx }) {
  const cam = ctx.view.cam, deg = ((-(cam.alpha - Math.PI / 2) * 180) / Math.PI) % 360;
  return <div className="mview">
    <MapButton ctx={ctx} />
    <button aria-label="Show the whole gym" onClick={tap(() => ctx.view.frameHome())}><Svg viewBox="0 0 24 24"><path d="M4 9V5a1 1 0 011-1h4M20 9V5a1 1 0 00-1-1h-4M4 15v4a1 1 0 001 1h4M20 15v4a1 1 0 01-1 1h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></Svg></button>
    <button aria-label="Turn the view" onClick={tap(() => cam.turn(1))}><Svg viewBox="0 0 24 24" style={{ transform: `rotate(${deg}deg)` }}><path d="M12 3l3.200 9H8.800z" fill="var(--accent-2)" /><path d="M12 21l-3.200-9h6.400z" fill="currentColor" opacity=".45" /></Svg></button>
  </div>;
}
