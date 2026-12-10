import React, { useRef, useState } from "react";
import { IntegrationPanel } from "./IntegrationPanel";

import type {
  MeetingNote,
  ViewState
} from '../types';

import {
  generateEmailDraft
} from "../services/apiService";

import {
  saveTranscriptToCloud
} from "../services/cloudSyncService";
import {
  saveTranscriptLocal
} from "../services/storageService";

// Keep lanes across Details unmount/remount; identities include the owner.
const localTranscriptQueues = new Map<string, Promise<void>>();
const cloudTranscriptQueues = new Map<string, Promise<void>>();
function enqueueTranscript(lane: Map<string, Promise<void>>, key: string, write: () => Promise<void>) {
  const next = (lane.get(key) || Promise.resolve()).catch(() => {}).then(write);
  lane.set(key, next);
  const cleanup = () => { if (lane.get(key) === next) lane.delete(key); };
  void next.then(cleanup, cleanup);
  return next;
}

export type DetailsViewProps = {
  audioRef: React.RefObject<HTMLAudioElement | null>;
  downloadAudio: (meeting: MeetingNote) => Promise<void>;
  firebaseUid: string | undefined;
  formatMeetingForWhatsApp: (meeting: MeetingNote) => string;
  formatRecordedAt: (iso?: string) => string;
  formatTime: (seconds: number) => string;
  isRecapPlaying: boolean;
  playRecap: () => Promise<void>;
  recapAudioUrl: string | null;
  recapCooldownRemaining: number;
  recapCoolingDown: boolean;
  recapDuration: number;
  recapLoading: boolean;
  recapWavBlobRef: React.RefObject<Blob | null>;
  seekRecap: (delta: number) => void;
  selectedMeeting: MeetingNote;
  setMeetings: React.Dispatch<React.SetStateAction<MeetingNote[]>>;
  setView: React.Dispatch<React.SetStateAction<ViewState>>;
  showToast: (message: string, type?: "success" | "info") => void;
  stopRecapPlayback: () => void;
  syncToCloud: (meetingId: string) => Promise<void>;
  toggleRecapPlayback: () => Promise<void>;
};

export function DetailsView({ audioRef, downloadAudio, firebaseUid, formatMeetingForWhatsApp, formatRecordedAt, formatTime, isRecapPlaying, playRecap, recapAudioUrl, recapCooldownRemaining, recapCoolingDown, recapDuration, recapLoading, recapWavBlobRef, seekRecap, selectedMeeting, setMeetings, setView, showToast, stopRecapPlayback, syncToCloud, toggleRecapPlayback }: DetailsViewProps) {
  const [activeSection, setActiveSection] = useState("overview");
  const [feedbackByRecord, setFeedbackByRecord] = useState<Record<string, { failed: boolean; message: string }>>({});
  const recordKey = `${firebaseUid || 'local'}:${selectedMeeting.id}`;
  const saveFeedback = feedbackByRecord[recordKey];
  const drafts = useRef(new Map<string, MeetingNote['transcript']>());
  const generations = useRef(new Map<string, number>());
  const persistTranscript = (meetingId: string, transcript: MeetingNote['transcript']) => {
    const uid = firebaseUid;
    const key = `${uid || 'local'}:${meetingId}`;
    const generation = (generations.current.get(key) || 0) + 1;
    generations.current.set(key, generation);
    drafts.current.set(key, transcript);
    let local: 'pending' | 'saved' | 'failed' = 'pending';
    let cloud: 'pending' | 'saved' | 'failed' = uid ? 'pending' : 'saved';
    const report = () => {
      if (generations.current.get(key) !== generation) return;
      const failed = local === 'failed' || cloud === 'failed';
      const message = failed
        ? (local === 'failed' ? 'Device transcript changes could not be saved. Your draft is still on this page.' : 'Transcript saved to this device; cloud changes could not be saved. Retry cloud save.')
        : local === 'pending' ? 'Saving transcript…'
        : cloud === 'pending' ? 'Transcript saved to this device. Cloud save pending…'
        : 'Transcript saved' + (uid ? ' to device and cloud.' : ' to this device.');
      setFeedbackByRecord(prev => ({ ...prev, [key]: { failed, message } }));
    };
    report();
    // Separate lanes: a remote promise must never hold up the next device commit.
    void enqueueTranscript(localTranscriptQueues, key, () => saveTranscriptLocal(meetingId, transcript)).then(
      () => { local = 'saved'; report(); }, () => { local = 'failed'; report(); }
    );
    if (uid) void enqueueTranscript(cloudTranscriptQueues, key, () => saveTranscriptToCloud(uid, meetingId, transcript)).then(
      () => { cloud = 'saved'; report(); }, () => { cloud = 'failed'; report(); }
    );
  };
  return (<div className="premium-details">
    <button type="button" onClick={() => setView('dashboard')} className="text-slate-500">← Back to Library</button>
    <header className="meeting-heading"><div>        <div className="flex items-start justify-between gap-4">
      <h1 className="text-3xl max-[360px]:text-2xl md:text-5xl font-black tracking-tighter leading-tight">{selectedMeeting.title}</h1>
      <button
        onClick={() => {
          const content = [
            selectedMeeting.title,
            `Date: ${formatRecordedAt(selectedMeeting.date)}  |  Duration: ${formatTime(selectedMeeting.duration)}`,
            '',
            '== SUMMARY ==',
            ...(selectedMeeting.summary?.executiveSummary?.map(l => `• ${l}`) || []),
            '',
            '== ACTION ITEMS ==',
            ...(selectedMeeting.summary?.actionItems?.map(l => `• ${l}`) || []),
            '',
            '== TRANSCRIPT ==',
            ...(selectedMeeting.transcript?.map(s => `[${formatTime(s.startTime)}] ${s.speaker}: ${s.text}`) || []),
          ].join('\n');
          const blob = new Blob([content], { type: 'text/plain' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${selectedMeeting.title.replace(/[^a-z0-9]/gi, '_')}.txt`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600/10 border border-violet-500/30 text-violet-400 text-[9px] font-black uppercase tracking-widest hover:bg-violet-600/20 transition-all"
        title="Export transcript as text file"
      >
        <span>⬇</span> Export
      </button>
    </div>

      <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-slate-500">
        <span className="px-3 py-1.5 rounded-xl bg-violet-600/10 text-violet-400 border border-violet-500/20">
          {selectedMeeting.type}
        </span>
        <span>•</span>
        <span>{formatTime(selectedMeeting.duration)}</span>
      </div>

    </div></header>
    <nav className="meeting-tabs" aria-label="Meeting sections"><a href="#meeting-overview" aria-current={activeSection === "overview" ? "location" : undefined} onClick={() => setActiveSection("overview")}>Overview</a><a href="#meeting-transcript" aria-current={activeSection === "transcript" ? "location" : undefined} onClick={() => setActiveSection("transcript")}>Transcript</a><a href="#meeting-sharing" aria-current={activeSection === "sharing" ? "location" : undefined} onClick={() => setActiveSection("sharing")}>Sharing & exports</a></nav>
    <div className="meeting-layout"><article className="meeting-document">
      <section id="meeting-overview">      <div className="meeting-overview p-8 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-violet-600/10 border border-violet-500/20 space-y-6 max-[360px]:space-y-4 shadow-2xl">
        <div className="flex justify-between items-center">
          <h3 className="text-xl font-black tracking-tighter">Meeting overview</h3>
          <span
            className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest ${selectedMeeting.syncStatus === "cloud"
              ? "bg-violet-600 text-white"
              : "bg-slate-300 dark:bg-slate-500/20 text-slate-700 dark:text-slate-400"
              }`}
          >
            {selectedMeeting.audioUploaded ? "Audio uploaded" : "Upload not confirmed"}
          </span>
        </div>

        <ul className="space-y-3">
          {(selectedMeeting.summary?.executiveSummary || ["Summary not available."]).map((s, i) => (
            <li key={i} className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-relaxed flex items-start">
              <div className="w-2 h-2 rounded-full bg-violet-500 mt-1.5 mr-3 flex-shrink-0"></div>
              {s}
            </li>
          ))}
        </ul>

        <div className="space-y-3">
          <button
            onClick={playRecap}
            disabled={recapLoading || recapCoolingDown}
            className="w-full py-4 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl active:scale-95 transition-all disabled:opacity-50"
          >
            {recapLoading
              ? "AI brief processing..."
              : recapCoolingDown
                ? `AI brief cooldown (${recapCooldownRemaining}s)`
                : "Play AI Brief"}
          </button>
          {(recapLoading || recapCoolingDown) && (
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {recapLoading
                ? "Synthesizing your voice recap. Please wait for completion."
                : `To prevent duplicate synthesis requests, wait ${recapCooldownRemaining}s before triggering again.`}
            </p>
          )}

          {recapAudioUrl && (
            <div className="flex flex-wrap gap-3 items-center">
              <button
                onClick={toggleRecapPlayback}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-white/10 font-black text-[10px] uppercase tracking-widest"
              >
                {isRecapPlaying ? "Pause" : "Play"}
              </button>
              <button
                onClick={() => seekRecap(-10)}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-white/10 font-black text-[10px] uppercase tracking-widest"
              >
                Rewind 10s
              </button>
              <button
                onClick={() => seekRecap(10)}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-white/10 font-black text-[10px] uppercase tracking-widest"
              >
                Forward 10s
              </button>
              <button
                onClick={stopRecapPlayback}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-white/10 font-black text-[10px] uppercase tracking-widest"
              >
                Stop
              </button>
              <button
                onClick={() => {
                  const blob = recapWavBlobRef.current;
                  if (!blob) return;
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  const title = selectedMeeting?.title?.replace(/[^a-zA-Z0-9 ]/g, "").trim() || "meeting";
                  a.download = `${title}_brief.wav`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  showToast("Brief downloaded");
                }}
                className="px-4 py-2 rounded-2xl border border-violet-400/30 bg-violet-500/10 text-violet-400 font-black text-[10px] uppercase tracking-widest hover:bg-violet-500/20 transition-all"
              >
                Download
              </button>
              {typeof navigator.share === "function" && (
                <button
                  onClick={async () => {
                    const blob = recapWavBlobRef.current;
                    if (!blob) return;
                    const title = selectedMeeting?.title || "Meeting Brief";
                    const file = new File([blob], `${title.replace(/[^a-zA-Z0-9 ]/g, "").trim()}_brief.wav`, { type: "audio/wav" });
                    try {
                      await navigator.share({ files: [file], title: `${title} - AI Brief` });
                    } catch (err) {
                      if ((err as Error)?.name !== "AbortError") showToast("Share cancelled", "info");
                    }
                  }}
                  className="px-4 py-2 rounded-2xl border border-violet-400/30 bg-violet-500/10 text-violet-400 font-black text-[10px] uppercase tracking-widest hover:bg-violet-500/20 transition-all"
                >
                  Share
                </button>
              )}
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">
                {recapDuration
                  ? `${formatTime(audioRef.current?.currentTime || 0)} / ${formatTime(recapDuration)}`
                  : "Ready"}
              </span>
            </div>
          )}

          <audio ref={audioRef} className="sr-only" />
        </div>
      </div>

      </section>
      <section className="meeting-outcomes">{(['actionItems', 'decisions', 'openQuestions'] as const).map(key => <div key={key} className="meeting-outcomes"><h3>{key === 'actionItems' ? 'Action items' : key === 'decisions' ? 'Decisions' : 'Open questions'}</h3>{selectedMeeting.summary?.[key]?.length ? <ul>{selectedMeeting.summary[key].map((text, i) => <li key={i}>{text}</li>)}</ul> : <p className="text-slate-500">None available.</p>}</div>)}</section>
      <section id="meeting-transcript"><h2>Transcript</h2>{saveFeedback && <div role="status" className={`transcript-save-feedback ${saveFeedback.failed ? 'error' : ''}`}><p>{saveFeedback.message}</p>{saveFeedback.failed && <button type="button" onClick={() => { const pending = drafts.current.get(recordKey); if (pending) persistTranscript(selectedMeeting.id, pending); }}>Retry transcript save</button>}</div>}        {/* SPEAKER TIME BREAKDOWN */}
        {(() => {
          const speakerMap: Record<string, number> = {};
          (selectedMeeting.transcript || []).forEach(s => {
            const dur = (s.endTime || 0) - (s.startTime || 0);
            speakerMap[s.speaker] = (speakerMap[s.speaker] || 0) + Math.max(0, dur);
          });
          const entries = Object.entries(speakerMap).filter(([, d]) => d > 0);
          if (entries.length < 2) return null;
          const total = entries.reduce((s, [, d]) => s + d, 0);
          const colors = ['bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-fuchsia-500', 'bg-cyan-500', 'bg-rose-500'];
          return (
            <div className="space-y-3">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Speaker Breakdown</p>
              <div className="flex rounded-xl overflow-hidden h-3">
                {entries.map(([speaker, dur], i) => (
                  <div
                    key={speaker}
                    className={`${colors[i % colors.length]} transition-all`}
                    style={{ width: `${(dur / total * 100).toFixed(1)}%` }}
                    title={`${speaker}: ${Math.round(dur / total * 100)}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                {entries.map(([speaker, dur], i) => (
                  <div key={speaker} className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${colors[i % colors.length]}`} />
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{speaker} {Math.round(dur / total * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="meeting-transcript space-y-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Transcript <span className="text-violet-400 normal-case font-semibold">(click any line to edit)</span></p>
          {selectedMeeting.transcript.length ? (
            selectedMeeting.transcript.map((s) => (
              <div
                key={s.id}
                className="p-5 rounded-[1.75rem] bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 hover:bg-violet-500/5 transition-all group"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-black uppercase text-violet-400 tracking-widest">{s.speaker}</span>
                  <span className="text-[9px] font-mono text-slate-500">[{formatTime(s.startTime)}]</span>
                </div>
                <textarea
                  key={`${s.id}_${s.text.length}`}
                  aria-label={`Transcript by ${s.speaker} at ${formatTime(s.startTime)}`}
                  defaultValue={s.text}
                  rows={Math.max(1, Math.ceil(s.text.length / 80))}
                  className="w-full bg-transparent text-sm md:text-base font-medium text-slate-700 dark:text-slate-300 leading-relaxed outline-none resize-none border-0 border-b border-transparent focus:border-violet-400 transition-colors"
                  onBlur={(e) => {
                    const newText = e.target.value;
                    if (newText === s.text) return;
                    // Capture the target meeting id explicitly so a late
                    // blur can't write the edit onto a different meeting.
                    const meetingId = selectedMeeting.id;
                    const nextTranscript = (drafts.current.get(recordKey) || selectedMeeting.transcript).map(seg =>
                      seg.id === s.id ? { ...seg, text: newText } : seg
                    );
                    setMeetings(prev => prev.map(m => m.id === meetingId
                      ? { ...m, transcript: nextTranscript, transcriptStored: true }
                      : m
                    ));
                    // Persist the edit to durable blob storage (and the cloud copy).
                    void persistTranscript(meetingId, nextTranscript);
                  }}
                />
              </div>
            ))
          ) : (
            <div className="opacity-60 text-sm font-bold">No transcript found for this meeting.</div>
          )}
        </div></section>
    </article><aside id="meeting-sharing" className="meeting-rail" aria-label="Sharing and exports"><div><h2>Sharing & exports</h2><p className="text-slate-500 text-sm mt-2">Download your audio, copy a follow-up, or share notes.</p></div>      <div className="p-7 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 space-y-3 shadow-lg">
      <button
        className="w-full p-4 text-left text-[11px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 hover:text-violet-500 dark:hover:text-white hover:bg-violet-50 dark:hover:bg-white/5 rounded-2xl transition-all"
        onClick={async () => {
          try {
            const draft = await generateEmailDraft(selectedMeeting);
            await navigator.clipboard.writeText(draft);
            showToast("Draft Copied");
          } catch {
            showToast("Email draft failed", "info");
          }
        }}
      >
        Email Follow-up
      </button>

      <button
        className="w-full p-4 text-left text-[11px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 hover:text-violet-500 dark:hover:text-white hover:bg-violet-50 dark:hover:bg-white/5 rounded-2xl transition-all"
        onClick={() => downloadAudio(selectedMeeting)}
      >
        Download Audio
      </button>

      <button
        className="w-full p-4 text-left text-[11px] font-black uppercase tracking-widest text-violet-500 hover:text-white hover:bg-violet-600 dark:hover:bg-violet-600/20 rounded-2xl transition-all"
        onClick={() => syncToCloud(selectedMeeting.id)}
      >
        Backup to Cloud
      </button>

      <button
        className="w-full p-4 text-left text-[11px] font-black uppercase tracking-widest text-green-600 hover:text-white hover:bg-green-600 dark:hover:bg-green-600/20 rounded-2xl transition-all"
        onClick={() => {
          const text = formatMeetingForWhatsApp(selectedMeeting);
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
        }}
      >
        Share to WhatsApp
      </button>
    </div>

        <IntegrationPanel meeting={selectedMeeting} /></aside></div>
  </div>);
}
