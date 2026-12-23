// Along the top: money, the clock and how the gym is doing. Then one line for whatever matters most right now.
import { Svg } from '../look';
import { useRef, type ReactNode } from 'react';
import type { Ctx } from '../GameScreen';
import { DAYS } from '../../sim/types';
import { gymCapacity } from '../../sim/daily';
import { metric } from '../../sim/progress';
import { moveOn } from '../../sim/growth';
import { stepsNow } from '../../sim/pace';
import { showStep } from './steps';
import { outside, town, weigh } from '../../sim/town';
import { EVENT_BY_ID } from '../../content/progression';
import { CHALLENGES, CRAVING_BY_ID, WEATHER } from '../../content/town';
import { buzz, buzzing, PARTY_MIN } from '../../sim/play';
import { WantIcon, showWho, temp } from '../wants';
import { clock, money, moneyK } from '../common';
import { Icon } from './art';
import { moodColor, tap } from './bits';

const SPEEDS = [1, 3, 8, 20];
export function Top({ ctx, phone }: { ctx: Ctx; phone: boolean }) {
  const { sim } = ctx, st = sim.st, n = sim.agents.filter((a) => a.kind === 'customer').length, cap = Math.round(gymCapacity(sim)), sat = metric(st, 'satisfaction'), done = st.objectives.filter((o) => o.done).length, inf = st.sandbox?.infiniteMoney || st.cheatMoney;
  const w = WEATHER[town(st).weather[0]], b = buzz(st), on = buzzing(sim), fill = on ? (b.until - sim.absMinute()) / PARTY_MIN : b.v;
  const was = useRef({ v: st.money, n: 0, up: true }); if (Math.abs(st.money - was.current.v) > 40) was.current = { v: st.money, n: was.current.n + 1, up: st.money > was.current.v };
  const chip = (label: string, tip: string, body: ReactNode, go: () => void) => <button className="f-chip" aria-label={label} title={tip} onClick={tap(go)}>{body}</button>;
  const clk = <span className="f-clock"><b>{clock(st.minute)}</b><small>{DAYS[st.day % 7].slice(0, 3)}, day {st.day + 1}</small></span>;
  const go = <span className="f-speed"><button aria-label={sim.paused ? 'Play' : 'Pause'} title="Space" className={sim.paused ? 'on' : ''} onClick={tap(() => { sim.paused = !sim.paused; })}><Svg viewBox="0 0 24 24">{sim.paused ? <path d="M8 5l12 7-12 7z" fill="currentColor" /> : <path d="M8.500 5.500v13M15.500 5.500v13" stroke="currentColor" strokeWidth="3.600" strokeLinecap="round" />}</Svg></button>
    {phone ? <button aria-label={`Speed ${sim.speed}, tap to change`} onClick={tap(() => { sim.paused = false; sim.speed = SPEEDS[(SPEEDS.indexOf(sim.speed) + 1) % SPEEDS.length]; })}>{sim.speed}×</button> : SPEEDS.map((s) => <button key={s} aria-label={`Speed ${s}`} className={!sim.paused && sim.speed === s ? 'on' : ''} onClick={tap(() => { sim.paused = false; sim.speed = s; })}>{s}×</button>)}</span>;
  const chips = <>
    {chip(`${n} climbers of ${cap}`, 'Climbers inside, and how many fit', <><Icon n="team" /><b className={n > cap ? 'warn' : ''}>{n}</b><small>/{cap}</small></>, () => ctx.openPanel('people'))}
    {chip(`Happiness ${Math.round(sat * 100)}%`, 'How happy people leave', <><Icon n="heart" /><b style={{ color: sat ? moodColor(sat) : undefined }}>{sat > 0 ? `${Math.round(sat * 100)}%` : 'New'}</b></>, () => ctx.openPanel('rep'))}
    {chip(`Reputation ${st.reputation.toFixed(1)}`, 'Your reputation', <><Icon n="star" /><b>{st.reputation.toFixed(1)}</b></>, () => ctx.openPanel('rep'))}
    {st.objectives.length > 0 && chip(`Goals, ${done} of ${st.objectives.length}`, 'Goals', <><Icon n="goals" /><b>{done}</b><small>/{st.objectives.length}</small></>, () => ctx.openPanel('goals'))}
    {chip(`Weather: ${w.name}, ${temp(outside(st))}`, `${w.name}. ${w.note}`, <><Icon n={w.id === 'sunny' ? 'sun' : w.id} /><b>{temp(outside(st))}</b></>, () => ctx.openPanel('town', 'today'))}
    <button className={`f-chip buzz ${on ? 'on' : ''}`} aria-label={on ? 'The gym is buzzing' : `Buzz, ${Math.round(fill * 100)}%`} title={on ? 'The gym is buzzing! Everybody climbs a little harder and enjoys it more.' : 'Buzz. Sends, cheers and nice moments fill it up. Fill it and the mirrorball comes down.'} onClick={tap(() => ctx.openPanel('town', 'album'))}><Icon n="ball" /><span className="buzzbar"><i style={{ width: `${Math.max(4, Math.min(1, fill) * 100)}%` }} /></span></button>
  </>;
  const cash = <button className={`f-money ${st.money < 0 ? 'bad' : ''}`} aria-label="Money" onClick={tap(() => ctx.openPanel('finance'))}><Icon n="money" /><b key={was.current.n} className={was.current.n ? (was.current.up ? 'up' : 'dn') : ''}>{inf ? 'Unlimited' : phone ? moneyK(st.money) : money(st.money)}</b></button>;
  return phone ? <header className="f-top phone"><div className="r1">{cash}{clk}{go}</div><div className="r2">{chips}</div><Ticker ctx={ctx} /></header>
    : <><header className="f-top left">{cash}{chips}</header><header className="f-top right"><div className="f-timebar">{clk}{go}</div><Ticker ctx={ctx} /></header></>;
}

/** One line, one thing: what's on, what somebody's asking you, or what to do next. */
function Ticker({ ctx }: { ctx: Ctx }) {
  const { sim, view } = ctx, st = sim.st, t = town(st), e = sim.events[0], c = t.challenge, move = moveOn(st), step = stepsNow(st)[0];
  const next = st.events.find((q) => q.status === 'booked' && q.day === st.day && q.hour * 60 > st.minute);
  let line: ReactNode = null;
  if (e) line = <button className="f-tick live" onClick={tap(() => { if (sim.byId.has(e.star) && e.phase !== 'talk') view.followAgent(e.star); else if (e.venue) { view.cam.follow = null; view.cam.focus(e.venue.x - e.venue.nx, e.venue.z - e.venue.nz); } })}><i className="dot" /><span><b>{e.name}</b><small>{e.now || e.label}</small></span><u>Watch</u></button>;
  else if (c && (c.status !== 'booked' || c.day === st.day)) line = <button className="f-tick ask" onClick={tap(() => ctx.openPanel('town', 'today'))}><Icon n="prizes" /><span><b>{CHALLENGES[c.kind].title}</b><small>{c.status === 'offer' ? 'Fancy a challenge?' : c.status === 'running' ? (c.need > 1 ? `${c.done} of ${c.need} so far` : 'On now') : `Today at ${clock(c.minute)}`}</small></span><u>{c.status === 'offer' ? 'See it' : 'Open'}</u></button>;
  else if (next) line = <button className="f-tick" onClick={tap(() => ctx.openPanel('programme'))}><Icon n="events" /><span><b>{EVENT_BY_ID[next.type].name}</b><small>Today at {next.hour}:00</small></span></button>;
  else if (move && st.day >= (st.flags.moveHush ?? 0)) line = <button className="f-tick ask" onClick={tap(() => { st.flags.moveHush = st.day + 2; ctx.openPanel('grow', 'building'); })}><Icon n="grow" /><span><b>Ready for a bigger gym</b><small>{move.next.name}</small></span><u>See it</u></button>;
  else if (step) line = <button className="f-tick" onClick={tap(() => showStep(ctx, step.id))}><Icon n="goals" /><span><b>{step.label}</b><small>Do this next</small></span><u>+£{step.pay}</u></button>;
  const w = t.themes;
  return <>{line}{w.length > 0 && <div className="f-wants"><small>People want</small>{w.map((id) => { const lv = weigh(st, id, t.needs[id] ?? { today: 0, before: 0, had: 0 }).level; return <button key={id} className={lv === 'now' ? 'now' : ''} aria-label={CRAVING_BY_ID[id].name} title={CRAVING_BY_ID[id].name} onClick={tap(() => { showWho(ctx, id); ctx.openPanel('town', 'wants'); })}><WantIcon id={id} /></button>; })}</div>}</>;
}
