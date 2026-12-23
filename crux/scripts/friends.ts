// The two friends: their names in new games, old saves and old browsers, and a name the player typed is kept.
// npx tsx scripts/friends.ts
import { town } from '../src/sim/town'; import { newGame } from '../src/sim/create'; import { copyGame } from '../src/sim/save'; import { friendNames, renameFriend, friend } from '../src/sim/friends'; import { Sim } from '../src/sim/sim'; import { resolveDilemma } from '../src/sim/progress';
const store = new Map<string, string>(); (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
let bad = 0; const is = (what: string, got: unknown, want: unknown) => { if (got !== want) { bad++; console.log('PROBLEM', what, 'got', got, 'want', want); } };
const both = (st: any) => [friend(st, 'puffer')!.name, friend(st, 'flight')!.name].join(' and ');
const { st } = newGame('sandbox', { seed: 5 }); is('new game', both(st), 'Ash and Sam');
friend(st, 'puffer')!.name = 'Puffer'; friend(st, 'flight')!.name = 'Ace'; (town(st) as any).paella = st.day;
st.dilemmas.push({ id: st.nextId++, defId: 'paella', expires: st.day + 3, title: 'x', body: '', options: [] } as never); st.modifiers.push({ id: 'paella', label: 'That paella', until: st.day + 5, demand: 1.12 });
const old = copyGame(st); is('old save', both(old), 'Ash and Sam'); is('event waiting', old.dilemmas.length, 0); is('its bonus', old.modifiers.some((m) => m.label === 'That paella'), false);
store.set('crux.friends', JSON.stringify({ puffer: 'Puffer', flight: 'Ace' })); is('old browser', Object.values(friendNames()).join(' and '), 'Ash and Sam');
renameFriend('flight', 'Robin'); is('typed name', Object.values(friendNames()).join(' and '), 'Ash and Robin'); friend(old, 'flight')!.name = 'Robin'; is('typed name in a save', both(copyGame(old)), 'Ash and Robin');
// a fortnight with them in nearly every day: the lamb still turns up, the pan never does
store.set('crux.friendVisits', 'often'); old.money = 1e6; const sim = new Sim(old), seen: Record<string, number> = {}; let last = -1;
while (old.day < 14) { sim.step(0.1); const d = old.dilemmas[0]; if (d && d.id !== last) { last = d.id; seen[d.defId] = (seen[d.defId] ?? 0) + 1; if (/paella|prawn/i.test(d.title + d.body)) is('event', d.title, 'none'); resolveDilemma(sim, d.id, 0); } for (const a of sim.agents) if (/paella|prawn/i.test(a.ai.task)) is('task', a.ai.task, 'none'); }
console.log('events', seen); console.log(bad ? `${bad} problems` : 'all fine'); process.exit(bad ? 1 : 0);
