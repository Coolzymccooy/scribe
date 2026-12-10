import React from "react";
import type { MeetingNote } from "../types";

import { pushToNotion, pushToSlack } from "../services/integrationService";

export const IntegrationPanel: React.FC<{ meeting: MeetingNote }> = ({ meeting }) => {
  const [slackOpen, setSlackOpen] = React.useState(false);
  const [notionOpen, setNotionOpen] = React.useState(false);
  const [slackWebhook, setSlackWebhook] = React.useState(() => localStorage.getItem("scribe_slack_webhook") || "");
  const [notionToken, setNotionToken] = React.useState(() => localStorage.getItem("scribe_notion_token") || "");
  const [notionDb, setNotionDb] = React.useState(() => localStorage.getItem("scribe_notion_db") || "");
  const [pushStatus, setPushStatus] = React.useState<string | null>(null);

  const handleSlackPush = async () => {
    if (!slackWebhook) { setPushStatus("Enter a Slack webhook URL first"); return; }
    localStorage.setItem("scribe_slack_webhook", slackWebhook);
    setPushStatus("Pushing to Slack…");
    const res = await pushToSlack(meeting, slackWebhook);
    setPushStatus(res.ok ? "✓ Sent to Slack!" : `✕ ${res.error}`);
    setTimeout(() => setPushStatus(null), 4000);
  };

  const handleNotionPush = async () => {
    if (!notionToken || !notionDb) { setPushStatus("Enter Notion token + database ID"); return; }
    localStorage.setItem("scribe_notion_token", notionToken);
    localStorage.setItem("scribe_notion_db", notionDb);
    setPushStatus("Pushing to Notion…");
    const res = await pushToNotion(meeting, notionToken, notionDb);
    setPushStatus(res.ok ? "✓ Page created!" : `✕ ${res.error}`);
    setTimeout(() => setPushStatus(null), 4000);
  };

  return (
    <div className="rounded-[2.5rem] bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/5 overflow-hidden shadow-lg">
      <p className="px-6 pt-5 pb-2 text-[9px] font-black uppercase tracking-widest text-slate-500">Push to…</p>
      {pushStatus && <p className="px-6 pb-2 text-[10px] font-semibold text-violet-400">{pushStatus}</p>}

      {/* Slack */}
      <button className="w-full px-6 py-3 text-left text-[11px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 hover:text-violet-500 dark:hover:text-white hover:bg-violet-50 dark:hover:bg-white/5 flex items-center justify-between transition-all"
        onClick={() => setSlackOpen(o => !o)}>
        <span>🔔 Slack</span><span className="text-slate-400">{slackOpen ? "▲" : "▼"}</span>
      </button>
      {slackOpen && (
        <div className="px-6 pb-4 space-y-2">
          <input type="url" placeholder="https://hooks.slack.com/…" value={slackWebhook}
            onChange={e => setSlackWebhook(e.target.value)}
            className="w-full text-[10px] bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 outline-none text-slate-700 dark:text-slate-200 placeholder-slate-400" />
          <button onClick={handleSlackPush}
            className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-black uppercase tracking-widest transition-all">
            Send Notes
          </button>
        </div>
      )}

      {/* Notion */}
      <button className="w-full px-6 py-3 text-left text-[11px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 hover:text-violet-500 dark:hover:text-white hover:bg-violet-50 dark:hover:bg-white/5 flex items-center justify-between transition-all"
        onClick={() => setNotionOpen(o => !o)}>
        <span>📝 Notion</span><span className="text-slate-400">{notionOpen ? "▲" : "▼"}</span>
      </button>
      {notionOpen && (
        <div className="px-6 pb-4 space-y-2">
          <input type="password" autoComplete="off" placeholder="Notion integration token" value={notionToken}
            onChange={e => setNotionToken(e.target.value)}
            className="w-full text-[10px] bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 outline-none text-slate-700 dark:text-slate-200 placeholder-slate-400" />
          <input type="text" placeholder="Database ID (from Notion URL)" value={notionDb}
            onChange={e => setNotionDb(e.target.value)}
            className="w-full text-[10px] bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 outline-none text-slate-700 dark:text-slate-200 placeholder-slate-400" />
          <button onClick={handleNotionPush}
            className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-black uppercase tracking-widest transition-all">
            Create Page
          </button>
        </div>
      )}
      <div className="h-2" />
    </div>
  );
};
