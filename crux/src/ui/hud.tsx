import { Svg } from './look';
import { BuzzMeter } from './fun';
import { stepsNow } from '../sim/pace';
import { useState, type ReactNode } from 'react';
import { growReady, moveOn } from '../sim/growth';
import type { GameMessage } from '../sim/types';
import { DAYS } from '../sim/types';
import type { Ctx } from './GameScreen';
import { Icon, Stars, clock, money, moneyK } from './common';
import { activeMembers, metric, resolveDilemma } from '../sim/progress';
import { EVENT_BY_ID, SCENARIOS } from '../content/progression';
import { gymCapacity } from '../sim/daily';
import { canUndo } from '../sim/undo';
import { audio } from '../audio/audio';
import { town } from '../sim/town';
import { ClipIcon, WeatherChip } from './wants';

export type PanelId = 'finance' | 'staff' | 'people' | 'grow' | 'contracts' | 'routes' | 'rep' | 'programme' | 'goals' | 'messages' | 'settings' | 'save' | 'town';

const repLabel = (r: number) => r < 1 ? 'Brand New' : r < 2 ? 'Quiet Spot' : r < 3 ? 'Local Favourite' : r < 4 ? 'Popular Spot' : r < 4.6 ? 'Destination Gym' : 'Legendary';

const Glyph = {
  people: <Svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2" fill="currentColor" /><circle cx="16.5" cy="9" r="2.6" fill="currentColor" opacity=".7" /><path d="M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6z" fill="currentColor" /><path d="M14 19c.3-2.6-.6-4.4-1.6-5.4 3.8-1 7.6 1 7.6 5.4z" fill="currentColor" opacity=".7" /></Svg>,
  clock: <Svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 7v5.3l3.4 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></Svg>,
  smile: <Svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#f5b83d" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8 14c2 2.6 6 2.6 8 0" stroke="#1d2433" strokeWidth="1.8" fill="none" strokeLinecap="round" /></Svg>,
  meh: <Svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#e9c46a" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8.5 15h7" stroke="#1d2433" strokeWidth="1.8" strokeLinecap="round" /></Svg>,
  sad: <Svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#e07a4a" /><circle cx="9" cy="10" r="1.3" fill="#1d2433" /><circle cx="15" cy="10" r="1.3" fill="#1d2433" /><path d="M8 16.5c2-2.4 6-2.4 8 0" stroke="#1d2433" strokeWidth="1.8" fill="none" strokeLinecap="round" /></Svg>,
  star: <Svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#f5b83d" /></Svg>,
};

/** Title strip: game · level · climbers · clock · satisfaction. */
export function TopBar({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const guests = sim.agents.filter((a) => a.kind === 'customer').length;
  const cap = Math.round(gymCapacity(sim));
  const idx = SCENARIOS.findIndex((s) => s.id === st.scenarioId);
  const scen = SCENARIOS[idx];
  const level = idx < 0 || SCENARIOS[idx].sandbox ? 'FREE BUILD' : SCENARIOS[idx].subtitle.toUpperCase();
  const sat = metric(st, 'satisfaction');
  const satPct = Math.round(sat * 100);
  const day = st.minute >= 7 * 60 && st.minute < 20 * 60;
  return (
    <div className="titlebar">
      <span className="brand">CLIMBING GYM TYCOON</span>
      <span className="level">{level}: {(scen?.name ?? st.gymName).toUpperCase()}</span>
      <span className="right">
        <span className="chip" title={`${guests} climbers inside; comfortable capacity ${cap}`} onClick={() => ctx.openPanel('people')}>
          <i className="g">{Glyph.people}</i><span className={guests > cap ? 'warn' : ''}>{guests}</span> / {cap} <span className="wide">Climbers</span>
        </span>
        <span className="chip" title={`${DAYS[st.day % 7]}, ${day ? 'daytime' : 'evening'}`}><i className="g">{Glyph.clock}</i>Day {st.day + 1} - {clock(st.minute)}</span>
        <span className="chip" onClick={() => ctx.openPanel('rep')} title="Average satisfaction over the last week"><i className="g">{satPct >= 70 ? Glyph.smile : satPct >= 50 || !satPct ? Glyph.meh : Glyph.sad}</i><span className="wide">Satisfaction: </span>{satPct ? `${satPct}%` : '–'}</span>
      </span>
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
        <b className={st.money < 0 ? 'bad' : ''}>{st.sandbox?.infiniteMoney || st.cheatMoney ? '∞' : money(st.money)}</b>
      </span>
      <span className="div" />
      <span className="chip big" onClick={() => ctx.openPanel('rep')} title="Reputation">
        <i className="g">{Glyph.star}</i><span>{st.reputation.toFixed(1)} ({repLabel(st.reputation)})</span>
      </span>
      <span className="div" />
      <span className="chip dim" onClick={() => ctx.openPanel('people')} title="Active members">{activeMembers(st)} members</span>
      <span className="div" />
      <WeatherChip ctx={ctx} />
      <span className="div" />
      <BuzzMeter ctx={ctx} />
      <span className="div" />
      <span className="chip" onClick={() => ctx.openPanel('town', 'prizes')} title="Gold carabiners to spend"><ClipIcon />{town(st).clips}</span>
      <span className="div" />
      <div className="speed">
        <button className={sim.paused ? 'on' : ''} onClick={() => { sim.paused = !sim.paused; audio.play('click'); }} title="Pause (Space)"><Svg viewBox="0 0 24 24" width="12" height="12"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></Svg></button>
        {speeds.map((sp, i) => <button key={sp} className={!sim.paused && sim.speed === sp ? 'on' : ''} onClick={() => { sim.paused = false; sim.speed = sp; audio.play('click'); }} title={`Speed ${sp}× (${i + 1})`}>{[1, 3, 8, 20][i]}×</button>)}
      </div>
    </div>
  );
}

const STEPS: Record<string, [string, string][]> = {
  guest: [['doors', 'Doors'], ['welcome', 'Welcome'], ['talk', 'Talk'], ['demo', 'Demo'], ['photos', 'Photos'], ['open', 'Climb']],
  pop: [['doors', 'Doors'], ['welcome', 'Arrives'], ['songs', 'Songs'], ['photos', 'Photos'], ['open', 'After']],
  comp: [['doors', 'Warm-up'], ['qualifying', 'Qualifying'], ['final', 'Final'], ['podium', 'Podium']],
  speed: [['doors', 'Warm-up'], ['race', 'Knockout'], ['podium', 'Podium']],
  party: [['open', 'Party']],
};
/** What's on tonight: a live strip while an event runs, a countdown before it. */
export function EventHud({ ctx }: { ctx: Ctx }) {
  const { sim, view } = ctx, st = sim.st;
  const e = sim.events[0];
  if (!e) {
    const next = st.events.filter((q) => q.status === 'booked' && q.day === st.day && q.hour * 60 > st.minute).sort((a, b) => a.hour - b.hour)[0];
    if (!next) return null;
    return <div className="eventhud small"><span className="dotlive off" />Today at {next.hour}:00 · <b>{EVENT_BY_ID[next.type].name}</b></div>;
  }
  const steps = STEPS[e.format], at = steps.findIndex(([k]) => k === e.phase);
  const name = (id: number) => (sim.byId.get(id)?.ai as any)?.person?.name as string | undefined;
  const board = e.format === 'comp' && (e.phase === 'qualifying' || e.phase === 'final')
    ? [...e.scores.entries()].filter(([id, v]) => v > 0 && name(id)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, v]) => ({ id, name: name(id)!, v: `${Math.round(v)}` }))
    : e.podium.map((p, i) => ({ id: p.id, name: p.name, v: ['1st', '2nd', '3rd'][i] }));
  const watch = () => { audio.play('click'); if (sim.byId.has(e.star) && e.phase !== 'talk') view.followAgent(e.star); else if (e.venue) { view.cam.follow = null; view.cam.focus(e.venue.x - e.venue.nx, e.venue.z - e.venue.nz); } };
  return (
    <div className="eventhud">
      <div className="row"><span className="dotlive" /><b>{e.name}</b><span className="spacer" />{e.venue && <button className="btn small primary" onClick={watch}>Watch</button>}</div>
      <div className="steps">{steps.map(([k, l], i) => <span key={k} className={i < at ? 'past' : i === at ? 'now' : ''}>{l}</span>)}</div>
      <div className="now">{e.now || e.label}</div>
      {board.length > 0 && <ol>{board.map((b, i) => <li key={b.id} className={b.id === e.star ? 'hot' : ''} onClick={() => sim.byId.has(b.id) && view.followAgent(b.id)}><span>{i + 1}</span>{b.name}<i>{b.v}</i></li>)}</ol>}
    </div>
  );
}

/** Scenario objectives, top right. */
export function Objectives({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st;
  const [open, setOpen] = useState(() => localStorage.getItem('crux.objectives') !== 'closed');
  const list = [...st.objectives].sort((a, b) => a.star - b.star), steps = stepsNow(st), move = moveOn(st);
  if (!list.length && !steps.length) return null;
  const done = list.filter((o) => o.done).length;
  const toggle = (e: { stopPropagation(): void }) => { e.stopPropagation(); setOpen(!open); localStorage.setItem('crux.objectives', open ? 'closed' : 'open'); };
  return (
    <div className={`objectives ${open ? '' : 'closed'}`} onClick={() => ctx.openPanel('goals')} title="Open goals">
      <div className="oh"><span>Goals:</span><span className="dim">{done}/{list.length}</span>
        <button className="collapse" onClick={toggle} title={open ? 'Collapse' : 'Expand'}>{open ? '−' : '+'}</button></div>
      {open && move && <button className="btn small primary moveon-go" onClick={(e) => { e.stopPropagation(); ctx.openPanel('grow', 'building'); }}>Ready for a bigger gym</button>}
      {open && steps.length > 0 && <div className="steps">
        <div className="sh">First steps</div>
        {steps.map((s) => <div key={s.id} className="step" title={s.old ?? s.tip}><span>{s.label}</span><b>£{s.pay}</b></div>)}
        <div className="tip">{steps[0].old ?? steps[0].tip}</div>
      </div>}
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
  const go = (fn: () => void) => () => { audio.play('click'); fn(); };
  const toggleD = (key: string, d: DrawerKey, cat?: string) => go(() => setDrawer(drawer === key ? null : d, cat));
  const toggleP = (id: PanelId) => go(() => setPanel(panel === id ? null : id));
  const dial = [
    { label: 'Build', icon: 'hammer', x: 29, y: 632 - 756, on: drawer === 'build', fn: toggleD('build', 'build'), a0: 62, a1: 100 },
    { label: 'Wall Editor', icon: 'draft', x: 90, y: 655 - 756, on: drawer === 'walls:Bouldering', fn: toggleD('walls:Bouldering', 'walls', 'Bouldering'), a0: 26, a1: 62 },
    { label: 'Holds', icon: 'hold', x: 111, y: 717 - 756, on: panel === 'routes', fn: toggleP('routes'), a0: -20, a1: 26 },
  ];
  const tray: { label: string; icon: string; on: boolean; fn: () => void; title: string }[] = [
    { label: 'Ropes', icon: 'links', on: drawer === 'walls:Roped', fn: toggleD('walls:Roped', 'walls', 'Roped'), title: 'Top-rope, auto-belay and lead walls' },
    { label: 'Training', icon: 'dumbbell', on: drawer === 'walls:Training', fn: toggleD('walls:Training', 'walls', 'Training'), title: 'Boards and training walls' },
    { label: 'Staff', icon: 'person', on: panel === 'staff', fn: toggleP('staff'), title: 'Hire and manage staff' },
    { label: 'Finance', icon: 'coin', on: panel === 'finance', fn: toggleP('finance'), title: 'Prices, income and loans' },
  ];
  const edit = [
    { label: 'Rooms', icon: 'zone', on: drawer === 'zones', fn: toggleD('zones', 'zones'), title: 'Paint zones, partitions, doors' },
    { label: 'Expand', icon: 'expand', on: t === 'expand', fn: go(() => { setDrawer(null); ctx.setTool(t === 'expand' ? { kind: 'select' } : { kind: 'expand' }); }), title: 'Buy neighbouring plots' },
    { label: 'Undo', icon: 'undo', on: false, fn: go(ctx.undo), title: canUndo(ctx.sim) ? `Undo: ${canUndo(ctx.sim)} (Ctrl+Z)` : 'Nothing to undo yet' },
    { label: 'Remove', icon: 'remove', on: t === 'remove', fn: go(() => { setDrawer(null); ctx.setTool(t === 'remove' ? { kind: 'select' } : { kind: 'remove' }); }), title: 'Remove: all your money back the same day, 40% after that' },
  ];
  // quarter dial: hub at (36,-36) from the corner, sectors out to R
  const R = 118, r = 47, cx = 36, cy = 118;
  const pt = (q: number, deg: number) => `${(cx + Math.cos((deg * Math.PI) / 180) * q).toFixed(1)},${(cy - Math.sin((deg * Math.PI) / 180) * q).toFixed(1)}`;
  return (
    <div className="radial">
      <svg className="dial" width="156" height="156" viewBox="0 0 156 156">
        {dial.map((d) => (
          <path key={d.label} className={`sector ${d.on ? 'on' : ''}`} onClick={d.fn}
            d={`M${pt(r, d.a0)} L${pt(R, d.a0)} A${R},${R} 0 0 0 ${pt(R, d.a1)} L${pt(r, d.a1)} A${r},${r} 0 0 1 ${pt(r, d.a0)} Z`}><title>{d.label}</title></path>
        ))}
        <circle cx={cx} cy={cy} r={r} className="well" />
      </svg>
      {dial.map((d) => <span key={d.label} className={`dlabel ${d.on ? 'on' : ''}`} style={{ left: d.x, bottom: -d.y - 30 }}><Solid name={d.icon} /><span>{d.label}</span></span>)}
      <button className={`hub ${t === 'select' && !drawer ? 'on' : ''}`} title="Select & inspect (Esc)" onClick={go(() => { setDrawer(null); ctx.setTool({ kind: 'select' }); })}><Solid name="tools" /></button>
      <div className="tray">
        {tray.map((i) => <button key={i.label} className={i.on ? 'on' : ''} onClick={i.fn} title={i.title}><Solid name={i.icon} /><span>{i.label}</span></button>)}
        <span className="div" />
        {edit.map((i) => <button key={i.label} className={`small ${i.on ? 'on' : ''}`} onClick={i.fn} title={i.title}><Icon name={i.icon} /><span>{i.label}</span></button>)}
      </div>
    </div>
  );
}

/** Solid white glyphs for the main tools. */
export function Solid({ name }: { name: string }) {
  const f = 'currentColor';
  const art: Record<string, ReactNode> = {
    hammer: <><path d="M9.6 3.2c3.4-.9 6.9-.3 9.5 2.2l3 2.9-3.1 3.2-2.1-2-1.5 1.5-3.1-3 .9-.9c-1.3-1.4-2.6-2.2-4.6-2.4z" fill={f} /><path d="M11.2 9.1l3 2.9-8.6 9a2 2 0 01-2.9-2.8z" fill={f} /></>,
    draft: <><path d="M3 6.4L6.4 3l14.6 14.6-3.4 3.4z" fill={f} /><path d="M6.6 9.3l1.8-1.8M9.7 12.4l1.2-1.2M12.6 15.3l1.8-1.8M15.6 18.3l1.2-1.2" stroke="#26374a" strokeWidth="1.3" /><path d="M17.6 3L21 6.4 7.6 19.8 3 21l1.2-4.6z" fill={f} stroke="#26374a" strokeWidth="1.1" /></>,
    hold: <path fillRule="evenodd" d="M14.6 3.4c3.4-1.2 6.6.9 6.7 4.4.1 3.6-2.2 5.2-4.7 6.5-2.3 1.2-2.7 2.7-4.4 4.7-2.3 2.6-6.8 2.3-8.6-.6-2-3.3-.3-6.8 3.1-8.4 3.3-1.6 3.6-5.1 7.9-6.6zM8.4 14.2a1.7 1.7 0 100 3.4 1.7 1.7 0 000-3.4z" fill={f} />,
    links: <g fill="none" stroke={f} strokeWidth="2.5" strokeLinecap="round"><path d="M11.2 12.8a3.6 3.6 0 010-5l3.4-3.4a3.6 3.6 0 015 5l-2.2 2.3" /><path d="M12.8 11.2a3.6 3.6 0 010 5l-3.4 3.4a3.6 3.6 0 01-5-5l2.2-2.3" /><path d="M9.6 14.4l4.8-4.8" strokeWidth="1.6" /></g>,
    dumbbell: <g fill={f} transform="rotate(-45 12 12)"><rect x="6.5" y="10.8" width="11" height="2.4" /><rect x="3.6" y="6.6" width="3.2" height="10.8" rx="1" /><rect x="17.2" y="6.6" width="3.2" height="10.8" rx="1" /><rect x="1" y="8.8" width="2" height="6.4" rx=".8" /><rect x="21" y="8.8" width="2" height="6.4" rx=".8" /></g>,
    person: <><circle cx="12" cy="7.6" r="4.6" fill={f} /><path d="M3.6 21c0-4.8 3.3-7.4 8.4-7.4s8.4 2.6 8.4 7.4z" fill={f} /></>,
    coin: <><circle cx="12" cy="12" r="9.6" fill={f} /><path d="M15.2 8.7c-.6-1.1-1.8-1.6-3.2-1.6-1.8 0-3.2.9-3.2 2.4 0 3.3 6.5 1.6 6.5 5 0 1.5-1.500 2.5-3.300 2.500-1.500 0-2.800-.6-3.400-1.800M12 5.300v13.400" fill="none" stroke="#26374a" strokeWidth="1.700" strokeLinecap="round" /></>,
    tools: <><path d="M20.800 5.600a4.600 4.600 0 01-6 5.200l-7.900 8.900a2 2 0 01-2.900-2.800l8.600-8a4.600 4.600 0 015-6.100l-2.600 2.700.6 2.100 2.200.6z" fill={f} /><path d="M3 4.600L4.800 3l3.800 2.300.4 1.900 3 3-1.900 1.900-3-3-1.900-.4z" fill={f} /><path d="M13.600 15.300l2-1.900 5.300 4.800a1.900 1.900 0 01-2.700 2.700z" fill={f} /></>,
  };
  return <Svg viewBox="0 0 24 24">{art[name]}</Svg>;
}

export function MenuBar({ ctx, panel, setPanel }: { ctx: Ctx; panel: PanelId | null; setPanel: (p: PanelId | null) => void }) {
  const st = ctx.sim.st;
  const unread = st.messages.some((m) => !m.read);
  const offers = st.contracts.some((c) => c.status === 'offer');
  const items: [PanelId, string, string, boolean?][] = [
    ['town', 'town', 'Your town', town(st).challenge?.status === 'offer'], ['people', 'people', 'Climbers'], ['programme', 'programme', 'Classes & events'], ['grow', 'grow', 'Grow your gym', growReady(st)], ['contracts', 'contracts', 'Contracts', offers],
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
    case 'object': body = <>Click to place, or <b>drag for a row</b> · {k('R')} rotate · {k('Ctrl')}{k('Z')} undo · {k('Esc')} done</>; break;
    case 'wall': body = <><b>Drag to draw a wall</b> as long as you like, or click for {t.width} m · {k('R')} turn · {k('[')}{k(']')} width · {k('Ctrl')}{k('Z')} undo · {k('Esc')} done</>; break;
    case 'blueprint': body = <>Click to build the whole {t.bp.group === 'Climbing' ? 'bay' : 'room'} · {k('R')} rotate · {k('Ctrl')}{k('Z')} undo · {k('Esc')} done</>; break;
    case 'capture': body = <>Drag a box round part of your gym to save it as a blueprint · {k('Esc')} cancel</>; break;
    case 'move': body = <>Click to drop. Free for a day after you place something, then 15% of its price · {k('R')} rotate · {k('Esc')} cancel</>; break;
    case 'zone': body = <>Drag to paint <b>{t.zone === 'none' ? 'eraser' : t.zone}</b> · {k('Esc')} done</>; break;
    case 'partition': body = <>Click a grid edge to place a <b>{t.mode}</b> · {k('Esc')} done</>; break;
    case 'expand': body = <>Click a highlighted plot next to your building · {k('Esc')} done</>; break;
    case 'carry': body = <><b>Click where you want them.</b> Next to a boulder wall and they’ll climb it · {k('Esc')} put them back</>; break;
    case 'remove': body = <>Click to remove · full refund on the day you buy it, 40% after that · {k('Esc')} done</>; break;
  }
  return <div className="toolhint"><span>{body}</span></div>;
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
        <Svg viewBox="0 0 24 24" style={{ transform: `rotate(${deg}deg)` }}><path d="M12 3l3 9h-6z" fill="var(--accent)" /><path d="M12 21l-3-9h6z" fill="currentColor" opacity=".5" /></Svg>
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
