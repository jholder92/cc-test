// Your town: what people want, today's weather and air, what's being said, regulars with a
// goal, house rules, the other gyms, and what gold carabiners buy.
import { Icon } from '../fresh/art';
import { Portrait } from '../Portrait';
import { useState } from 'react';
import type { Ctx } from '../GameScreen';
import { AWARDS, AWARD_EVERY, AWARD_NAME, CHALLENGES, CRAVING_BY_ID, MENU, PERKS, PRIZES, RULES, WEATHER, ruleSlots, seasonName } from '../../content/town';
import { MEET_COST, REPLY_COST, answerChallenge, buyPerk, buyPrize, challengeText, meetRival, fixRoof, needScore, outside, roofCosts, replyTo, setMenu, toggleRule, town, weigh, type Challenge, type Need } from '../../sim/town';
import { CAMPAIGN, CHANNEL, answerProtest, plantCost } from '../../sim/visitors';
import { DAYS } from '../../sim/types';
import { BRAND_BY_ID, NEWS } from '../../content/brands';
import { logoUrl } from '../../world/logos';
import { dailyPay, dropSponsor, keeping, lateOk, payBack, signSponsor, sponsorSlots, sponsors, turnDown } from '../../sim/sponsors';
import { gradeLabel } from '../../climbing/grades';
import { activeMembers } from '../../sim/progress';
import { Bar, Stars, clock, money } from '../common';
import { ClipIcon, WantIcon, answerLabel, answerWant, showWhere, showWho, WEIGHTS, temp } from '../wants';
import { Scrapbook } from '../fun';
import { audio } from '../../audio/audio';

type Tab = 'wants' | 'today' | 'sponsors' | 'feed' | 'faces' | 'rules' | 'rivals' | 'prizes' | 'album';
const TABS: [Tab, string][] = [['wants', 'Wants'], ['today', 'Today'], ['album', 'Scrapbook'], ['sponsors', 'Sponsors'], ['feed', NEWS.feed], ['faces', 'Regulars'], ['rules', 'House rules'], ['rivals', 'Other gyms'], ['prizes', 'Rewards']];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ago = (st: { day: number; minute: number }, d: number, m: number) => (d === st.day ? clock(m) : d === st.day - 1 ? 'yesterday' : `${st.day - d} days ago`);

export function TownPanel({ ctx, tab: first }: { ctx: Ctx; tab?: string }) {
  const [tab, setTab] = useState<Tab>((first as Tab) ?? 'wants');
  const { sim } = ctx, st = sim.st, t = town(st);
  const act = (r: { ok: boolean; reason?: string }, sound = 'click') => { if (r.ok) audio.play(sound); else { audio.play('bad'); ctx.toast('info', r.reason ?? 'Not possible'); } };
  let body;
  if (tab === 'wants') {
    const list = Object.entries(t.needs).filter(([, n]) => needScore(n) >= 1).sort((a, b) => needScore(b[1]) - needScore(a[1])), top = Math.max(1, needScore(list[0]?.[1] ?? { today: 0, before: 0, had: 0 }));
    const how = (id: string, n: Need) => weigh(st, id, n), people = (s: number) => (s > 0.8 ? 'nearly everyone' : s > 0.42 ? 'about half of visitors' : s < 0.03 ? 'a handful of people' : `about 1 in ${Math.round(1 / s)} visitors`);
    const row = ([id, n]: (typeof list)[0], big: boolean) => <div key={id} className={`card wantrow ${big ? 'big' : ''}`}>
      <WantIcon id={id} />
      <div className="col" style={{ flex: 1, gap: 5, minWidth: 0 }}>
        <div className="row" style={{ flexWrap: 'wrap', rowGap: 3 }}><b>{CRAVING_BY_ID[id].name}</b><span style={{ whiteSpace: 'nowrap' }} className={`tag ${WEIGHTS[how(id, n).level].cls}`} title={WEIGHTS[how(id, n).level].tip}>{WEIGHTS[how(id, n).level].label}</span><span className="spacer" /><span className="muted">{people(how(id, n).share)}</span></div>
        <Bar v={needScore(n) / top} color={how(id, n).level === 'now' ? 'var(--warn)' : how(id, n).level === 'soon' ? 'var(--accent)' : 'var(--text-3)'} />
        {big && <><span><b>If you leave it:</b> {CRAVING_BY_ID[id].cost}</span><span className="muted"><b>What helps:</b> {CRAVING_BY_ID[id].fix}</span><div className="row" style={{ flexWrap: 'wrap' }}><button className="btn small primary" onClick={() => answerWant(ctx, id)}>{answerLabel(ctx, id)}</button>{n.at && <button className="btn small" onClick={() => showWhere(ctx, id)}>Show me where</button>}<button className="btn small" onClick={() => showWho(ctx, id)}>Show me who</button></div></>}
      </div>
    </div>;
    const big = list.filter(([id]) => t.themes.includes(id)), rest = list.filter(([id]) => !t.themes.includes(id));
    body = <>
      <p className="muted lead">The bubbles over people’s heads only ever show your biggest shortages, so if the room is full of one picture, that’s the thing to fix. The label on each one tells you how much it matters.</p>
      {big.length ? big.map((x) => row(x, true)) : <div className="card muted">Nobody is short of anything much. Lovely.</div>}
      {rest.length > 0 && <><h4>Mentioned by a few</h4>{rest.slice(0, 6).map((x) => row(x, false))}</>}
    </>;
  } else if (tab === 'today') {
    const w = WEATHER[t.weather[0]], c = t.challenge;
    body = <>
      <div className="card row" style={{ gap: 14 }}><Icon n={w.id === 'sunny' ? 'sun' : w.id} size={56} /><div><b style={{ fontSize: 16 }}>{w.name}, {temp(outside(st))} outside</b><div className="muted">{w.note}</div></div></div>
      <div className="grid3">{t.weather.slice(1).map((k, i) => <div key={i} className="kpi" style={{ textAlign: 'center' }}><div className="l">{i ? DAYS[(st.day + 1 + i) % 7] : 'Tomorrow'}</div><Icon n={k === 'sunny' ? 'sun' : k} size={44} /><div className="d muted">{WEATHER[k].name}</div></div>)}</div>
      {t.leak && (() => { const k = roofCosts(st), go = (how: string) => { const r = fixRoof(ctx.sim, how); if (r.ok) audio.play('build'); else ctx.toast('bad', r.reason ?? 'Not possible'); }; return <div className="card col"><h4>The roof is leaking</h4><span className="muted">{t.leak.worse ? `It has been through ${t.leak.worse} more wet ${t.leak.worse === 1 ? 'day' : 'days'}, so it costs more to mend.` : 'It gets worse every wet day it’s left.'}</span><div className="row" style={{ flexWrap: 'wrap' }}><button className="btn small primary" onClick={() => go('repair')}>Repair {money(k.repair)}</button><button className="btn small" onClick={() => go('patch')}>Patch {money(k.patch)}</button></div></div>; })()}
      {t.protest?.told && !t.protest.convert && <div className="card col"><h4>There’s a protest in reception</h4><span className="muted">{CAMPAIGN} would like you to stop using plastic holds. They’ll stay until day {t.protest.until + 1}, and it puts some people off.</span><div className="row" style={{ flexWrap: 'wrap' }}><button className="btn small primary" onClick={() => { const r = answerProtest(ctx.sim, 'plant'); if (r.ok) audio.play('build'); else ctx.toast('bad', r.reason ?? 'Not possible'); }}>Switch to plant-based holds {money(plantCost(st))}</button></div></div>}
      {t.tv && !t.tv.done && <div className="card col"><h4>{CHANNEL} {t.tv.day === st.day ? 'are filming today' : 'are coming tomorrow'}</h4><span className="muted">They’ll be here around midday. The more people on the walls, the more they pay, up to {money(t.tv.fee)}.</span></div>}
      {t.plant !== undefined && <div className="card row"><span className="tag good">Plant-based</span><span className="muted">Every hold in the gym is made from plants, since day {t.plant + 1}.</span></div>}
      <div className="card col"><h4>Challenge</h4>{c ? <ChallengeCard ctx={ctx} c={c} /> : <span className="muted">Nothing on at the moment. People get in touch every few days.</span>}</div>
      {t.past.length > 0 && <div className="card col"><h4>Recent challenges</h4>{t.past.slice(-5).reverse().map((p) => <div key={p.id} className="row"><span className={`tag ${p.status === 'won' ? 'good' : ''}`}>{p.status === 'won' ? 'Done' : 'Missed'}</span>{CHALLENGES[p.kind].title}<span className="spacer" /><span className="dim">day {p.day + 1}</span></div>)}</div>}
      <div className="card col"><h4>On the menu</h4>{(['coffee', 'pizza'] as const).map((k) => <div key={k} className="row" style={{ flexWrap: 'wrap' }}><span className="muted" style={{ width: 56 }}>{k === 'coffee' ? 'Coffee' : 'Pizza'}</span>{MENU[k].map(([name, cost], i) => <button key={name} className={`btn small ${t.menu[k] === i ? 'active' : ''}`} onClick={() => { setMenu(sim, k, i); audio.play('click'); }}>{name}{cost ? ` +£${cost.toFixed(2)}` : ''}</button>)}</div>)}<span className="dim">Better ingredients cost more per order, please people, and let you charge more before they mind.</span></div>
    </>;
  } else if (tab === 'sponsors') {
    const s = sponsors(st), slots = sponsorSlots(sim), logo = (id: string) => <img src={logoUrl(BRAND_BY_ID[id], 160, 96)} alt="" width={80} height={48} style={{ borderRadius: 8, flex: 'none' }} />;
    body = <>
      <p className="muted lead">Brands pay you every day to hang their name on a wall. Room for {slots} at your grade, {s.deals.length} in use. Keep your side of the deal and there’s a bonus and a gold carabiner at the end.</p>
      {s.deals.map((q) => { const b = BRAND_BY_ID[q.brand], d = b.sponsor!, k = keeping(sim, b, q.since), wait = !k.ok && lateOk(b); return <div key={q.brand} className="card col sponsor">
        <div className="row">{logo(q.brand)}<div style={{ flex: 1, minWidth: 0 }}><b>{b.name}</b><div className="muted">“{b.slogan}”</div></div><div style={{ textAlign: 'right' }}><b>{money(q.pay)}</b><div className="dim">a day</div></div></div>
        <div className="row"><span className={`tag ${k.ok ? 'good' : wait ? '' : 'warn'}`}>{k.ok ? 'Happy' : wait ? 'Still to do' : 'Not happy'}</span><span>{d.wants.text}</span><span className="spacer" />{k.now && <span className="dim">{k.now}</span>}</div>
        <Bar v={clamp01((st.day - q.since) / d.days)} color="var(--accent-2)" />
        <div className="row"><span className="muted">{Math.max(0, q.until - st.day)} days left. {d.perk}.</span><span className="spacer" /><button className="btn small ghost" onClick={() => act(dropSponsor(sim, q.brand))}>{payBack(sim, q) ? `End it (give back ${money(payBack(sim, q))})` : 'End it early'}</button></div>
      </div>; })}
      {!!s.offers.length && <h4>Offers</h4>}
      {s.offers.map((o) => { const b = BRAND_BY_ID[o.brand], d = b.sponsor!, k = keeping(sim, b), foe = s.deals.find((q) => q.brand === d.rival || BRAND_BY_ID[q.brand].sponsor!.rival === b.id); return <div key={o.brand} className="card col sponsor">
        <div className="row">{logo(o.brand)}<div style={{ flex: 1, minWidth: 0 }}><b>{b.name}</b><div className="muted">{b.makes}. “{b.slogan}”</div></div></div>
        <div className="kv"><span>They pay</span><span>{money(d.signing)} now, {money(dailyPay(sim, b))} a day for {d.days} days</span><span>They want</span><span>{d.wants.text}{k.ok && d.wants.kind !== 'none' ? ' ✓' : ''}</span><span>You also get</span><span>{d.perk}</span></div>
        {foe && <span className="warn">{BRAND_BY_ID[foe.brand].name} can’t stand them and will walk out if you sign.</span>}
        <div className="row"><span className="dim">Answer by day {o.until + 1}</span><span className="spacer" /><button className="btn small" onClick={() => act(turnDown(sim, o.brand))}>Not for us</button><button className="btn small primary" disabled={!foe && s.deals.length >= slots} onClick={() => act(signSponsor(sim, o.brand), 'cash')}>{!foe && s.deals.length >= slots ? 'No room' : 'Sign'}</button></div>
      </div>; })}
      {!s.offers.length && !s.deals.length && <div className="card muted">No offers yet. Somebody will be in touch in the next day or two.</div>}
      <p className="dim">Every brand in this game is made up, and a joke.</p>
    </>;
  } else if (tab === 'feed') {
    body = <>
      <p className="muted lead">What people are saying about you, and what the other gyms are up to.</p>
      {[...t.feed].reverse().map((f) => <div key={f.id} className={`card post t${f.tone}`}>
        <div className="row"><b>{f.who}</b><span className="spacer" /><span className="dim">{ago(st, f.day, f.minute)}</span></div>
        <div>{f.text}</div>
        <div className="row"><span className="dim">♥ {f.likes}</span><span className="spacer" />
          {f.tone < 0 && f.pid !== undefined && (f.replied ? <span className="tag good">You wrote back</span> : <button className="btn small" title="A kind reply and a free coffee: they’ll think better of you" onClick={() => act(replyTo(sim, f.id), 'good')}>Reply · £{REPLY_COST}</button>)}
          {f.at && <button className="btn small ghost" onClick={() => ctx.view.cam.focus(f.at!.x, f.at!.z)}>Where</button>}</div>
      </div>)}
      {!t.feed.length && <div className="card muted">Quiet so far. Give it a day.</div>}
    </>;
  } else if (tab === 'faces') {
    const open = t.faces.filter((f) => !f.done), done = t.faces.filter((f) => f.done).reverse();
    body = <>
      <p className="muted lead">A few regulars have something they’re working towards. Help them get there and they’ll never forget it. Each one earns a gold carabiner.</p>
      {open.map((f) => { const p = sim.persons.get(f.pid), a = sim.agents.find((x) => x.personId === f.pid); if (!p) return null;
        const how = { grade: `Finish a ${gradeLabel(f.target, 'boulder')}. Keep fresh routes around that grade; coaching and training boards help.`, people: `${f.n} of ${f.target} good chats. Tables, sofas and a café get people talking.`, lead: 'Put on a lead course and they’ll be there.', steady: `${f.n} of ${f.target} good sessions. Keep them happy.` }[f.goal];
        return <div key={f.pid} className="card col" style={{ gap: 6 }}><div className="row"><Portrait view={ctx.view} tag={`p${p.id}.${p.appearanceSeed}`} looks={() => ctx.view.looksOfPerson(p)} color="var(--s2)" size={48} /><b>{f.name}</b><span className="tag">climbs {gradeLabel(p.ability, 'boulder')}</span><span className="spacer" />{a ? <button className="btn small" onClick={() => ctx.view.followAgent(a.id)}>Here now</button> : <span className="dim">not in today</span>}</div><span>{f.line}</span><Bar v={f.goal === 'grade' ? Math.min(0.95, p.ability / f.target) : f.n / f.target} color="var(--accent-2)" /><span className="muted">{how}</span></div>; })}
      {!open.length && <div className="card muted">Nobody at the moment. Once you have some members, their stories turn up here.</div>}
      {done.length > 0 && <div className="card col"><h4>You helped</h4>{done.map((f) => <div key={f.pid} className="row"><span className="tag good">✓</span>{f.name}<span className="spacer" /><span className="dim">day {f.done! + 1}</span></div>)}</div>}
    </>;
  } else if (tab === 'rules') {
    const slots = ruleSlots(st.grade);
    body = <>
      <p className="muted lead">Room for {slots} at your grade, {t.rules.length} in use. Every rule pleases somebody and annoys somebody else. A new one stays up for at least three days.</p>
      {RULES.map((r) => { const on = t.rules.some((x) => x.id === r.id); return <button key={r.id} className={`opt rule ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => act(toggleRule(sim, r.id))}><span className="sw" /><span><b>{r.name}</b><span className="d g">{r.good}</span><span className="d b">{r.bad}</span></span></button>; })}
    </>;
  } else if (tab === 'album') {
    body = <Scrapbook ctx={ctx} />;
  } else if (tab === 'rivals') {
    const next = AWARD_EVERY - (st.day % AWARD_EVERY), a = t.awards.at(-1);
    const table = [{ id: 0, name: st.gymName, rep: st.reputation, price: st.prices.dayPass, members: activeMembers(st), news: 'That’s you', friend: 0, met: 0, style: '' }, ...t.rivals].sort((x, y) => y.rep - x.rep);
    body = <>
      <p className="muted lead">{AWARD_NAME} for {seasonName(st.day).toLowerCase()} {next === 1 ? 'are tonight' : `are in ${next} days`}. Gyms better than yours draw some of your customers away, unless you’re friends.</p>
      {table.map((r, i) => <div key={r.id} className={`card col ${r.id ? '' : 'mine'}`} style={{ gap: 5 }}>
        <div className="row"><b className="rank">{i + 1}</b><b>{r.name}</b>{r.friend > 0 && <span className="tag good">{['', 'Friendly', 'Good friends', 'Best of friends'][r.friend]}</span>}<span className="spacer" /><Stars v={r.rep} /></div>
        <div className="row muted"><span>{r.members} members</span><span>day pass £{r.price}</span><span className="spacer" />{r.id > 0 && <button className="btn small" disabled={r.friend >= 3 && st.day - r.met < 10} onClick={() => act(meetRival(sim, r.id), 'good')}>Friendly meet · {money(MEET_COST)}</button>}</div>
        {r.id > 0 && <span className="dim">“{r.news}”</span>}
      </div>)}
      {a && <div className="card col"><div className="row"><h4>Last time: {a.season}</h4><span className="spacer" /><button className="btn small" onClick={() => { t.show = true; }}>See the results</button></div>{a.results.map((r) => <div key={r.id} className="row"><span>{AWARDS.find((x) => x.id === r.id)!.name}</span><span className="spacer" /><b style={r.list[0].you ? { color: 'var(--good)' } : undefined}>{r.list[0].name}</b></div>)}</div>}
      {t.reviews.length > 0 && <div className="card col"><h4>Reviews</h4>{[...t.reviews].reverse().slice(0, 4).map((r) => <div key={r.day} className="col" style={{ gap: 4 }}><div className="row"><b>{r.mag}</b><span className="spacer" /><b>{r.overall}/10</b></div><span className="muted">“{r.text}”</span><div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{r.scores.map(([k, v]) => <span key={k} className={`tag ${v >= 7.5 ? 'good' : v < 5 ? 'bad' : ''}`}>{k} {v}</span>)}</div></div>)}</div>}
    </>;
  } else {
    const own = (id: string) => sim.has(id);
    body = <>
      <div className="card row clips"><ClipIcon /><b>{t.clips}</b><span className="muted">gold carabiner{t.clips === 1 ? '' : 's'} to spend. You earn them from challenges, good reviews, awards, scenario goals and regulars you’ve helped. Money can’t buy them.</span></div>
      <h4>One of a kind</h4>
      {PRIZES.map((p) => { const have = own(p.id), placed = st.objects.some((o) => o.type === p.object); return <div key={p.id} className="card row" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><b>{p.name}</b><div className="muted">{p.desc}</div></div>{have ? <button className="btn small" disabled={placed} onClick={() => ctx.build({ object: p.object! })}>{placed ? 'In place' : 'Place it'}</button> : <button className="btn small primary cost" disabled={t.clips < p.cost} onClick={() => { const r = buyPrize(sim, p.id); act(r, 'milestone'); if (r.ok) ctx.build({ object: p.object! }); }}>{p.cost}<ClipIcon /></button>}</div>; })}
      <h4>Treats</h4>
      {PERKS.map((p) => <div key={p.id} className="card row" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><b>{p.name}</b><div className="muted">{p.desc}</div></div><button className="btn small primary cost" disabled={t.clips < p.cost} onClick={() => act(buyPerk(sim, p.id), 'milestone')}>{p.cost}<ClipIcon /></button></div>)}
    </>;
  }
  return <><div className="tabs scroll">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { audio.play('click'); setTab(k); }}>{l}</button>)}</div>{body}</>;
}

export function ChallengeCard({ ctx, c }: { ctx: Ctx; c: Challenge }) {
  const x = challengeText(c), st = ctx.sim.st, d = CHALLENGES[c.kind], live = c.status === 'running', left = c.minute + d.minutes - st.minute;
  return <>
    <div className="row"><b style={{ fontSize: 15 }}>{d.title}</b><span className="spacer" /><span className="tag accent">{live ? `${Math.max(0, Math.ceil(left))} min left` : c.day === st.day ? `today, ${clock(c.minute)}` : c.day === st.day + 1 ? `tomorrow, ${clock(c.minute)}` : `${DAYS[c.day % 7]}, ${clock(c.minute)}`}</span></div>
    {!live && <span className="muted">{x.body}</span>}
    <div className="row"><span>{x.goal}</span><span className="spacer" />{live && c.need > 1 && <b>{c.done}/{c.need}</b>}</div>
    {live && c.need > 1 && <Bar v={c.done / c.need} color="var(--accent-2)" />}
    <div className="row"><span className="muted">Worth {money(c.money)} and a gold carabiner</span><span className="spacer" />{c.status === 'offer' && <><button className="btn small" onClick={() => { audio.play('click'); answerChallenge(ctx.sim, false); }}>Not this time</button><button className="btn small primary" onClick={() => { audio.play('good'); answerChallenge(ctx.sim, true); }}>We’ll do it</button></>}{c.status === 'booked' && <span className="tag good">Booked in</span>}</div>
  </>;
}
/** On the main screen while there's an answer to give or a clock running. */
export function ChallengeHud({ ctx }: { ctx: Ctx }) {
  const c = town(ctx.sim.st).challenge; if (!c || ctx.sim.events.length || (c.status === 'booked' && c.day !== ctx.sim.st.day)) return null;
  return <div className="eventhud chal"><ChallengeCard ctx={ctx} c={c} /></div>;
}
/** The awards, read out one at a time. */
export function AwardsModal({ ctx }: { ctx: Ctx }) {
  const t = town(ctx.sim.st), a = t.awards.at(-1); if (!t.show || !a) return null;
  const won = a.results.filter((r) => r.list[0].you).length;
  return <div className="modal-bg" style={{ background: 'rgba(8,12,20,.55)' }}><div className="modal awards">
    <div className="awhead"><span className="dim">{a.season}</span><h2>{AWARD_NAME}</h2></div>
    {a.results.map((r, i) => { const me = r.list.findIndex((x) => x.you), aw = AWARDS.find((x) => x.id === r.id)!; return <div key={r.id} className={`aw ${me === 0 ? 'win' : ''}`} style={{ animationDelay: `${0.25 + i * 0.5}s` }}><div><b>{aw.name}</b><span className="dim">{aw.why}</span></div><div className="who"><b>{r.list[0].name}</b><span className="dim">{me === 0 ? `ahead of ${r.list[1].name}` : `you came ${['', '2nd', '3rd', '4th', '5th'][me]}${r.list[0].score - r.list[me].score < 0.05 ? ', and it was close' : ''}`}</span></div></div>; })}
    <div className="row" style={{ animation: 'none' }}><span className="muted">{won ? <>You take home {money(a.money)} and {a.clips} gold carabiner{a.clips > 1 ? 's' : ''}.</> : 'Nothing this time. There’s another one in two weeks.'}</span><span className="spacer" /><button className="btn primary" onClick={() => { t.show = false; audio.play('click'); }}>{won ? 'Wonderful' : 'Next time'}</button></div>
  </div></div>;
}
