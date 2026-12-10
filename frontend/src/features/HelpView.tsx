import React from "react";

export type HelpViewProps = {
  HELP_ARTICLES: Record<string, { title: string; content: string; }>;
  setActiveArticle: React.Dispatch<React.SetStateAction<{ title: string; content: string; } | null>>;
  setIsSupportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  Tooltip: React.FC<{ text: string; position?: "top" | "bottom"; }>;
};

export function HelpView({ HELP_ARTICLES, setActiveArticle, setIsSupportOpen, Tooltip }: HelpViewProps) {
  return (<div className="phase2-page max-w-7xl mx-auto space-y-10 max-[360px]:space-y-6">
    <header className="space-y-3">
      <h1 className="font-tech-display text-5xl max-[360px]:text-3xl md:text-7xl font-black tracking-tighter">Help & support</h1>
      <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Knowledge base & assistance.</p>
    </header>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {[
        { id: "p1", title: "Storage & privacy", items: ["How does IndexedDB work?", "Data encryption methods", "Exporting my audio"], icon: "🛡️" },
        { id: "p2", title: "Recording & language", items: ["Tuning accent sensitivity", "Nigerian Patois tips", "UK Dialect optimization"], icon: "🎙️" },
        { id: "p3", title: "Cloud Sync", items: ["Data encryption methods", "Exporting my audio", "How does IndexedDB work?"], icon: "☁️" },
      ].map((cat) => (
        <div
          key={cat.id}
          className="p-8 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 space-y-6 max-[360px]:space-y-4 shadow-lg"
        >
          <div className="text-3xl">{cat.icon}</div>
          <h3 className="text-lg font-black">{cat.title}</h3>

          <ul className="space-y-3">
            {cat.items.map((item) => (
              <li key={item}><button type="button"
                onClick={() => setActiveArticle(HELP_ARTICLES[item] || null)}
                className="group relative text-slate-500 dark:text-slate-400 font-bold hover:text-violet-500 dark:hover:text-violet-400 transition-colors cursor-pointer text-sm flex items-center"
              >
                <span className="mr-3 text-violet-400">→</span>
                {item}
                <Tooltip text="Read" />
              </button></li>
            ))}
          </ul>
        </div>
      ))}
    </div>

    <div className="help-support-panel p-10 max-[360px]:p-5 md:p-12 rounded-[3rem] max-[360px]:rounded-2xl bg-violet-600 flex flex-col md:flex-row items-center justify-between gap-8 max-[360px]:gap-4 text-white shadow-2xl">
      <div className="space-y-3 max-w-lg text-center md:text-left">
        <h2 className="font-tech-display text-3xl max-[360px]:text-2xl md:text-4xl font-black tracking-tighter">App support</h2>
        <p className="text-base font-bold opacity-80">Ask anything about the app and workflow.</p>
      </div>
      <button
        onClick={() => setIsSupportOpen(true)}
        className="bg-white text-violet-500 px-8 max-[360px]:px-5 py-4 max-[360px]:py-3 rounded-full font-black text-base max-[360px]:text-sm shadow-2xl hover:scale-105 active:scale-95 transition-all"
      >
        Open app support
      </button>
    </div>
  </div>);
}
