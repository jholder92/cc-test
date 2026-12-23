// What's going on in the gym, kept out of the way: slim lines in the bottom left corner that fold up into one small button.
import { useEffect, useRef } from 'react';
import type { Ctx } from '../GameScreen';
import type { GameMessage } from '../../sim/types';
import { DAYS } from '../../sim/types';
import { clock } from '../common';
import { audio } from '../../audio/audio';
import { Glyph } from './art';
import { tap } from './bits';

export interface Line extends GameMessage { /** when it appeared */ t: number; /** the same thing again */ times?: number; /** an answer to something you just did, not news */ mine?: boolean }
/** At high speed only things that need you get a line; the rest wait in the list. */
export const worthALine = (kind: GameMessage['kind'], speed: number) => speed < 8 || kind === 'bad' || kind === 'warn' || kind === 'milestone';
/** Adds a line, or counts it up if it's already showing. */
export function addLine(lines: Line[], m: Line): Line[] {
  const at = lines.findIndex((q) => q.title === m.title && q.kind === m.kind && !!q.mine === !!m.mine);
  if (at >= 0) return lines.map((q, i) => (i === at ? { ...q, body: m.body, focus: m.focus, t: m.t, times: (q.times ?? 1) + 1 } : q));
  return [...lines.filter((q) => !m.mine || !q.mine).slice(-3), m];
}

export function News({ ctx, lines, dismiss, hold, sheet }: { ctx: Ctx; lines: Line[]; dismiss: (id: number) => void; hold: (on: boolean) => void; sheet: boolean }) {
  const { settings, setSettings } = ctx, st = ctx.sim.st, off = !!settings.newsFolded, unread = st.messages.filter((m) => !m.read), n = unread.length, hot = unread.some((m) => m.kind === 'bad' || m.kind === 'warn');
  const news = off ? [] : lines.filter((l) => !l.mine).slice(sheet ? -1 : -3), was = useRef(n), bump = useRef(0); if (n > was.current) bump.current++; was.current = n;
  useEffect(() => { if (!news.length) hold(false); }, [news.length === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (l: Line) => { audio.play('click'); if (l.focus) { ctx.view.cam.follow = null; ctx.view.cam.focus(l.focus.x, l.focus.z); } else ctx.openPanel('messages'); dismiss(l.id); };
  return <aside className={`f-news ${sheet ? 'by' : ''}`} aria-label="Gym news">
    <div className="lines" role="status" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)}>{news.map((l) => <button key={l.id} className={l.kind} onClick={() => go(l)} title={`${DAYS[l.day % 7]} ${clock(l.minute)}`}><i /><span><b>{l.title}</b>{l.body && <small>{l.body}</small>}</span>{(l.times ?? 1) > 1 && <u>×{l.times}</u>}</button>)}</div>
    <div className="tab"><button className={hot ? 'hot' : ''} aria-label={n ? `Gym news, ${n} unread` : 'Gym news'} title="Everything that has happened" onClick={tap(() => ctx.openPanel('messages'))}><Glyph n="bell" /><span>News</span>{n > 0 && <u key={bump.current}>{n > 99 ? '99+' : n}</u>}</button>
      <button className={`fold ${off ? 'off' : ''}`} aria-label={off ? 'Show news as it happens' : 'Keep news in the list only'} title={off ? 'Show news as it happens' : 'Keep news in the list only'} aria-pressed={off} onClick={tap(() => setSettings({ ...settings, newsFolded: !off }))}><Glyph n="arrow" /></button></div>
  </aside>;
}
