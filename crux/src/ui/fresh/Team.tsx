// Your team: a face for everybody, what each number does, and what would help.
import { useMemo, useState } from 'react';
import type { Ctx } from '../GameScreen';
import type { Staff, StaffRole } from '../../sim/types';
import { ROLES, ROLE_BY_ID, STAFF_TRAITS } from '../../content/progression';
import { COURSES, howToGet } from '../../content/growth';
import { applicants } from '../../sim/create';
import * as A from '../../sim/actions';
import { TRAIN_GAIN, askingRate, asks, canImprove, goingRate, moodWord, skillDoes, skillGain, working } from '../../sim/team';
import { audio } from '../../audio/audio';
import { money, rgbCss } from '../common';
import { Feelings, fixFor } from '../Feelings';
import { Portrait } from '../Portrait';
import { Glyph, Icon, Pic, type GlyphName } from './art';
import { Ring, Seg, Step, moodColor, tap } from './bits';

const SHIFT: [Staff['shift'], string, GlyphName][] = [['all', 'All day', 'sun'], ['early', 'Until 3', 'dusk'], ['late', 'From 2:30', 'moon']];
const act = (ctx: Ctx, r: A.Result, title?: string, body?: string) => { if (r.ok) { audio.play('good'); if (title) ctx.toast('good', title, body); } else { audio.play('bad'); ctx.toast('bad', r.reason ?? 'Not possible'); } return r.ok; };
const first = (s: Staff) => s.name.split(' ')[0];

export function Team({ ctx, tab }: { ctx: Ctx; tab?: string }) {
  const { sim } = ctx, st = sim.st, want = tab?.startsWith('hire') ? (tab.split(':')[1] as StaffRole | undefined) : undefined;
  const [view, setView] = useState<'team' | 'hire'>(tab?.startsWith('hire') || !st.staff.length ? 'hire' : 'team'), [open, setOpen] = useState<number | null>(tab && /^\d+$/.test(tab) ? +tab : null);
  const cost = st.staff.reduce((n, s) => n + s.salary, 0), list = [...st.staff].sort((a, b) => +!!asks(st, b) - +!!asks(st, a) || a.morale - b.morale);
  return <>
    <Seg on={view} set={setView} items={[['team', `Team (${st.staff.length})`, 'team'], ['hire', 'Hire somebody', 'plus']]} />
    {view === 'team' ? <>
      <div className="f-key"><span><Ring v={1} icon="star" color="#b39bff" size={26} /><b>Skill</b> how good their work is</span><span><Ring v={1} icon="bolt" color="#4db5ff" size={26} /><b>Energy</b> how fresh they are</span><span><Ring v={1} icon="heart" color="var(--f-good)" size={26} /><b>Mood</b> happy people get more done</span></div>
      {list.map((s) => <Card key={s.id} ctx={ctx} s={s} open={open === s.id} toggle={() => setOpen(open === s.id ? null : s.id)} />)}
      {!st.staff.length && <p className="f-none">Nobody works here yet. A receptionist is the best place to start.</p>}
      {st.staff.length > 0 && <div className="f-sum"><Icon n="money" /><span>Wages come to</span><b>{money(cost)} a day</b></div>}
    </> : <Hire ctx={ctx} first={want} />}
  </>;
}

function Card({ ctx, s, open, toggle }: { ctx: Ctx; s: Staff; open: boolean; toggle: () => void }) {
  const { sim } = ctx, st = sim.st, role = ROLE_BY_ID[s.role], away = s.trainingUntil && s.trainingUntil > st.day ? s.trainingUntil - st.day : 0, ask = asks(st, s), fix = ask && fixFor(ctx, s, ask), a = sim.staffAgent(s.id);
  const [sure, setSure] = useState(false), rate = askingRate(s), better = Math.min(1, s.skill + TRAIN_GAIN), special = COURSES.filter((c) => c.role.includes(s.role) && !c.gives.every((g) => sim.has(g)));
  return <article className={`f-staff ${open ? 'open' : ''} ${ask ? 'asks' : ''}`}>
    <button className="top" aria-expanded={open} onClick={tap(toggle)}>
      <Portrait view={ctx.view} looks={s.appearance} mood={s.morale} color={rgbCss(role.color)} size={66} />
      <span className="id"><b>{s.name}</b><small>{role.name}, level {s.level}</small><em style={{ color: moodColor(s.morale) }}>{away ? `Away on a course, back in ${away === 1 ? 'a day' : `${away} days`}` : !a && !working(s, st.minute) ? (s.shift === 'late' ? 'In from 2:30' : 'Finished for today') : moodWord(s.morale)}</em></span>
      <span className="rings"><Ring v={s.skill} icon="star" color="#b39bff" size={38} /><Ring v={1 - s.fatigue} icon="bolt" color="#4db5ff" size={38} /><Ring v={s.morale} icon="heart" color={moodColor(s.morale)} size={38} /></span>
    </button>
    {ask && <div className="ask"><span>“{{ pay: 'I could earn more somewhere else.', break: 'There’s nowhere to sit down on my break.', rest: 'I’m worn out by the end of the day.', clash: `${ask.text.replace('Doesn’t get on with ', '')} and I don’t get on.` }[ask.need!]}”</span>{fix && <button className="btn small primary" onClick={fix.go}>{fix.label}</button>}</div>}
    {open && <div className="more">
      <section><h5>How {first(s)} feels</h5><Feelings ctx={ctx} s={s} /></section>
      <section><h5>Pay</h5><div className="row"><Step label="pay" value={`£${s.salary}`} down={() => A.setSalary(sim, s.id, s.salary - 5)} up={() => A.setSalary(sim, s.id, s.salary + 5)} /><span className="muted">The going rate is £{rate}{s.salary < rate - 2 ? <>. <button className="f-link" onClick={() => act(ctx, A.setSalary(sim, s.id, rate))}>Match it</button></> : ''}</span></div></section>
      <section><h5>Hours</h5><Seg on={s.shift} set={(v) => A.setShift(sim, s.id, v)} items={SHIFT} /></section>
      <section className="train"><h5><Icon n="cap" />Training</h5>
        {canImprove(s) ? <><p><b>{skillGain(s.role, s.skill, better)}</b>. {skillDoes(s.role)}.</p><p className="muted">Two days away, so somebody else has to cover. Afterwards the going rate for {first(s)} goes from £{goingRate(s)} to £{goingRate(s, better)} a day.</p>
          <button className="btn primary" disabled={!!away} onClick={() => act(ctx, A.trainStaff(sim, s.id), `${s.name} is off on a course`, 'Back in two days.')}>{away ? 'On a course now' : `Send on a course, ${money(A.trainCost(sim, s))}`}</button></> : <p>{first(s)} is as good as anybody gets. Nothing left to teach.</p>}
        {special.length > 0 && <button className="f-link" onClick={tap(() => ctx.openPanel('grow', 'courses'))}>There {special.length === 1 ? 'is a bigger course' : 'are bigger courses'} that unlock{special.length === 1 ? 's' : ''} new things for the gym</button>}
      </section>
      {s.traits.length > 0 && <section><h5>What they’re like</h5><div className="f-traits">{s.traits.map((t) => { const d = STAFF_TRAITS.find((x) => x.id === t); return d && <span key={t}><b>{d.name}</b> {d.desc}</span>; })}</div></section>}
      <div className="row">{a && <button className="btn" onClick={tap(() => { ctx.select({ kind: 'agent', id: a.id }); ctx.view.followAgent(a.id); })}><Glyph n="eye" />Find them</button>}<span className="spacer" /><button className="btn danger" onBlur={() => setSure(false)} onClick={() => { if (sure) act(ctx, A.fire(sim, s.id), `${s.name} has left`); else { audio.play('click'); setSure(true); } }}>{sure ? `Pay ${money(A.severance(s))} and part ways` : 'Let them go'}</button></div>
    </div>}
  </article>;
}

function Hire({ ctx, first: f }: { ctx: Ctx; first?: StaffRole }) {
  const { sim } = ctx, st = sim.st, [role, setRole] = useState<StaffRole>(f ?? (st.staff.some((s) => s.role === 'reception') ? 'cleaner' : 'reception')), [done, setDone] = useState<number[]>([]);
  const seed = st.day * 97 + ROLES.findIndex((r) => r.id === role) * 13 + 7, pool = useMemo(() => applicants(st, role, 4, seed), [role, seed]), r = ROLE_BY_ID[role];
  return <>
    <div className="f-roles">{ROLES.map((x) => { const no = x.unlock && !sim.has(x.unlock), n = st.staff.filter((s) => s.role === x.id).length; return <button key={x.id} className={`${role === x.id ? 'on' : ''} ${no ? 'locked' : ''}`} aria-pressed={role === x.id} onClick={tap(() => (no ? ctx.toast('info', `You can’t hire a ${x.name.toLowerCase()} yet`, howToGet(x.unlock!)) : setRole(x.id)))}><span className="art"><Pic kind="people" id={`staff_${x.id}`} />{no && <i className="lk"><Glyph n="lock" /></i>}{n > 0 && <i className="n">{n}</i>}</span><b>{x.name}</b></button>; })}</div>
    <p className="f-lead"><b>{r.name}.</b> {r.desc}</p>
    {pool.map((s) => { const got = done.includes(s.id), fee = s.salary * 3; return <article key={s.id} className={`f-app ${got ? 'got' : ''}`}>
      <Portrait view={ctx.view} looks={s.appearance} color={rgbCss(r.color)} size={66} />
      <div className="id"><b>{s.name}</b><div className="f-traits">{s.traits.map((t) => { const d = STAFF_TRAITS.find((x) => x.id === t); return d && <span key={t} title={d.desc}><b>{d.name}</b></span>; })}</div><small>{money(s.salary)} a day</small></div>
      <span className="rings"><Ring v={s.skill} icon="star" color="#b39bff" size={38} /><span className="lv">{s.skill > 0.75 ? 'Excellent' : s.skill > 0.55 ? 'Good' : s.skill > 0.35 ? 'Learning' : 'New to it'}</span></span>
      <button className="btn primary" disabled={got} onClick={() => { if (act(ctx, A.hire(sim, { ...s }))) setDone([...done, s.id]); }}>{got ? 'Hired' : <>Hire<small>{money(fee)} fee</small></>}</button>
    </article>; })}
    <p className="muted">Different people apply every day.</p>
  </>;
}
