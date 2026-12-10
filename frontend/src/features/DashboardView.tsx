import React from "react";

import type {
  MeetingNote,
  TeamMeeting,
  ViewState
} from '../types';

import {
  MicIcon,
  PlayIcon
} from "../components/Icons";

import { effectiveStatus } from "../services/retryPolicy";

export type DashboardViewProps = {
  cloudMeetings: MeetingNote[];
  filteredTeamFeed: TeamMeeting[];
  formatDurationHMS: (seconds: number) => string;
  formatRecordedAt: (iso?: string) => string;
  formatTime: (seconds: number) => string;
  isOnline: boolean;
  personalMeetings: MeetingNote[];
  retryRecording: (meeting: MeetingNote) => Promise<void>;
  setEnterpriseDetail: React.Dispatch<React.SetStateAction<TeamMeeting | null>>;
  setMeetings: React.Dispatch<React.SetStateAction<MeetingNote[]>>;
  setSelectedMeetingId: React.Dispatch<React.SetStateAction<string | null>>;
  setTeamFeedDateRange: React.Dispatch<React.SetStateAction<"all" | "today" | "week" | "month">>;
  setTeamFeedFilter: React.Dispatch<React.SetStateAction<string>>;
  setView: React.Dispatch<React.SetStateAction<ViewState>>;
  setWorkspaceTab: React.Dispatch<React.SetStateAction<"personal" | "enterprise" | "cloud">>;
  showToast: (message: string, type?: "success" | "info") => void;
  syncToCloud: (meetingId: string) => Promise<void>;
  teamFeedDateRange: "all" | "today" | "week" | "month";
  teamFeedFilter: string;
  teamFeedMeetings: TeamMeeting[];
  Tooltip: React.FC<{ text: string; position?: "top" | "bottom"; }>;
  workspaceTab: "personal" | "enterprise" | "cloud";
};

export function DashboardView({ cloudMeetings, filteredTeamFeed, formatDurationHMS, formatRecordedAt, formatTime, isOnline, personalMeetings, retryRecording, setEnterpriseDetail, setMeetings, setSelectedMeetingId, setTeamFeedDateRange, setTeamFeedFilter, setView, setWorkspaceTab, showToast, syncToCloud, teamFeedDateRange, teamFeedFilter, teamFeedMeetings, Tooltip, workspaceTab }: DashboardViewProps) {
  return (<div className="max-w-7xl mx-auto space-y-10 max-[360px]:space-y-6">
    <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
      <div className="space-y-2 text-left">
        <h1 className="font-tech-display text-4xl max-[360px]:text-3xl sm:text-5xl md:text-7xl font-black tracking-tighter">Library</h1>
        <div className="flex items-center justify-start gap-3 text-[10px] font-black uppercase tracking-[0.2em] text-violet-400">
          <div className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse"></div>
          <span>Local save, cloud upload and processing are separate</span>
        </div>
      </div>

      <div className="group relative w-full sm:w-auto">
        <button
          onClick={() => setView("recorder")}
          className="bg-violet-600 from-violet-600 to-indigo-600 text-white px-8 max-[360px]:px-5 py-4 max-[360px]:py-3 rounded-2xl font-black text-xs max-[360px]:text-[10px] uppercase tracking-widest shadow-[0_12px_32px_-8px_rgba(124,58,237,0.5)] hover:shadow-[0_16px_40px_-8px_rgba(124,58,237,0.6)] hover:scale-[1.02] transition-all flex items-center justify-center gap-3 w-full"
        >
          <MicIcon className="w-4 h-4" />
          <span>New Recording</span>
        </button>
        <Tooltip text="Record a new session" />
      </div>
    </header>

    <nav className="flex flex-col sm:flex-row gap-2 sm:gap-0 sm:space-x-8 border-b-0 sm:border-b border-slate-200 dark:border-white/5 overflow-x-auto pb-1 mt-4 sm:mt-0">
      <button
        aria-pressed={workspaceTab === "personal"} onClick={() => setWorkspaceTab("personal")}
        className={`p-3 sm:p-0 sm:pb-4 text-left sm:text-center rounded-xl sm:rounded-none text-[10px] sm:text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap flex items-center justify-between sm:block ${workspaceTab === "personal"
          ? "text-violet-400 sm:border-b-2 border-violet-500 bg-violet-500/10 sm:bg-transparent"
          : "text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100/50 dark:bg-white/5 sm:bg-transparent"
          }`}
      >
        <span>Needs processing</span>
        {workspaceTab === "personal" && <span aria-hidden="true" className="sm:hidden text-violet-400 tracking-[0.2em] text-[8px]">ACTIVE</span>}
      </button>
      <button
        aria-pressed={workspaceTab === "cloud"} onClick={() => setWorkspaceTab("cloud")}
        className={`p-3 sm:p-0 sm:pb-4 text-left sm:text-center rounded-xl sm:rounded-none text-[10px] sm:text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap flex items-center justify-between sm:block ${workspaceTab === "cloud"
          ? "text-violet-400 sm:border-b-2 border-violet-500 bg-violet-500/10 sm:bg-transparent"
          : "text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100/50 dark:bg-white/5 sm:bg-transparent"
          }`}
      >
        <span>Completed</span>
        {workspaceTab === "cloud" && <span aria-hidden="true" className="sm:hidden text-violet-400 tracking-[0.2em] text-[8px]">ACTIVE</span>}
      </button>
      <button
        aria-pressed={workspaceTab === "enterprise"} onClick={() => setWorkspaceTab("enterprise")}
        className={`p-3 sm:p-0 sm:pb-4 text-left sm:text-center rounded-xl sm:rounded-none text-[10px] sm:text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap flex items-center justify-between sm:block ${workspaceTab === "enterprise"
          ? "text-violet-400 sm:border-b-2 border-violet-500 bg-violet-500/10 sm:bg-transparent"
          : "text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100/50 dark:bg-white/5 sm:bg-transparent"
          }`}
      >
        <span>Team Feed</span>
        {workspaceTab === "enterprise" && <span aria-hidden="true" className="sm:hidden text-violet-400 tracking-[0.2em] text-[8px]">ACTIVE</span>}
      </button>
    </nav>

    <div className="premium-library-grid">
      {workspaceTab === "personal" &&
        (personalMeetings.length ? (
          personalMeetings.map((m) => (
            <div
              key={m.id}
              role="group"
              aria-label={m.title}
              tabIndex={0}
              onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSelectedMeetingId(m.id); setView("details"); } }}
              onClick={() => {
                setSelectedMeetingId(m.id);
                setView("details");
              }}
              className="premium-library-row p-7 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 hover:border-violet-500/50 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-all cursor-pointer shadow-xl relative group"
            >
              <div className="flex justify-between items-start mb-5">
                <span className="px-3 py-1.5 bg-violet-600/10 text-violet-400 border border-violet-500/20 rounded-xl text-[8px] font-black uppercase tracking-widest">
                  {m.type}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMeetings(prev => prev.map(p => p.id === m.id ? { ...p, starred: !p.starred } : p));
                    }}
                    className={`text-lg leading-none transition-transform hover:scale-125 ${m.starred ? 'text-amber-400' : 'text-slate-400 opacity-40 hover:opacity-100'}`}
                    aria-label={m.starred ? 'Unpin recording' : 'Pin recording'}
                    aria-pressed={Boolean(m.starred)}
                    title={m.starred ? 'Unpin recording' : 'Pin recording'}
                  >
                    {m.starred ? '★' : '☆'}
                  </button>
                  <span className={`text-[9px] font-black uppercase tracking-widest ${effectiveStatus(m) === 'failed' ? 'text-red-500 animate-pulse' : effectiveStatus(m) === 'processing' ? 'text-violet-400 animate-pulse' : effectiveStatus(m) === 'pending' ? 'text-amber-500 animate-pulse' : 'text-slate-500'}`}>
                    {effectiveStatus(m) === 'failed' ? 'FAILED' : effectiveStatus(m) === 'processing' ? 'TRANSCRIBING' : effectiveStatus(m) === 'pending' ? 'PENDING' : (m.audioUploaded || m.syncStatus === 'cloud') ? 'SYNCED' : 'LOCAL'}
                  </span>
                </div>
              </div>

              <h3 className="text-lg md:text-xl font-black line-clamp-2 leading-tight">{m.title}</h3>

              <div className="mt-3 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                <span>{formatRecordedAt(m.date)}</span>
                <span>{formatDurationHMS(m.duration)}</span>
              </div>

              <div className="mt-7 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-500 border-t border-slate-200 dark:border-white/5 pt-5">
                <div className="flex items-center">
                  <PlayIcon className="mr-3 w-4 h-4 text-violet-500" />
                  {formatTime(m.duration)}
                </div>
                {effectiveStatus(m) === "failed" ? (
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (!isOnline) {
                        showToast("You're offline. It will retry automatically when you reconnect.", "info");
                        return;
                      }
                      showToast("Retrying transcription…", "info");
                      try {
                        await retryRecording(m);
                      } catch {
                        showToast("Retry failed — recording is still saved and will keep retrying.", "info");
                      }
                    }}
                    className="px-3 py-1.5 bg-red-500 rounded-xl text-white text-[9px] font-black uppercase tracking-widest hover:bg-red-600 shadow-md transition-colors"
                    title={m.lastError || "Transcription failed"}
                  >
                    Retry
                  </button>
                ) : effectiveStatus(m) === "processing" ? (
                  <span className="flex items-center gap-2 text-violet-400">
                    <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    Transcribing…
                  </span>
                ) : effectiveStatus(m) === "pending" ? (
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (!isOnline) {
                        showToast("You're offline. It will transcribe automatically when you reconnect.", "info");
                        return;
                      }
                      showToast("Transcribing…", "info");
                      try {
                        await retryRecording(m);
                      } catch {
                        showToast("Couldn't transcribe yet — recording saved, will retry.", "info");
                      }
                    }}
                    className="px-3 py-1.5 bg-violet-500 rounded-xl text-white text-[9px] font-black uppercase tracking-widest hover:bg-violet-600 shadow-md transition-colors"
                  >
                    Transcribe
                  </button>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      syncToCloud(m.id);
                    }}
                    className="p-2 hover:text-violet-400 flex items-center gap-2"
                  >
                    {m.syncStatus === "syncing" ? (
                      <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <span className="opacity-60 hover:opacity-100 transition-opacity">☁️ Sync</span>
                    )}
                  </button>
                )}
              </div>

              <Tooltip text="Open meeting" />
            </div>
          ))
        ) : (
          <div className="col-span-full py-16 text-center opacity-50">
            <p className="font-black uppercase tracking-[0.3em] text-xs">No recordings need processing.</p>
          </div>
        ))}

      {workspaceTab === "cloud" &&
        (cloudMeetings.length ? (
          cloudMeetings.map((m) => (
            <div
              key={m.id}
              role="group"
              aria-label={m.title}
              tabIndex={0}
              onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSelectedMeetingId(m.id); setView("details"); } }}
              onClick={() => {
                setSelectedMeetingId(m.id);
                setView("details");
              }}
              className="premium-library-row p-7 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-violet-600/5 border border-violet-500/30 hover:bg-violet-600/10 transition-all cursor-pointer shadow-2xl relative group"
            >
              <div className="flex justify-between items-start mb-5">
                <span className="px-3 py-1.5 bg-violet-600/10 text-violet-400 border border-violet-500/20 rounded-xl text-[8px] font-black uppercase tracking-widest">
                  {m.type}
                </span>
                <span className="text-violet-400 dark:text-violet-400 text-[9px] font-black uppercase tracking-widest">
                  COMPLETED
                </span>
              </div>

              <h3 className="text-lg md:text-xl font-black text-violet-900 dark:text-violet-100 line-clamp-2 leading-tight">
                {m.title}
              </h3>

              <div className="mt-3 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-violet-400/70">
                <span>{formatRecordedAt(m.date)}</span>
                <span>{formatDurationHMS(m.duration)}</span>
              </div>

              <div className="mt-7 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-violet-400/70 border-t border-slate-200 dark:border-white/5 pt-5">
                <div className="flex items-center">
                  <PlayIcon className="mr-3 w-4 h-4 text-violet-500" />
                  {formatTime(m.duration)}
                </div>
                <span className="flex items-center gap-2">
                  <span>☁️</span> <span>{m.audioUploaded ? "Audio uploaded" : "Upload not confirmed"}</span>
                </span>
              </div>

              <Tooltip text="Open cloud meeting" />
            </div>
          ))
        ) : (
          <div className="col-span-full py-16 text-center opacity-50">
            <p className="font-black uppercase tracking-[0.3em] text-xs">Completed is empty.</p>
          </div>
        ))}

      {workspaceTab === "enterprise" && (
        <>
          {/* Filter bar */}
          <div className="col-span-full flex flex-wrap gap-3 items-center mb-2">
            <input
              type="text"
              placeholder="Search team feed..."
              value={teamFeedFilter}
              onChange={(e) => setTeamFeedFilter(e.target.value)}
              className="flex-1 min-w-[180px] h-9 px-4 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-[11px] font-bold placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
            {(["all", "today", "week", "month"] as const).map((range) => (
              <button
                key={range}
                onClick={() => setTeamFeedDateRange(range)}
                className={`h-9 px-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border ${teamFeedDateRange === range
                  ? "bg-violet-600 text-white border-violet-600"
                  : "bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-500 hover:text-violet-400"
                  }`}
              >
                {range === "all" ? "All" : range === "today" ? "Today" : range === "week" ? "This Week" : "This Month"}
              </button>
            ))}
          </div>

          {/* Team insights bar */}
          {teamFeedMeetings.length > 0 && (
            <div className="col-span-full grid grid-cols-3 gap-3 mb-2">
              <div className="p-4 rounded-2xl bg-violet-600/5 border border-violet-500/10 text-center">
                <p className="text-2xl font-black text-violet-400">{teamFeedMeetings.length}</p>
                <p className="text-[8px] font-black uppercase tracking-widest text-slate-500 mt-1">Total Meetings</p>
              </div>
              <div className="p-4 rounded-2xl bg-violet-600/5 border border-violet-500/10 text-center">
                <p className="text-2xl font-black text-violet-400">
                  {teamFeedMeetings.filter((m) => {
                    const d = new Date(m.date);
                    const now = new Date();
                    const weekAgo = new Date();
                    weekAgo.setDate(now.getDate() - 7);
                    return d >= weekAgo;
                  }).length}
                </p>
                <p className="text-[8px] font-black uppercase tracking-widest text-slate-500 mt-1">This Week</p>
              </div>
              <div className="p-4 rounded-2xl bg-violet-600/5 border border-violet-500/10 text-center">
                <p className="text-2xl font-black text-violet-400">
                  {Math.round(teamFeedMeetings.reduce((a, m) => a + m.duration, 0) / 60)}m
                </p>
                <p className="text-[8px] font-black uppercase tracking-widest text-slate-500 mt-1">Total Duration</p>
              </div>
            </div>
          )}

          {/* Meeting cards */}
          {filteredTeamFeed.length > 0 ? (
            filteredTeamFeed.map((m) => (
              <div
                key={m.id}
                onClick={() => setEnterpriseDetail(m)}
                className="p-7 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-white/[0.02] border border-slate-200 dark:border-white/5 flex flex-col justify-between h-60 max-[360px]:h-52 transition-all hover:bg-slate-50 dark:hover:bg-white/[0.05] cursor-pointer group shadow-lg relative"
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-start">
                    <span className="px-3 py-1 bg-violet-600/10 text-violet-400 border border-violet-500/20 rounded-lg text-[9px] font-black uppercase tracking-widest">
                      {m.type}
                    </span>
                    <span className="text-slate-400 dark:text-slate-600 text-[9px] font-black uppercase tracking-widest">
                      {formatRecordedAt(m.date)}
                    </span>
                  </div>
                  <h3 className="text-lg md:text-xl font-black group-hover:text-violet-400 transition-colors leading-tight line-clamp-2">
                    {m.title}
                  </h3>
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                    {m.sharedBy ? `Shared by ${m.sharedBy.slice(0, 8)}...` : ""}
                  </p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-[10px] font-black uppercase tracking-widest text-violet-400/80">
                      <div className="w-1.5 h-1.5 rounded-full bg-violet-500 mr-2 animate-pulse" />
                      {m.teamStatus || (m.transcript?.length ? "Transcribed" : "Recorded")}
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      {formatTime(m.duration)}
                    </span>
                  </div>
                </div>
                <Tooltip text="View details" />
              </div>
            ))
          ) : (
            <div className="col-span-full py-16 text-center opacity-50">
              <p className="font-black uppercase tracking-[0.3em] text-xs">
                {teamFeedMeetings.length === 0
                  ? "No team meetings yet. Share recordings from your Team Workspace."
                  : "No meetings match your filters."}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  </div>);
}
