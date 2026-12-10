import { effectiveStatus } from '../services/retryPolicy';
import type { MeetingNote, ViewState } from '../types';

export type HomeViewProps = {
  meetings: MeetingNote[];
  setView: (view: ViewState) => void;
  onOpenMeeting: (id: string) => void;
  recoveryCount: number;
  recoverySessionId: string | null;
  restoringSessionId: string | null;
  onRecover: (id: string) => Promise<void>;
  onDiscardRecovery: (id: string) => Promise<void>;
};
export function HomeView({ meetings, setView, onOpenMeeting, recoveryCount, recoverySessionId, restoringSessionId, onRecover, onDiscardRecovery }: HomeViewProps) {
  const recent = meetings.filter(m => !m.deletedAt).slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);
  return <div className="premium-home">
    <header><p className="premium-eyebrow">Personal workspace</p><h1>Your workspace</h1><p>Record a conversation. Return to the details that matter.</p></header>
    {recoveryCount > 0 && recoverySessionId && <section className="premium-recovery" aria-label="Recording recovery"><div><h2>Interrupted recording</h2><p>{recoveryCount} unfinished recording(s) available on this device.</p></div><div className="premium-actions"><button className="premium-primary" disabled={Boolean(restoringSessionId)} onClick={() => void onRecover(recoverySessionId)}>{restoringSessionId ? 'Restoring…' : 'Recover'}</button><button disabled={Boolean(restoringSessionId)} onClick={() => void onDiscardRecovery(recoverySessionId)}>Dismiss</button></div></section>}
    <section className="premium-capture"><div><h2>Start a conversation</h2><p>Capture microphone audio, optionally share meeting audio, or upload a file.</p><div className="premium-actions"><button className="premium-primary" onClick={() => setView('recorder')}>New recording</button><button onClick={() => setView('recorder')}>Upload audio</button></div></div></section>
    <section><div className="premium-section-heading"><h2>Recent meetings</h2><button onClick={() => setView('dashboard')}>View library →</button></div>
      {recent.length ? <div className="premium-meeting-list">{recent.map(m => <button key={m.id} className="premium-meeting-row" onClick={() => onOpenMeeting(m.id)}><span><strong>{m.title}</strong><small>{new Date(m.date).toLocaleDateString()} · {m.type}</small></span><span className="premium-status">{effectiveStatus(m) === 'completed' ? 'Completed' : 'Needs processing'}</span><span aria-hidden="true">→</span></button>)}</div> : <div className="premium-empty"><h3>Your first conversation starts here</h3><p>Record or upload audio to build your library.</p></div>}
    </section><aside className="premium-storage-note"><h2>About your recordings</h2><p>Signed-in recordings attempt an automatic cloud upload after local save. Local availability, cloud upload and transcription are separate; uploads can fail.</p><button onClick={() => setView('help')}>Help & documentation →</button></aside>
  </div>;
}
