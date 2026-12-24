import { leanOf } from '../climbing/wallFrame';
import { Portrait } from './Portrait';
import { FRIENDS } from '../sim/friends';
import { NameBox } from './NameBox';
import { Feelings } from './Feelings';
import { BRANDS, OWN_LABEL } from '../content/brands';
import { rangeOf } from '../sim/sponsors';
import { markUrl } from '../world/logos';
import { CRAVING_BY_ID } from '../content/town';
import { WantIcon, answerWant } from './wants';
import { bondsOf, faceOf } from '../sim/town';
import { LOCKER_BAGS, lockerRoom, rackFree, rackOut } from '../sim/behaviours';
import type { Ctx } from './GameScreen';
import { OBJ_BY_ID, SHOP_ITEMS, onShelf } from '../content/objects';
import { WALL_BY_ID, HOLD_COLORS, WALL_PALETTES } from '../content/walls';
import { ROLE_BY_ID, STAFF_TRAITS } from '../content/progression';
import { gradeLabel, bandName, bandOf, gradeColor } from '../climbing/grades';
import { routeFreshness } from '../climbing/routes';
import { perceivedGrade } from '../sim/setting';
import * as A from '../sim/actions';
import { money, pct, StatLine, Stars, initials, rgbCss } from './common';
import { audio } from '../audio/audio';

const MEMBERSHIP: Record<string, string> = { none: 'Day visitor', member: 'Member', premium: 'Premium member', youth: 'Youth member', offpeak: 'Off-peak member' };
const KIND: Record<string, string> = { regular: 'Regular', casual: 'Casual climber', beginner: 'First-timer', family: 'Family', youth: 'Youth climber', pro: 'Professional athlete', class: 'Class student' };

export function Inspector({ ctx }: { ctx: Ctx }) {
  const s = ctx.selection!;
  const close = () => ctx.select(null);
  let body = null;
  if (s.kind === 'agent') body = <AgentInspector ctx={ctx} id={s.id} />;
  else if (s.kind === 'object') body = <ObjectInspector ctx={ctx} id={s.id} />;
  else body = <WallInspector ctx={ctx} id={s.id} />;
  if (!body) return null;
  return (
    <div className="inspector">
      <button className="btn small ghost" style={{ position: 'absolute', right: 8, top: 8 }} onClick={close}>✕</button>
      {body}
    </div>
  );
}

function AgentInspector({ ctx, id }: { ctx: Ctx; id: number }) {
  const { sim } = ctx;
  const a = sim.byId.get(id);
  if (!a) return <div className="ibody" style={{ paddingTop: 14 }}><span className="muted">They have left the gym.</span></div>;
  const ai = a.ai;
  const follow = () => { ctx.view.followAgent(id); audio.play('click'); };
  if (a.kind === 'staff') {
    const sf = sim.st.staff.find((x) => x.id === a.staffId);
    if (!sf) return null;
    const role = ROLE_BY_ID[sf.role];
    return <>
      <div className="ihead">
        <Portrait view={ctx.view} looks={sf.appearance} mood={sf.morale} color={rgbCss(role.color)} size={64} />
        <div className="col" style={{ gap: 2 }}><h3>{sf.name}</h3><span className="muted">{role.name} · Level {sf.level}</span></div>
      </div>
      <div className="ibody">
        <div className="thought" style={{ fontStyle: 'normal' }}>{ai.task || 'Working'}</div>
        <StatLine label="Skill" v={sf.skill} />
        <StatLine label="Speed" v={sf.speed} />
        <StatLine label="Energy" v={1 - sf.fatigue} />
        <StatLine label="Mood" v={sf.morale} text={`${pct(sf.morale)}`} />
        <Feelings ctx={ctx} s={sf} />
        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{sf.traits.map((t) => <span key={t} className="tag" title={STAFF_TRAITS.find((x) => x.id === t)?.desc}>{STAFF_TRAITS.find((x) => x.id === t)?.name}</span>)}</div>
        {bondsOf(sim.st, sf).map((b) => <div key={b.s.id} className="row"><span className={`tag ${b.v > 0 ? 'good' : 'bad'}`}>{b.v > 0.75 ? 'Close friend' : b.v > 0 ? 'Friend' : 'Doesn’t get on with'}</span>{b.s.name}</div>)}
        <div className="row"><span className="muted">{money(sf.salary)}/day · {{ all: 'works all day', early: 'works until 3pm', late: 'works from 2:30pm' }[sf.shift]}</span><span className="spacer" /><button className="btn small" onClick={() => ctx.carry(id)}>Pick up</button><button className="btn small" onClick={follow}>Follow</button><button className="btn small" onClick={() => ctx.openPanel('staff')}>Manage</button></div>
      </div>
    </>;
  }
  const p = sim.persons.get(a.personId);
  const v = ai.visit;
  if (!p) return <div className="ihead"><h3>Spectator</h3></div>;
  const sat = v ? Object.values(v.sat as Record<string, number>).reduce((x, y) => x + y, 0) : 0;
  const mood = Math.max(0, Math.min(1, 0.6 + sat * 0.5));
  const thoughts: string[] = v?.thoughts ?? p.thoughts ?? [];
  const climb = a.climb;
  const route = climb ? sim.routeById(climb.routeId) : null, face = faceOf(sim, p.id);
  return <>
    <div className="ihead">
      <Portrait view={ctx.view} tag={`p${p.id}.${p.appearanceSeed}`} looks={() => ctx.view.looksOfPerson(p)} mood={mood} color={p.membership !== 'none' ? 'var(--s1)' : 'var(--s3)'} size={64} />
      <div className="col" style={{ gap: 2 }}>
        {p.friend ? <><NameBox key={p.id} id={p.friend} st={sim.st} /><span className="muted">Your friend · {MEMBERSHIP[p.membership]}</span></> : <><h3>{p.name}</h3>
        <span className="muted">{p.age} · {KIND[p.kind] ?? p.kind} · {MEMBERSHIP[p.membership]}</span></>}
      </div>
    </div>
    <div className="ibody">
      <div className="thought" style={{ fontStyle: 'normal' }}>{climb && route ? `Climbing ${route.r.name} (${gradeLabel(route.r.grade, route.r.discipline)}) · ${climb.phase}` : ai.task || 'Exploring'}</div>
      <div className="kv">
        <span>Ability</span><span>{gradeLabel(p.ability, 'boulder')} boulder · {gradeLabel(p.ability, 'lead')} rope <span className="dim">({bandName(bandOf(p.ability))})</span></span>
        <span>Visits</span><span>{p.visits}{p.membership !== 'none' ? ` · ${p.visitsPerWeek.toFixed(1)}/week` : ''}</span>
        {v && <><span>This visit</span><span>{v.sends} sends · {v.falls} falls · spent {money(v.spent)}</span></>}
        <span>Prefers</span><span>{[['bouldering', p.prefBoulder], ['ropes', p.prefRope], ['training', p.prefTrain]].sort((x, y) => (y[1] as number) - (x[1] as number)).slice(0, 2).map((x) => x[0]).join(', ')}</span>
      </div>
      <StatLine label="Mood" v={mood} />
      {v && <>
        <StatLine label="Energy" v={v.energy} color="var(--s1)" />
        <StatLine label="Thirst" v={v.thirst} color="var(--s2)" />
        <StatLine label="Toilet" v={v.bladder} color="var(--s2)" />
      </>}
      <StatLine label="Loyalty" v={p.loyalty} color="var(--s3)" />
      {p.friend && <div className="thought" style={{ fontStyle: 'normal', borderLeft: '3px solid var(--accent)' }}>{FRIENDS.find((f) => f.id === p.friend)!.about}</div>}
      {face && <div className="thought" style={{ fontStyle: 'normal', borderLeft: '3px solid var(--accent-2)' }}>{face.line}</div>}
      {v?.craves?.length ? <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}><span className="muted">Wants</span>{v.craves.map((c: string) => <button key={c} className="btn small" title={CRAVING_BY_ID[c].fix} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => answerWant(ctx, c)}><WantIcon id={c} />{CRAVING_BY_ID[c].name}</button>)}</div> : null}
      {thoughts.slice(-3).reverse().map((t, i) => <div key={i} className="thought">“{t}”</div>)}
      <div className="row"><span className="spacer" /><button className="btn small" onClick={() => ctx.carry(id)}>Pick up</button><button className="btn small" onClick={follow}>Follow</button></div>
    </div>
  </>;
}

function ObjectInspector({ ctx, id }: { ctx: Ctx; id: number }) {
  const { sim } = ctx;
  const o = sim.st.objects.find((x) => x.id === id);
  if (!o) return null;
  const def = OBJ_BY_ID[o.type];
  const users = [...sim.reservations.entries()].filter(([k]) => k.startsWith(`o${id}:`)).length;
  return <>
    <div className="ihead"><div className="col" style={{ gap: 2 }}><h3>{def.name}</h3><span className="muted">{def.cat}</span></div></div>
    <div className="ibody">
      <span className="muted" style={{ lineHeight: 1.4 }}>{def.desc}</span>
      <StatLine label="Condition" v={o.condition} />
      <StatLine label="Cleanliness" v={1 - o.dirt} />
      <div className="kv">
        <span>{o.type === 'lockers' ? 'At the doors' : 'In use'}</span><span>{users} / {Math.max(1, def.spots.filter((s) => s.kind !== 'staff').length)}</span>
        <span>Uses today</span><span>{o.usesToday} <span className="dim">(lifetime {o.uses})</span></span>
        {o.revenue > 0 && <><span>Revenue</span><span>{money(o.revenue)}</span></>}
        <span>Upkeep</span><span>{money(def.upkeep)}/day</span>
        {o.broken && <><span>Status</span><span className="bad">Broken — needs maintenance</span></>}
        {def.sells && <><span>On the shelf</span><span>{onShelf(o)} of {def.sells.slots} {SHOP_ITEMS[def.sells.item].name.toLowerCase()}</span><span>Sells for</span><span>{money(rangeOf(sim, def.sells.item, o.brand, SHOP_ITEMS[def.sells.item]).price)} <span className="dim">(costs you {money(rangeOf(sim, def.sells.item, o.brand, SHOP_ITEMS[def.sells.item]).unit)})</span></span></>}
        {o.type === 'lockers' && <><span>Bags inside</span><span>{LOCKER_BAGS - lockerRoom(sim, o)} of {LOCKER_BAGS}</span></>}
        {o.type === 'shoe_rack' && <><span>Rental pairs</span><span>{rackFree(sim, o)} free · {rackOut(sim, o)} out · {o.stock ?? 10} owned</span></>}
      </div>
      {o.type === 'shoe_rack' && <div className="row">
        <button className="btn small" disabled={(o.stock ?? 10) >= 60} onClick={() => { const r = A.buyShoes(sim, id, 5); if (!r.ok) ctx.toast('bad', r.reason ?? 'Not possible'); else audio.play('cash'); }}>Buy 5 pairs ({money(5 * A.SHOE_PAIR_COST)})</button>
        <button className="btn small" disabled={(o.stock ?? 10) >= 60} onClick={() => { const r = A.buyShoes(sim, id, 20); if (!r.ok) ctx.toast('bad', r.reason ?? 'Not possible'); else audio.play('cash'); }}>Buy 20 ({money(20 * A.SHOE_PAIR_COST)})</button>
      </div>}
      {def.sells && <div className="col" style={{ gap: 6 }}>
        <span className="muted">Whose name is on it</span>
        <div className="brands">{[undefined, ...BRANDS.filter((b) => b.stocks?.[def.sells!.item])].map((b) => { const r = rangeOf(sim, def.sells!.item, b?.id, SHOP_ITEMS[def.sells!.item]), on = (o.brand ?? '') === (b?.id ?? ''); return <button key={b?.id ?? 'own'} className={`opt brand ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { A.setBrand(sim, id, b?.id ?? ''); audio.play('click'); }}>
          {b ? <img src={markUrl(b)} alt="" width={38} height={38} /> : <span className="plain">Plain</span>}
          <span style={{ flex: 1, minWidth: 0 }}><b>{b ? r.name : OWN_LABEL[def.sells!.item]}</b><span className="dim">{b ? `${b.name}. ${r.note}` : 'No logo, no fuss, no surprises.'}</span></span><span className="dim" style={{ whiteSpace: 'nowrap' }}>{money(r.unit)} → {money(r.price)}</span></button>; })}</div>
      </div>}
      {def.sells && <>
        <div className="bar" style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ width: `${(onShelf(o) / def.sells.slots) * 100}%`, height: '100%', background: onShelf(o) < def.sells.slots * 0.3 ? 'var(--accent)' : 'var(--s1)' }} /></div>
        <div className="row">
          <button className="btn small primary" disabled={onShelf(o) >= def.sells.slots} onClick={() => { const r = A.restockShelf(sim, id); if (!r.ok) ctx.toast('bad', r.reason ?? 'Not possible'); else audio.play('cash'); }}>Fill shelf now ({money((def.sells.slots - onShelf(o)) * rangeOf(sim, def.sells.item, o.brand, SHOP_ITEMS[def.sells.item]).unit)})</button>
          <span className="spacer" />
          <label className="row muted" style={{ gap: 6, cursor: 'pointer' }} title="Shop staff refill shelves from boxes when the till is quiet"><input type="checkbox" checked={sim.st.autoRestock !== false} onChange={(e) => { sim.st.autoRestock = e.target.checked; }} />Staff restock</label>
        </div>
      </>}
      <div className="row">
        <button className="btn small" title="Place another (C)" onClick={ctx.duplicate}>Copy</button>
        <button className="btn small" onClick={() => ctx.setTool({ kind: 'move', id, rot: o.rot, isWall: false, type: o.type })}>Move ({A.moveCost(sim, o) ? money(A.moveCost(sim, o)) : 'free'})</button>
        <span className="spacer" />
        <button className="btn small danger" onClick={() => { A.removeThing(sim, id); ctx.select(null); audio.play('thud'); }}>Remove (+{money(A.refundOf(sim, o))})</button>
      </div>
    </div>
  </>;
}

function WallInspector({ ctx, id }: { ctx: Ctx; id: number }) {
  const { sim } = ctx;
  const w = sim.wall(id);
  if (!w) return null;
  const def = WALL_BY_ID[w.type];
  const queued = sim.st.setterQueue.includes(id);
  const resetting = w.closedUntil && w.closedUntil > sim.absMinute();
  const avgFresh = w.routes.length ? w.routes.reduce((s, r) => s + routeFreshness(r, sim.st.day), 0) / w.routes.length : 0;
  const res = (r: A.Result) => { if (!r.ok) ctx.toast('bad', r.reason ?? 'Not possible'); else audio.play('click'); };
  const chewed = w.routes.filter((r) => r.broken?.length).length;
  return <>
    <div className="ihead"><div className="col" style={{ gap: 2 }}><h3>{def.name}</h3><span className="muted">{def.group} · {w.width} m wide · {w.routes.length} routes</span></div></div>
    <div className="ibody">
      {chewed > 0 && <span className="tag warn" style={{ whiteSpace: 'normal' }}>{w.bare ? 'The holds have left. ' : w.bites?.length ? 'A T. rex has had some of the holds. ' : 'Some of the holds are missing. '}{chewed === 1 ? 'One route' : `${chewed} routes`} can’t be climbed until this wall is reset{sim.st.staff.some((s) => s.role === 'setter') ? '' : ', and you’ll need a route setter for that'}.</span>}
      <StatLine label="Condition" v={w.condition} />
      <StatLine label="Safety" v={w.safety} />
      <StatLine label="Freshness" v={avgFresh} />
      <div className="row">
        {resetting ? <span className="tag warn">Being reset</span> : queued ? <><span className="tag accent">Queued for reset</span><button className="btn small" onClick={() => res(A.cancelReset(sim, id))}>Cancel</button></> : <button className="btn small primary" onClick={() => res(A.queueReset(sim, id))}>Queue reset</button>}
        <span className="spacer" />
        <button className="btn small" onClick={() => res(A.resizeWall(sim, id, w.width - 1))} disabled={w.width <= def.minW}>−</button>
        <span>{w.width} m</span>
        <button className="btn small" onClick={() => res(A.resizeWall(sim, id, w.width + 1))} disabled={w.width >= def.maxW}>+</button>
      </div>
      {def.tilts && <div className="col" style={{ gap: 5 }}>
        <div className="row"><span>Angle now <b>{Math.round(leanOf(w))}°</b>{w.toAngle !== undefined && <span className="dim">, tilting to {w.toAngle}°</span>}</span></div>
        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
          <button className={`btn small ${w.lockAngle === undefined ? 'primary' : ''}`} onClick={() => { A.setAngle(sim, id); audio.play('click'); }}>Climbers choose</button>
          {Array.from({ length: (def.tilts[1] - def.tilts[0]) / 5 + 1 }, (_, i) => def.tilts![0] + i * 5).map((n) => <button key={n} className={`btn small ${w.lockAngle === n ? 'primary' : ''}`} onClick={() => { A.setAngle(sim, id, n); audio.play('click'); }}>{n}°</button>)}
        </div>
      </div>}
      <div className="row swrow" style={{ gap: 4 }}>{WALL_PALETTES.map((p) => <button key={p.id} title={p.name} onClick={() => A.setWallColor(sim, id, p.color)} style={{ width: 18, height: 18, borderRadius: 5, background: p.color, border: w.color === p.color ? '2px solid var(--accent)' : '1px solid var(--line-2)', cursor: 'pointer' }} />)}</div>
      <table style={{ fontSize: 12 }}>
        <thead><tr><th>Route</th><th>Grade</th><th>Feels</th><th>Sends</th><th>Rating</th><th>Age</th></tr></thead>
        <tbody>
          {w.routes.map((r) => {
            const rating = r.stats.ratings ? r.stats.ratingSum / r.stats.ratings : 0;
            const feels = perceivedGrade(r);
            const off = Math.round(feels - r.grade);
            return (
              <tr key={r.id} title={`${r.styles.join(', ')} · set by ${r.setterName}`}>
                <td><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: HOLD_COLORS[r.color]?.hex, marginRight: 6 }} />{r.name}{r.broken?.length ? <span className="dim"> (holds missing)</span> : null}</td>
                <td><span className="tag" style={{ background: gradeColor(r.grade) + '33', color: '#eee' }}>{gradeLabel(r.grade, r.discipline)}</span></td>
                <td className={off ? 'warn' : 'dim'}>{off ? (off > 0 ? 'harder' : 'softer') : 'on grade'}</td>
                <td>{r.stats.sends}/{r.stats.attempts}</td>
                <td>{rating ? <Stars v={rating} size={10} /> : <span className="dim">—</span>}</td>
                <td className="dim">{sim.st.day - r.setDay}d</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row">
        <button className="btn small" title="Build another (C)" onClick={ctx.duplicate}>Copy</button>
        <button className="btn small" onClick={() => ctx.setTool({ kind: 'move', id, rot: w.rot, isWall: true, type: w.type, width: w.width })}>Move ({A.moveCost(sim, w) ? money(A.moveCost(sim, w)) : 'free'})</button>
        <span className="spacer" />
        <button className="btn small danger" onClick={() => { A.removeThing(sim, id); ctx.select(null); audio.play('thud'); }}>Remove (+{money(A.refundOf(sim, w))})</button>
      </div>
      <span className="dim" style={{ fontSize: 11 }}>Safety {pct(w.safety)} · last inspected day {w.lastInspectDay + 1}</span>
    </div>
  </>;
}
