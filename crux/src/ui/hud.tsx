import { useState } from 'react';
import type { GameMessage } from '../sim/types';
import { DAYS } from '../sim/types';
import type { Ctx } from './GameScreen';
import { Icon, ICONS, Stars, clock, money, moneyK } from './common';
const ICON_PATHS = (n: string) => ICONS[n];
import { activeMembers, metric, resolveDilemma } from '../sim/progress';
import { SCENARIOS } from '../content/progression';
import { gymCapacity } from '../sim/daily';
import { audio } from '../audio/audio';

export type PanelId = 'finance' | 'staff' | 'people' | 'research' | 'contracts' | 'routes' | 'rep' | 'programme' | 'goals' | 'messages' | 'settings' | 'save';

const repLabel = (r: number) => r < 1 ? 'Brand New' : r < 2 ? 'Quiet Spot' : r < 3 ? 'Local Favourite' : r < 4 ? 'Popular Spot' : r < 4.6 ? 'Destination Gym' : 'Legendary';

const Glyph = {
  people: <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" fill="currentColor" /><circle cx="16.5" cy="9" r="2.6" fill="currentColor" opacity=".7" /><path d="M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6z" fill="currentColor" /><path d="M14 19c.3-2.6-.6-4.4-1.6-5.4 3.8-1 7.6 1 7.6 5.4z" fill="currentColor" opacity=".7" /></svg>,
  sun: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="#F9D315" /><g stroke="#F9D315" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1={12 + Math.cos(a * Math.PI / 180) * 7} y1={12 + Math.sin(a * Math.PI / 180) * 7} x2={12 + Math.cos(a * Math.PI / 180) * 9.5} y2={12 + Math.sin(a * Math.PI / 180) * 9.5} />)}</g></svg>,
  moon: <svg viewBox="0 0 24 24"><path d="M15 3a8.5 8.5 0 107 12A7 7 0 0115 3z" fill="#DCE4EC" /></svg>,
  smile: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#52C41A" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8 14c2 2.6 6 2.6 8 0" stroke="#1d2433" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>,
  meh: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#F9D315" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8.5 15h7" stroke="#1d2433" strokeWidth="1.8" strokeLinecap="round" /></svg>,
  sad: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#FF6B1A" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8 16.5c2-2.4 6-2.4 8 0" stroke="#1d2433" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>,
  cash: <svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" fill="#52C41A" /><circle cx="12" cy="12" r="3" fill="#2f7d12" /><rect x="4.5" y="8" width="2" height="2" rx="1" fill="#2f7d12" /><rect x="17.5" y="14" width="2" height="2" rx="1" fill="#2f7d12" /></svg>,
  star: <svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#F9D315" /></svg>,
};

/** Title strip: game · level · climbers · clock · satisfaction. */
export function TopBar({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const guests = sim.agents.filter((a) => a.kind === 'customer').length;
  const cap = Math.round(gymCapacity(sim));
  const idx = SCENARIOS.findIndex((s) => s.id === st.scenarioId);
  const scen = SCENARIOS[idx];
  const level = st.scenarioId === 'sandbox' || idx < 0 ? 'SANDBOX' : `LEVEL ${idx + 1}`;
  const sat = metric(st, 'satisfaction');
  const satPct = Math.round(sat * 100);
  const day = st.minute >= 7 * 60 && st.minute < 20 * 60;
  return (
    <div className="titlebar">
      <span className="brand">CLIMBING GYM TYCOON</span>
      <span className="div" />
      <span className="level">{level}: {(scen?.name ?? st.gymName).toUpperCase()}</span>
      <span className="div" />
      <span className="chip" title={`${guests} climbers inside; comfortable capacity ${cap}`} onClick={() => ctx.openPanel('people')}>
        <i className="g">{Glyph.people}</i><b className={guests > cap ? 'warn' : ''}>{guests}</b> / {cap} Climbers
      </span>
      <span className="chip" title={DAYS[st.day % 7]}><i className="g">{day ? Glyph.sun : Glyph.moon}</i>Day {st.day + 1} - <b>{clock(st.minute)}</b></span>
      <span className="chip" onClick={() => ctx.openPanel('rep')}><i className="g">{satPct >= 70 ? Glyph.smile : satPct >= 50 ? Glyph.meh : Glyph.sad}</i>Satisfaction: <b>{satPct}%</b></span>
    </div>
  );
}

/** Cash + reputation pill, with the game-speed controls. */
export function CashBar({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const speeds = [1, 3, 8, 20];
  return (
    <div className="cashbar">
      <span className="chip big" onClick={() => ctx.openPanel('finance')} title="Open finances">
        <i className="g">{Glyph.cash}</i><b className={st.money < 0 ? 'bad' : ''}>{st.sandbox?.infiniteMoney || st.cheatMoney ? '∞' : money(st.money)}</b>
      </span>
      <span className="div" />
      <span className="chip big" onClick={() => ctx.openPanel('rep')} title="Reputation">
        <i className="g">{Glyph.star}</i><b>{st.reputation.toFixed(1)}</b><span className="muted">({repLabel(st.reputation)})</span>
      </span>
      <span className="div" />
      <span className="chip dim" onClick={() => ctx.openPanel('people')} title="Active members">{activeMembers(st)} members</span>
      <div className="speed">
        <button className={sim.paused ? 'on' : ''} onClick={() => { sim.paused = !sim.paused; audio.play('click'); }} title="Pause (Space)"><svg viewBox="0 0 24 24" width="12" height="12"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></button>
        {speeds.map((sp, i) => <button key={sp} className={!sim.paused && sim.speed === sp ? 'on' : ''} onClick={() => { sim.paused = false; sim.speed = sp; audio.play('click'); }} title={`Speed ${sp}× (${i + 1})`}>{'▶'.repeat(Math.min(3, i + 1))}{i === 3 ? '+' : ''}</button>)}
      </div>
    </div>
  );
}

/** Scenario objectives, top right. */
export function Objectives({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st;
  const [open, setOpen] = useState(() => localStorage.getItem('crux.objectives') !== 'closed');
  const list = [...st.objectives].sort((a, b) => a.star - b.star);
  if (!list.length) return null;
  const done = list.filter((o) => o.done).length;
  const toggle = (e: { stopPropagation(): void }) => { e.stopPropagation(); setOpen(!open); localStorage.setItem('crux.objectives', open ? 'closed' : 'open'); };
  return (
    <div className={`objectives ${open ? '' : 'closed'}`} onClick={() => ctx.openPanel('goals')} title="Open goals">
      <div className="oh"><span>Objectives</span><span className="dim">{done}/{list.length}</span>
        <button className="collapse" onClick={toggle} title={open ? 'Collapse' : 'Expand'}>{open ? '−' : '+'}</button></div>
      {open && list.map((o) => (
        <div key={o.id} className={`obj ${o.done ? 'done' : ''}`}>
          <span className="box">{o.done ? '✓' : ''}</span><span>{o.label}</span>
        </div>
      ))}
    </div>
  );
}

type DrawerKey = 'build' | 'walls' | 'zones';
/** Radial build menu, bottom left: a wrench hub with the main tools fanned around it. */
export function RadialMenu({ ctx, drawer, setDrawer, panel, setPanel }: {
  ctx: Ctx; drawer: string | null; setDrawer: (d: DrawerKey | null, cat?: string) => void; panel: PanelId | null; setPanel: (p: PanelId | null) => void;
}) {
  const t = ctx.tool.kind;
  const items: { id: string; label: string; icon: string; on: boolean; fn: () => void; color: string }[] = [
    { id: 'build', label: 'Build', icon: 'build', color: '#FF6B1A', on: drawer === 'build', fn: () => setDrawer(drawer === 'build' ? null : 'build') },
    { id: 'walls', label: 'Wall Editor', icon: 'wall', color: '#1A73E8', on: drawer === 'walls:Bouldering', fn: () => setDrawer(drawer === 'walls:Bouldering' ? null : 'walls', 'Bouldering') },
    { id: 'holds', label: 'Holds', icon: 'routes', color: '#FF2A75', on: panel === 'routes', fn: () => setPanel(panel === 'routes' ? null : 'routes') },
    { id: 'ropes', label: 'Ropes', icon: 'ropes', color: '#F9D315', on: drawer === 'walls:Roped', fn: () => setDrawer(drawer === 'walls:Roped' ? null : 'walls', 'Roped') },
    { id: 'training', label: 'Training', icon: 'hang', color: '#52C41A', on: drawer === 'walls:Training', fn: () => setDrawer(drawer === 'walls:Training' ? null : 'walls', 'Training') },
    { id: 'staff', label: 'Staff', icon: 'staff', color: '#722ED1', on: panel === 'staff', fn: () => setPanel(panel === 'staff' ? null : 'staff') },
    { id: 'finance', label: 'Finance', icon: 'finance', color: '#0F9D8A', on: panel === 'finance', fn: () => setPanel(panel === 'finance' ? null : 'finance') },
  ];
  const small = (id: string, label: string, on: boolean, fn: () => void, title: string) => (
    <button className={`rchip ${on ? 'on' : ''}`} onClick={() => { audio.play('click'); fn(); }} title={title}><Icon name={id} /><span>{label}</span></button>
  );
  // ring of wedges around the hub (SVG, y down). Angles in degrees, 90 = straight up, 0 = right.
  const S = 300, cx = 74, cy = S - 74, r0 = 56, r1 = 196, A0 = 100, A1 = -8;
  const pt = (r: number, deg: number) => [cx + Math.cos((deg * Math.PI) / 180) * r, cy - Math.sin((deg * Math.PI) / 180) * r];
  const step = (A0 - A1) / items.length;
  return (
    <div className="radial">
      <svg className="ring" width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
        {items.map((it, i) => {
          const a = A0 - i * step, b = a - step, m = (a + b) / 2;
          const [x0, y0] = pt(r0, a), [x1, y1] = pt(r1, a), [x2, y2] = pt(r1, b), [x3, y3] = pt(r0, b);
          const d = `M${x0},${y0} L${x1},${y1} A${r1},${r1} 0 0 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 0 0 ${x0},${y0} Z`;
          const [ix, iy] = pt(r0 + 24, m);
          const [tx, ty] = pt(r0 + 44, m);
          return (
            <g key={it.id} className={`wedge ${it.on ? 'on' : ''}`} onClick={() => { audio.play('click'); it.fn(); }}>
              <title>{it.label}</title>
              <path d={d} fill={it.color} />
              <svg x={ix - 10} y={iy - 10} width="20" height="20" viewBox="0 0 24 24" className="wi">{ICON_PATHS(it.icon)}</svg>
              <text x={tx} y={ty} transform={`rotate(${-m} ${tx} ${ty})`} dominantBaseline="central">{it.label}</text>
            </g>
          );
        })}
      </svg>
      <button className={`hub ${t === 'select' && !drawer ? '' : 'on'}`} title="Back to select (Esc)" onClick={() => { audio.play('click'); setDrawer(null); ctx.setTool({ kind: 'select' }); }}>
        <svg viewBox="0 0 24 24"><path d="M21 6.5a5 5 0 01-6.6 4.8L6 19.7a2 2 0 01-2.8-2.8l8.4-8.4A5 5 0 0117.5 3l-3 3 .9 2.6 2.6.9z" fill="currentColor" /></svg>
      </button>
      <div className="rchips">
        {small('select', 'Select', t === 'select' && !drawer, () => { setDrawer(null); ctx.setTool({ kind: 'select' }); }, 'Select & inspect (Esc)')}
        {small('zone', 'Rooms', drawer === 'zones', () => setDrawer(drawer === 'zones' ? null : 'zones'), 'Paint zones, partitions, doors')}
        {small('expand', 'Expand', t === 'expand', () => { setDrawer(null); ctx.setTool(t === 'expand' ? { kind: 'select' } : { kind: 'expand' }); }, 'Buy neighbouring plots')}
        {small('remove', 'Remove', t === 'remove', () => { setDrawer(null); ctx.setTool(t === 'remove' ? { kind: 'select' } : { kind: 'remove' }); }, 'Demolish (40% refund)')}
      </div>
    </div>
  );
}

export function MenuBar({ ctx, panel, setPanel }: { ctx: Ctx; panel: PanelId | null; setPanel: (p: PanelId | null) => void }) {
  const st = ctx.sim.st;
  const unread = st.messages.some((m) => !m.read);
  const offers = st.contracts.some((c) => c.status === 'offer');
  const items: [PanelId, string, string, boolean?][] = [
    ['people', 'people', 'Climbers'], ['programme', 'programme', 'Classes & events'], ['research', 'research', 'Research', !st.research.active], ['contracts', 'contracts', 'Contracts', offers],
    ['rep', 'rep', 'Reputation'], ['goals', 'goals', 'Goals'], ['messages', 'messages', '', unread], ['save', 'save', ''], ['settings', 'settings', ''],
  ];
  return (
    <div className="menubar">
      {items.map(([id, icon, label, dot]) => (
        <button key={id} className={panel === id ? 'on' : ''} onClick={() => { audio.play('click'); setPanel(panel === id ? null : id); }} title={label || id[0].toUpperCase() + id.slice(1)} aria-label={label || id}>
          <Icon name={icon} />{dot && <span className="dot" />}
        </button>
      ))}
    </div>
  );
}

const KIND_ICON: Record<string, string> = { good: '✓', bad: '✕', warn: '!', milestone: '★', info: 'i' };
export function Toasts({ toasts, dismiss, ctx }: { toasts: (GameMessage & { t: number })[]; dismiss: (id: number) => void; ctx: Ctx }) {
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => { if (t.focus) ctx.view.cam.focus(t.focus.x, t.focus.z); dismiss(t.id); }}>
          <div className="t"><span className="dim">{KIND_ICON[t.kind]}</span>{t.title}</div>
          {t.body && <div className="b">{t.body}</div>}
        </div>
      ))}
    </div>
  );
}

export function DilemmaModal({ ctx }: { ctx: Ctx }) {
  const d = ctx.sim.st.dilemmas[0];
  if (!d) return null;
  return (
    <div className="modal-bg" style={{ background: 'rgba(0,0,0,.3)' }}>
      <div className="modal">
        <div className="row"><span className="tag warn">Decision</span><span className="spacer" /><span className="dim">Respond within {Math.max(0, d.expires - ctx.sim.st.day)} days</span></div>
        <h2>{d.title}</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{d.body}</p>
        <div className="col">
          {d.options.map((o, i) => (
            <button key={i} className="opt" onClick={() => { resolveDilemma(ctx.sim, d.id, i); audio.play('click'); }}>
              <b>{o.label}</b><div className="d">{o.detail}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ToolHint({ ctx }: { ctx: Ctx }) {
  const t = ctx.tool;
  if (t.kind === 'select') return null;
  const k = (s: string) => <kbd>{s}</kbd>;
  let body;
  switch (t.kind) {
    case 'object': body = <>Click to place · {k('R')} rotate · {k('Esc')} done</>; break;
    case 'wall': body = <>Click to build · {k('R')} rotate · {k('[')}{k(']')} width <b>{t.width} m</b> · {k('Esc')} cancel</>; break;
    case 'move': body = <>Click to drop · {k('R')} rotate · {k('Esc')} cancel</>; break;
    case 'zone': body = <>Drag to paint <b>{t.zone === 'none' ? 'eraser' : t.zone}</b> · {k('Esc')} done</>; break;
    case 'partition': body = <>Click a grid edge to place a <b>{t.mode}</b> · {k('Esc')} done</>; break;
    case 'expand': body = <>Click a highlighted plot next to your building · {k('Esc')} done</>; break;
    case 'remove': body = <>Click to demolish · refunds 40% · {k('Esc')} done</>; break;
  }
  return <div className="toolhint">{body}</div>;
}

/** On-screen camera controls: rotate, tilt, zoom, recentre. */
export function CameraPad({ ctx }: { ctx: Ctx }) {
  const cam = ctx.view.cam;
  const deg = ((-(cam.alpha - Math.PI / 2) * 180) / Math.PI) % 360;
  const b = (label: string, title: string, fn: () => void) => <button title={title} onClick={() => { fn(); audio.play('click'); }}>{label}</button>;
  return (
    <div className="campad">
      {b('↺', 'Rotate left (Q)', () => cam.turn(1))}
      <button className="compass" title="Reset view" onClick={() => { cam.alpha = Math.round(cam.alpha / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4; cam.beta = 0.8; }}>
        <svg viewBox="0 0 24 24" style={{ transform: `rotate(${deg}deg)` }}><path d="M12 3l3 9h-6z" fill="var(--accent)" /><path d="M12 21l-3-9h6z" fill="currentColor" opacity=".5" /></svg>
      </button>
      {b('↻', 'Rotate right (E)', () => cam.turn(-1))}
      <span className="sep" />
      {b('⤒', 'Tilt up', () => cam.tilt(-1))}
      {b('⤓', 'Tilt down', () => cam.tilt(1))}
      <span className="sep" />
      {b('+', 'Zoom in', () => cam.zoomBy(0.75))}
      {b('−', 'Zoom out', () => cam.zoomBy(1.33))}
    </div>
  );
}
