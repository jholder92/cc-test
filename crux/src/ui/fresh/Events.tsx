// Events and classes: pick a poster, then answer when and where. Everything still missing has a button beside it.
import { art } from '../look';
import { useMemo, useState, type ReactNode } from 'react';
import type { Ctx } from '../GameScreen';
import { CLASS_BY_ID, CLASS_TYPES, EVENT_BY_ID, EVENT_TYPES, GUESTS, type EventDef } from '../../content/progression';
import { BRAND_BY_ID } from '../../content/brands';
import { howToGet } from '../../content/growth';
import { WALL_BY_ID } from '../../content/walls';
import { POP_ACTS } from '../../content/acts';
import { venueChoices } from '../../sim/events';
import { DAYS } from '../../sim/types';
import * as A from '../../sim/actions';
import { audio } from '../../audio/audio';
import { money } from '../common';
import { Glyph, Icon, Pic, type PicKind } from './art';
import { Seg, tap } from './bits';

const LOOK: Record<string, { bg: string; pics: [PicKind, string][]; /** a group photo instead */ group?: string }> = {
  guest_honnyoung: { bg: 'linear-gradient(160deg,#f7a24b,#c0442f)', pics: [['people', 'guest_honnyoung']] }, guest_topbo: { bg: 'linear-gradient(160deg,#3fb6c9,#1c4f8f)', pics: [['people', 'guest_topbo']] }, guest_caldbad: { bg: 'linear-gradient(160deg,#8fb85a,#2f6b57)', pics: [['people', 'guest_caldbad']] },
  pop_act: { bg: 'linear-gradient(160deg,#ff8ec1,#7a3fd0)', pics: [], group: 'lineup' }, drop_night: { bg: 'linear-gradient(160deg,#5fd0e8,#2458b8)', pics: [['walls', 'b_bag'], ['walls', 'b_pit']] }, bloc_local: { bg: 'linear-gradient(160deg,#ffc04d,#e0592a)', pics: [['walls', 'b_steep']] },
  lead_open: { bg: 'linear-gradient(160deg,#63b8f0,#3450b0)', pics: [['walls', 'l_feature'], ['walls', 'l_lead']] }, speed_night: { bg: 'linear-gradient(160deg,#ff6b57,#a81e4a)', pics: [['walls', 'a_speed'], ['walls', 'r_auto']] }, social: { bg: 'linear-gradient(160deg,#ffd36a,#ee7f3c)', pics: [['rooms', 'bp_pizza'], ['objects', 'pizza_counter']] },
  corporate: { bg: 'linear-gradient(160deg,#a9bccb,#51677b)', pics: [['people', 'staff_instructor']] }, bloc_regional: { bg: 'linear-gradient(160deg,#b77bf0,#5a35ad)', pics: [['walls', 'b_comp'], ['objects', 'bleacher']] }, lead_national: { bg: 'linear-gradient(160deg,#f3c545,#8c5a12)', pics: [['walls', 'l_comp'], ['objects', 'trophy']] },
};
const CLOOK: Record<string, { c: string; pic: [PicKind, string] }> = { intro: { c: '#e8622c', pic: ['walls', 'b_slab'] }, kids: { c: '#eaa21a', pic: ['objects', 'softplay'] }, belay: { c: '#2f7fd6', pic: ['walls', 'r_vertical'] }, technique: { c: '#a14bd1', pic: ['objects', 'fingerboard'] }, youth: { c: '#d8433f', pic: ['objects', 'trophy'] }, lead_course: { c: '#3450b0', pic: ['walls', 'l_lead'] }, yoga: { c: '#2f9c95', pic: ['objects', 'yoga'] }, adaptive: { c: '#259b55', pic: ['people', 'staff_instructor'] } };
const HOURS = [10, 12, 14, 17, 18, 19], sky = (h: number) => (h < 16 ? 'sun' : h < 18 ? 'dusk' : 'moon');


export function Events({ ctx, tab }: { ctx: Ctx; tab?: string }) {
  const { sim } = ctx, st = sim.st, [view, setView] = useState<'events' | 'classes'>(tab === 'classes' ? 'classes' : 'events'), [pick, setPick] = useState<string | null>(null);
  if (pick) return <Plan ctx={ctx} e={EVENT_BY_ID[pick]} back={() => setPick(null)} />;
  const poster = (e: EventDef) => { const r = A.eventRequirements(sim, e.id), l = LOOK[e.id], best = Math.max(0, ...st.events.filter((x) => x.type === e.id && x.result).map((x) => x.result!.rating)), cost = A.eventCost(sim, e.id);
    return <button key={e.id} className={`f-poster ${r.ok ? '' : 'notyet'} n${(l?.pics ?? []).length}`} style={{ background: l?.bg }} onClick={tap(() => setPick(e.id))}><span className="pics">{l?.pics.map(([k, i]) => <Pic key={i} kind={k} id={i} />)}{l?.group && <img src={art('ui', l.group)} alt="" />}</span>{r.ok ? <i className="can">Ready to book</i> : <i className="need"><Glyph n="flag" />{r.missing.length === 1 ? '1 thing to do first' : `${r.missing.length} things to do first`}</i>}<span className="ttl"><b>{e.name}</b><small>{money(cost)}{cost < e.cost ? ', half paid by a sponsor' : ''}{best ? `, best so far ${Math.round(best * 100)}%` : ''}</small></span></button>; };
  const sets: [string, (e: EventDef) => boolean][] = [['Famous faces', (e) => e.format === 'guest' || e.format === 'pop'], ['Competitions', (e) => e.format === 'comp' || e.format === 'speed'], ['Get people together', (e) => !e.format]], past = st.events.filter((e) => e.result).slice(-5).reverse();
  return <>
    <Seg on={view} set={setView} items={[['events', 'Big events', 'events'], ['classes', `Weekly classes (${st.classes.length})`, 'cal']]} />
    {view === 'classes' ? <Classes ctx={ctx} /> : <>
      <Fortnight ctx={ctx} />
      {sets.map(([name, f]) => { const l = EVENT_TYPES.filter(f); return <section key={name} className="f-sec"><h4>{name}</h4><div className="f-posters">{[...l.filter((e) => A.eventRequirements(sim, e.id).ok), ...l.filter((e) => !A.eventRequirements(sim, e.id).ok)].map(poster)}</div></section>; })}
      {past.length > 0 && <section className="f-sec"><h4>How the last ones went</h4>{past.map((e) => <div key={e.id} className="f-row flat"><Icon n="star" /><span><b>{EVENT_BY_ID[e.type].name}</b><small>{e.result!.attendance} people came, {money(e.result!.revenue)} taken</small></span><i>{Math.round(e.result!.rating * 100)}%</i></div>)}</section>}
    </>}
  </>;
}

/** The next two weeks as a row of days. With `set` it picks one. */
function Fortnight({ ctx, on, set }: { ctx: Ctx; on?: number; set?: (ahead: number) => void }) {
  const st = ctx.sim.st;
  return <div className="f-days">{Array.from({ length: 14 }, (_, i) => i + (set ? 1 : 0)).map((d) => { const day = st.day + d, e = st.events.find((x) => x.day === day && ['booked', 'running'].includes(x.status)), body: ReactNode = <><small>{d === 0 ? 'Today' : DAYS[day % 7].slice(0, 3)}</small><b>{day + 1}</b>{e ? <i style={{ background: LOOK[e.type]?.bg }} /> : <i className="no" />}</>;
    return set ? <button key={d} aria-label={`${DAYS[day % 7]}, day ${day + 1}${e ? `, taken by ${EVENT_BY_ID[e.type].name}` : ''}`} disabled={!!e} aria-pressed={on === d} className={on === d ? 'on' : ''} onClick={tap(() => set(d))}>{body}</button> : <span key={d} className={`${e ? 'has' : ''} ${d === 0 ? 'today' : ''}`} title={e ? `${EVENT_BY_ID[e.type].name}, ${e.hour}:00` : undefined}>{body}</span>; })}
    {!set && st.events.some((e) => e.status === 'booked') && <div className="f-booked">{st.events.filter((e) => e.status === 'booked').sort((a, b) => a.day - b.day || a.hour - b.hour).map((e) => <div key={e.id}><i style={{ background: LOOK[e.type]?.bg }} /><b>{EVENT_BY_ID[e.type].name}</b><span>{e.day === st.day ? 'today' : e.day === st.day + 1 ? 'tomorrow' : DAYS[e.day % 7]}, {e.hour}:00</span></div>)}</div>}
  </div>;
}

/** Turns "2 route setters" into a way to get them. */
function fixes(ctx: Ctx, m: string): { label: string; go: () => void } {
  const p = (label: string, id: Parameters<Ctx['openPanel']>[0], tab?: string) => ({ label, go: () => ctx.openPanel(id, tab) });
  if (/setter/i.test(m)) return p('Hire', 'staff', 'hire:setter'); if (/instructor/i.test(m)) return p('Hire', 'staff', 'hire:instructor'); if (/reputation/i.test(m)) return p('How?', 'rep'); if (/seats/i.test(m)) return { label: 'Build', go: () => ctx.build({ cat: 'chill' }) };
  if (/course/i.test(m)) return p('Show me', 'grow', 'courses'); if (/improvement/i.test(m)) return p('Show me', 'grow', 'improve'); if (/grade/i.test(m)) return p('Show me', 'grow', 'grade');
  if (/pit|airbag|pool/i.test(m)) return { label: 'Build', go: () => ctx.build({ walls: 'The big drop' }) }; if (/boulder/i.test(m)) return { label: 'Build', go: () => ctx.build({ walls: 'Bouldering' }) }; if (/wall|lines|roped|lead/i.test(m)) return { label: 'Build', go: () => ctx.build({ walls: 'Roped' }) };
  return p('Show me', 'grow');
}

function Plan({ ctx, e, back }: { ctx: Ctx; e: EventDef; back: () => void }) {
  const { sim } = ctx, st = sim.st, free = Array.from({ length: 14 }, (_, i) => i + 1).filter((d) => !st.events.some((x) => x.day === st.day + d && x.status === 'booked'));
  const [ahead, setAhead] = useState(free.find((d) => d >= 3) ?? free[0] ?? 1), [hour, setHour] = useState(18), [wall, setWall] = useState(-1), [done, setDone] = useState<string | null>(null);
  const places = useMemo(() => { if (!e.format) return []; const all = venueChoices(sim, e.id), good = all.filter((c) => c.fits); return (good.length ? good : all).slice(0, 8); }, [e.id, sim.layoutVersion]);
  const at = places.find((c) => c.wall.id === wall) ?? places[0], r = A.eventRequirements(sim, e.id), l = LOOK[e.id], cost = A.eventCost(sim, e.id), g = e.guest ? GUESTS[e.guest] : null, full = e.id === 'corporate' ? 2800 : e.attendance * e.ticket, poor = !sim.canAfford(cost);
  const look = (c: (typeof places)[0]) => { setWall(c.wall.id); ctx.view.cam.follow = null; ctx.view.cam.focus(c.venue.x, c.venue.z, 18); };
  const book = () => { const q = A.bookEvent(sim, e.id, ahead, hour, at && wall === at.wall.id ? wall : undefined); if (!q.ok) { audio.play('bad'); ctx.toast('bad', q.reason ?? 'Not possible'); return; } audio.play('milestone'); setDone(`${ahead === 1 ? 'Tomorrow' : DAYS[(st.day + ahead) % 7]} at ${hour}:00`); };
  return <div className="f-plan">
    <div className={`f-poster wide n${l?.pics.length ?? 0}`} style={{ background: l?.bg }}><span className="pics">{l?.pics.map(([k, i]) => <Pic key={i} kind={k} id={i} />)}{l?.group && <img src={art('ui', l.group)} alt="" />}</span><span className="ttl"><b>{e.name}</b><small>{e.format === 'pop' ? `Could be ${POP_ACTS.slice(0, 3).map((q) => q.name).join(', ')} or somebody else` : g ? `${g.title}${g.sponsor ? `. Sponsored by ${BRAND_BY_ID[g.sponsor].name}` : ''}` : ''}</small></span>{done && <span className="stamp">Booked</span>}</div>
    {done ? <div className="f-done"><h3>It’s in the diary</h3><p>{done}. You’ll see it at the top of the screen on the day, with a button to go and watch.</p><button className="btn primary" onClick={tap(back)}>Back to events</button></div> : <>
      <p className="f-lead">{e.desc}</p>
      <div className="f-facts"><span><Icon n="team" /><b>{e.attendance}</b><small>people, if it’s full</small></span><span><Icon n="money" /><b>{full ? money(full) : 'Free'}</b><small>{e.ticket ? `at the door, £${e.ticket} each` : full ? 'flat fee, paid to you' : 'entry'}</small></span><span><Icon n="star" /><b>+{e.rep}</b><small>reputation, if it goes well</small></span></div>
      {!r.ok ? <section className="f-sec"><h4>Before you can book it</h4>{r.missing.map((m) => { const x = fixes(ctx, m); return <div key={m} className="f-todo"><i /><span>{m}</span><button className="btn small primary" onClick={tap(x.go)}>{x.label}</button></div>; })}</section> : <>
        <section className="f-sec"><h4>When</h4><Fortnight ctx={ctx} on={ahead} set={setAhead} /><div className="f-hours">{HOURS.map((h) => <button key={h} aria-pressed={hour === h} className={`${sky(h)} ${hour === h ? 'on' : ''}`} onClick={tap(() => setHour(h))}><Icon n={sky(h)} />{h}:00</button>)}</div></section>
        {e.format && <section className="f-sec"><h4>Where <span>Tap one and the camera goes there</span></h4>{places.length ? <div className="f-places">{places.map((c, i) => { const want = Math.min(58, e.attendance), k = c.room / want; return <button key={c.wall.id} aria-pressed={at === c} className={at === c ? 'on' : ''} onClick={tap(() => look(c))}><Pic kind="walls" id={c.wall.type} />{i === 0 && <i className="best">Best spot</i>}<b>{WALL_BY_ID[c.wall.type].name}, {c.wall.width} m</b><small className={k > 0.65 ? 'g' : k > 0.35 ? 'm' : 'b'}>Room for {c.room}</small></button>; })}</div> : <p className="muted">There isn’t a wall ready for this yet.</p>}
          {at && at.room < Math.min(40, e.attendance * 0.65) && <p className="f-tip">Only {at.room} people could stand where they’d see it. Clear some floor in front of the wall and more will fit.</p>}</section>}
        <div className="f-bookbar"><span><small>{ahead === 1 ? 'Tomorrow' : DAYS[(st.day + ahead) % 7]}, {hour}:00</small><b>{money(cost)}{cost < e.cost && <em>sponsor pays half</em>}</b></span><button className="f-big main" disabled={poor || !free.length} onClick={book}>{poor ? 'Not enough money' : 'Book it'}</button></div>
      </>}
    </>}
  </div>;
}

function Classes({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx, st = sim.st, [type, setType] = useState('intro'), c = CLASS_BY_ID[type], who = st.staff.some((s) => s.role === 'instructor' || s.role === 'coach'), hours = Array.from({ length: 13 }, (_, i) => 9 + i);
  const slot = (d: number, h: number) => { const x = st.classes.find((q) => q.day === d && q.hour === h), k = x && CLOOK[x.type];
    return <button key={d} aria-label={`${DAYS[d]} ${h}:00, ${x ? `${CLASS_BY_ID[x.type].name}. Tap to remove` : `free. Tap to add ${c.name}`}`} className={x ? 'full' : ''} style={x ? { background: k!.c } : undefined} onClick={() => { if (x) { A.removeClass(sim, x.id); audio.play('thud'); } else { const r = A.addClass(sim, type, d, h); if (r.ok) audio.play('good'); else { audio.play('bad'); ctx.toast('bad', r.reason ?? 'Not possible'); } } }}>{x ? <Pic kind={k!.pic[0]} id={k!.pic[1]} /> : null}</button>; };
  return <>
    {!who && <div className="f-todo top"><i /><span>Classes need an instructor to teach them</span><button className="btn small primary" onClick={tap(() => ctx.openPanel('staff', 'hire:instructor'))}>Hire</button></div>}
    <section className="f-sec"><h4>1. Pick a class</h4><div className="f-classes">{CLASS_TYPES.map((x) => { const no = x.unlock && !sim.has(x.unlock), k = CLOOK[x.id]; return <button key={x.id} aria-pressed={type === x.id} className={`${type === x.id ? 'on' : ''} ${no ? 'locked' : ''}`} style={{ ['--cat' as string]: k.c }} onClick={tap(() => (no ? ctx.toast('info', `${x.name} isn’t available yet`, howToGet(x.unlock!)) : setType(x.id)))}><span className="art"><Pic kind={k.pic[0]} id={k.pic[1]} />{no && <i className="lk"><Glyph n="lock" /></i>}</span><b>{x.name}</b></button>; })}</div>
      <p className="f-lead">{c.desc} {c.duration} minutes, up to {c.capacity} people at {money((st.prices as unknown as Record<string, number>)[c.priceKey])} each.</p></section>
    <section className="f-sec"><h4>2. Tap a slot <span>Tap again to take it off</span></h4>
      <div className="f-week" style={{ ['--cat' as string]: CLOOK[type].c }}><i />{DAYS.map((d) => <small key={d}>{d.slice(0, 1)}<u>{d.slice(1, 3)}</u></small>)}{hours.map((h) => [<small key={h}>{h}</small>, ...DAYS.map((_, d) => slot(d, h))])}</div></section>
  </>;
}
