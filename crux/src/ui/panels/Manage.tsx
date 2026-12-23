import { BRAND_BY_ID } from '../../content/brands';
import { Portrait } from '../Portrait';
import { useMemo, useState } from 'react';
import type { Ctx } from '../GameScreen';
import type { StaffRole, Staff } from '../../sim/types';
import { DAYS } from '../../sim/types';
import { ROLES, ROLE_BY_ID, STAFF_TRAITS, CLASS_TYPES, CLASS_BY_ID, EVENT_TYPES, EVENT_BY_ID, GUESTS, type EventDef } from '../../content/progression';
import { WALL_BY_ID, HOLD_SETS } from '../../content/walls';
import { howToGet } from '../../content/growth';
import { BANDS, bandOf } from '../../climbing/grades';
import { routeFreshness } from '../../climbing/routes';
import { applicants } from '../../sim/create';
import { venueChoices } from '../../sim/events';
import { POP_ACTS } from '../../content/acts';
import { activeMembers } from '../../sim/progress';
import { marketPotential } from '../../sim/behaviours';
import { settingCost, wallLanes } from '../../sim/setting';
import * as A from '../../sim/actions';
import { money, pct, Bar, Slider, initials, rgbCss, Stars } from '../common';
import { LineChart } from '../charts';
import { audio } from '../../audio/audio';

const res = (ctx: Ctx, r: A.Result, ok?: string) => { if (!r.ok) { ctx.toast('bad', r.reason ?? 'Not possible'); audio.play('bad'); } else { if (ok) ctx.toast('good', ok); audio.play('click'); } return r.ok; };

// ------------------------------------------------------------------ staff
export function StaffPanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const [tab, setTab] = useState<'team' | 'hire'>('team');
  const [role, setRole] = useState<StaffRole>('reception');
  const seed = st.day * 97 + ROLES.findIndex((r) => r.id === role) * 13 + 7;
  const [hired, setHired] = useState<number[]>([]);
  const pool = useMemo(() => applicants(st, role, 4, seed), [role, seed]);
  const wages = st.staff.reduce((s, x) => s + x.salary, 0);
  return <>
    <div className="tabs"><button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>Team ({st.staff.length})</button><button className={tab === 'hire' ? 'on' : ''} onClick={() => setTab('hire')}>Hire</button></div>
    {tab === 'team' && <>
      <div className="row"><span className="muted">Daily wage bill</span><b>{money(wages)}</b><span className="spacer" /><span className="dim">Coverage:</span>{ROLES.filter((r) => st.staff.some((s) => s.role === r.id)).map((r) => <span key={r.id} className="tag">{r.name} ×{st.staff.filter((s) => s.role === r.id).length}</span>)}</div>
      <table className="stack staff">
        <thead><tr><th>Name</th><th>Role</th><th>Skill</th><th>Morale</th><th>Energy</th><th>Shift</th><th>Wage/day</th><th /></tr></thead>
        <tbody>
          {st.staff.map((s) => <StaffRow key={s.id} ctx={ctx} s={s} />)}
        </tbody>
      </table>
      {!st.staff.length && <span className="muted">Nobody works here yet. Hire a receptionist first.</span>}
    </>}
    {tab === 'hire' && <>
      <div className="catrow">{ROLES.map((r) => { const locked = r.unlock && !sim.has(r.unlock); return <button key={r.id} className={role === r.id ? 'on' : ''} disabled={!!locked} style={locked ? { opacity: 0.4 } : undefined} onClick={() => setRole(r.id)} title={locked ? howToGet(r.unlock!) : r.desc}>{r.name}</button>; })}</div>
      <span className="muted">{ROLE_BY_ID[role].desc} New applicants arrive each day.</span>
      <div className="grid2">
        {pool.map((s) => {
          const done = hired.includes(s.id);
          return (
            <div key={s.id} className="card col" style={{ opacity: done ? 0.5 : 1 }}>
              <div className="row"><Portrait view={ctx.view} looks={s.appearance} color={rgbCss(ROLE_BY_ID[s.role].color)} size={44} /><div className="col" style={{ gap: 0 }}><b>{s.name}</b><span className="dim">Level {s.level}</span></div><span className="spacer" /><b>{money(s.salary)}/day</b></div>
              <div className="statline"><span className="muted">Skill</span><Bar v={s.skill} /><span>{pct(s.skill)}</span></div>
              <div className="statline"><span className="muted">Speed</span><Bar v={s.speed} /><span>{pct(s.speed)}</span></div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{s.traits.map((t) => { const d = STAFF_TRAITS.find((x) => x.id === t); return <span key={t} className="tag" title={d?.desc}>{d?.name}</span>; })}</div>
              <button className="btn small primary" disabled={done} onClick={() => { if (res(ctx, A.hire(sim, { ...s }))) setHired([...hired, s.id]); }}>{done ? 'Hired' : `Hire · fee ${money(s.salary * 3)}`}</button>
            </div>
          );
        })}
      </div>
    </>}
  </>;
}

function StaffRow({ ctx, s }: { ctx: Ctx; s: Staff }) {
  const { sim } = ctx;
  const role = ROLE_BY_ID[s.role];
  const training = s.trainingUntil && s.trainingUntil > sim.st.day;
  const a = sim.staffAgent(s.id);
  const [confirmFire, setConfirmFire] = useState(false);
  return (
    <tr className="clickable" onClick={() => { if (a) { ctx.select({ kind: 'agent', id: a.id }); ctx.view.followAgent(a.id); } }}>
      <td><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: rgbCss(role.color), marginRight: 6 }} /><b>{s.name}</b>{s.quitWarning && <span className="tag bad" style={{ marginLeft: 4 }}>unhappy</span>}{training && <span className="tag accent" style={{ marginLeft: 4 }}>training</span>}</td>
      <td className="muted">{role.name} L{s.level}</td>
      <td data-l="Skill" style={{ width: 70 }}><Bar v={s.skill} /></td>
      <td data-l="Morale" style={{ width: 70 }}><Bar v={s.morale} /></td>
      <td data-l="Energy" style={{ width: 70 }}><Bar v={1 - s.fatigue} /></td>
      <td onClick={(e) => e.stopPropagation()}><select value={s.shift} onChange={(e) => A.setShift(sim, s.id, e.target.value as Staff['shift'])}><option value="all">Full day</option><option value="early">Early</option><option value="late">Late</option></select></td>
      <td onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 3 }}><button className="btn small" onClick={() => A.setSalary(sim, s.id, s.salary - 5)}>−</button><span style={{ minWidth: 38, textAlign: 'center' }}>£{s.salary}</span><button className="btn small" onClick={() => A.setSalary(sim, s.id, s.salary + 5)}>+</button></div></td>
      <td onClick={(e) => e.stopPropagation()}><div className="row" style={{ gap: 3 }}>
        <button className="btn small" disabled={!!training} title={`Two-day course · ${money(A.trainCost(sim, s))}`} onClick={() => res(ctx, A.trainStaff(sim, s.id), `${s.name} is off on a training course`)}>Train</button>
        <button className="btn small danger" title={`Let them go · ${money(A.severance(s))} severance`} onBlur={() => setConfirmFire(false)} onClick={() => { if (confirmFire) res(ctx, A.fire(sim, s.id)); else setConfirmFire(true); }}>{confirmFire ? `Pay ${money(A.severance(s))}` : 'Fire'}</button>
      </div></td>
    </tr>
  );
}

// ------------------------------------------------------------------ people
export function PeoplePanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const [tab, setTab] = useState<'overview' | 'inside'>('overview');
  const members = st.people.filter((p) => p.membership !== 'none');
  const byType: Record<string, number> = {};
  for (const p of members) byType[p.membership] = (byType[p.membership] ?? 0) + 1;
  const last7 = st.ledger.slice(-7);
  const joins = last7.reduce((s, d) => s + d.newMembers, 0), quits = last7.reduce((s, d) => s + d.cancellations, 0);
  const routes = st.walls.flatMap((w) => w.routes);
  const climbers = st.people.filter((p) => !p.lapsed && (p.membership !== 'none' || p.visits > 0));
  const bandPct = BANDS.map((b) => ({ name: b.name, climbers: climbers.filter((p) => bandOf(p.ability) === b.id).length / Math.max(1, climbers.length), routes: routes.filter((r) => bandOf(r.grade) === b.id).length / Math.max(1, routes.length) }));
  const inside = sim.agents.filter((a) => a.kind === 'customer');
  return <>
    <div className="tabs"><button className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>Overview</button><button className={tab === 'inside' ? 'on' : ''} onClick={() => setTab('inside')}>In the gym now ({inside.length})</button></div>
    {tab === 'overview' && <>
      <div className="kpis">
        <div className="kpi"><div className="l">Active members</div><div className="v">{activeMembers(st)}</div><div className="d dim">{Object.entries(byType).map(([k, v]) => `${v} ${k}`).join(' · ')}</div></div>
        <div className="kpi" title="How many people nearby would ever join at your current reputation. Better reputation and marketing grow it."><div className="l">Local market</div><div className="v">{Math.round(activeMembers(st) / marketPotential(sim) * 100)}%</div><div className="d dim">of ~{Math.round(marketPotential(sim))} potential members</div></div>
        <div className="kpi"><div className="l">Joined · 7 days</div><div className="v good">+{joins}</div></div>
        <div className="kpi"><div className="l">Cancelled · 7 days</div><div className={`v ${quits > joins ? 'bad' : ''}`}>−{quits}</div></div>
        <div className="kpi"><div className="l">Visits today</div><div className="v">{st.today.visitors}</div><div className="d dim">peak {st.today.peakOccupancy} inside</div></div>
      </div>
      <div className="card col"><h4>Members over time</h4><LineChart data={st.history.members.slice(-60)} labels={st.history.members.slice(-60).map((_, i, a) => `D${st.day - a.length + i + 1}`)} name="Members" /></div>
      <div className="card col">
        <h4>Climber ability vs routes on your walls</h4>
        <div className="legend"><span><i style={{ background: 'var(--s1)' }} />Climbers</span><span><i style={{ background: 'var(--s2)' }} />Routes</span></div>
        {bandPct.map((b) => (
          <div key={b.name} style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 8, alignItems: 'center' }} title={`${b.name}: ${pct(b.climbers)} of climbers, ${pct(b.routes)} of routes`}>
            <span className="muted" style={{ fontSize: 12 }}>{b.name}</span>
            <div className="col" style={{ gap: 2 }}>
              <div className="row" style={{ gap: 6 }}><div style={{ height: 7, width: `${b.climbers * 100}%`, background: 'var(--s1)', borderRadius: 4, minWidth: 2 }} /><span className="dim" style={{ fontSize: 11 }}>{pct(b.climbers)}</span></div>
              <div className="row" style={{ gap: 6 }}><div style={{ height: 7, width: `${b.routes * 100}%`, background: 'var(--s2)', borderRadius: 4, minWidth: 2 }} /><span className="dim" style={{ fontSize: 11 }}>{pct(b.routes)}</span></div>
            </div>
          </div>
        ))}
        <span className="dim" style={{ fontSize: 11 }}>Match your setting to your crowd: climbers with nothing at their level get bored and leave.</span>
      </div>
    </>}
    {tab === 'inside' && <table className="stack inside">
      <thead><tr><th>Name</th><th>Type</th><th>Doing</th><th>Mood</th></tr></thead>
      <tbody>{inside.map((a) => {
        const p = sim.persons.get(a.personId); const v = a.ai.visit;
        const sat = v ? Object.values(v.sat as Record<string, number>).reduce((x, y) => x + y, 0) : 0;
        return <tr key={a.id} className="clickable" onClick={() => { ctx.select({ kind: 'agent', id: a.id }); ctx.view.followAgent(a.id); }}>
          <td><span className="who">{p && <Portrait view={ctx.view} tag={`p${p.id}.${p.appearanceSeed}`} looks={() => ctx.view.looksOfPerson(p)} color={p.membership !== 'none' ? 'var(--s1)' : 'var(--s3)'} size={36} />}<b>{p?.name}</b></span></td><td className="muted">{p?.membership !== 'none' ? p?.membership : 'day pass'}</td><td className="muted">{a.ai.task}</td><td style={{ width: 80 }}><Bar v={Math.max(0, Math.min(1, 0.6 + sat * 0.5))} /></td>
        </tr>;
      })}</tbody>
    </table>}
  </>;
}

// ------------------------------------------------------------------ routes
export function RoutesPanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const pol = st.settingPolicy;
  const setters = st.staff.filter((s) => s.role === 'setter');
  const walls = [...st.walls].sort((a, b) => avgFresh(a) - avgFresh(b));
  function avgFresh(w: typeof st.walls[0]) { return w.routes.length ? w.routes.reduce((s, r) => s + routeFreshness(r, st.day), 0) / w.routes.length : 0; }
  return <>
    <div className="grid2">
      <div className="card col">
        <h4>Setting policy</h4>
        <label className="row"><input type="checkbox" checked={pol.auto} onChange={(e) => (pol.auto = e.target.checked)} /> Setters reset walls automatically</label>
        <Slider label="Reset each wall every" value={pol.cadenceDays} min={7} max={56} step={7} onChange={(v) => (pol.cadenceDays = v)} fmt={(v) => `${v / 7} week${v > 7 ? 's' : ''}`} />
        <span className="dim" style={{ fontSize: 11 }}>{setters.length ? `${setters.length} setter${setters.length > 1 ? 's' : ''} on the team.` : 'No route setter hired — walls will go stale.'}</span>
      </div>
      <div className="card col">
        <h4>Grade mix</h4>
        {BANDS.map((b, i) => <Slider key={b.id} label={b.name} value={pol.gradeMix[i] ?? 1} min={0} max={3} step={0.1} onChange={(v) => (pol.gradeMix[i] = v)} fmt={(v) => v.toFixed(1)} />)}
      </div>
    </div>
    <div className="card col">
      <h4>Hold collection</h4>
      <div className="grid2">{HOLD_SETS.map((h) => { const locked = h.unlock && !sim.has(h.unlock); return (
        <button key={h.id} className={`item ${st.holdSet === h.id ? 'on' : ''} ${locked ? 'locked' : ''}`} onClick={() => !locked && res(ctx, A.setHoldSet(sim, h.id))}>
          <div style={{ flex: 1 }}><div className="row"><span className="name">{h.name}</span><span className="spacer" /><span className="price">{money(h.costPerRoute)}/strip</span></div><div className="desc">{h.desc}</div>{locked && <span className="tag bad">{howToGet(h.unlock!)}</span>}</div>
        </button>); })}</div>
    </div>
    <table className="stack walls">
      <thead><tr><th>Wall</th><th>Routes</th><th>Freshness</th><th>Avg rating</th><th>Climbs today</th><th>Reset cost</th><th /></tr></thead>
      <tbody>{walls.map((w) => {
        const f = avgFresh(w);
        const rated = w.routes.filter((r) => r.stats.ratings);
        const rating = rated.length ? rated.reduce((s, r) => s + r.stats.ratingSum / r.stats.ratings, 0) / rated.length : 0;
        const queued = st.setterQueue.includes(w.id);
        const closed = w.closedUntil && w.closedUntil > sim.absMinute();
        return <tr key={w.id} className="clickable" onClick={() => { ctx.select({ kind: 'wall', id: w.id }); const c = { x: w.x + 2, z: w.z + 2 }; ctx.view.cam.focus(c.x, c.z); }}>
          <td><b>{WALL_BY_ID[w.type].name}</b> <span className="dim">{w.width} m</span></td>
          <td data-l="Routes">{w.routes.length}</td>
          <td data-l="Freshness" style={{ width: 90 }}><Bar v={f} /></td>
          <td data-l="Rating">{rating ? <Stars v={rating} size={10} /> : <span className="dim">—</span>}</td>
          <td data-l="Climbs today">{w.usesToday}</td>
          <td data-l="Reset cost" className="muted">{money(settingCost(st, wallLanes(w).length))}</td>
          <td onClick={(e) => e.stopPropagation()}>{closed ? <span className="tag warn">resetting</span> : queued ? <button className="btn small" onClick={() => res(ctx, A.cancelReset(sim, w.id))}>Unqueue</button> : <button className="btn small primary" onClick={() => res(ctx, A.queueReset(sim, w.id))}>Reset</button>}</td>
        </tr>;
      })}</tbody>
    </table>
  </>;
}

// ------------------------------------------------------------------ programme
/** Small emblem for an event card. */
function EventBadge({ e }: { e: EventDef }) {
  const kind = e.format ?? 'party', bg = kind === 'pop' ? '#a8447a' : kind === 'guest' ? '#1f5a66' : kind === 'speed' ? '#b84a2c' : kind === 'comp' ? '#c98a2e' : '#4b6a57';
  return <svg className="badge" width="44" height="44" viewBox="0 0 44 44"><rect width="44" height="44" rx="10" fill={bg} />
    {kind === 'pop' ? <><path d="M18 9l15-3v19" stroke="#fff1e2" strokeWidth="3" fill="none" strokeLinejoin="round" /><path d="M18 9v21" stroke="#fff1e2" strokeWidth="3" /><ellipse cx="14" cy="31" rx="5.500" ry="4.500" fill="#ffd27a" /><ellipse cx="29" cy="26" rx="5.500" ry="4.500" fill="#ffd27a" /></>
      : kind === 'guest' ? <><path d="M4 36l11-17 6 8 5-6 14 15z" fill="#f0a35a" opacity=".85" /><circle cx="22" cy="14" r="5.2" fill="#f6ead2" /><path d="M13.500 31c0-6 3.500-10 8.500-10s8.500 4 8.500 10z" fill="#f6ead2" /></>
      : kind === 'speed' ? <path d="M25 6L12 25h8l-3 13 15-20h-9z" fill="#ffe2a8" />
      : kind === 'comp' ? <><path d="M13 9h18v8a9 9 0 01-18 0z" fill="#fff3dc" /><path d="M13 11H8c0 6 2 9 6 9M31 11h5c0 6-2 9-6 9" stroke="#fff3dc" strokeWidth="2.400" fill="none" /><path d="M20 25h4v6h-4zM14 31h16v4H14z" fill="#fff3dc" /></>
      : <><path d="M6 12q16 9 32 0" stroke="#f6ead2" strokeWidth="1.500" fill="none" />{[10, 17, 24, 31].map((x, i) => <path key={x} d={`M${x - 3} ${14 + (i === 1 || i === 2 ? 1.800 : 0.500)}h6l-3 7z`} fill={['#f0a35a', '#f6ead2', '#8fd0d4', '#ffd27a'][i]} />)}<circle cx="16" cy="31" r="4" fill="#f6ead2" /><circle cx="28" cy="31" r="4" fill="#f0a35a" /></>}
  </svg>;
}

export function ProgrammePanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const [tab, setTab] = useState<'classes' | 'events'>('classes');
  const [type, setType] = useState('intro');
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState(18);
  const [evType, setEvType] = useState(EVENT_TYPES[0].id);
  const [ahead, setAhead] = useState(3), [where, setWhere] = useState(-1);
  // which walls suit it, and how many people could stand and watch at each
  const places = useMemo(() => { if (tab !== 'events') return []; const all = venueChoices(sim, evType), good = all.filter((c) => c.fits); return good.length ? good : all; }, [tab, evType, sim.layoutVersion]);
  const at = places.find((c) => c.wall.id === where) ?? places[0], same = (c: typeof places[0]) => places.filter((q) => q.wall.type === c.wall.type && q.wall.width === c.wall.width).length;
  const hours = Array.from({ length: 14 }, (_, i) => 8 + i);
  const instructors = st.staff.filter((s) => s.role === 'instructor' || s.role === 'coach').length;
  return <>
    <div className="tabs"><button className={tab === 'classes' ? 'on' : ''} onClick={() => setTab('classes')}>Weekly classes ({st.classes.length})</button><button className={tab === 'events' ? 'on' : ''} onClick={() => setTab('events')}>Events</button></div>
    {tab === 'classes' && <>
      {!instructors && <div className="card warn">You need an instructor (or coach) to run classes.</div>}
      <div className="card col">
        <h4>Add a class</h4>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <select value={type} onChange={(e) => setType(e.target.value)}>{CLASS_TYPES.map((c) => <option key={c.id} value={c.id} disabled={!!c.unlock && !sim.has(c.unlock)}>{c.name}{c.unlock && !sim.has(c.unlock) ? ' (locked)' : ''}</option>)}</select>
          <select value={day} onChange={(e) => setDay(+e.target.value)}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <select value={hour} onChange={(e) => setHour(+e.target.value)}>{hours.map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
          <button className="btn primary small" onClick={() => res(ctx, A.addClass(sim, type, day, hour))}>Add</button>
        </div>
        <span className="dim" style={{ fontSize: 11.5 }}>{CLASS_BY_ID[type].desc} · {CLASS_BY_ID[type].duration} min · up to {CLASS_BY_ID[type].capacity} · {money((st.prices as any)[CLASS_BY_ID[type].priceKey])} each</span>
      </div>
      <div className="card" style={{ padding: 6, overflowX: 'auto' }}>
        <table style={{ fontSize: 11.5 }}>
          <thead><tr><th />{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
          <tbody>{hours.map((h) => <tr key={h}><td className="dim">{h}:00</td>{DAYS.map((_, d) => {
            const c = st.classes.find((x) => x.day === d && x.hour === h);
            return <td key={d} style={{ padding: 2 }}>{c ? <span className="tag accent" style={{ cursor: 'pointer' }} title="Click to remove" onClick={() => A.removeClass(sim, c.id)}>{CLASS_BY_ID[c.type].name.split(' ')[0]} ✕</span> : null}</td>;
          })}</tr>)}</tbody>
        </table>
      </div>
      <span className="dim">{st.stats.classesRun} classes run so far.</span>
    </>}
    {tab === 'events' && <>
      {([['Special guests', (e: EventDef) => e.format === 'guest' || e.format === 'pop'], ['Competitions', (e: EventDef) => e.format === 'comp' || e.format === 'speed'], ['Community', (e: EventDef) => !e.format]] as [string, (e: EventDef) => boolean][]).map(([label, test]) => <div key={label} className="col">
        <h4>{label}</h4>
        {EVENT_TYPES.filter(test).map((e) => {
          const req = A.eventRequirements(sim, e.id), g = e.guest ? GUESTS[e.guest] : null, ran = st.events.filter((x) => x.type === e.id && x.result);
          return <button key={e.id} className={`item ev ${evType === e.id ? 'on' : ''}`} onClick={() => setEvType(e.id)}>
            <EventBadge e={e} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row"><span className="name">{e.name}</span><span className="spacer" />{A.eventCost(sim, e.id) < e.cost && <span className="tag good">sponsor pays half</span>}<span className="price">{money(A.eventCost(sim, e.id))}</span></div>
              {e.format === 'pop' && <div className="dim" style={{ fontSize: 11.5 }}>Could be {POP_ACTS.map((q, i) => (i ? (i === POP_ACTS.length - 1 ? ' or ' : ', ') : '') + q.name)}</div>}
              {g && <div className="dim" style={{ fontSize: 11.5 }}>{g.title}{g.sponsor ? `, sponsored by ${BRAND_BY_ID[g.sponsor].name}` : ''}</div>}
              <div className="desc">{e.desc}</div>
              <div className="row" style={{ gap: 4, marginTop: 4, flexWrap: 'wrap' }}><span className="tag">~{e.attendance} people</span>{e.ticket > 0 && <span className="tag">£{e.ticket} tickets</span>}<span className="tag">+{e.rep}★</span>{ran.length > 0 && <span className="tag good">best {Math.round(Math.max(...ran.map((x) => x.result!.rating)) * 100)}%</span>}{req.missing.map((m) => <span key={m} className="tag bad">{m}</span>)}</div>
            </div>
          </button>;
        })}
      </div>)}
      <div className="card row">
        <span className="muted">Book {EVENT_BY_ID[evType].name} in</span>
        <select value={ahead} onChange={(e) => setAhead(+e.target.value)}>{[1, 2, 3, 5, 7, 14].map((d) => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}</select>
        <span className="muted">at</span>
        <select value={hour} onChange={(e) => setHour(+e.target.value)}>{[10, 12, 14, 17, 18, 19].map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
        {EVENT_BY_ID[evType].format && places.length > 0 && <>
          <span className="muted">by the</span>
          <select value={at?.wall.id} onChange={(e) => setWhere(+e.target.value)}>{places.map((c) => <option key={c.wall.id} value={c.wall.id}>{WALL_BY_ID[c.wall.type].name}, {c.wall.width} m{same(c) > 1 ? ` (no. ${places.filter((q) => q.wall.type === c.wall.type && q.wall.width === c.wall.width && q.wall.id <= c.wall.id).length})` : ''}: room for {c.room}</option>)}</select>
          <button className="btn small" title="Look at this spot" onClick={() => at && ctx.view.cam.focus(at.venue.x, at.venue.z)}>Show me</button>
        </>}
        <span className="spacer" />
        <button className="btn primary small" onClick={() => res(ctx, A.bookEvent(sim, evType, ahead, hour, places.some((c) => c.wall.id === where) ? where : undefined), 'Event booked')}>Book</button>
        {at && at.room < Math.min(40, EVENT_BY_ID[evType].attendance * 0.65) && <span className="dim" style={{ fontSize: 11.5, width: '100%' }}>Only {at.room} people can stand where they’d see the stage here. Clear some floor in front of the wall and more will fit.</span>}
      </div>
      <h4>Calendar</h4>
      {st.events.slice().reverse().slice(0, 12).map((e) => <div key={e.id} className="row card">
        <b>{EVENT_BY_ID[e.type].name}</b><span className="dim">{DAYS[e.day % 7]} D{e.day + 1} · {e.hour}:00</span><span className="spacer" />
        {e.result ? <span className="muted">{e.result.attendance} attended · {money(e.result.revenue)} · rating {e.result.rating.toFixed(1)}</span> : <span className={`tag ${e.status === 'running' ? 'good' : ''}`}>{e.status}</span>}
      </div>)}
      {!st.events.length && <span className="muted">No events yet.</span>}
    </>}
  </>;
}
