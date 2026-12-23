// Why somebody on the team feels the way they do, in plain words, with the fix beside each problem.
import type { Ctx } from './GameScreen';
import type { Staff } from '../sim/types';
import * as A from '../sim/actions';
import { askingRate, feelings, moodAhead, staffSeats, type Feeling } from '../sim/team';
import { bondsOf } from '../sim/town';
import { audio } from '../audio/audio';

/** What pressing the button beside a problem does. */
export function fixFor(ctx: Ctx, s: Staff, f: Feeling): { label: string; go: () => void } | null {
  const { sim } = ctx, st = sim.st;
  const did = (title: string, body?: string) => { audio.play('good'); ctx.toast('good', title, body); };
  if (f.need === 'pay') { const n = askingRate(s); return { label: `Pay £${n} a day`, go: () => { A.setSalary(sim, s.id, n); did(`${s.name} is now on £${n} a day`, 'That’s the going rate for somebody this good.'); } }; }
  if (f.need === 'break') return { label: staffSeats(st) ? 'Add another table' : 'Build a staff room', go: () => ctx.build(staffSeats(st) ? { object: 'staff_table' } : { cat: 'staff', object: 'staff_table' }) };
  const part = (x: Staff): Staff['shift'] => { const mates = st.staff.filter((q) => q.role === x.role && q !== x); return mates.some((q) => q.shift === 'early') && !mates.some((q) => q.shift === 'late') ? 'late' : 'early'; };
  if (f.need === 'rest') { if (s.shift !== 'all') return { label: 'Hire some help', go: () => ctx.openPanel('staff', `hire:${s.role}`) }; const w = part(s); return { label: 'Give them a shorter day', go: () => { A.setShift(sim, s.id, w); did(`${s.name} works ${w === 'early' ? 'until three' : 'from half past two'} now`, 'Same pay, less tired. Check somebody else covers the rest of the day.'); } }; }
  if (f.need === 'clash') return { label: 'Put them on different shifts', go: () => { const o = bondsOf(st, s).find((b) => b.v < 0)?.s; A.setShift(sim, s.id, 'early'); if (o) A.setShift(sim, o.id, 'late'); did('Different shifts', o ? `${s.name} has mornings and ${o.name} has evenings.` : undefined); } };
  return null;
}
export function Feelings({ ctx, s }: { ctx: Ctx; s: Staff }) {
  const st = ctx.sim.st, l = feelings(st, s), d = moodAhead(st, s) - s.morale, tr = d > 0.03 ? 'up' : d < -0.03 ? 'down' : 'flat';
  return <div className="feels">
    <div className={`trend ${tr}`}>{tr === 'up' ? 'Mood is on its way up' : tr === 'down' ? 'Mood is on its way down' : 'Mood is steady'}</div>
    {l.map((f) => { const x = f.v <= -0.07 ? fixFor(ctx, s, f) : null; return <div key={f.id} className={`feel ${f.v > 0.005 ? 'g' : f.v < -0.005 ? 'b' : ''}`}><i>{f.v > 0.005 ? '+' : f.v < -0.005 ? '−' : '='}</i><span>{f.text}</span>{x && <button className="btn small primary" onClick={(e) => { e.stopPropagation(); x.go(); }}>{x.label}</button>}</div>; })}
  </div>;
}
