// Small, silly things that happen to people who run climbing gyms. Each one is a decision with
// a price or a pay-off; none of them can sink you.
import { buzz, snap } from './play';
import { friend, friendAgent, friendName } from './friends';
import { entrancePoints } from './layout';
import type { Sim } from './sim';
import type { Dilemma } from './types';
import { BRAND_BY_ID, NEWS } from '../content/brands';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallBase, wallFrame } from '../climbing/wallFrame';
import { announce, giveClips, post, town } from './town';
import { dropSponsor, sponsoredBy, sponsors } from './sponsors';
import { clamp } from '../util/math';

export interface Happening {
  id: string; weight: (s: Sim) => number; make: (s: Sim) => Omit<Dilemma, 'id' | 'defId' | 'expires'> | null;
  answer: (s: Sim, how: string, data: Record<string, any>) => void;
}
const wallWith = (s: Sim, k: 'room' | 'landing' | 'game') => s.st.walls.find((w) => WALL_BY_ID[w.type][k]);
const landing = (s: Sim, k: string) => s.st.walls.find((w) => WALL_BY_ID[w.type].landing === k);
const has = (s: Sim, tag: string) => s.st.objects.some((o) => OBJ_BY_ID[o.type].provides.includes(tag));
const rep = (s: Sim, v: number) => { s.st.reputation = clamp(s.st.reputation + v, 0, 5); };
const mod = (s: Sim, id: string, label: string, days: number, demand: number) => { s.st.modifiers = s.st.modifiers.filter((m) => m.id !== id); s.st.modifiers.push({ id, label, until: s.st.day + days, demand }); };
const member = (s: Sim) => { const l = s.st.people.filter((p) => p.membership !== 'none' && p.age > 17); return l.length ? s.rng.pick(l) : null; };
const gbp = (n: number) => `£${n.toLocaleString()}`;

export const HAPPENINGS: Happening[] = [
  {
    id: 'cat', weight: (s) => (!town(s.st).cat && s.st.walls.length ? 1.1 : 0),
    make: () => ({ title: 'A cat has moved in', body: 'It walked past reception, chose the warmest mat in the building and went to sleep. It has a chalky nose and no collar, and nobody has the heart to move it.', options: [
      { label: 'Keep it, and call it Smear', effect: 'Smear', detail: '£40 for a bed it won’t use. Click it for a purr.' },
      { label: 'Keep it, and call it Jug', effect: 'Jug', detail: '£40 for a bed it won’t use. Click it for a purr.' },
      { label: 'Find out where it lives', effect: 'home', detail: '+£60 from a very relieved neighbour' },
    ] }),
    answer: (s, how) => {
      if (how === 'home') { s.income('Events', 60); rep(s, 0.02); s.notify('good', 'The cat is home', 'It lives four doors down and is called Kevin.'); return; }
      s.expense('Stock', 40); town(s.st).cat = { name: how, since: s.st.day }; mod(s, 'cat', 'The gym cat', 6, 1.08);
      s.notify('good', `${how} works here now`, 'Mostly asleep on the mats. Click for a purr whenever you see it.');
      post(s, { who: 'Front desk', text: `Please stop asking ${how} about membership. ${how} is a cat.`, tone: 1, likes: 340 });
    },
  },
  {
    id: 'mystery', weight: (s) => (s.st.walls.length ? 1 : 0),
    make: () => ({ title: 'A crate nobody ordered', body: 'It’s heavy, it rattles, and the label just says “CLIMBING, PROBABLY”. The driver has already gone.', options: [
      { label: 'Open it', effect: 'open', detail: 'Could be anything' },
      { label: 'Raffle it unopened', effect: 'raffle', detail: '+£180, and everybody buys a ticket' },
      { label: 'Send it back', effect: 'back', detail: 'Free, and a bit sensible' },
    ] }),
    answer: (s, how) => {
      if (how === 'back') { s.notify('info', 'The crate went back', 'You’ll always wonder.'); return; }
      if (how === 'raffle') { s.income('Events', 180); buzz(s.st).v = Math.min(0.95, buzz(s.st).v + 0.2); s.notify('good', 'Raffle winner: a crate', 'They opened it in the car park. It was full of smaller crates.'); return; }
      const got = s.rng.weighted(['gold', 'holds', 'ducks', 'socks'], [1, 1.4, 1, 1]);
      if (got === 'gold') { giveClips(s, 2); s.notify('milestone', 'Two gold carabiners!', 'And a note that says “sorry for the wait”. No idea.'); }
      else if (got === 'holds') { s.income('Holds & setting', 420); s.notify('good', 'A crate of brand new holds', 'Worth about £420 off your next few sets. Your setter has gone quiet with joy.'); }
      else if (got === 'ducks') { for (const p of s.agents) if (!p.climb) { p.bubble = 'happy'; p.bubbleT = 6; } buzz(s.st).v = Math.min(0.95, buzz(s.st).v + 0.35); mod(s, 'ducks', 'The rubber ducks', 3, 1.06); s.notify('good', 'Four hundred rubber ducks', 'They’re everywhere now. It has done wonders for the mood.'); }
      else { s.income('Shop', 140); s.notify('good', 'Ninety odd socks', 'Not one pair. You sold them as “approach socks” and made £140.'); }
    },
  },
  {
    id: 'dare', weight: (s) => (s.agents.some((a) => a.kind === 'customer') ? 1 : 0),
    make: (s) => { const a = s.rng.pick(s.agents.filter((q) => q.kind === 'customer')), p = s.persons.get(a.personId), kid = !p || p.age < 18, n = kid ? 'One of your regulars' : p.name; return { title: `${n} has made a bet`, body: `${n} has told everybody they can climb your hardest route in socks. There’s a crowd, a hat full of coins, and somebody doing commentary.`, data: { n }, options: [
      { label: 'Put £50 on them', effect: 'bet', detail: 'Win £200, or lose £50' },
      { label: 'Hold the hat', effect: 'hat', detail: '+£30, and no hard feelings' },
      { label: 'Shoes on, please', effect: 'no', detail: 'Free. Your insurer would be proud.' },
    ] }; },
    answer: (s, how, d) => {
      if (how === 'no') { s.notify('info', 'Shoes stayed on', `${d.n} says they’d definitely have done it.`); return; }
      const won = s.rng.chance(0.42); buzz(s.st).v = Math.min(0.95, buzz(s.st).v + (won ? 0.45 : 0.25)); s.sound('crowd', 0, 0);
      if (how === 'hat') s.income('Events', 30); else if (won) s.income('Events', 200); else s.expense('Events', 50);
      s.notify(won ? 'milestone' : 'good', won ? 'They did it. In socks.' : 'One sock is still on the wall', won ? `${d.n} is being carried around the mats.` : `${d.n} fell off at the third move and bowed.`);
    },
  },
  {
    id: 'proposal', weight: (s) => (s.st.walls.length && s.agents.filter((a) => a.kind === 'customer').length > 3 ? 0.8 : 0),
    make: () => ({ title: 'Somebody has a ring in their chalk bag', body: 'They met here, on the easy slab, and they’d like to propose at the top of it. They’re so nervous they’ve chalked their elbows.', options: [
      { label: 'Do it properly', effect: 'big', detail: '£90 for a banner, flowers and confetti' },
      { label: 'Clear the wall and keep quiet', effect: 'small', detail: 'Free, and very sweet' },
    ] }),
    answer: (s, how) => {
      const w = s.rng.pick(s.st.walls), f = wallFrame(w), b = wallBase(f, w.width / 2, undefined, 1);
      if (how === 'big') s.expense('Events', 90); rep(s, how === 'big' ? 0.07 : 0.04); buzz(s.st).v = Math.min(0.95, buzz(s.st).v + (how === 'big' ? 0.4 : 0.25));
      for (const p of s.agents) if (!p.climb) { p.bubble = 'love'; p.bubbleT = 7; }
      s.party = { x: b.x, z: b.z, n: (s.party?.n ?? 0) + 1 }; s.sound('crowd', b.x, b.z); snap(s, 'They said yes', b.x, 1.4, b.z, 8);
      s.notify('milestone', 'They said yes!', how === 'big' ? 'Then they both cried, then the setter cried, and now there’s confetti in the holds.' : 'You heard it from reception. So did next door.', { x: b.x, z: b.z });
      post(s, { who: 'Newly engaged', text: 'Met on a slab. Got engaged on the same slab. Still can’t do the last move.', tone: 1, likes: 611 });
    },
  },
  {
    id: 'tannoy', weight: (s) => (s.agents.some((a) => (s.persons.get(a.personId)?.age ?? 99) < 13) ? 1 : 0.25),
    make: () => ({ title: 'A child has found the microphone', body: 'They’re seven, they’re behind the front desk, and they’ve been reading out the names of dinosaurs for four minutes. It’s quite good.', options: [
      { label: 'Let them finish', effect: 'on', detail: 'Free. They’ve only got to the letter D.' },
      { label: 'Hire them for the afternoon', effect: 'job', detail: '£20 in ice lollies' },
      { label: 'Gently take it back', effect: 'off', detail: 'Free' },
    ] }),
    answer: (s, how) => {
      if (how === 'off') { s.notify('info', 'Normal service has resumed', 'There were some boos, mostly from adults.'); return; }
      if (how === 'job') s.expense('Stock', 20); const d = s.rng.pick(['diplodocus', 'triceratops', 'ankylosaurus', 'parasaurolophus', 'iguanodon']);
      announce(s, `Would the ${d} please come to reception. That is all.`); buzz(s.st).v = Math.min(0.95, buzz(s.st).v + (how === 'job' ? 0.35 : 0.2)); mod(s, 'dino', 'The dinosaur announcements', 2, 1.05);
      s.notify('good', how === 'job' ? 'Your new announcer starts now' : 'They got to the letter Z', 'Three people have asked if it’s on every week.');
    },
  },
  {
    id: 'lamb', weight: (s) => (friendAgent(s, 'puffer') && !((town(s.st).lamb ?? -1) >= s.st.day) ? 0.7 : 0),
    make: (s) => { const n = friendName(s.st, 'puffer'); return { title: `${n} has been followed in by a lamb`, body: `It’s very small and completely in love. ${n} says it was just standing there. It’s wearing no shoes at all, which technically breaks your rules.`, options: [
      { label: 'It can stay until tomorrow', effect: 'stay', detail: 'Free. There will be photos, and possibly hay.' },
      { label: 'Give it a job', effect: 'job', detail: '£60 for the smallest lanyard you can buy. It stays four days.' },
      { label: 'Ring the farm', effect: 'farm', detail: '+£80, a thank-you and a jar of chutney' },
    ] }; },
    answer: (s, how) => {
      const n = friendName(s.st, 'puffer');
      if (how === 'farm') { s.income('Events', 80); rep(s, 0.02); s.notify('good', 'The lamb is home safe', `The farmer sent chutney. ${n} is pretending to have something in both eyes.`); return; }
      if (how === 'job') s.expense('Marketing', 60);
      const d = how === 'job' ? 4 : 2; town(s.st).lamb = s.st.day + d - 1; s.st.floorDirt = clamp(s.st.floorDirt + 0.02, 0, 1); mod(s, 'lamb', 'There’s a lamb', d + 1, how === 'job' ? 1.14 : 1.1);
      s.notify('good', how === 'job' ? 'Meet your new Head of Morale' : 'The lamb is staying', `It follows ${n} everywhere and waits at the edge of the mat while they climb.`);
      post(s, { who: n, pid: friend(s.st, 'puffer')?.id, text: 'I went out for milk and now I have a lamb. Everyone at the gym is being very calm about it.', tone: 1, likes: 214 });
    },
  },
  {
    id: 'paella', weight: (s) => (friendAgent(s, 'flight') ? 0.7 : 0),
    make: (s) => { const n = friendName(s.st, 'flight'); return { title: `${n} has brought a very large pan`, body: `It’s a metre across and there are prawns. ${n} would like to set it up outside the door and cook paella for the whole gym, and is already holding the spoon.`, options: [
      { label: 'Light the burner, it’s on us', effect: 'free', detail: '£140. Everybody eats, and everybody tells somebody.' },
      { label: 'Sell it by the plate', effect: 'sell', detail: '+£240 or so, depending on who’s in' },
      { label: 'Could it be sandwiches?', effect: 'no', detail: `Free. ${n} will be brave about it.` },
    ] }; },
    answer: (s, how) => {
      const n = friendName(s.st, 'flight'), who = friend(s.st, 'flight')?.id;
      if (how === 'no') { s.notify('info', 'There were sandwiches', `They were good sandwiches. ${n} cut them into the shape of prawns.`); return; }
      town(s.st).paella = s.st.day; const ep = entrancePoints(s.st); let ate = 0;
      for (const a of s.agents) { const v = (a.ai as any).visit; if (a.kind !== 'customer' || !v) continue; ate++; v.hunger = 0; v.energy = Math.min(1, v.energy + 0.25); v.sat.food = Math.min(0.3, (v.sat.food ?? 0) + (how === 'free' ? 0.12 : 0.06)); if (!a.climb) { a.bubble = 'love'; a.bubbleT = 6; } }
      if (how === 'free') { s.expense('Stock', 140); rep(s, 0.05); mod(s, 'paella', 'That paella', 5, 1.12); } else { s.income('Café', 180 + ate * 9); rep(s, 0.02); }
      s.party = { x: ep.inside.x - ep.normal.x, z: ep.inside.z - ep.normal.z, n: (s.party?.n ?? 0) + 1 };
      s.notify('good', `Lunch for ${Math.max(2, ate)} is served`, how === 'free' ? `${n} counted the prawns out personally. People you’ve never met are asking when you do this again.` : 'It sold out in eleven minutes. Somebody has asked to buy the pan.', { x: ep.outside.x, z: ep.outside.z });
      post(s, { who: n, pid: who, text: 'THE PAN. THE PRAWNS. I cannot stress enough how big the pan was.', tone: 1, likes: 482 });
    },
  },
  {
    id: 'pit', weight: (s) => (landing(s, 'pit') ? 1.6 : 0),
    make: () => ({ title: 'Something is ringing in the foam pit', body: 'It has been ringing since Tuesday. Nobody has emptied the pit since it was built, and the cubes have started to have a sort of confidence about them.', options: [
      { label: 'Empty the whole thing', effect: 'empty', detail: '£220 and an entire afternoon. You will find things.' },
      { label: 'Send somebody in with a snorkel', effect: 'snorkel', detail: 'Free. They may be some time.' },
      { label: 'Put up a sign', effect: 'sign', detail: '“Contents: foam, probably.”' },
    ] }),
    answer: (s, how) => {
      if (how === 'empty') { s.expense('Cleaning', 220); s.income('Lost property', 63); s.st.floorDirt = clamp(s.st.floorDirt - 0.1, 0, 1); rep(s, 0.04); s.notify('good', 'The pit has been emptied', 'Found: 14 socks (no pairs), £63 in coins, nine car keys, a wedding ring, half a flapjack, and a man called Gary who says he’s fine and would like five more minutes.'); post(s, { who: 'Gary', text: 'Honestly the best three days of my life. Five stars.', tone: 1, likes: 860 }); }
      else if (how === 'snorkel') { if (s.rng.chance(0.6)) { rep(s, 0.02); s.notify('good', 'They found the phone', 'And eleven missed calls from “Mum”. Everyone in the gym has now spoken to her.'); } else s.notify('info', 'They didn’t find the phone', 'They did find another person looking for a different phone.'); }
      else s.notify('info', 'The sign is up', 'Three people have already lost their pens signing it.');
    },
  },
  {
    id: 'duck', weight: (s) => (landing(s, 'pool') ? 1.6 : 0),
    make: () => ({ title: 'The duck has fans', body: 'The rubber duck in the plunge pool has more followers than you do. Somebody has started leaving it reviews.', options: [
      { label: 'Sell small ones at the desk', effect: 'sell', detail: '£180 for a box of ducks. They will sell.' },
      { label: 'Give it a job title', effect: 'job', detail: 'Free. Head of Water Safety has been vacant for a while.' },
      { label: 'Get a bigger duck', effect: 'big', detail: '£600. There is always a bigger duck.' },
    ] }),
    answer: (s, how) => {
      if (how === 'sell') { s.expense('Stock', 180); s.income('Retail', 520); s.notify('good', 'The ducks sold out', 'One customer bought eleven and wouldn’t say why.'); }
      else if (how === 'job') { rep(s, 0.03); s.notify('good', 'The duck has been promoted', 'It has already done a more thorough risk assessment than the last three people.'); }
      else { s.expense('Marketing', 600); mod(s, 'duck', 'People coming to see the duck', 10, 1.09); s.notify('good', 'The bigger duck has arrived', 'It didn’t fit through the door. It’s in the car park, being photographed.'); }
      post(s, { who: 'The Duck', text: 'Quack.', tone: 1, likes: 2400 });
    },
  },
  {
    id: 'freezer', weight: (s) => (wallWith(s, 'room') ? 1.5 : 0),
    make: (s) => ({ title: 'The freezer has stopped freezing', body: 'It’s plus three in there and rising. The Ice Wall has begun to drip, and somebody has asked whether it’s a feature.', options: [
      { label: 'Call the engineer out now', effect: 'fix', detail: '£650. Cold again by lunchtime.' },
      { label: 'Let it melt and start again', effect: 'melt', detail: 'Free, but the wall is shut for two days and somebody has to mop' },
      { label: 'Hand out the ice', effect: 'party', detail: 'Shut for two days, but free slushies for everyone today' },
    ], data: { w: wallWith(s, 'room')!.id } }),
    answer: (s, how, d) => {
      const w = s.wall(d.w); if (how === 'fix') { s.expense('Repairs', 650); s.notify('good', 'The freezer is humming again', 'The engineer climbed the ice wall “to test it”. Twice.'); return; }
      if (w) w.closedUntil = (s.st.day + 2) * 1440 + 8 * 60; s.st.floorDirt = clamp(s.st.floorDirt + 0.12, 0, 1); s.routeVersion++;
      if (how === 'party') { s.expense('Stock', 90); rep(s, 0.05); mod(s, 'slush', 'The great slushie day', 4, 1.07); s.notify('good', 'Everyone has a slushie', 'Two flavours: blue, and wall.'); } else s.notify('warn', 'The ice wall is now a puddle', 'It’ll be frozen and open again in two days.');
    },
  },
  {
    id: 'penguin', weight: (s) => (wallWith(s, 'room') && !town(s.st).penguin ? 1.3 : 0),
    make: () => ({ title: 'There’s a penguin in the freezer', body: 'Nobody knows how it got in. It has walked past the “bring a coat” sign, looked at it, and carried on. It seems very happy.', options: [
      { label: 'Let it stay a few days', effect: 'stay', detail: 'Everybody will want to see it. It will want fish: £120.' },
      { label: 'Ring the zoo', effect: 'zoo', detail: 'They’ll be round this afternoon, and very grateful' },
      { label: 'Put it on the rota', effect: 'rota', detail: '£180 of fish. It can’t belay, but it’s great with people.' },
    ] }),
    answer: (s, how) => {
      if (how === 'zoo') { s.income('Events', 350); rep(s, 0.03); s.notify('good', 'The zoo sends its thanks', 'And £350, and a family ticket. The penguin looked back once.'); return; }
      const n = how === 'rota' ? 7 : 4; s.expense('Stock', how === 'rota' ? 180 : 120); town(s.st).penguin = s.st.day + n; mod(s, 'penguin', 'There’s a penguin', n, how === 'rota' ? 1.13 : 1.15);
      if (how === 'rota') for (const x of s.st.staff) x.morale = clamp(x.morale + 0.08, 0, 1);
      s.notify('good', how === 'rota' ? 'Welcome to the team, Ice Tee' : 'The penguin is staying', how === 'rota' ? 'It has a lanyard. The lanyard is too long. Nobody is going to say anything.' : 'It has been named Ice Tee and has claimed the bottom left corner.');
      post(s, { who: NEWS.channel, text: 'We were told there was a penguin in a climbing gym. We have dropped everything.', tone: 1, likes: 1900 });
    },
  },
  {
    id: 'lawyers', weight: (s) => (sponsoredBy(s.st, 'southface') ? 1.8 : 0),
    make: () => ({ title: 'A stern letter from the other side of the mountain', body: 'A very large jacket company from the opposite side of the hill has noticed your South Face banner. Their lawyers would like to know which way up your mountain is.', options: [
      { label: 'Send them a compass', effect: 'compass', detail: '£12 plus postage' },
      { label: 'Turn the banner upside down', effect: 'flip', detail: 'Free. It may make things worse.' },
      { label: 'Invite them for a nap', effect: 'nap', detail: '£90 on blankets. It’s what the brand would want.' },
    ] }),
    answer: (s, how) => {
      if (how === 'compass') { s.expense('Admin', 12); s.notify('info', 'They kept the compass', 'No further letters. We think they’re lost.'); }
      else if (how === 'flip') { rep(s, 0.03); s.notify('info', 'It looks exactly the same', 'Nobody can tell. The lawyers have stopped replying.'); }
      else { s.expense('Marketing', 90); rep(s, 0.05); s.notify('good', 'Eleven lawyers are asleep on the mats', 'It is the most relaxed anybody has ever seen them. The matter is closed.'); }
      post(s, { who: 'The South Face', text: 'We would like to make it clear that we are a completely different side of the mountain.', tone: 1, likes: 3100 });
    },
  },
  {
    id: 'fleece', weight: (s) => (sponsoredBy(s.st, 'pantagonia') ? 1.6 : 0),
    make: () => ({ title: 'Pantagonia would like you to sell less', body: 'Their rep has been in. Fleece sales are up 40% and they are very disappointed in you. They’ve asked you to put up a sign telling people to go home and love the fleece they already have.', options: [
      { label: 'Put up the sign', effect: 'sign', detail: 'Sales will go up. They always do.' },
      { label: 'Run a mending evening', effect: 'mend', detail: '£140 of thread and biscuits' },
    ] }),
    answer: (s, how) => {
      if (how === 'sign') { s.income('Retail', 460); s.notify('good', 'The sign worked terribly', 'You’ve sold every fleece in the building. The rep is lying face down on a crash mat.'); }
      else { s.expense('Marketing', 140); rep(s, 0.07); s.notify('good', '34 pairs of trousers were saved', 'One of them had been a tent.'); }
    },
  },
  {
    id: 'steal', weight: (s) => (sponsors(s.st).deals.length && town(s.st).rivals.length ? 0.9 : 0),
    make: (s) => { const q = s.rng.pick(sponsors(s.st).deals), b = BRAND_BY_ID[q.brand], r = s.rng.pick(town(s.st).rivals), k = Math.round((b.sponsor!.signing * 0.25) / 10) * 10 + 100; return { title: `${r.name} are flirting with ${b.name}`, body: `They’ve sent a fruit basket and offered a bigger banner. ${b.name} have asked, casually, whether you still feel the same way about them.`, options: [
      { label: 'Send a bigger fruit basket', effect: 'fruit', detail: `${gbp(k)}. It has a pineapple in it.` },
      { label: 'Write them a poem', effect: 'poem', detail: 'Free, and about half as effective' },
      { label: 'Let them go', effect: 'go', detail: 'If you love something, take its banner down' },
    ], data: { b: b.id, r: r.name, k } }; },
    answer: (s, how, d) => {
      const b = BRAND_BY_ID[d.b]; if (!sponsoredBy(s.st, d.b)) return;
      if (how === 'fruit') { s.expense('Marketing', d.k); s.notify('good', `${b.name} are staying`, 'It was the pineapple.'); }
      else if (how === 'poem' && s.rng.chance(0.55)) s.notify('good', `${b.name} cried`, `They’ve had it framed. ${d.r} got their fruit basket back, minus the grapes.`);
      else { dropSponsor(s, d.b); if (how === 'poem') s.notify('bad', 'It rhymed “crimp” with “shrimp”', `${b.name} have gone to ${d.r}.`); }
    },
  },
  {
    id: 'tripod', weight: (s) => (s.st.walls.length > 2 ? 0.8 : 0),
    make: () => ({ title: 'There’s a tripod on the mats', body: 'Somebody is filming “a quick one for the ’gram”. That was an hour ago. There are now two ring lights and a person whose whole job is to hold a towel.', options: [
      { label: 'Ask them kindly to move', effect: 'move', detail: 'They will. There’ll be a story about it.' },
      { label: 'Charge a studio rate', effect: 'charge', detail: '£75 an hour. They’ve had four.' },
      { label: 'Walk through every shot', effect: 'walk', detail: 'Free, and good for staff morale' },
    ] }),
    answer: (s, how) => {
      if (how === 'charge') { if (s.rng.chance(0.7)) { s.income('Events', 300); s.notify('good', 'They paid', 'And asked for an invoice, and whether you do weddings.'); } else { rep(s, -0.02); s.notify('warn', 'They’ve left, on camera', 'The video is called “I got CHARGED?!” and it has a red arrow in it.'); } }
      else if (how === 'walk') { for (const x of s.st.staff) x.morale = clamp(x.morale + 0.06, 0, 1); mod(s, 'walkon', 'Your staff are briefly famous', 5, 1.05); s.notify('good', 'Your staff have gone viral', `They’re the most-watched thing on ${NEWS.feed} this week. One of them did it carrying a ladder.`); }
      else { rep(s, 0.02); s.notify('info', 'They’ve moved', 'They were lovely about it. The towel person asked for a job.'); }
    },
  },
  {
    id: 'app', weight: (s) => (s.st.walls.some((w) => w.type === 't_board') ? 1 : 0),
    make: (s) => ({ title: 'The training board wants an update', body: 'It won’t light up until it has downloaded 4.2 GB, and it has opinions about the wifi. Six very strong people are standing in front of it with nothing to do with their hands.', options: [
      { label: 'Upgrade the wifi', effect: 'wifi', detail: '£260. Everyone benefits.' },
      { label: 'Climb it by torchlight', effect: 'torch', detail: 'Free. Someone reads out the holds.' },
    ], data: { k: s.st.walls.find((w) => w.type === 't_board')!.id } }),
    answer: (s, how) => {
      if (how === 'wifi') { s.expense('Repairs', 260); mod(s, 'wifi', 'Very good wifi', 14, 1.03); s.notify('good', 'The board is back', 'It downgraded everybody’s warm-up by one grade out of spite.'); }
      else { rep(s, 0.03); s.notify('good', 'It was the best session in months', '“Left hand, B7. No, B7. B for… bravery.”'); }
    },
  },
  {
    id: 'oat', weight: (s) => (has(s, 'coffee') ? 0.9 : 0),
    make: () => ({ title: 'You have run out of oat milk', body: 'It’s 10:40 on a weekday. A queue of seven people in very small beanies has gone completely silent.', options: [
      { label: 'Send someone on a bike', effect: 'bike', detail: '£45 for every carton in town' },
      { label: 'Offer cow’s milk', effect: 'cow', detail: 'You know what will happen' },
      { label: 'Milk some oats', effect: 'diy', detail: 'Free. How hard can it be?' },
    ] }),
    answer: (s, how) => {
      if (how === 'bike') { s.expense('Stock', 45); s.notify('good', 'The oat milk is here', 'There was applause. Somebody hugged the bike.'); }
      else if (how === 'cow') { rep(s, -0.03); post(s, { who: 'A small beanie', text: 'They offered me COW’S milk. In front of people.', tone: -1, likes: 540 }); s.notify('warn', 'It’s gone quite badly', 'The feed is asking whether you’re OK.'); }
      else if (s.rng.chance(0.5)) { rep(s, 0.03); s.income('Café', 120); s.notify('good', 'It’s actually delicious', 'You are now, briefly, a dairy. Sort of.'); } else { s.st.floorDirt = clamp(s.st.floorDirt + 0.1, 0, 1); s.notify('info', 'It’s porridge', 'It’s quite good porridge.'); }
    },
  },
  {
    id: 'van', weight: (s) => (s.st.day > 6 ? 0.8 : 0),
    make: (s) => { const p = member(s); return { title: 'Someone lives in your car park', body: `${p?.name ?? 'A regular'} moved into a van “for the climbing” and hasn’t been further than the second parking space. They’d like to know if they can plug in a kettle.`, options: [
      { label: 'Of course', effect: 'yes', detail: 'Costs you about £30 in kettles. They’ll do anything for you.' },
      { label: 'Charge a nightly rate', effect: 'rent', detail: '+£140 this month, and a firm handshake' },
      { label: 'Point out it’s a car park', effect: 'no', detail: 'They’ll go. They’ll be back tomorrow, on foot.' },
    ], data: { p: p?.id ?? -1 } }; },
    answer: (s, how, d) => {
      const p = s.st.people.find((q) => q.id === d.p);
      if (how === 'yes') { s.expense('Energy', 30); if (p) p.loyalty = clamp(p.loyalty + 0.4, 0, 1); s.st.floorDirt = clamp(s.st.floorDirt - 0.15, 0, 1); rep(s, 0.03); s.notify('good', 'You have a very loyal neighbour', 'They swept the whole gym before opening. They say it’s for the headspace.'); }
      else if (how === 'rent') { s.income('Rent received', 140); s.notify('info', 'You’re a landlord', 'They’ve asked about double glazing.'); }
      else { if (p) p.loyalty = clamp(p.loyalty - 0.1, 0, 1); s.notify('info', 'The van has moved', 'To the third parking space.'); }
    },
  },
  {
    id: 'advice', weight: (s) => (s.st.day > 4 ? 0.8 : 0),
    make: (s) => { const p = member(s); return { title: 'Unasked-for advice', body: `${p?.name ?? 'A regular'} has spent all week standing behind strangers saying “have you tried going left?”. They have not been asked. Not even once.`, options: [
      { label: 'Have a quiet word', effect: 'word', detail: 'They’ll listen. For a bit.' },
      { label: 'Give them a hi-vis', effect: 'vest', detail: '£6. Official Beta Consultant, by appointment only.' },
      { label: 'Tell them to go left', effect: 'left', detail: 'See how they like it' },
    ] }; },
    answer: (s, how) => {
      if (how === 'vest') { s.expense('Admin', 6); rep(s, 0.03); s.notify('good', 'It has worked beautifully', 'Nobody has made an appointment. They’re delighted with the vest.'); }
      else if (how === 'left') s.notify('info', 'They went left', 'It was easier. They’ve been very quiet since.');
      else { rep(s, 0.01); s.notify('info', 'They took it well', '“Have you tried saying it more gently?” they added.'); }
    },
  },
  {
    id: 'powder', weight: (s) => (s.st.day > 8 ? 0.6 : 0),
    make: () => ({ title: 'Your delivery has worried somebody', body: 'Forty unlabelled bags of white powder arrived for you this morning. The courier has rung the police, and two officers are in reception being very polite.', options: [
      { label: 'Show them what it’s for', effect: 'show', detail: 'Free. Hands, clap, cloud.' },
      { label: 'Offer them a taster session', effect: 'climb', detail: 'They have the boots for it' },
    ] }),
    answer: (s, how) => {
      if (how === 'climb') { rep(s, 0.05); mod(s, 'police', 'The police climbing club', 9, 1.05); s.notify('good', 'The whole station has signed up', 'They’re very good at staying calm and very bad at slabs.'); }
      else { s.st.floorDirt = clamp(s.st.floorDirt + 0.08, 0, 1); s.notify('info', 'It was a very big cloud', 'The case is closed. Both of them sneezed all the way to the car.'); }
    },
  },
  {
    id: 'gradewar', weight: (s) => (s.st.walls.flatMap((w) => w.routes).length > 12 ? 0.8 : 0),
    make: (s) => { const r = s.rng.pick(s.st.walls.flatMap((w) => w.routes)); return { title: `The ${r.name} disagreement`, body: 'Half the gym says it’s soft. The other half says it’s stiff. There is a petition, a counter-petition, and a man with a spreadsheet.', options: [
      { label: 'Hold a referendum', effect: 'vote', detail: '£40 for pencils. What could go wrong?' },
      { label: 'Give it half a grade', effect: 'half', detail: 'Nobody will be happy, equally' },
      { label: 'Take the tag off', effect: 'tag', detail: 'Climb it and find out' },
    ], data: { n: r.name } }; },
    answer: (s, how, d) => {
      if (how === 'vote') { s.expense('Admin', 40); const yes = 50 + s.rng.int(1, 3); rep(s, 0.02); s.notify('info', `${yes}% soft, ${100 - yes}% stiff`, 'The result will be respected by everyone except everyone.'); }
      else if (how === 'half') s.notify('info', 'Peace, of a sort', 'The man with the spreadsheet has had to add a column.');
      else { rep(s, 0.04); s.notify('good', `${d.n} has never been so popular`, 'Everyone who finishes it says it’s exactly their grade.'); }
    },
  },
  {
    id: 'record', weight: (s) => (s.st.reputation > 1.2 ? 0.8 : 0),
    make: (s) => ({ title: 'The Guineapig Book of Records has been in touch', body: `They have an official looking for a venue. The record for “most people hanging off one hold” is currently ${7 + Math.round(s.st.reputation)}, set by a family in Belgium.`, options: [
      { label: 'Go for it', effect: 'go', detail: '£160 for a very large hold. A gold carabiner if it works.' },
      { label: 'Suggest a quieter record', effect: 'quiet', detail: 'Longest time spent tying one shoelace, for example' },
    ] }),
    answer: (s, how) => {
      if (how === 'go') { s.expense('Holds & setting', 160); if (s.rng.chance(0.4 + s.st.reputation * 0.1)) { giveClips(s, 1); rep(s, 0.06); mod(s, 'record', 'World record holders', 8, 1.08); s.notify('good', 'You’ve broken the record', 'By one person, who was only walking past. You earned a gold carabiner.'); } else s.notify('info', 'So close', 'The hold held. The people didn’t. Everyone landed on everyone.'); }
      else { rep(s, 0.03); s.notify('good', 'You hold a world record', 'Forty-one minutes, one shoelace. The official had to be woken up.'); }
    },
  },
  {
    id: 'mats', weight: (s) => (s.st.day > 10 ? 0.7 : 0),
    make: () => ({ title: 'Your mats are listed on AirBelayBnB', body: '“Cosy open-plan loft. Very soft floor. Colourful ceiling. Host is a bit chalky.” It has 4.8 stars and it’s fully booked in March.', options: [
      { label: 'Ask for a cut', effect: 'cut', detail: '+£380, and somebody’s suitcase in the lockers' },
      { label: 'Take it down', effect: 'down', detail: 'It’s for the best' },
      { label: 'Read the reviews', effect: 'read', detail: 'You have to know' },
    ] }),
    answer: (s, how) => {
      if (how === 'cut') { s.income('Rent received', 380); s.st.floorDirt = clamp(s.st.floorDirt + 0.06, 0, 1); s.notify('good', 'You’re a super-host', 'Breakfast is a cereal bar on the end of a rope.'); }
      else if (how === 'read') { rep(s, 0.03); post(s, { who: 'AirBelayBnB guest', text: 'Slept beautifully. Woken at 9 by a school party landing on me. Would stay again.', tone: 1, likes: 1300 }); s.notify('info', 'They’re very good', '“The bathroom has 40 pairs of shoes in it but the water pressure is excellent.”'); }
      else { rep(s, 0.01); s.notify('info', 'It’s been taken down', 'Two people still turned up with slippers. You gave them a coffee.'); }
    },
  },
  {
    id: 'flakes', weight: (s) => (s.st.reputation > 2 ? 0.7 : 0),
    make: () => ({ title: 'Netflakes want to film a heist', body: 'It’s called “Crimp City”. A gang of climbers steals a painting from a museum, and your tallest wall is the museum. The lead actor is scared of heights.', options: [
      { label: 'Give them the evening', effect: 'yes', detail: '+£1,600, and glitter for weeks' },
      { label: 'Yes, if your staff are in it', effect: 'cast', detail: '+£900 and everybody gets a line' },
      { label: 'Not this time', effect: 'no', detail: 'You’ve read the script' },
    ] }),
    answer: (s, how) => {
      if (how === 'no') return; s.income('Events', how === 'yes' ? 1600 : 900); mod(s, 'flakes', 'As seen in Crimp City', 10, 1.07);
      if (how === 'cast') for (const x of s.st.staff) x.morale = clamp(x.morale + 0.12, 0, 1); s.st.floorDirt = clamp(s.st.floorDirt + 0.08, 0, 1);
      s.notify('good', 'That’s a wrap on Crimp City', how === 'cast' ? 'One of your cleaners stole every scene and, in the plot, the painting.' : 'The painting is still up there. Nobody can reach it.');
    },
  },
  {
    id: 'gamescore', weight: (s) => (wallWith(s, 'game') ? 1.2 : 0),
    make: (s) => { const p = member(s); return { title: 'Somebody has broken the Game Wall', body: `Not the wall, the high score. ${p?.name ?? 'A regular'} has been on it for six hours and the scoreboard has run out of digits. The ghostlets look frightened.`, options: [
      { label: 'Add another digit', effect: 'digit', detail: '£70. The people demand it.' },
      { label: 'Hold a coronation', effect: 'crown', detail: '£110 for a crown and a very small cape' },
    ] }; },
    answer: (s, how) => {
      s.expense('Marketing', how === 'crown' ? 110 : 70); if (how === 'crown') { rep(s, 0.04); mod(s, 'crown', 'Challengers for the crown', 8, 1.08); const w = wallWith(s, 'game'); if (w) s.party = { x: w.x + 1, z: w.z + 1, n: (s.party?.n ?? 0) + 1 }; s.notify('good', 'Long may they reign', 'There are already eleven challengers and one conspiracy theory.'); } else s.notify('info', 'The new digit is in', 'It lasted four hours.');
    },
  },
];
export const HAPPENING_BY_ID: Record<string, Happening> = Object.fromEntries(HAPPENINGS.map((h) => [h.id, h]));
export function happeningsDaily(sim: Sim) { const t = town(sim.st); if (t.lamb !== undefined && t.lamb <= sim.st.day) { t.lamb = undefined; sim.notify('info', 'The lamb has gone back to the farm', `${friendName(sim.st, 'puffer')} walked it home. There is a small woolly gap in everyone’s day.`); } if (t.penguin !== undefined && t.penguin <= sim.st.day) { t.penguin = undefined; sim.notify('info', 'The penguin has gone home', 'It left the lanyard folded neatly on the desk, and a fish.'); } }
