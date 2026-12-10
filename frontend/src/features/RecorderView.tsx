import React from "react";
import type { AccentMode } from "../types";
import { NeuralVisualizer } from "./NeuralVisualizer";

import {
  FolderIcon,
  MicIcon,
  StopIcon
} from "../components/Icons";

export type RecorderViewProps = {
  accentMode: AccentMode;
  activeProcessingIndex: number;
  activeProcessingPhase: { readonly key: "finalize"; readonly label: "Finalizing audio"; readonly detail: "Sealing capture chunks and preparing payload."; } | { readonly key: "transcribe"; readonly label: "Transcribing speech"; readonly detail: "Converting conversation audio into speaker text."; } | { readonly key: "summarize"; readonly label: "Generating summary"; readonly detail: "Extracting decisions, actions, and key points."; } | { readonly key: "publish"; readonly label: "Publishing result"; readonly detail: "Saving your meeting note and opening details."; } | null;
  analyserRef: React.RefObject<AnalyserNode | null>;
  audioInputDevices: MediaDeviceInfo[];
  clearDisplayStream: () => void;
  diagnosticsEnabled: boolean;
  diagnosticsLoading: boolean;
  diagnosticsNote: string | null;
  discardRecoverySession: (sessionId: string) => Promise<void>;
  finalCaptions: string[];
  formatTime: (seconds: number) => string;
  gateSensitivity: number;
  getBadgeClass: (state: "ok" | "warming" | "idle" | "blocked") => "border-emerald-500/40 bg-emerald-500/20 text-emerald-300" | "border-amber-500/40 bg-amber-500/20 text-amber-300" | "border-rose-500/40 bg-rose-500/20 text-rose-300" | "border-slate-500/40 bg-slate-500/20 text-slate-300";
  handleShareMeetingAudio: () => Promise<void>;
  handleUploadAudio: (file: File) => Promise<void>;
  hasSystemDiagnosticsInput: boolean;
  inputSource: string;
  interimCaption: string;
  isOnline: boolean;
  isProcessing: boolean;
  isRecording: boolean;
  latestRecoverySessionId: string | null;
  liveTranscriptSupported: boolean;
  micConfidenceState: "ok" | "warming" | "idle";
  micLevel: number;
  PROCESSING_PHASES: readonly [{ readonly key: "finalize"; readonly label: "Finalizing audio"; readonly detail: "Sealing capture chunks and preparing payload."; }, { readonly key: "transcribe"; readonly label: "Transcribing speech"; readonly detail: "Converting conversation audio into speaker text."; }, { readonly key: "summarize"; readonly label: "Generating summary"; readonly detail: "Extracting decisions, actions, and key points."; }, { readonly key: "publish"; readonly label: "Publishing result"; readonly detail: "Saving your meeting note and opening details."; }];
  processingProgressPercent: number;
  recordingTime: number;
  recoverSession: (sessionId: string) => Promise<void>;
  refreshAudioInputs: () => Promise<void>;
  restoringSessionId: string | null;
  selectedMicDeviceId: string;
  setAccentMode: React.Dispatch<React.SetStateAction<AccentMode>>;
  setGateSensitivity: React.Dispatch<React.SetStateAction<number>>;
  setInputSource: React.Dispatch<React.SetStateAction<string>>;
  setSelectedMicDeviceId: React.Dispatch<React.SetStateAction<string>>;
  shareMeetingAudio: boolean;
  sortedRecoverySessions: string[];
  startDiagnostics: () => Promise<void>;
  startRecording: () => Promise<void>;
  stopDiagnostics: () => void;
  stopRecording: () => Promise<void>;
  systemConfidenceState: "ok" | "warming" | "idle" | "blocked";
  systemLevel: number;
};

export function RecorderView({ accentMode, activeProcessingIndex, activeProcessingPhase, analyserRef, audioInputDevices, clearDisplayStream, diagnosticsEnabled, diagnosticsLoading, diagnosticsNote, discardRecoverySession, finalCaptions, formatTime, gateSensitivity, getBadgeClass, handleShareMeetingAudio, handleUploadAudio, hasSystemDiagnosticsInput, inputSource, interimCaption, isOnline, isProcessing, isRecording, latestRecoverySessionId, liveTranscriptSupported, micConfidenceState, micLevel, PROCESSING_PHASES, processingProgressPercent, recordingTime, recoverSession, refreshAudioInputs, restoringSessionId, selectedMicDeviceId, setAccentMode, setGateSensitivity, setInputSource, setSelectedMicDeviceId, shareMeetingAudio, sortedRecoverySessions, startDiagnostics, startRecording, stopDiagnostics, stopRecording, systemConfidenceState, systemLevel }: RecorderViewProps) {
  return (<div className={`recorder-page ${isRecording ? "is-live" : ""} w-full mx-auto flex flex-col gap-3`}>

    {/* ── TOP BAR: title + state chip ─────────────── */}
    <div className="capture-heading flex items-center justify-between gap-4 px-1">
      <h1 className="font-tech-display text-3xl md:text-4xl font-black tracking-tight leading-none">
        {isRecording ? "Recording" : isProcessing ? "Processing" : "Recording setup"}
      </h1>
      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[9px] font-black uppercase tracking-[0.22em] transition-all duration-300 shrink-0 ${isRecording
        ? "border-red-500/50 bg-red-500/10 text-red-400"
        : isProcessing
          ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
          : "border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-400"
        }`}>
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isRecording ? "bg-red-500 animate-pulse" : isProcessing ? "bg-cyan-400 animate-[spin_1.5s_linear_infinite]" : "bg-emerald-500"}`} />
        {isRecording ? `REC  ${formatTime(recordingTime)}` : isProcessing ? `${activeProcessingPhase?.label || "Processing"}  ${processingProgressPercent}%` : "Ready"}
      </div>
    </div>

    {/* ── Offline banner ─── */}
    {!isOnline && (
      <div className="w-full rounded-2xl bg-orange-500/[0.07] border border-orange-500/30 px-4 py-2.5 flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse shrink-0" />
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-orange-400">
          You are offline. Recordings will auto-transcribe when you reconnect.
        </p>
      </div>
    )}

    {/* ── Crash recovery banner (conditional) ─── */}
    {sortedRecoverySessions.length > 0 && latestRecoverySessionId && (
      <div className="w-full rounded-2xl bg-amber-500/[0.07] border border-amber-500/30 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span>⚠️</span>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-400">
            {sortedRecoverySessions.length} unsaved session{sortedRecoverySessions.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void recoverSession(latestRecoverySessionId)}
            disabled={Boolean(restoringSessionId) || isProcessing}
            className="h-7 px-3 rounded-lg bg-amber-500/80 hover:bg-amber-500 text-white text-[9px] font-black uppercase tracking-[0.16em] transition disabled:opacity-50">
            {restoringSessionId === latestRecoverySessionId ? "↺ Restoring…" : "↺ Recover"}
          </button>
          <button type="button" onClick={() => void discardRecoverySession(latestRecoverySessionId)}
            disabled={Boolean(restoringSessionId) || isProcessing}
            className="h-7 px-3 rounded-lg border border-amber-500/40 text-amber-300 text-[9px] font-black uppercase tracking-[0.14em] hover:bg-amber-500/10 transition disabled:opacity-50">
            Dismiss
          </button>
        </div>
      </div>
    )}

    {/* ── AI processing bar (conditional) ──────── */}
    {isProcessing && activeProcessingPhase && (
      <div className="w-full rounded-2xl bg-slate-950/80 border border-cyan-500/20 px-4 py-3 space-y-2 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-4">
          <span className="font-tech-label text-[9px] font-black uppercase tracking-[0.22em] text-cyan-300">Processing</span>
          <span className="text-[10px] font-black text-cyan-300">{processingProgressPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-violet-600 from-cyan-400 to-violet-500 transition-all duration-500"
            style={{ width: `${processingProgressPercent}%` }} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROCESSING_PHASES.map((phase, idx) => {
            const state = idx < activeProcessingIndex ? "done" : idx === activeProcessingIndex ? "active" : "pending";
            return (
              <span key={phase.key} className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-[0.14em] border ${state === "done" ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" : state === "active" ? "border-cyan-400/40 bg-cyan-500/10 text-cyan-200" : "border-slate-700/40 bg-slate-900/30 text-slate-600"}`}>
                {state === "done" ? "✓ " : state === "active" ? "↻ " : ""}{phase.label}
              </span>
            );
          })}
        </div>
      </div>
    )}

    {/* ── MAIN BODY: 2-column on desktop ───────── */}
    <div className="capture-grid w-full">

      {/* LEFT: Hero stage (record + controls) */}
      <div className="capture-stage premium-recorder-panel relative overflow-hidden rounded-3xl border border-violet-500/[0.07] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] p-5 flex flex-col items-center justify-between gap-4">

        {/* ambient glow while recording */}
        <div className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${isRecording ? "opacity-100" : "opacity-0"}`}>

        </div>

        {isRecording && <div className="capture-timer" role="timer" aria-label="Recording duration">{formatTime(recordingTime)}</div>}
        {/* Record / Stop button */}
        <div className="relative flex items-center justify-center py-2">
          {isRecording ? (
            <div className="relative flex items-center justify-center">
              <NeuralVisualizer analyser={analyserRef.current} />
              <button aria-label="Stop recording" onClick={stopRecording}
                className="absolute inset-0 m-auto w-20 h-20 bg-red-600 hover:bg-red-500 rounded-2xl flex items-center justify-center text-white shadow-[0_0_50px_rgba(220,38,38,0.5)] hover:scale-105 active:scale-95 transition-all duration-200"
                title="Stop recording">
                <StopIcon className="w-6 h-6" /><span className="capture-stop-label">Stop</span>
              </button>
            </div>
          ) : (
            <button aria-label="Start recording" onClick={startRecording} disabled={isProcessing}
              className={`group relative w-32 h-32 md:w-36 md:h-36 rounded-3xl flex flex-col items-center justify-center gap-2 text-white transition-all duration-200 ${isProcessing
                ? "bg-slate-800/60 cursor-not-allowed opacity-50"
                : "bg-violet-600 from-violet-500 via-violet-600 to-purple-700 shadow-[0_0_60px_rgba(99,102,241,0.4)] hover:shadow-[0_0_90px_rgba(99,102,241,0.65)] hover:scale-[1.04] active:scale-95"
                }`}
              title={isProcessing ? "Processing…" : "Start recording"}>
              {!isProcessing && <div className="absolute inset-0 rounded-3xl border-2 border-white/10 pointer-events-none" />}
              <MicIcon className="w-10 h-10 md:w-12 md:h-12 drop-shadow-lg group-hover:scale-110 transition-transform duration-200" />
              <span className="font-tech-label font-black text-[9px] uppercase tracking-[0.28em] text-white/70">Record</span>
            </button>
          )}
        </div>

        {/* Live caption strip — shown only while recording + SpeechRecognition supported */}
        {isRecording && liveTranscriptSupported && (
          <div className="capture-caption w-full rounded-2xl bg-black/30 border border-white/[0.06] px-4 py-3 space-y-1 backdrop-blur-md min-h-[60px] flex flex-col justify-center">
            {/* Previous finalized lines */}
            {finalCaptions.slice(-2).map((line, i) => (
              <p key={i} className="text-[10px] text-slate-500 truncate leading-relaxed">{line}</p>
            ))}
            {/* Interim — current spoken words */}
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              <p className="text-[11px] font-semibold text-slate-700 leading-relaxed truncate">
                {interimCaption || (finalCaptions.length === 0 ? "Listening…" : "")}
              </p>
            </div>
          </div>
        )}

        {/* Share meeting audio */}
        <button
          onClick={() => (shareMeetingAudio ? clearDisplayStream() : void handleShareMeetingAudio())}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${shareMeetingAudio
            ? "bg-sky-500/15 border-sky-400/40 text-sky-300 hover:bg-sky-500/20"
            : "bg-white/[0.04] border-white/10 text-slate-400 hover:border-white/20 hover:text-white"
            }`}>
          <span>{shareMeetingAudio ? "🔊" : "🎧"}</span>
          {shareMeetingAudio ? "Stop sharing" : "Share meeting audio"}
        </button>

        {/* Upload + Transcribe */}
        {!isRecording && (
          <div className="w-full flex items-center gap-2">
            <label className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-white/60 text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${isProcessing ? "opacity-30 pointer-events-none" : "hover:bg-white/[0.09] hover:text-white hover:border-white/20"}`}>
              <FolderIcon className="w-3.5 h-3.5" /><span>Upload</span>
              <input type="file" accept="audio/*,video/*" hidden onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return;
                e.currentTarget.value = ""; await handleUploadAudio(file);
              }} />
            </label>
            <span className="text-slate-600 text-[8px] font-black uppercase tracking-widest shrink-0">or</span>
            <label className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-violet-500/30 bg-violet-500/[0.07] text-violet-300 text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${isProcessing ? "opacity-30 pointer-events-none" : "hover:bg-violet-500/15 hover:text-violet-100 hover:border-violet-400/50"}`}>
              <span>⚡</span><span>Transcribe</span>
              <input type="file" accept="audio/*,video/*" hidden onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return;
                e.currentTarget.value = ""; await handleUploadAudio(file);
              }} />
            </label>
          </div>
        )}
      </div>

      {/* RIGHT: Diagnostics + Settings */}
      <div className="flex flex-col gap-3">

        {/* Diagnostics card */}
        <div className="rounded-3xl bg-slate-950/80 border border-white/[0.07] backdrop-blur-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.05]">
            <div className="flex items-center gap-2">
              <span className="text-sm">🎙️</span>
              <span className="font-tech-label text-[9px] font-black uppercase tracking-[0.26em] text-slate-400">Diagnostics</span>
            </div>
            <button type="button"
              onClick={() => (diagnosticsEnabled ? stopDiagnostics() : void startDiagnostics())}
              disabled={diagnosticsLoading || isRecording || isProcessing}
              className={`h-7 px-3 rounded-lg text-[9px] font-black uppercase tracking-[0.18em] transition-all ${diagnosticsEnabled
                ? "bg-rose-600/80 hover:bg-rose-600 text-white"
                : "bg-violet-600/70 hover:bg-violet-600 text-white"
                } disabled:opacity-40 disabled:cursor-not-allowed`}>
              {diagnosticsLoading ? "…" : diagnosticsEnabled ? "Stop" : "Test mic"}
            </button>
          </div>
          <div className="grid grid-cols-2 divide-x divide-white/[0.05]">
            {/* Mic meter */}
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs">🎤</span>
                  <span className="font-tech-label text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">Mic</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${getBadgeClass(micConfidenceState)}`}>
                    {micConfidenceState === "ok" ? "✓" : micConfidenceState === "warming" ? "↑" : "·"}
                  </span>
                  <span className="text-[10px] font-black text-emerald-400">{Math.round(micLevel * 100)}%</span>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-violet-600 from-emerald-400 to-cyan-400 transition-all duration-150"
                  style={{ width: `${Math.round(micLevel * 100)}%` }} />
              </div>
            </div>
            {/* System meter */}
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs">🖥️</span>
                  <span className="font-tech-label text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">System</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black uppercase ${getBadgeClass(systemConfidenceState)}`}>
                    {systemConfidenceState === "ok" ? "✓" : systemConfidenceState === "warming" ? "↑" : systemConfidenceState === "blocked" ? "✕" : "·"}
                  </span>
                  <span className={`text-[10px] font-black ${hasSystemDiagnosticsInput ? "text-sky-400" : "text-slate-600"}`}>
                    {Math.round(systemLevel * 100)}%
                  </span>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-violet-600 from-sky-400 to-blue-400 transition-all duration-150"
                  style={{ width: `${Math.round(systemLevel * 100)}%` }} />
              </div>
            </div>
          </div>
          {diagnosticsNote && (
            <div className="px-4 py-2 border-t border-white/[0.04]">
              <p className="text-[9px] font-semibold text-slate-500">{diagnosticsNote}</p>
            </div>
          )}
        </div>

        {/* Settings tiles — 2x2 grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Input */}
          <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] px-3 py-2.5 space-y-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="text-xs">🔌</span>
              <label className="text-[8px] font-black uppercase tracking-widest text-slate-500">Input preference</label>
            </div>
            <select aria-label="Input preference" value={inputSource} onChange={(e) => setInputSource(e.target.value)}
              className="w-full bg-slate-900 text-white border-none text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer rounded-md">
              <option className="bg-slate-900">Studio Mic</option>
              <option className="bg-slate-900">System Audio</option>
            </select>
          </div>
          {/* Mic device */}
          <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] px-3 py-2.5 space-y-1.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs">🎙️</span>
                <label className="text-[8px] font-black uppercase tracking-widest text-slate-500">Mic</label>
              </div>
              <button type="button" aria-label="Refresh microphones" onClick={() => void refreshAudioInputs()}
                className="text-[10px] font-black text-violet-400 hover:text-violet-400 transition">↺</button>
            </div>
            <select aria-label="Microphone device" value={selectedMicDeviceId} onChange={(e) => setSelectedMicDeviceId(e.target.value)}
              className="w-full bg-slate-900 text-white border-none text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer truncate rounded-md">
              <option className="bg-slate-900" value="default">Default</option>
              {audioInputDevices.map((device, index) => (
                <option className="bg-slate-900" key={device.deviceId || `mic-${index}`} value={device.deviceId}>
                  {(device.label || `Mic ${index + 1}`).slice(0, 20)}
                </option>
              ))}
            </select>
          </div>
          {/* Accent */}
          <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] px-3 py-2.5 space-y-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <span className="text-xs">🌍</span>
              <label className="text-[8px] font-black uppercase tracking-widest text-slate-500">Accent</label>
            </div>
            <select aria-label="Accent preference" value={accentMode} onChange={(e) => setAccentMode(e.target.value as any)}
              className="w-full bg-slate-900 text-white border-none text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer rounded-md">
              <option className="bg-slate-900" value="standard">Standard</option>
              <option className="bg-slate-900" value="uk">UK English</option>
              <option className="bg-slate-900" value="nigerian">Nigerian Patois</option>
              <option className="bg-slate-900" value="ghanaian">Ghanaian English</option>
              <option className="bg-slate-900" value="southafrican">South African</option>
              <option className="bg-slate-900" value="kenyan">Kenyan / Swahili</option>
            </select>
          </div>
          {/* Gate */}
          <div className="rounded-2xl bg-slate-950/70 border border-white/[0.07] px-3 py-2.5 space-y-1.5 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs">🎚️</span>
                <label className="text-[8px] font-black uppercase tracking-widest text-slate-500">Gate preference</label>
              </div>
              <span className="text-[9px] font-black text-violet-400">{gateSensitivity}%</span>
            </div>
            <input type="range" min="0" max="100" value={gateSensitivity}
              onChange={(e) => setGateSensitivity(parseInt(e.target.value, 10))}
              className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-violet-500" />
          </div>
        </div>
      </div>
    </div>
  </div>);
}
