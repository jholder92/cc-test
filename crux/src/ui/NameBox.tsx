// A friend's name, editable in place. Remembered for every gym.
import { useState } from 'react';
import { FRIENDS, friendNames, renameFriend, type FriendId } from '../sim/friends';
import { FriendVisits } from './fun';
import type { GameState } from '../sim/types';

export function NameBox({ id, st }: { id: FriendId; st?: GameState }) {
  const [v, setV] = useState(() => friendNames()[id]);
  const save = () => setV(renameFriend(id, v, st));
  return <input type="text" className="namebox" value={v} maxLength={24} aria-label="Name" title="Click to change the name" spellCheck={false}
    onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
export function FriendsCard({ st }: { st?: GameState }) {
  return <div className="card col"><h4>Your friends</h4>
    <span className="muted">Two friends who drop in now and then, often when you least expect it. Type their names here, or click on them in the game.</span>
    <FriendVisits />
    {FRIENDS.map((f) => <div key={f.id} className="col" style={{ gap: 4 }}><NameBox id={f.id} st={st} /><span className="dim" style={{ fontSize: 12 }}>{f.about}</span></div>)}
  </div>;
}
