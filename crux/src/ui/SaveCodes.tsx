// Moving a gym from one place to another, as a code to copy.
import { useState } from 'react';
import { addGym, gymCode } from '../sim/save';
import { audio } from '../audio/audio';

/** "Send" on a saved game shows its code. */
export function SendSave({ slot, onCode }: { slot: string; onCode: (code: string) => void }) {
  return <button className="btn small" onClick={async (e) => { e.stopPropagation(); audio.play('click'); const code = await gymCode(slot); if (code) onCode(code); }}>Send</button>;
}
/** The code itself, with a button to copy it. */
export function CodeBox({ code, onClose }: { code: string; onClose: () => void }) {
  const [did, setDid] = useState('');
  const copy = async () => {
    const t = document.getElementById('gymcode') as HTMLTextAreaElement | null; if (!t) return;
    try { await navigator.clipboard.writeText(code); setDid('Copied'); } catch { t.focus(); t.select(); setDid(document.execCommand('copy') ? 'Copied' : 'Select it all and copy it'); }
  };
  return <div className="card col">
    <h4>Your gym, as a code</h4>
    <span className="muted" style={{ fontSize: 12 }}>Paste it into a note or a message to keep it safe, or to carry on somewhere else.</span>
    <textarea id="gymcode" className="code" readOnly rows={3} value={code} onFocus={(e) => e.target.select()} aria-label="Gym code" />
    <div className="row"><button className="btn primary" onClick={copy}>{did || 'Copy the code'}</button><span className="spacer" /><button className="btn ghost" onClick={onClose}>Done</button></div>
  </div>;
}
/** Bringing one in. */
export function BringIn({ onSaved }: { onSaved: (slot: string) => void }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [say, setSay] = useState('');
  const add = async () => { const slot = await addGym(text); if (slot) { audio.play('good'); setText(''); setOpen(false); setSay(''); onSaved(slot); } else { audio.play('bad'); setSay('That doesn’t look like a whole gym code. Check that all of it was copied.'); } };
  if (!open) return <div className="row"><button className="btn" onClick={() => setOpen(true)}>Use a gym code</button></div>;
  return <div className="card col">
    <h4>Use a gym code</h4>
    <textarea className="code" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="GYM1-…" aria-label="Paste a gym code" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
    {say && <span className="bad" role="alert">{say}</span>}
    <div className="row"><button className="btn primary" disabled={!text.trim()} onClick={add}>Add this gym</button><span className="spacer" /><button className="btn ghost" onClick={() => { setOpen(false); setSay(''); }}>Cancel</button></div>
  </div>;
}
