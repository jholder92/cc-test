// The playful bits of the interface: the buzz meter and the scrapbook.
import { Svg } from './look';
import { useState } from 'react';
import type { Ctx } from './GameScreen';
import { PARTY_MIN, buzz, buzzing, theme } from '../sim/play';
import { friendVisits, setFriendVisits, type Visits } from '../sim/friends';
import { addPhoto, album, removePhoto, type Photo } from './album';
import { audio } from '../audio/audio';

const BallIcon = () => <Svg className="ballicon" viewBox="0 0 24 24"><path d="M12 1.500v4" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" /><circle cx="12" cy="13.500" r="8" fill="currentColor" /><path d="M4.500 11h15M4.500 16h15M12 5.500c-4.500 4.500-4.500 11.500 0 16M12 5.500c4.500 4.500 4.500 11.500 0 16" fill="none" stroke="var(--ballgap, #22303f)" strokeWidth="1.300" /></Svg>;
export function BuzzMeter({ ctx, cls = 'chip' }: { ctx: Ctx; cls?: string }) {
  const b = buzz(ctx.sim.st), on = buzzing(ctx.sim), v = on ? (b.until - ctx.sim.absMinute()) / PARTY_MIN : b.v;
  return <button className={`${cls} buzz ${on ? 'on' : ''}`} aria-label={on ? 'The gym is buzzing' : `Buzz, ${Math.round(v * 100)}%`} title={on ? 'The gym is buzzing! Everybody climbs a little harder and enjoys it more.' : 'Buzz. Sends, cheers and nice moments fill it up. Fill it and the mirrorball comes down.'} onClick={() => ctx.openPanel('town', 'album')}>
    <BallIcon /><span className="buzzbar"><i style={{ width: `${Math.max(3, Math.min(1, v) * 100)}%` }} /></span>
  </button>;
}
export function Scrapbook({ ctx }: { ctx: Ctx }) {
  const [big, setBig] = useState<Photo | null>(null), [, bump] = useState(0), st = ctx.sim.st, list = album();
  const take = () => { addPhoto({ src: ctx.view.shoot(), title: theme(st) ? { neon: 'Neon day', tash: 'Moustache day', hats: 'Bobble hat day' }[theme(st)!] : 'An ordinary good day', gym: st.gymName, day: st.day }); audio.play('shutter'); bump((n) => n + 1); };
  if (big) return <div className="col" style={{ gap: 12 }}><div className="polaroid big"><img src={big.src} alt={big.title} /><b>{big.title}</b><span>{big.gym}, day {big.day + 1}</span></div>
    <div className="row"><button className="btn" onClick={() => setBig(null)}>Back to the scrapbook</button><span className="spacer" /><button className="btn ghost" onClick={() => { removePhoto(big.id); setBig(null); audio.play('click'); }}>Throw away</button></div></div>;
  return <>
    <div className="row"><p className="muted lead" style={{ flex: 1, margin: 0 }}>Big moments get photographed for you. You can take your own too.</p><button className="btn primary" onClick={take}>Take a photo</button></div>
    {list.length ? <div className="photos">{list.map((p, i) => <button key={p.id} className="polaroid" style={{ rotate: `${[-1.6, 1.1, -0.5, 1.8, -1.1][i % 5]}deg` }} onClick={() => { audio.play('click'); setBig(p); }}><img src={p.src} alt="" /><b>{p.title}</b><span>{p.gym}, day {p.day + 1}</span></button>)}</div>
      : <div className="card muted">No photos yet. The first hard send, a full buzz meter or a proposal will start it off.</div>}
  </>;
}
const HOW: [Visits, string][] = [['never', 'Never'], ['rarely', 'Now and then'], ['often', 'Often']];
export function FriendVisits() {
  const [v, set] = useState(friendVisits);
  return <div className="row" style={{ flexWrap: 'wrap' }}><span>They drop in</span><span className="spacer" /><div className="vseg" role="group" aria-label="How often your friends drop in">{HOW.map(([id, l]) => <button key={id} aria-pressed={v === id} className={v === id ? 'on' : ''} onClick={() => { setFriendVisits(id); set(id); audio.play('click'); }}>{l}</button>)}</div></div>;
}
