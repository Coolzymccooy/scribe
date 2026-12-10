import type { AccentMode } from "../types";

import type {
  AnalyticsPayload,
  MeetingNote
} from '../types';

export type AnalyticsViewProps = {
  accentMode: AccentMode;
  analyticsError: string | null;
  analyticsLoading: boolean;
  analyticsMetricList: { key: string; label: string; accent: string; }[];
  analyticsMetrics: AnalyticsPayload | null;
  cloudMeetings: MeetingNote[];
  fetchAnalytics: () => Promise<void>;
  meetings: MeetingNote[];
  personalMeetings: MeetingNote[];
};

export function AnalyticsView({ accentMode, analyticsError, analyticsLoading, analyticsMetricList, analyticsMetrics, cloudMeetings, fetchAnalytics, meetings, personalMeetings }: AnalyticsViewProps) {
  return (<div className="phase2-page max-w-6xl mx-auto space-y-6 md:space-y-8">
    <div className="analytics-overview overflow-hidden rounded-3xl md:rounded-[2.5rem] bg-violet-600 from-slate-900 via-slate-950 to-slate-900 border border-white/10 shadow-[0_55px_110px_-50px_rgba(15,23,42,0.95)] p-5 sm:p-6 md:p-8 space-y-6 md:space-y-7">
      <div className="space-y-2 max-w-2xl">
        <p className="font-tech-label text-[9px] font-black uppercase tracking-[0.3em] text-violet-400">Operational overview</p>
        <h1 className="font-tech-display text-4xl max-[360px]:text-3xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight text-white">Analytics</h1>
        <p className="text-slate-300 text-sm md:text-[15px]">
          Recording lifecycle counts and processing telemetry. Refresh to request the latest server metrics.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:gap-4">
        {[
          { label: "Meetings", value: String(meetings.length), sub: "Loaded recordings" },
          { label: "Needs processing", value: String(personalMeetings.length), sub: "Pending, processing or failed" },
          { label: "Completed", value: String(cloudMeetings.length), sub: "Transcribed" },
          { label: "Accent Mode", value: ({ standard: "Standard", uk: "UK English", nigerian: "Nigerian", ghanaian: "Ghanaian", southafrican: "South African", kenyan: "Kenyan" })[accentMode], sub: "Preference" },
        ].map((summary) => (
          <div
            key={summary.label}
            className="flex flex-col rounded-2xl bg-white/5 border border-white/10 p-4 md:p-5 backdrop-blur-3xl shadow-lg space-y-1.5"
          >
            <p className="font-tech-label text-[8px] md:text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">{summary.label}</p>
            <p style={summary.label === "Accent Mode" ? { fontSize: "18px", lineHeight: 1.4 } : undefined} className="font-tech-display text-2xl md:text-3xl font-black text-white leading-none">{summary.value}</p>
            <p className="font-tech-label text-[9px] md:text-[10px] uppercase tracking-[0.18em] text-slate-400">{summary.sub}</p>
          </div>
        ))}
      </div>
    </div>
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-tech-label text-[9px] font-black uppercase tracking-[0.3em] text-violet-400">Backend telemetry</p>
          <h2 className="font-tech-display text-2xl md:text-3xl font-black text-white">Processing & reminders</h2>
        </div>
        <button
          onClick={() => fetchAnalytics()}
          className="w-full sm:w-auto px-4 py-2 rounded-full border border-violet-500 text-violet-400 font-tech-label text-[9px] font-black uppercase tracking-[0.22em] transition hover:bg-violet-500 hover:text-white"
        >
          Refresh
        </button>
      </div>
      {analyticsLoading ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5 shadow-xl">
          <p className="text-sm font-semibold text-slate-400">Loading backend metrics…</p>
        </div>
      ) : analyticsError ? (
        <div className="rounded-2xl border border-red-400/40 bg-red-500/10 p-4 md:p-5 shadow-xl">
          <p className="text-sm font-semibold text-red-400">Error: {analyticsError}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            {analyticsMetricList.map((metric) => {
              const stats = analyticsMetrics?.endpoints?.[metric.key];
              return (
                <div
                  key={metric.key}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4 md:p-5 shadow-xl space-y-1.5 backdrop-blur-3xl"
                >
                  <p className="font-tech-label text-[8px] md:text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">{metric.label}</p>
                  <p className="font-tech-display text-2xl md:text-3xl font-black text-white leading-none">{stats?.count ?? 0}</p>
                  <p className="font-tech-label text-[9px] md:text-[10px] uppercase tracking-[0.18em] text-slate-400">
                    Avg {stats?.averageDurationMs ?? "—"} ms • {stats?.errors ?? 0} errors
                  </p>
                  <div className="h-1.5 rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full bg-violet-600 ${metric.accent}`}
                      style={{ width: `${Math.min(stats?.errorRate ?? 0, 100)}%` }}
                    />
                  </div>
                  {stats?.lastError && (
                    <p className="font-tech-label text-[8px] uppercase tracking-[0.22em] text-rose-400">Last error logged</p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
            <div className="rounded-2xl border border-white/10 bg-violet-600r from-violet-600/40 to-purple-600/30 p-4 md:p-5 shadow-2xl space-y-1.5">
              <p className="font-tech-label text-[8px] font-black uppercase tracking-[0.24em] text-violet-100">Calendar syncs</p>
              <p className="font-tech-display text-3xl md:text-4xl font-black text-white leading-none">{analyticsMetrics?.autoListen.calendarSyncs ?? 0}</p>
              <p className="font-tech-label text-[9px] uppercase tracking-[0.18em] text-white/70">
                Errors: {analyticsMetrics?.autoListen.calendarErrors ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-violet-600r from-emerald-500/40 to-lime-500/30 p-4 md:p-5 shadow-2xl space-y-1.5">
              <p className="font-tech-label text-[8px] font-black uppercase tracking-[0.24em] text-emerald-100">Auto-record tweaks</p>
              <p className="font-tech-display text-3xl md:text-4xl font-black text-white leading-none">{analyticsMetrics?.autoListen.toggles ?? 0}</p>
              <p className="font-tech-label text-[9px] uppercase tracking-[0.18em] text-white/80">
                Last saved: {analyticsMetrics?.autoListen.lastUpdated ? new Date(analyticsMetrics.autoListen.lastUpdated).toLocaleString() : "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-violet-600r from-slate-800/80 to-slate-900 p-4 md:p-5 shadow-2xl space-y-1.5">
              <p className="font-tech-label text-[8px] font-black uppercase tracking-[0.24em] text-slate-200">Heartbeat</p>
              <p className="font-tech-display text-3xl md:text-4xl font-black text-white leading-none">{analyticsMetrics?.timestamp ? "Live" : "Idle"}</p>
              <p className="font-tech-label text-[9px] uppercase tracking-[0.18em] text-white/70">
                {analyticsMetrics?.timestamp ? new Date(analyticsMetrics.timestamp).toLocaleTimeString() : "No data yet"}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  </div>);
}
