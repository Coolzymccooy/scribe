import React from "react";
import type { AccentMode } from "../types";

export type SettingsViewProps = {
  accentMode: AccentMode;
  autoListenEnabled: boolean;
  autoListenLeadMinutes: number;
  gateSensitivity: number;
  loadUpcomingEvents: () => Promise<void>;
  setAccentMode: React.Dispatch<React.SetStateAction<AccentMode>>;
  setAutoListenEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  setAutoListenLeadMinutes: React.Dispatch<React.SetStateAction<number>>;
  setGateSensitivity: React.Dispatch<React.SetStateAction<number>>;
  showToast: (message: string, type?: "success" | "info") => void;
};

export function SettingsView({ accentMode, autoListenEnabled, autoListenLeadMinutes, gateSensitivity, loadUpcomingEvents, setAccentMode, setAutoListenEnabled, setAutoListenLeadMinutes, setGateSensitivity, showToast }: SettingsViewProps) {
  return (<div className="phase2-page max-w-4xl mx-auto space-y-10 max-[360px]:space-y-6">
    <header className="space-y-3">
      <h1 className="font-tech-display text-5xl max-[360px]:text-3xl md:text-7xl font-black tracking-tighter uppercase">Settings</h1>
      <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Preferences & local reset.</p>
    </header>

    <div className="p-8 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 space-y-8 max-[360px]:space-y-5 shadow-xl">
      <div className="space-y-4">
        <h3 className="text-[10px] font-black uppercase text-violet-400 tracking-widest border-b border-slate-200 dark:border-white/5 pb-3">
          Recording Defaults
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest ml-4">Accent</label>
            <select
              value={accentMode}
              onChange={(e) => setAccentMode(e.target.value as any)}
              className="w-full bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white border-none rounded-2xl p-4 text-[11px] font-black uppercase tracking-widest outline-none focus:ring-1 ring-violet-500"
            >
              <option value="standard">Standard</option>
              <option value="uk">UK English</option>
              <option value="nigerian">Nigerian Patois</option>
              <option value="ghanaian">Ghanaian English</option>
              <option value="southafrican">South African</option>
              <option value="kenyan">Kenyan / Swahili</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest ml-4">
              Gate preference (not applied to audio): {gateSensitivity}%
            </label>
            <div className="pt-3">
              <input
                type="range"
                min="0"
                max="100"
                value={gateSensitivity}
                onChange={(e) => setGateSensitivity(parseInt(e.target.value, 10))}
                className="w-full h-1 bg-slate-300 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-[10px] font-black uppercase text-violet-400 tracking-widest border-b border-slate-200 dark:border-white/5 pb-3">
          Auto-Record
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-5 rounded-[2rem] bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
            <div className="flex items-start justify-between gap-6">
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Enable</p>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Show a banner shortly before a scheduled meeting starts.
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
                  MVP: this doesn’t auto-capture system audio. It prompts you to start recording (one click).
                </p>
              </div>

              <button
                onClick={() => setAutoListenEnabled((v) => !v)}
                aria-label="Calendar recording reminders"
                className={`settings-reminder-toggle w-14 h-8 rounded-full border transition-all relative ${autoListenEnabled
                  ? "bg-violet-600 border-violet-500"
                  : "bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/10"
                  }`}
                aria-pressed={autoListenEnabled}
              >
                <span
                  className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${autoListenEnabled ? "translate-x-6" : "translate-x-0"
                    }`}
                />
              </button>
            </div>
          </div>

          <div className="p-5 rounded-[2rem] bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Lead time</p>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {autoListenLeadMinutes} min
              </span>
              <button
                onClick={() => {
                  if (!autoListenEnabled) setAutoListenEnabled(true);
                  void loadUpcomingEvents();
                  showToast("Syncing calendar…", "info");
                }}
                className="px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                Sync Now
              </button>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={autoListenLeadMinutes}
              onChange={(e) => setAutoListenLeadMinutes(parseInt(e.target.value, 10))}
              className="w-full h-1 bg-slate-300 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-500"
            />
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              We’ll nudge you when a meeting starts soon.
            </p>
          </div>
        </div>
      </div>

      <div className="pt-2 flex flex-col sm:flex-row justify-end gap-4">
        <button
          onClick={() => {
            if (!window.confirm("Reset this browser’s local preferences and meeting metadata? This does not delete IndexedDB audio or cloud recordings.")) return;
            localStorage.clear();
            window.location.reload();
          }}
          className="px-7 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest text-red-600 border border-red-200 hover:bg-red-50 dark:hover:bg-red-500/10"
        >
          Factory Reset
        </button>

        <button
          onClick={() => showToast("Preferences applied for this session. Calendar reminders are saved automatically.", "info")}
          className="bg-violet-600 text-white px-10 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:bg-violet-700"
        >
          Apply preferences
        </button>
      </div>
    </div>
  </div>);
}
