import { useState } from 'react';
import type { Ctx } from '../GameScreen';
import { COURSES, GYM_GRADES, IMPROVEMENTS, IMP_GROUPS } from '../../content/growth';
import { ROLE_BY_ID } from '../../content/progression';
import { WALL_TYPES } from '../../content/walls';
import { wallNeeds } from '../../sim/layout';
import { bookInspection, buyImprovement, candidates, courseBlock, courseCost, courseDays, courseDone, gradeChecks, gymGrade, improvementBlock, moveOn, nextGrade, nextPremises, nextRoof, onCourse, raiseRoof, tooLow, sendOnCourse } from '../../sim/growth';
import { newGame } from '../../sim/create';
import { autosave, saveGame } from '../../sim/save';
import type { Result } from '../../sim/actions';
import { money } from '../common';
import { audio } from '../../audio/audio';

type Tab = 'grade' | 'courses' | 'improve' | 'building';
/** Shown once this gym has no more grades or goals to give. */
export function MoveOnCard({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st, m = moveOn(st); if (!m) return null;
  return <div className="card col moveon">
    <div className="col" style={{ gap: 2 }}><span className="dim">You’re ready for a bigger gym</span><h3>{m.next.name}</h3></div>
    <span>{m.low ? 'The roof here is too low for ropes, so your next grade has to come from a taller building.' : 'You’ve finished every goal here.'} You’d bring {money(m.deposit)} with you.</span>
    {m.left > 0 && <span className="muted">No rush: each of the {m.left} goal{m.left > 1 ? 's' : ''} left here adds another £5,000.</span>}
    <div className="row"><span className="muted">This gym stays saved.</span><span className="spacer" /><button className="btn primary" onClick={() => ctx.openPanel('grow', 'building')}>See the new place</button></div>
  </div>;
}
export function GrowPanel({ ctx, tab: first }: { ctx: Ctx; tab?: string }) {
  const [tab, setTab] = useState<Tab>((first as Tab) ?? 'grade');
  const done = (r: Result, title: string, body?: string) => { if (r.ok) { audio.play('cash'); ctx.toast('good', title, body); } else ctx.toast('bad', r.reason ?? 'Not possible'); };
  const tabs: [Tab, string][] = [['grade', 'Grade'], ['courses', 'Courses'], ['improve', 'Improvements'], ['building', 'Building']];
  return <>
    <div className="tabs">{tabs.map(([id, l]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'grade' && <GradeTab ctx={ctx} done={done} />}
    {tab === 'courses' && <CoursesTab ctx={ctx} done={done} />}
    {tab === 'improve' && <ImproveTab ctx={ctx} done={done} />}
    {tab === 'building' && <BuildingTab ctx={ctx} done={done} />}
  </>;
}
type P = { ctx: Ctx; done: (r: Result, title: string, body?: string) => void };

const showVal = (kind: string, v: number, t: number) => kind === 'satisfaction' || kind === 'cleanliness' ? `${Math.round(v * 100)}%` : kind === 'stars' ? `${v.toFixed(1)}★` : `${Math.floor(v)} / ${t}`;

function GradeTab({ ctx, done }: P) {
  const { sim } = ctx, st = sim.st, now = gymGrade(st), next = nextGrade(st), checks = gradeChecks(st), ready = checks.every((c) => c.ok);
  const low = checks.some((c) => !c.ok && tooLow(st, c.kind, c.param));
  return <>
    <MoveOnCard ctx={ctx} />
    <div className="ladder">{GYM_GRADES.map((g) => <div key={g.n} className={g.n < st.grade ? 'past' : g.n === st.grade ? 'now' : ''}><i>{g.n < st.grade ? '✓' : g.n}</i><span>{g.short}</span></div>)}</div>
    <div className="card col">
      <span className="dim">You are a</span>
      <h3>{now.name}</h3>
      <span className="muted">{now.blurb}</span>
    </div>
    {next ? <div className="card col">
      <div className="row"><div className="col" style={{ gap: 2 }}><span className="dim">Next grade</span><h3>{next.name}</h3></div><span className="spacer" /><span className="tag">Inspection {money(next.fee)}</span></div>
      <span className="muted">{next.blurb}</span>
      <h4>What the assessor looks for</h4>
      {checks.map((c) => <div key={c.label} className="check"><span className={c.ok ? 'good' : 'dim'}>{c.ok ? '✓' : '○'}</span><span>{c.label}</span><span className="spacer" /><span className="dim">{!c.ok && tooLow(st, c.kind, c.param) ? 'needs a taller building' : showVal(c.kind, c.v, c.target)}</span></div>)}
      <h4>What it opens up</h4>
      <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{next.list.map((l) => <span key={l} className="tag accent">{l}</span>)}</div>
      <div className="row"><span className="muted">{st.inspection ? 'The assessor visits tomorrow. Keep the place clean.' : low ? 'You can’t reach this grade here. It’s one for your next gym.' : ready ? 'Everything is ready.' : `${checks.filter((c) => !c.ok).length} still to do.`}</span><span className="spacer" />
        <button className="btn primary" disabled={!ready || !!st.inspection} onClick={() => done(bookInspection(sim), 'Inspection booked')}>{st.inspection ? 'Booked' : 'Book the inspection'}</button></div>
    </div> : <div className="card">You hold the top grade there is.</div>}
  </>;
}

function CoursesTab({ ctx, done }: P) {
  const { sim } = ctx, st = sim.st, [who, setWho] = useState<Record<string, number>>({});
  return <>
    <span className="muted">Send someone from your team away to qualify. They’re off the floor until they’re back, and what they learn opens things up for the whole gym.{st.courseCredit ? ` You have ${money(st.courseCredit)} of course funding.` : ''}</span>
    {COURSES.map((c) => {
      const block = courseBlock(sim, c), away = onCourse(st, c.id), team = candidates(st, c), pick = team.find((s) => s.id === who[c.id]) ?? [...team].sort((a, b) => b.skill - a.skill)[0], have = courseDone(st, c);
      const roles = c.role.map((r) => ROLE_BY_ID[r].name.toLowerCase());
      return <div key={c.id} className={`card col grow ${have ? 'have' : block && !away ? 'off' : ''}`}>
        <div className="row"><h3>{c.name}</h3><span className="spacer" />{have ? <span className="tag good">✓ Qualified</span> : <><b>{money(courseCost(sim, c))}</b><span className="dim">{courseDays(st, c)} days</span></>}</div>
        <span className="muted">{c.desc}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{c.list.map((l) => <span key={l} className="tag accent">{l}</span>)}</div>
        {away ? <span className="muted">{away.name} is away on this course, back {away.trainingUntil! - st.day <= 1 ? 'tomorrow' : `in ${away.trainingUntil! - st.day} days`}.</span>
          : have ? null : block ? <span className="dim">{block}</span>
          : !pick ? <div className="row"><span className="muted">You need a free {roles.join(' or ')} to send.</span><span className="spacer" /><button className="btn small" onClick={() => ctx.openPanel('staff')}>Hire</button></div>
          : <div className="row"><select value={pick.id} onChange={(e) => setWho({ ...who, [c.id]: +e.target.value })}>{team.map((s) => <option key={s.id} value={s.id}>{s.name} · {ROLE_BY_ID[s.role].name}</option>)}</select><span className="spacer" /><button className="btn primary" onClick={() => done(sendOnCourse(sim, c.id, pick.id), `${pick.name} is off on a course`, c.name)}>Send</button></div>}
      </div>;
    })}
  </>;
}

function ImproveTab({ ctx, done }: P) {
  const { sim } = ctx, st = sim.st;
  return <>{IMP_GROUPS.map((g) => <div key={g} className="col" style={{ gap: 6 }}>
    <h4>{g}</h4>
    {IMPROVEMENTS.filter((i) => i.group === g).map((i) => {
      const block = improvementBlock(sim, i.id), have = st.unlocks.includes(i.id);
      return <div key={i.id} className={`card row grow ${have ? 'have' : block ? 'off' : ''}`} style={{ alignItems: 'center' }}>
        <div className="col" style={{ gap: 2, flex: 1 }}><b>{i.name}</b><span className="muted" style={{ fontSize: 12.5 }}>{i.desc}</span>{block && !have && <span className="dim" style={{ fontSize: 12 }}>{block}</span>}</div>
        {have ? <span className="tag good">✓ Done</span> : <button className="btn" disabled={!!block} onClick={() => done(buyImprovement(sim, i.id), i.name)}>{money(i.cost)}</button>}
      </div>;
    })}
  </div>)}</>;
}

function BuildingTab({ ctx, done }: P) {
  const { sim } = ctx, st = sim.st, h = st.lot.height, roof = nextRoof(st), next = nextPremises(st);
  const kinds = [...WALL_TYPES].map((w) => ({ w, need: wallNeeds(w.id) })).filter((x) => x.need > 5).sort((a, b) => a.need - b.need), top = Math.max(18, h ?? 0);
  const move = () => {
    if (!next) return;
    autosave(st); saveGame(st, `${st.gymName}`.slice(0, 24));
    const g = newGame(next.next.id, { seed: (Math.random() * 1e9) | 0, deposit: next.deposit });
    ctx.load(g.st);
  };
  return <>
    <div className="card col">
      <div className="row"><h3>Headroom</h3><span className="spacer" /><b>{h === undefined ? 'No limit' : `${h} m`}</b></div>
      <span className="muted">{h === undefined ? 'The roof goes up with whatever you build here.' : 'Bouldering fits almost anywhere. Ropes need a tall building, and lead walls need a taller one still.'}</span>
      <div className="col heights">{kinds.map(({ w, need }) => <div key={w.id} className={h !== undefined && need > h ? 'off' : ''}><span>{w.name}</span><span className="bar"><i style={{ width: `${(need / top) * 100}%` }} />{h !== undefined && <em style={{ left: `${(h / top) * 100}%` }} />}</span><span className="dim">{need} m</span></div>)}</div>
      {roof ? <div className="row"><span className="muted">The frame here will take a roof at {roof.to} m.</span><span className="spacer" /><button className="btn primary" onClick={() => done(raiseRoof(sim), 'The roof is going up')}>Raise it · {money(roof.cost)}</button></div>
        : h !== undefined && <span className="dim">This building can’t go any higher.</span>}
    </div>
    {next && <div className="card col">
      <div className="row"><div className="col" style={{ gap: 2 }}><span className="dim">Your next premises</span><h3>{next.next.name}</h3></div><span className="spacer" /><span className="tag">{next.next.height ? `${next.next.height} m headroom` : 'Any height'}</span></div>
      <span className="muted">{next.next.desc}</span>
      <span className="muted">{next.stars ? `Your ${next.stars} goal${next.stars > 1 ? 's' : ''} here add ${money(next.deposit)} to your starting cash there.` : 'Reach your first goal here and the bank will back you for a bigger place.'} This gym is saved, so you can come back to it.</span>
      <div className="row"><span className="spacer" /><button className="btn primary" disabled={!next.stars} onClick={move}>Take the keys</button></div>
    </div>}
  </>;
}
