import React from "react";

export type IntegrationsViewProps = {
  calendarProviders: { id: string; name: string; icon: string; description: string; connected: boolean; }[];
  integrations: { id: string; name: string; icon: string; connected: boolean; }[];
  setIntegrations: React.Dispatch<React.SetStateAction<{ id: string; name: string; icon: string; connected: boolean; }[]>>;
  showToast: (message: string, type?: "success" | "info") => void;
  startOAuth: (provider: "google" | "microsoft") => Promise<void>;
  Tooltip: React.FC<{ text: string; position?: "top" | "bottom"; }>;
};

export function IntegrationsView({ calendarProviders, integrations, setIntegrations, showToast, startOAuth, Tooltip }: IntegrationsViewProps) {
  return (<div className="phase2-page max-w-5xl mx-auto space-y-6 md:space-y-8">
    <header className="space-y-2">
      <h1 className="font-tech-display text-4xl max-[360px]:text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight leading-[0.95] uppercase">Integrations</h1>
      <p className="font-tech-label text-slate-500 font-black uppercase tracking-[0.2em] text-[10px]">
        Bridge your notes to your workflow.
      </p>
    </header>

    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-col gap-1">
        <p className="font-tech-label text-[9px] font-black uppercase tracking-[0.32em] text-violet-400">Calendar connectors</p>
        <p className="text-sm md:text-[15px] text-slate-300 font-semibold max-w-3xl">
          Keep Auto-Record armed by authorizing Google or Microsoft calendars. We only read upcoming meetings.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
        {calendarProviders.map((provider) => (
          <div
            key={provider.id}
            className="p-5 md:p-6 rounded-3xl bg-slate-950/95 border border-white/10 shadow-[0_30px_60px_-35px_rgba(0,0,0,0.9)] space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="text-2xl">{provider.icon}</div>
                  <h3 className="font-tech-display text-lg md:text-xl font-black text-white">{provider.name}</h3>
                </div>
                <span
                  className={`font-tech-label text-[8px] font-black uppercase tracking-[0.28em] ${provider.connected ? "text-emerald-400" : "text-slate-500"
                    }`}
                >
                  {provider.connected ? "Connected" : "Disconnected"}
                </span>
              </div>
              <p className="text-slate-300 text-sm font-semibold leading-relaxed">
                {provider.description}
              </p>
            </div>

            <button
              onClick={() => startOAuth(provider.id as "google" | "microsoft")}
              className={`w-full py-3 rounded-xl font-tech-label font-black text-[10px] uppercase tracking-[0.2em] transition-all ${provider.connected
                ? "bg-violet-600 from-slate-800 to-slate-950 text-white shadow-lg"
                : "bg-violet-600 from-violet-500 to-purple-500 text-white shadow-xl hover:from-violet-600 hover:to-purple-600"
                }`}
            >
              {provider.connected ? "Refresh connection" : "Connect"}
            </button>
          </div>
        ))}
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
      {integrations.map((int) => (
        <div
          key={int.id}
          className="p-5 md:p-6 rounded-3xl bg-slate-950/95 border border-white/10 shadow-[0_35px_70px_-40px_rgba(0,0,0,0.9)] space-y-4 relative group"
        >
          <div className="flex justify-between items-center">
            <div className="text-2xl">{int.icon}</div>
            <span className="font-tech-label px-3 py-1 rounded-full text-xs text-slate-500">
              {int.id === 'slack' || int.id === 'notion' ? 'Per-meeting export' : 'Not available'}
            </span>
          </div>

          <h3 className="font-tech-display text-xl font-black text-white">{int.name}</h3>
          <p className="text-slate-300 font-semibold text-sm leading-relaxed">
            {int.id === 'slack' || int.id === 'notion' ? 'Open a meeting to push its notes using your own setup.' : 'No account connection is implemented for this provider.'}
          </p>

          <button
            disabled={int.id !== 'slack' && int.id !== 'notion'}
            onClick={() => showToast('Open a meeting, then use Push to Slack or Notion. Credentials are saved in this browser.', 'info')}
            className={`w-full py-3 rounded-xl font-tech-label font-black text-[10px] uppercase tracking-[0.2em] transition-all ${int.connected
              ? "bg-slate-900 text-white shadow-lg border border-white/10"
              : "bg-violet-600 from-violet-500 to-purple-500 text-white shadow-xl hover:from-violet-600 hover:to-purple-600"
              }`}
          >
            {int.id === 'slack' || int.id === 'notion' ? 'Setup guidance' : 'Not available'}
          </button>

          <Tooltip text={`Manage ${int.name}`} />
        </div>
      ))}
    </div>
  </div>);
}
