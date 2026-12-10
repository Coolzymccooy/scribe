import { AnalyticsView } from './features/AnalyticsView';
import { DashboardView } from './features/DashboardView';
import { DetailsView } from './features/DetailsView';
import { HelpView } from './features/HelpView';
import { HomeView } from "./features/HomeView";
import { IntegrationsView } from './features/IntegrationsView';
import { RecorderView } from './features/RecorderView';
import { SettingsView } from './features/SettingsView';
import { TeamWorkspaceView } from './features/TeamWorkspaceView';
import { FeatureDialog } from "./shell/FeatureDialog";
import { Layout } from "./shell/Layout";
import type { AccentMode } from "./types";
// src/App.tsx
import React,{ useCallback,useEffect,useMemo,useRef,useState } from "react";


import type {
AISummary,
AnalyticsPayload,
CalendarEvent,
ChatMessage,
MeetingNote,
TeamMeeting,
Theme,
TranscriptSegment,
ViewState,
} from './types';
import { MeetingType } from './types'; // <-- value import (enum used at runtime)


import {
askSupport,
generateAudioRecap,
getProcessingJob,
startProcessingJob,
type ProcessingJob
} from "./services/apiService";

import {
subscribeToOrgMeetings
} from "./services/teamService";


import { useConnectivityMonitor } from "./hooks/useConnectivityMonitor";
import {
batchSaveMeetingsToCloud,
claimRecording,
fetchMeetingsFromCloud,
getAudioFromCloud,
getTranscriptFromCloud,
mergeMeetings,
patchMeetingInCloud,
refreshClaim,
saveAudioToCloud,
saveMeetingToCloud,
saveTranscriptToCloud,
subscribeToUserMeetings,
} from "./services/cloudSyncService";
import { getDeviceId } from "./services/deviceId";
import { effectiveStatus,isRetryableNow } from "./services/retryPolicy";
import {
appendAudioChunk,
clearAudioChunks,
getAudioBlob,
getAudioChunks,
getRecapAudio,
getTranscriptLocal,
listUnfinishedSessions,
saveAudioBlob,
saveRecapAudio,
saveTranscriptLocal
} from "./services/storageService";

/** -----------------------------
 * Small UI helpers
 * ------------------------------ */

const Tooltip: React.FC<{ text: string; position?: "top" | "bottom" }> = ({
  text,
  position = "top",
}) => (
  <span
    className={`pointer-events-none absolute z-50 opacity-0 group-hover:opacity-100 transition-opacity duration-200
      ${position === "top" ? "-top-8" : "top-10"} left-1/2 -translate-x-1/2
      whitespace-nowrap bg-slate-900/95 text-slate-100 text-xs font-medium tracking-normal px-2.5 py-1 rounded-md shadow-lg`}
  >
    {text}
  </span>
);

const formatTime = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  if (hrs > 0) return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

const formatDurationHMS = (seconds: number) => formatTime(seconds);

const parseRecoverySessionTimestamp = (sessionId: string): number => {
  const match = sessionId.match(/session_(\d+)/);
  if (!match) return 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : 0;
};

// ── Team Workspace View ──────────────────────────────────────────────────
// ── Integration push panel (Slack + Notion) ─────────────────────────
const formatRecordedAt = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Example: 17 Jan 2026 • 12:24
  const datePart = new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${datePart} • ${timePart}`;
};

const normalizeMimeType = (file: File) => {
  const name = (file.name || "").toLowerCase();
  const t = (file.type || "").toLowerCase();

  if (t === "audio/x-m4a" || name.endsWith(".m4a")) return "audio/mp4";
  if (name.endsWith(".mp3")) return "audio/mpeg";
  if (name.endsWith(".wav")) return "audio/wav";
  if (name.endsWith(".webm")) return "audio/webm";
  if (name.endsWith(".ogg")) return "audio/ogg";
  if (name.endsWith(".mp4")) return "video/mp4";

  if (t) return t;
  return "audio/mpeg";
};

const normalizeMimeTypeForTranscription = (mimeType: string) => {
  const base = String(mimeType || "").toLowerCase().split(";")[0].trim();
  if (!base) return "audio/webm";
  if (base === "audio/x-m4a") return "audio/mp4";
  if (base === "audio/mp3") return "audio/mpeg";
  if (base === "video/webm") return "audio/webm";
  return base;
};

const MAX_AUDIO_DURATION_SECONDS = 90 * 60;

const decodeBase64ToUint8 = (base64: string) => {
  const binary = atob(base64);
  const buffer = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    buffer[i] = binary.charCodeAt(i);
  }
  return buffer;
};

const buildWavBlob = (pcmBytes: Uint8Array, sampleRate = 24000) => {
  const buffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  new Uint8Array(buffer, 44).set(pcmBytes);

  return new Blob([buffer], { type: "audio/wav" });
};

const cleanupRecapUrl = (url: string | null) => {
  if (url) {
    URL.revokeObjectURL(url);
  }
};

const getMediaDuration = (file: File): Promise<number | null> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const media =
      file.type.startsWith("video") || file.type.startsWith("audio")
        ? file.type.startsWith("video")
          ? document.createElement("video")
          : document.createElement("audio")
        : document.createElement("video");

    const cleanup = () => {
      URL.revokeObjectURL(url);
      media.src = "";
    };

    media.preload = "metadata";
    media.onloadedmetadata = () => {
      const duration = Number.isFinite(media.duration) ? media.duration : null;
      cleanup();
      resolve(duration);
    };
    media.onerror = () => {
      cleanup();
      resolve(null);
    };
    media.src = url;
  });

const normalizeTranscript = (raw: any): TranscriptSegment[] => {
  // Backend may return a string transcript or a richer structure.
  if (Array.isArray(raw)) {
    // Best effort: if it already looks like TranscriptSegment[], keep it.
    if (raw.length === 0) return [];
    const first = raw[0];
    if (first && typeof first === "object" && "text" in first && "startTime" in first) return raw as TranscriptSegment[];
    // Otherwise map strings/objects into segments.
    return raw.map((x: any, idx: number) => ({
      id: `seg-${Date.now()}-${idx}`,
      startTime: 0,
      endTime: 0,
      speaker: x?.speaker ?? "Speaker",
      text: typeof x === "string" ? x : String(x?.text ?? x ?? ""),
    }));
  }

  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) return [];
    return [
      {
        id: `seg-${Date.now()}-0`,
        startTime: 0,
        endTime: 0,
        speaker: "Transcript",
        text,
      },
    ];
  }

  if (raw && typeof raw === "object") {
    const text = String(raw.text ?? raw.transcript ?? "").trim();
    if (!text) return [];
    return [
      {
        id: `seg-${Date.now()}-0`,
        startTime: 0,
        endTime: 0,
        speaker: String(raw.speaker ?? "Transcript"),
        text,
      },
    ];
  }

  return [];
};

const normalizeSummary = (raw: any): AISummary => {
  // If backend returns structured AISummary, keep it.
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray(raw.executiveSummary) &&
    Array.isArray(raw.actionItems) &&
    Array.isArray(raw.decisions) &&
    Array.isArray(raw.openQuestions)
  ) {
    return raw as AISummary;
  }

  // If backend returns a plain string summary, wrap it into AISummary
  const text =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object"
        ? String(raw.summary ?? raw.text ?? "")
        : "";

  const cleaned = text.trim();
  return {
    executiveSummary: cleaned ? [cleaned] : ["Summary not available."],
    actionItems: [],
    decisions: [],
    openQuestions: [],
  };
};

const safeTitleFromTranscript = (segments: TranscriptSegment[], fallback: string) => {
  const firstText = segments?.[0]?.text?.trim();
  if (!firstText) return fallback;
  const cut = firstText.replace(/\s+/g, " ").slice(0, 42);
  return cut.length < firstText.length ? `${cut}…` : cut;
};

const AUTO_LISTEN_PROVIDERS = ["google", "microsoft"];

type ScreenWakeLockSentinel = {
  release: () => Promise<void>;
  released?: boolean;
  addEventListener?: (type: "release", listener: () => void) => void;
};

const pickRecorderMimeType = () => {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }

  const preferred = ["audio/webm;codecs=opus", "audio/webm", "video/webm;codecs=opus"];
  for (const type of preferred) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }

  return undefined;
};

const stopStreamSafely = (stream: MediaStream | null) => {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // no-op
    }
  });
};

const MIC_CONFIDENCE_THRESHOLD = 0.1;
const SYSTEM_CONFIDENCE_THRESHOLD = 0.12;
const CONFIDENCE_HOLD_MS = 900;
const MIC_DIAGNOSTIC_GAIN = 2.4;
const MIC_RECORDING_GAIN = 2.8;
const SYSTEM_RECORDING_GAIN = 0.78;
const MIX_BUS_GAIN = 0.92;
const AI_BRIEF_CLICK_COOLDOWN_MS = 30_000;

/** Simple hash for cache invalidation (not cryptographic). */
const simpleHash = (str: string): string => {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return h.toString(36);
};

const formatMeetingForWhatsApp = (meeting: MeetingNote): string => {
  const lines: string[] = [];
  lines.push(`*${meeting.title}*`);
  lines.push(`Date: ${new Date(meeting.date).toLocaleDateString()} | Duration: ${formatTime(meeting.duration)}`);
  lines.push("");
  if (meeting.summary && typeof meeting.summary === "object") {
    const s = meeting.summary as AISummary;
    if (s.executiveSummary?.length) {
      lines.push("*Summary:*");
      s.executiveSummary.forEach((item) => lines.push(`- ${item}`));
      lines.push("");
    }
    if (s.actionItems?.length) {
      lines.push("*Action Items:*");
      s.actionItems.forEach((item) => lines.push(`\u2610 ${item}`));
      lines.push("");
    }
    if (s.decisions?.length) {
      lines.push("*Decisions:*");
      s.decisions.forEach((item) => lines.push(`\u2713 ${item}`));
      lines.push("");
    }
  }
  lines.push("_Shared via ScribeAI_");
  return lines.join("\n");
};

const PROCESSING_PHASES = [
  { key: "finalize", label: "Finalizing audio", detail: "Sealing capture chunks and preparing payload." },
  { key: "transcribe", label: "Transcribing speech", detail: "Converting conversation audio into speaker text." },
  { key: "summarize", label: "Generating summary", detail: "Extracting decisions, actions, and key points." },
  { key: "publish", label: "Publishing result", detail: "Saving your meeting note and opening details." },
] as const;



type PendingProcessingJob = {
  jobId: string;
  storageKey: string;
  mimeType: string;
  accent: AccentMode;
  duration: number;
  inputSource: string;
  fallbackTitle: string;
  preferredTitle?: string;
};

const ACTIVE_PROCESSING_JOB_KEY = "scribe_active_processing_job_v1";
const PROCESSING_JOB_POLL_VISIBLE_MS = 1500;
const PROCESSING_JOB_POLL_HIDDEN_MS = 5000;
const PROCESSING_JOB_MAX_WAIT_MS = 2 * 60 * 60 * 1000;

const parsePendingProcessingJob = (raw: string | null): PendingProcessingJob | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.jobId || !parsed?.storageKey || !parsed?.mimeType) return null;
    return {
      jobId: String(parsed.jobId),
      storageKey: String(parsed.storageKey),
      mimeType: String(parsed.mimeType),
      accent: (["standard", "uk", "nigerian", "ghanaian", "southafrican", "kenyan"].includes(parsed.accent) ? parsed.accent : "standard") as AccentMode,
      duration: Math.max(0, Number(parsed.duration || 0)),
      inputSource: String(parsed.inputSource || "Uploaded File"),
      fallbackTitle: String(parsed.fallbackTitle || "Recovered Session"),
      preferredTitle: parsed.preferredTitle ? String(parsed.preferredTitle) : undefined,
    };
  } catch {
    return null;
  }
};

const mapJobPhaseToUiPhase = (
  phase: ProcessingJob["phase"] | null | undefined
): (typeof PROCESSING_PHASES)[number]["key"] => {
  if (phase === "transcribe") return "transcribe";
  if (phase === "summarize") return "summarize";
  return "finalize";
};

const getAnalyserLevel = (analyser: AnalyserNode | null) => {
  if (!analyser) return 0;

  const floatDomain = new Float32Array(analyser.fftSize);
  if (typeof analyser.getFloatTimeDomainData === "function") {
    analyser.getFloatTimeDomainData(floatDomain);
  } else {
    const timeDomain = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(timeDomain);
    for (let i = 0; i < timeDomain.length; i++) {
      floatDomain[i] = (timeDomain[i] - 128) / 128;
    }
  }

  let sumSquares = 0;
  for (let i = 0; i < floatDomain.length; i++) {
    const sample = floatDomain[i];
    sumSquares += sample * sample;
  }
  const rms = Math.sqrt(sumSquares / floatDomain.length);
  const rmsDb = 20 * Math.log10(Math.max(rms, 0.00001));
  const rmsNormalized = Math.max(0, Math.min(1, (rmsDb + 72) / 52));

  const freqDomain = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(freqDomain);

  let spectralSum = 0;
  for (let i = 2; i < freqDomain.length; i++) {
    spectralSum += freqDomain[i];
  }
  const spectralAverage = spectralSum / (Math.max(1, freqDomain.length - 2) * 255);
  const spectralNormalized = Math.max(0, Math.min(1, (spectralAverage - 0.012) * 4.6));

  const blended = Math.max(rmsNormalized, spectralNormalized * 0.88);
  return Math.max(0, Math.min(1, blended));
};

const buildMicAudioConstraints = (deviceId: string, rawCapture: boolean): MediaTrackConstraints => ({
  deviceId: deviceId !== "default" ? { exact: deviceId } : undefined,
  channelCount: 1,
  sampleRate: 48000,
  echoCancellation: !rawCapture,
  noiseSuppression: !rawCapture,
  autoGainControl: !rawCapture,
});


/** -----------------------------
 * App
 * ------------------------------ */

const HELP_ARTICLES: Record<string, { title: string; content: string }> = {
  "How does IndexedDB work?": {
    title: "Secure Local Storage (IndexedDB)",
    content:
      "ScribeAI saves audio locally in IndexedDB and attempts automatic cloud upload for signed-in recordings. Processing sends audio to the configured server. Local save, cloud upload and processing can fail independently.",
  },
  "Data encryption methods": {
    title: "Encryption",
    content:
      "Record only with appropriate consent. This interface does not verify encryption or compliance. Signed-in recordings attempt automatic cloud upload; check the individual recording status.",
  },
  "Exporting my audio": {
    title: "Exporting Audio",
    content:
      "You can download your recordings from the meeting details view as .webm. Later you can add WAV export and JSON transcript export.",
  },
  "Tuning accent sensitivity": {
    title: "Accent Mode",
    content:
      "Switch accent mode to improve transcription results for common speech patterns (Standard / UK / Nigerian).",
  },
  "Nigerian Patois tips": {
    title: "Nigerian Mode Tips",
    content:
      "Speak clearly, avoid overlapping speakers if possible, and keep the mic close. Nigerian mode can help when slang/phrasing differs.",
  },
  "UK Dialect optimization": {
    title: "UK Mode Tips",
    content:
      "UK dialect mode helps with common UK pronunciations and spelling conventions. Keep background noise low for best results.",
  },
};

type AppProps = {
  accountLabel?: string;
  onSignOut?: () => void;
  isAuthBusy?: boolean;
  firebaseUid?: string;
};

const App: React.FC<AppProps> = ({ accountLabel, onSignOut, isAuthBusy = false, firebaseUid }) => {
  const [view, setView] = useState<ViewState>("landing");

  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("scribeai_theme");
    return saved === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    localStorage.setItem("scribeai_theme", theme);
  }, [theme]);


  const [meetings, setMeetings] = useState<MeetingNote[]>(() => {
    const saved = localStorage.getItem("scribe_v3_meetings");
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    // Transcripts can be megabytes; they live in IndexedDB, never in the
    // localStorage metadata array (which shares a ~5 MB origin quota). Offload
    // any still-inline transcript to IndexedDB first so the strip is lossless,
    // then persist transcript-free metadata.
    let cancelled = false;
    void (async () => {
      const lightweight = await Promise.all(
        meetings.map(async (m) => {
          const hasInline = Array.isArray(m.transcript) && m.transcript.length > 0;
          if (hasInline && !m.transcriptStored) {
            try { await saveTranscriptLocal(m.id, m.transcript); }
            catch { return m; } // Keep inline bytes if the offload did not commit.
          }
          return hasInline || m.transcriptStored
            ? { ...m, transcript: [] as TranscriptSegment[], transcriptStored: true }
            : m;
        })
      );
      if (cancelled) return;
      try {
        localStorage.setItem("scribe_v3_meetings", JSON.stringify(lightweight));
      } catch {
        // Quota exceeded even without transcripts — drop oldest, best-effort.
        try {
          localStorage.setItem(
            "scribe_v3_meetings",
            JSON.stringify(lightweight.slice(0, 50))
          );
        } catch {
          /* nothing more we can safely do */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [meetings]);

  // --- CLOUD SYNC: live subscription keeps every signed-in device consistent ---
  // Firestore is the source of truth. The snapshot listener merges remote changes
  // (new/updated/deleted recordings from any device) into local state via
  // last-write-wins + tombstones.
  useEffect(() => {
    if (!firebaseUid) return;

    // One-shot initial pull (covers the gap before the first snapshot).
    void (async () => {
      try {
        const cloudList = await fetchMeetingsFromCloud(firebaseUid);
        if (cloudList.length) {
          setMeetings((local) => mergeMeetings(local, cloudList));
        }
      } catch (err) {
        console.warn("Initial cloud pull failed (non-blocking):", err);
      }
    })();

    const unsub = subscribeToUserMeetings(
      firebaseUid,
      (cloudList) => {
        setMeetings((local) => mergeMeetings(local, cloudList));
      },
      (err) => console.warn("Cloud subscription error (non-blocking):", err)
    );
    return unsub;
  }, [firebaseUid]);

  // --- CLOUD AUTO-SYNC: push ALL recordings (including pending/failed) to Firestore.
  // Failed/pending recordings are now first-class so they are visible + retryable
  // on every device. The seed/onboarding item is excluded. ---
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!firebaseUid) return;
    if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
    cloudSyncTimerRef.current = setTimeout(() => {
      const syncable = meetings.filter(
        (m) =>
          !m.id.startsWith("seed-") &&
          (m.audioStorageKey || m.transcript.length > 0 || m.transcriptStored)
      );
      if (syncable.length === 0) return;
      void batchSaveMeetingsToCloud(firebaseUid, syncable).catch((err) =>
        console.warn("Background cloud sync failed:", err)
      );
    }, 5000);

    return () => {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
    };
  }, [meetings, firebaseUid]);

  const [workspaceTab, setWorkspaceTab] = useState<"personal" | "enterprise" | "cloud">("personal");

  // ── Team Feed: real-time data from Firestore ──
  const [teamFeedMeetings, setTeamFeedMeetings] = useState<TeamMeeting[]>([]);
  const [teamFeedFilter, setTeamFeedFilter] = useState("");
  const [teamFeedDateRange, setTeamFeedDateRange] = useState<"all" | "today" | "week" | "month">("all");

  useEffect(() => {
    const orgId = localStorage.getItem("scribe_org_id");
    if (!orgId) return;
    const unsub = subscribeToOrgMeetings(orgId, setTeamFeedMeetings);
    return unsub;
  }, []);

  const filteredTeamFeed = useMemo(() => {
    let result = teamFeedMeetings;
    if (teamFeedFilter) {
      const q = teamFeedFilter.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (typeof m.summary === "object" && m.summary?.executiveSummary?.some((s: string) => s.toLowerCase().includes(q)))
      );
    }
    if (teamFeedDateRange !== "all") {
      const now = new Date();
      const cutoff = new Date();
      if (teamFeedDateRange === "today") cutoff.setHours(0, 0, 0, 0);
      else if (teamFeedDateRange === "week") cutoff.setDate(now.getDate() - 7);
      else if (teamFeedDateRange === "month") cutoff.setMonth(now.getMonth() - 1);
      result = result.filter((m) => new Date(m.date) >= cutoff);
    }
    return result;
  }, [teamFeedMeetings, teamFeedFilter, teamFeedDateRange]);

  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingPhaseKey, setProcessingPhaseKey] = useState<(typeof PROCESSING_PHASES)[number]["key"] | null>(null);
  const [processingProgressOverride, setProcessingProgressOverride] = useState<number | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [completedTranscriptionId, setCompletedTranscriptionId] = useState<string | null>(null);

  // ── LIVE CAPTIONS (Web Speech API) ──────────────────────────────────────────
  const [liveTranscriptSupported] = useState(() =>
    typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window)
  );
  const [interimCaption, setInterimCaption] = useState("");
  const [finalCaptions, setFinalCaptions] = useState<string[]>([]);
  const speechRecRef = useRef<any>(null);

  useEffect(() => {
    if (!liveTranscriptSupported) return;

    if (isRecording) {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = "en-US";

      rec.onresult = (e: any) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) {
            setFinalCaptions((prev) => [...prev.slice(-6), t.trim()]);
          } else {
            interim += t;
          }
        }
        setInterimCaption(interim);
      };

      rec.onerror = () => { /* non-fatal — mic captured separately */ };
      rec.onend = () => {
        // Auto-restart while still recording (browser stops after ~60s of silence)
        if (speechRecRef.current === rec) {
          try { rec.start(); } catch { /* ignore */ }
        }
      };

      speechRecRef.current = rec;
      try { rec.start(); } catch { /* browser may deny */ }
    } else {
      // Recording stopped — tear down
      if (speechRecRef.current) {
        try { speechRecRef.current.stop(); } catch { /* ignore */ }
        speechRecRef.current = null;
      }
      setInterimCaption("");
      setFinalCaptions([]);
    }

    return () => {
      if (speechRecRef.current) {
        try { speechRecRef.current.stop(); } catch { /* ignore */ }
        speechRecRef.current = null;
      }
    };
  }, [isRecording, liveTranscriptSupported]);

  const [searchQuery, setSearchQuery] = useState("");
  const [accentMode, setAccentMode] = useState<AccentMode>("standard");
  const [inputSource, setInputSource] = useState("Studio Mic");
  const [gateSensitivity, setGateSensitivity] = useState(75);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicDeviceId, setSelectedMicDeviceId] = useState<string>(() => {
    return localStorage.getItem("scribe_selected_mic_device_id") || "default";
  });

  const [toast, setToast] = useState<{ message: string; type: "success" | "info" } | null>(null);
  const showToast = useCallback((message: string, type: "success" | "info" = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  }, []);

  // Stable per-device id used to claim recordings for transcription (so two
  // browsers on the same account don't transcribe the same audio at once).
  const deviceId = useMemo(() => getDeviceId(), []);

  // Refs used by the background auto-retry scan + same-device concurrency guard.
  const isProcessingRef = useRef(false);
  const autoRetryRunningRef = useRef(false);
  const inFlightRef = useRef<Set<string>>(new Set());

  /** Try local IndexedDB first, fall back to Firebase Storage for cross-device access. */
  const getAudioBlobWithCloudFallback = useCallback(
    async (storageKey: string): Promise<Blob | null> => {
      const local = await getAudioBlob(storageKey).catch(() => null);
      if (local) return local;

      if (!firebaseUid) return null;
      const cloudBlob = await getAudioFromCloud(firebaseUid, storageKey).catch(() => null);
      if (cloudBlob) {
        // Cache locally for future access
        await saveAudioBlob(storageKey, cloudBlob).catch(() => {});
      }
      return cloudBlob;
    },
    [firebaseUid]
  );

  // Crash Recovery State
  const [unfinishedSessions, setUnfinishedSessions] = useState<string[]>([]);
  const [restoringSessionId, setRestoringSessionId] = useState<string | null>(null);

  useEffect(() => {
    listUnfinishedSessions().then(setUnfinishedSessions);
  }, []);

  const recoveryBusyRef = useRef(false);
  const uploadBusyRef = useRef(false);
  const recoverSession = async (sessionId: string) => {
    if (recoveryBusyRef.current) return;
    recoveryBusyRef.current = true;
    setRestoringSessionId(sessionId);
    try {
      const chunks = await getAudioChunks(sessionId);
      if (!chunks || chunks.length === 0) {
        showToast("Session data corrupted or empty", "info");
        return; // Never erase the only recovery source on a rejected operation.
      }

      const blob = new Blob(chunks, { type: "audio/webm" });
      // Treat as uploaded file for processing
      const outcome = await persistAndProcessUpload(new File([blob], `Recovered_${sessionId}.webm`, { type: "audio/webm" }));
      if (!outcome.durable || outcome.skipped) {
        showToast("Recovery not completed — original audio chunks retained. Try again when ready.", "info");
        return;
      }
      // Re-read the committed audio and its durable metadata link before deleting
      // the source. React state or a swallowed upload error is not a commit receipt.
      const saved = await getAudioBlob(outcome.storageKey);
      const metadata: MeetingNote[] = JSON.parse(localStorage.getItem("scribe_v3_meetings") || '[]');
      if (!saved || saved.size !== blob.size || !metadata.some(m => m.id === outcome.meetingId && m.audioStorageKey === outcome.storageKey)) {
        throw new Error("Recovered audio or metadata link was not saved");
      }

      // Cleanup
      await clearAudioChunks(sessionId);
      setUnfinishedSessions(prev => prev.filter(id => id !== sessionId));
      showToast(outcome.processed ? "Session recovered successfully" : "Audio recovered and saved. Transcription not completed — tap Retry.", outcome.processed ? "success" : "info");
    } catch (err) {
      console.error(err);
      showToast("Recovery failed", "info");
    } finally {
      recoveryBusyRef.current = false;
      setRestoringSessionId((prev) => (prev === sessionId ? null : prev));
    }
  };

  const sortedRecoverySessions = useMemo(
    () => [...unfinishedSessions].sort((a, b) => parseRecoverySessionTimestamp(b) - parseRecoverySessionTimestamp(a)),
    [unfinishedSessions]
  );

  const latestRecoverySessionId = sortedRecoverySessions[0] || null;
  const latestRecoveryTimestamp = latestRecoverySessionId ? parseRecoverySessionTimestamp(latestRecoverySessionId) : 0;

  const discardRecoverySession = useCallback(
    async (sessionId: string) => {
      try {
        await clearAudioChunks(sessionId);
        setUnfinishedSessions((prev) => prev.filter((id) => id !== sessionId));
        showToast("Saved recovery session discarded", "info");
      } catch {
        showToast("Could not discard recovery session", "info");
      }
    },
    [showToast]
  );

  const discardAllRecoverySessions = useCallback(async () => {
    if (!sortedRecoverySessions.length) return;
    try {
      await Promise.all(sortedRecoverySessions.map((sessionId) => clearAudioChunks(sessionId)));
      setUnfinishedSessions([]);
      showToast("All recovery sessions cleared", "info");
    } catch {
      showToast("Could not clear all recovery sessions", "info");
    }
  }, [showToast, sortedRecoverySessions]);

  // Modals & details
  const [activeArticle, setActiveArticle] = useState<{ title: string; content: string } | null>(null);
  const [enterpriseDetail, setEnterpriseDetail] = useState<TeamMeeting | null>(null);

  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportChat, setSupportChat] = useState<ChatMessage[]>([
    { role: "model", text: "How can I help with recording, transcripts or your workspace?" },
  ]);
  const [supportInput, setSupportInput] = useState("");

  const [displayStream, setDisplayStream] = useState<MediaStream | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const [shareMeetingAudio, setShareMeetingAudio] = useState(false);

  const setDisplayStreamState = useCallback((stream: MediaStream | null) => {
    setDisplayStream(stream);
    displayStreamRef.current = stream;
  }, []);

  const clearDisplayStream = useCallback(() => {
    const activeStream = displayStreamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
      setDisplayStream(null);
      displayStreamRef.current = null;
    }
    setShareMeetingAudio(false);
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [recapAudioUrl, setRecapAudioUrl] = useState<string | null>(null);
  const [recapLoading, setRecapLoading] = useState(false);
  const [recapCooldownRemaining, setRecapCooldownRemaining] = useState(0);
  const [isRecapPlaying, setIsRecapPlaying] = useState(false);
  const [recapDuration, setRecapDuration] = useState(0);
  const recapCooldownUntilRef = useRef(0);
  const recapCooldownTimerRef = useRef<number | null>(null);

  const revokeRecapUrl = () => {
    if (recapAudioUrl) {
      cleanupRecapUrl(recapAudioUrl);
    }
  };

  const resetRecapState = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = "";
    }
    revokeRecapUrl();
    setRecapAudioUrl(null);
    setRecapDuration(0);
    setIsRecapPlaying(false);
  };

  const setProcessingPhase = useCallback((phaseKey: (typeof PROCESSING_PHASES)[number]["key"] | null) => {
    setProcessingPhaseKey(phaseKey);
    if (phaseKey === null) {
      setProcessingProgressOverride(null);
    }
  }, []);

  const [integrations, setIntegrations] = useState<{ id: string; name: string; icon: string; connected: boolean }[]>([
    { id: "notion", name: "Notion", icon: "📓", connected: false },
    { id: "slack", name: "Slack", icon: "💬", connected: false },
    { id: "hubspot", name: "HubSpot", icon: "📈", connected: false },
    { id: "zoom", name: "Zoom Sync", icon: "📹", connected: false },
  ]);

  const [calendarConnected, setCalendarConnected] = useState<{ google: boolean; microsoft: boolean }>({
    google: false,
    microsoft: false,
  });
  const [analyticsMetrics, setAnalyticsMetrics] = useState<AnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const baseApiUrl = import.meta.env.VITE_BACKEND_URL?.replace(/\/$/, '') || '';
  const buildApiUrl = useCallback((path: string) => `${baseApiUrl}${path}`, [baseApiUrl]);

  /** -----------------------------
   * Auto-record (MVP)
   * - Shows a banner shortly before a scheduled event
   * - User still must click "Start listening" (browser mic permission)
   * ------------------------------ */

  const [autoListenEnabled, setAutoListenEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem("scribe_auto_listen_enabled");
    return saved === "1";
  });

  const [autoListenLeadMinutes, setAutoListenLeadMinutes] = useState<number>(() => {
    const saved = localStorage.getItem("scribe_auto_listen_lead_minutes");
    const n = saved ? Number(saved) : 2;
    return Number.isFinite(n) && n >= 0 ? n : 2;
  });

  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEvent[]>([]);
  const [dismissedEventIds, setDismissedEventIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("scribe_auto_listen_dismissed");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [autoListenBannerId, setAutoListenBannerId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recordingStartedAtRef = useRef<number | null>(null);
  const recordingMimeTypeRef = useRef("audio/webm");
  const wakeLockRef = useRef<ScreenWakeLockSentinel | null>(null);
  const processingPollTokenRef = useRef(0);
  const visibilityWarningShownRef = useRef(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const diagnosticsContextRef = useRef<AudioContext | null>(null);
  const diagnosticsMicStreamRef = useRef<MediaStream | null>(null);
  const diagnosticsMicSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const diagnosticsSystemSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const diagnosticsMicAnalyserRef = useRef<AnalyserNode | null>(null);
  const diagnosticsSystemAnalyserRef = useRef<AnalyserNode | null>(null);
  const diagnosticsAnimationRef = useRef<number | null>(null);
  const micConfidenceSinceRef = useRef<number | null>(null);
  const systemConfidenceSinceRef = useRef<number | null>(null);
  const [diagnosticsEnabled, setDiagnosticsEnabled] = useState(false);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [diagnosticsNote, setDiagnosticsNote] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);
  const [micConfidenceOk, setMicConfidenceOk] = useState(false);
  const [systemConfidenceOk, setSystemConfidenceOk] = useState(false);
  const [hasSystemDiagnosticsInput, setHasSystemDiagnosticsInput] = useState(false);

  const refreshAudioInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((device) => device.kind === "audioinput");
      setAudioInputDevices(inputs);
      if (selectedMicDeviceId !== "default" && !inputs.some((device) => device.deviceId === selectedMicDeviceId)) {
        setSelectedMicDeviceId("default");
      }
    } catch {
      // no-op
    }
  }, [selectedMicDeviceId]);

  const requestMicStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser does not support microphone capture.");
    }

    const attempts: MediaStreamConstraints[] = [
      { audio: buildMicAudioConstraints(selectedMicDeviceId, false) },
      { audio: buildMicAudioConstraints(selectedMicDeviceId, true) },
      { audio: true },
    ];

    let lastError: unknown = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        await refreshAudioInputs();
        return stream;
      } catch (err) {
        lastError = err;
      }
    }

    if (lastError instanceof Error) {
      throw lastError;
    }
    throw new Error("Microphone access is required for ScribeAI.");
  }, [refreshAudioInputs, selectedMicDeviceId]);

  const stopDiagnosticsLoop = useCallback(() => {
    const frame = diagnosticsAnimationRef.current;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      diagnosticsAnimationRef.current = null;
    }
  }, []);

  const cleanupDiagnostics = useCallback(() => {
    stopDiagnosticsLoop();

    try {
      diagnosticsMicSourceRef.current?.disconnect();
    } catch {
      // no-op
    }
    try {
      diagnosticsSystemSourceRef.current?.disconnect();
    } catch {
      // no-op
    }

    diagnosticsMicSourceRef.current = null;
    diagnosticsSystemSourceRef.current = null;
    diagnosticsMicAnalyserRef.current = null;
    diagnosticsSystemAnalyserRef.current = null;

    stopStreamSafely(diagnosticsMicStreamRef.current);
    diagnosticsMicStreamRef.current = null;

    const ctx = diagnosticsContextRef.current;
    diagnosticsContextRef.current = null;
    if (ctx) {
      void ctx.close().catch(() => {
        // no-op
      });
    }

    setMicLevel(0);
    setSystemLevel(0);
    micConfidenceSinceRef.current = null;
    systemConfidenceSinceRef.current = null;
    setMicConfidenceOk(false);
    setSystemConfidenceOk(false);
    setHasSystemDiagnosticsInput(false);
  }, [stopDiagnosticsLoop]);

  const startDiagnosticsLoop = useCallback(() => {
    stopDiagnosticsLoop();

    const run = () => {
      const now = performance.now();
      const mic = getAnalyserLevel(diagnosticsMicAnalyserRef.current);
      const system = getAnalyserLevel(diagnosticsSystemAnalyserRef.current);
      setMicLevel(mic);
      setSystemLevel(system);

      if (mic >= MIC_CONFIDENCE_THRESHOLD) {
        if (micConfidenceSinceRef.current === null) {
          micConfidenceSinceRef.current = now;
        }
        setMicConfidenceOk(now - micConfidenceSinceRef.current >= CONFIDENCE_HOLD_MS);
      } else {
        micConfidenceSinceRef.current = null;
        setMicConfidenceOk(false);
      }

      if (hasSystemDiagnosticsInput && system >= SYSTEM_CONFIDENCE_THRESHOLD) {
        if (systemConfidenceSinceRef.current === null) {
          systemConfidenceSinceRef.current = now;
        }
        setSystemConfidenceOk(now - systemConfidenceSinceRef.current >= CONFIDENCE_HOLD_MS);
      } else {
        systemConfidenceSinceRef.current = null;
        setSystemConfidenceOk(false);
      }

      diagnosticsAnimationRef.current = requestAnimationFrame(run);
    };

    diagnosticsAnimationRef.current = requestAnimationFrame(run);
  }, [hasSystemDiagnosticsInput, stopDiagnosticsLoop]);

  const refreshSystemDiagnosticsInput = useCallback(() => {
    const ctx = diagnosticsContextRef.current;
    if (!ctx || !diagnosticsEnabled) return;

    try {
      diagnosticsSystemSourceRef.current?.disconnect();
    } catch {
      // no-op
    }
    diagnosticsSystemSourceRef.current = null;
    diagnosticsSystemAnalyserRef.current = null;

    const remoteAudioTracks = displayStreamRef.current?.getAudioTracks() || [];
    if (!remoteAudioTracks.length) {
      setHasSystemDiagnosticsInput(false);
      setSystemLevel(0);
      setDiagnosticsNote("System level inactive. Click 'Share meeting audio' and enable tab/window audio.");
      return;
    }

    try {
      const remoteAudioStream = new MediaStream(remoteAudioTracks);
      const source = ctx.createMediaStreamSource(remoteAudioStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      diagnosticsSystemSourceRef.current = source;
      diagnosticsSystemAnalyserRef.current = analyser;
      setHasSystemDiagnosticsInput(true);
      setDiagnosticsNote("System input detected. Play remote audio and confirm the meter responds.");
    } catch {
      setHasSystemDiagnosticsInput(false);
      setSystemLevel(0);
      setDiagnosticsNote("Could not analyze system audio on this browser session.");
    }
  }, [diagnosticsEnabled]);

  const startDiagnostics = useCallback(async () => {
    if (diagnosticsLoading || diagnosticsEnabled || isRecording || isProcessing) return;

    setDiagnosticsLoading(true);
    setDiagnosticsNote(null);

    try {
      const micStream = await requestMicStream();
      const micTrack = micStream.getAudioTracks()[0];
      if (!micTrack) {
        throw new Error("No microphone track available. Check browser microphone permissions.");
      }
      if (micTrack.muted) {
        setDiagnosticsNote("Selected microphone is muted by the browser/device.");
      }
      diagnosticsMicStreamRef.current = micStream;

      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      diagnosticsContextRef.current = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {
          // no-op
        });
      }

      const micSource = ctx.createMediaStreamSource(micStream);
      const micHighPass = ctx.createBiquadFilter();
      micHighPass.type = "highpass";
      micHighPass.frequency.value = 90;
      const micCompressor = ctx.createDynamicsCompressor();
      micCompressor.threshold.value = -35;
      micCompressor.knee.value = 22;
      micCompressor.ratio.value = 3;
      micCompressor.attack.value = 0.003;
      micCompressor.release.value = 0.24;
      const micGain = ctx.createGain();
      micGain.gain.value = MIC_DIAGNOSTIC_GAIN;
      const micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 1024;
      micAnalyser.smoothingTimeConstant = 0.72;
      micAnalyser.minDecibels = -96;
      micAnalyser.maxDecibels = -6;
      micSource.connect(micHighPass);
      micHighPass.connect(micCompressor);
      micCompressor.connect(micGain);
      micGain.connect(micAnalyser);
      diagnosticsMicSourceRef.current = micSource;
      diagnosticsMicAnalyserRef.current = micAnalyser;

      setDiagnosticsEnabled(true);
      setDiagnosticsNote(`Microphone diagnostics active (${micTrack.label || "selected input"}).`);
      startDiagnosticsLoop();
    } catch (err) {
      cleanupDiagnostics();
      setDiagnosticsEnabled(false);
      const msg = err instanceof Error ? err.message : "Diagnostics start failed.";
      setDiagnosticsNote(msg);
      showToast(msg, "info");
    } finally {
      setDiagnosticsLoading(false);
    }
  }, [cleanupDiagnostics, diagnosticsEnabled, diagnosticsLoading, isProcessing, isRecording, requestMicStream, showToast, startDiagnosticsLoop]);

  const stopDiagnostics = useCallback(() => {
    cleanupDiagnostics();
    setDiagnosticsEnabled(false);
    setDiagnosticsNote("Diagnostics stopped.");
  }, [cleanupDiagnostics]);

  const releaseWakeLock = useCallback(async () => {
    const wakeLock = wakeLockRef.current;
    wakeLockRef.current = null;
    setWakeLockActive(false);
    if (!wakeLock) return;
    try {
      await wakeLock.release();
    } catch {
      // no-op
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (typeof navigator === "undefined") return false;
    const wakeLockApi = (navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<ScreenWakeLockSentinel> };
    }).wakeLock;

    if (!wakeLockApi || document.visibilityState !== "visible") return false;

    try {
      const wakeLock = await wakeLockApi.request("screen");
      wakeLockRef.current = wakeLock;
      setWakeLockActive(true);
      wakeLock.addEventListener?.("release", () => {
        wakeLockRef.current = null;
        setWakeLockActive(false);
      });
      return true;
    } catch {
      setWakeLockActive(false);
      return false;
    }
  }, []);

  const cleanupRecordingResources = useCallback(() => {
    mediaRecorderRef.current = null;
    analyserRef.current = null;
    recordingStartedAtRef.current = null;
    recordingMimeTypeRef.current = "audio/webm";
    stopStreamSafely(micStreamRef.current);
    micStreamRef.current = null;

    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx) {
      void ctx.close().catch(() => {
        // no-op
      });
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("scribe_selected_mic_device_id", selectedMicDeviceId);
  }, [selectedMicDeviceId]);

  useEffect(() => {
    void refreshAudioInputs();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return;

    const onDeviceChange = () => {
      void refreshAudioInputs();
    };

    mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => mediaDevices.removeEventListener("devicechange", onDeviceChange);
  }, [refreshAudioInputs]);

  // Persist auto-listen prefs
  useEffect(() => {
    localStorage.setItem("scribe_auto_listen_enabled", autoListenEnabled ? "1" : "0");
  }, [autoListenEnabled]);

  useEffect(() => {
    localStorage.setItem("scribe_auto_listen_lead_minutes", String(autoListenLeadMinutes));
  }, [autoListenLeadMinutes]);

  useEffect(() => {
    localStorage.setItem("scribe_auto_listen_dismissed", JSON.stringify(dismissedEventIds));
  }, [dismissedEventIds]);

  const loadUpcomingEvents = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl("/api/calendar/upcoming"), {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) return;
      const data = await res.json();
      const events = Array.isArray(data?.events) ? data.events : Array.isArray(data) ? data : [];
      setUpcomingEvents(events);

      const connected = data?.connected || {};
      setCalendarConnected({
        google: Boolean(connected.google),
        microsoft: Boolean(connected.microsoft),
      });

      const autoListen = data?.autoListen;
      if (autoListen) {
        if (typeof autoListen.enabled === "boolean") setAutoListenEnabled(autoListen.enabled);
        if (typeof autoListen.leadMinutes === "number") setAutoListenLeadMinutes(autoListen.leadMinutes);
      }
    } catch (err) {
      console.error("UPCOMING EVENTS FETCH ERROR:", err);
    }
  }, [buildApiUrl]);

  // Poll upcoming events when enabled
  useEffect(() => {
    if (!autoListenEnabled) return;
    loadUpcomingEvents();
    const t = window.setInterval(loadUpcomingEvents, 60_000);
    return () => window.clearInterval(t);
  }, [autoListenEnabled, loadUpcomingEvents]);

  useEffect(() => {
    return () => {
      resetRecapState();
    };
  }, []);

  useEffect(() => {
    return () => {
      clearDisplayStream();
    };
  }, [clearDisplayStream]);

  useEffect(() => {
    if (!diagnosticsEnabled) return;
    refreshSystemDiagnosticsInput();
  }, [diagnosticsEnabled, refreshSystemDiagnosticsInput, displayStream, shareMeetingAudio]);

  useEffect(() => {
    if (view === "recorder") return;
    if (!diagnosticsEnabled) return;
    cleanupDiagnostics();
    setDiagnosticsEnabled(false);
  }, [cleanupDiagnostics, diagnosticsEnabled, view]);

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
      cleanupDiagnostics();
      void releaseWakeLock();
    };
  }, [cleanupDiagnostics, cleanupRecordingResources, releaseWakeLock]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (!isRecording) return;

      if (document.visibilityState === "hidden" && !visibilityWarningShownRef.current) {
        visibilityWarningShownRef.current = true;
        showToast("Phone sleep can pause capture. Keep the screen awake during recording.", "info");
      }

      if (document.visibilityState === "visible") {
        visibilityWarningShownRef.current = false;
        void requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [isRecording, requestWakeLock, showToast]);

  useEffect(() => {
    if (!isRecording) {
      void releaseWakeLock();
    }
  }, [isRecording, releaseWakeLock]);

  useEffect(() => {
    return () => {
      processingPollTokenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onPlay = () => setIsRecapPlaying(true);
    const onPause = () => setIsRecapPlaying(false);
    const onEnded = () => setIsRecapPlaying(false);
    const onLoaded = () => setRecapDuration(audio.duration || 0);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("loadeddata", onLoaded);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("loadeddata", onLoaded);
    };
  }, [recapAudioUrl]);

  useEffect(() => {
    void loadUpcomingEvents();
  }, [loadUpcomingEvents]);

  useEffect(() => {
    const controller = new AbortController();
    const syncSettings = async () => {
      try {
        await fetch(buildApiUrl("/api/auto-listen/settings"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: autoListenEnabled,
            leadMinutes: autoListenLeadMinutes,
            providers: AUTO_LISTEN_PROVIDERS,
          }),
          signal: controller.signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error("AUTO-LISTEN SYNC ERROR:", err);
      }
    };

    void syncSettings();
    return () => controller.abort();
  }, [autoListenEnabled, autoListenLeadMinutes, buildApiUrl]);

  const fetchAnalytics = useCallback(async () => {
    setAnalyticsError(null);
    setAnalyticsLoading(true);
    try {
      const res = await fetch(buildApiUrl("/api/analytics"));
      if (!res.ok) throw new Error("Failed to load analytics");
      const data = await res.json();
      setAnalyticsMetrics(data);
    } catch (err) {
      console.error("ANALYTICS FETCH ERROR:", err);
      setAnalyticsError(String(err));
    } finally {
      setAnalyticsLoading(false);
    }
  }, [buildApiUrl]);

  useEffect(() => {
    if (view !== "analytics") return;
    void fetchAnalytics();
  }, [view, fetchAnalytics]);

  const startOAuth = useCallback(
    async (provider: "google" | "microsoft") => {
      try {
        const res = await fetch(buildApiUrl(`/api/auth/${provider}/start`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });

        if (!res.ok) throw new Error("OAuth init failed");
        const data = await res.json();
        if (!data?.url) throw new Error("No redirect URL");

        window.open(data.url, "_blank", "noopener,noreferrer");
        showToast(`${provider === "google" ? "Google" : "Microsoft"} authentication opened`, "info");
      } catch (err) {
        console.error("OAuth start failed:", err);
        showToast("Could not start calendar connection", "info");
      }
    },
    [buildApiUrl, showToast]
  );

  const nextAutoListenEvent = useMemo(() => {
    if (!autoListenEnabled) return null;
    const now = Date.now();
    const candidates = (upcomingEvents || [])
      .filter((e) => e && !dismissedEventIds.includes(e.id))
      .map((e) => ({ e, start: new Date(e.startTime).getTime() }))
      .filter((x) => Number.isFinite(x.start) && x.start >= now - 5 * 60_000) // keep a short grace window
      .sort((a, b) => a.start - b.start);

    return candidates.length ? candidates[0].e : null;
  }, [autoListenEnabled, upcomingEvents, dismissedEventIds]);

  // Decide when to surface the banner
  useEffect(() => {
    if (!autoListenEnabled) {
      setAutoListenBannerId(null);
      return;
    }
    if (!nextAutoListenEvent) {
      setAutoListenBannerId(null);
      return;
    }
    const startMs = new Date(nextAutoListenEvent.startTime).getTime();
    if (!Number.isFinite(startMs)) {
      setAutoListenBannerId(null);
      return;
    }

    const tick = () => {
      const now = Date.now();
      const diff = startMs - now;
      const leadMs = Math.max(0, autoListenLeadMinutes) * 60_000;

      // Show banner when within lead window up to meeting start
      if (diff <= leadMs && diff >= -30_000 && !isRecording && !isProcessing) {
        setAutoListenBannerId(nextAutoListenEvent.id);
      }

      // Hide if too early or long after start
      if (diff > leadMs || diff < -2 * 60_000) {
        setAutoListenBannerId(null);
      }
    };

    tick();
    const t = window.setInterval(tick, 3_000);
    return () => window.clearInterval(t);
  }, [autoListenEnabled, nextAutoListenEvent, autoListenLeadMinutes, isRecording, isProcessing]);

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedMeetingId) || null,
    [meetings, selectedMeetingId]
  );

  // Transcripts are stored as blobs (IndexedDB / Firebase Storage), not in the
  // meeting doc. When a meeting whose transcript has been offloaded is opened
  // but isn't hydrated yet, fetch it on demand: local cache first, cloud second.
  const hydratingTranscriptRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const m = selectedMeeting;
    if (!m || !m.transcriptStored) return;
    if (m.transcript && m.transcript.length > 0) return; // already hydrated
    if (hydratingTranscriptRef.current.has(m.id)) return;

    hydratingTranscriptRef.current.add(m.id);
    let cancelled = false;
    void (async () => {
      try {
        let segments = await getTranscriptLocal(m.id).catch(() => null);
        if ((!segments || segments.length === 0) && firebaseUid) {
          segments = await getTranscriptFromCloud(firebaseUid, m.id).catch(() => null);
          if (segments && segments.length > 0) {
            // Warm the local cache for next time.
            void saveTranscriptLocal(m.id, segments).catch(() => {});
          }
        }
        if (cancelled || !segments || segments.length === 0) return;
        setMeetings((prev) =>
          prev.map((x) => (x.id === m.id ? { ...x, transcript: segments! } : x))
        );
      } finally {
        hydratingTranscriptRef.current.delete(m.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedMeetingId, selectedMeeting, firebaseUid]);

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const result = !q
      ? meetings
      : meetings.filter((m) => {
        if ((m.title || "").toLowerCase().includes(q)) return true;
        // also search transcript text
        if (m.transcript?.some((seg) => seg.text?.toLowerCase().includes(q))) return true;
        // also search summary bullet points
        if (m.summary?.executiveSummary?.some((line) => line.toLowerCase().includes(q))) return true;
        return false;
      });
    // Sort: starred first, then by date
    return [...result].sort((a, b) => {
      if (a.starred && !b.starred) return -1;
      if (!a.starred && b.starred) return 1;
      return 0;
    });
  }, [meetings, searchQuery]);

  // "My Recordings" = anything still in progress / failed (needs attention or retry).
  // "Cloud Backup" = completed, transcribed recordings (the archive).
  const personalMeetings = useMemo(
    () => filteredMeetings.filter((m) => effectiveStatus(m) !== "completed"),
    [filteredMeetings]
  );
  const cloudMeetings = useMemo(
    () => filteredMeetings.filter((m) => effectiveStatus(m) === "completed"),
    [filteredMeetings]
  );

  const syncToCloud = async (meetingId: string) => {
    if (!firebaseUid) {
      showToast("Sign in to enable cloud backup", "info");
      return;
    }
    const meeting = meetings.find((m) => m.id === meetingId);
    if (!meeting) return;

    setMeetings((prev) => prev.map((m) => (m.id === meetingId ? { ...m, syncStatus: "syncing" } : m)));
    showToast("Pushing to Cloud Backup...", "info");

    try {
      // 1. Upload audio blob to Firebase Storage (if available)
      if (meeting.audioStorageKey) {
        const audioBlob = await getAudioBlob(meeting.audioStorageKey);
        if (audioBlob) {
          await saveAudioToCloud(firebaseUid, meeting.audioStorageKey, audioBlob);
        }
      }

      // 2. Save meeting metadata to Firestore
      const cloudMeeting = { ...meeting, syncStatus: "cloud" as const };
      await saveMeetingToCloud(firebaseUid, cloudMeeting);

      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? { ...m, syncStatus: "cloud" } : m)));
      showToast("Successfully Synced to Cloud Backup");
    } catch (err) {
      console.error("Cloud sync failed:", err);
      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? { ...m, syncStatus: "local" } : m)));
      showToast("Cloud backup failed. Check connection and try again.", "info");
    }
  };

  const downloadAudio = async (meeting: MeetingNote) => {
    if (!meeting.audioStorageKey) {
      showToast("No audio found in local cache", "info");
      return;
    }
    try {
      const blob = await getAudioBlobWithCloudFallback(meeting.audioStorageKey);
      if (!blob) throw new Error("Blob missing");

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(meeting.title || "scribeai").replace(/\s+/g, "_")}_audio.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast("Audio download started");
    } catch {
      showToast("Download failed", "info");
    }
  };

  const handleSupportSend = async () => {
    if (!supportInput.trim()) return;

    const userMessage = supportInput.trim();
    const nextHistory = [...supportChat, { role: "user" as const, text: userMessage }];

    setSupportChat(nextHistory);
    setSupportInput("");

    try {
      const answer = await askSupport(userMessage, nextHistory);
      setSupportChat((prev) => [...prev, { role: "model", text: answer || "No response." }]);
    } catch {
      setSupportChat((prev) => [...prev, { role: "model", text: "Neural link timeout." }]);
    }
  };

  // Create a recording record the instant the user stops — BEFORE transcription.
  // It is written to local state + Firestore immediately and the audio is
  // uploaded to Firebase Storage in the background, so the recording can never
  // be lost and is visible/retryable on every device even if transcription fails.
  const createPendingRecording = useCallback(
    ({
      storageKey,
      duration,
      accent,
      inputSourceLabel,
      fallbackTitle,
      preferredTitle,
      dateIso,
      requireLocalLink = false,
    }: {
      storageKey: string;
      duration: number;
      accent: AccentMode;
      inputSourceLabel: string;
      fallbackTitle: string;
      preferredTitle?: string;
      dateIso?: string;
      requireLocalLink?: boolean;
    }): MeetingNote => {
      const id = `m_${Date.now()}`;
      const now = Date.now();
      const meeting: MeetingNote = {
        id,
        title: preferredTitle?.trim() || fallbackTitle || "New Recording",
        date: dateIso || new Date(now).toISOString(),
        duration: Math.max(0, Math.round(duration)),
        type: MeetingType.OTHER,
        transcript: [],
        tags: [],
        accentPreference: accent,
        audioStorageKey: storageKey,
        inputSource: inputSourceLabel,
        chatHistory: [],
        status: "pending",
        audioUploaded: false,
        retryCount: 0,
        lastError: null,
        jobId: null,
        claim: null,
        deletedAt: null,
        updatedAt: now,
        syncStatus: firebaseUid ? "syncing" : "local",
      };

      if (requireLocalLink) {
        // Synchronous localStorage commit; never rely on the asynchronous metadata
        // effect (which is intentionally best-effort) to authorize chunk deletion.
        const existing: MeetingNote[] = JSON.parse(localStorage.getItem("scribe_v3_meetings") || '[]');
        localStorage.setItem("scribe_v3_meetings", JSON.stringify([meeting, ...existing.filter(m => m.id !== id)]));
      }
      setMeetings((prev) => [meeting, ...prev]);

      // Persist metadata + upload audio to the cloud immediately (durable, cross-device).
      if (firebaseUid) {
        void (async () => {
          try {
            await saveMeetingToCloud(firebaseUid, meeting);
          } catch (err) {
            console.warn("Cloud doc create failed (non-blocking):", err);
          }
          try {
            const blob = await getAudioBlob(storageKey);
            if (blob) {
              await saveAudioToCloud(firebaseUid, storageKey, blob);
              setMeetings((prev) =>
                prev.map((m) => (m.id === id ? { ...m, audioUploaded: true } : m))
              );
              await patchMeetingInCloud(firebaseUid, id, { audioUploaded: true });
            }
          } catch (err) {
            console.warn("Cloud audio upload failed (will retry on reconnect):", err);
          }
        })();
      }

      return meeting;
    },
    [firebaseUid]
  );

  const waitForProcessingJobCompletion = useCallback(
    async (jobId: string): Promise<ProcessingJob> => {
      const pollToken = ++processingPollTokenRef.current;
      const startedAt = Date.now();

      while (true) {
        if (pollToken !== processingPollTokenRef.current) {
          throw new Error("Processing polling cancelled.");
        }

        const job = await getProcessingJob(jobId);
        if (job.phase === "completed") {
          setProcessingPhase("publish");
        } else {
          setProcessingPhase(mapJobPhaseToUiPhase(job.phase));
        }

        const serverProgress = Number(job.progress);
        if (Number.isFinite(serverProgress)) {
          const bounded = Math.max(1, Math.min(100, Math.round(serverProgress)));
          setProcessingProgressOverride(bounded);
        }

        if (job.status === "completed") {
          return job;
        }

        if (job.status === "failed") {
          throw new Error(job.error || "Processing failed.");
        }

        if (Date.now() - startedAt > PROCESSING_JOB_MAX_WAIT_MS) {
          throw new Error("Processing exceeded expected wait time.");
        }

        const delay =
          document.visibilityState === "visible" ? PROCESSING_JOB_POLL_VISIBLE_MS : PROCESSING_JOB_POLL_HIDDEN_MS;
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
      }
    },
    [setProcessingPhase]
  );

  // Core transcription worker. Used by the stop flow, manual Retry, and the
  // auto-retry scans. Claims the recording first (cross-device lock), submits to
  // the server, polls, then patches the recording's status in local state + cloud.
  const processRecording = useCallback(
    async (meeting: MeetingNote, providedBlob?: Blob, opts?: { manual?: boolean }) => {
      const storageKey = meeting.audioStorageKey;
      if (!storageKey) return false;

      // Same-device guard: never run two attempts for the same recording at once
      // (e.g. the stop flow and the background scan racing).
      if (inFlightRef.current.has(meeting.id)) return false;

      // Cross-device claim: skip silently if another device already owns it.
      if (firebaseUid) {
        const won = await claimRecording(firebaseUid, meeting.id, deviceId).catch(() => true);
        if (!won) return false;
      }

      inFlightRef.current.add(meeting.id);
      const attemptAt = Date.now();
      const baseRetry = opts?.manual ? 0 : meeting.retryCount || 0;
      setMeetings((prev) =>
        prev.map((m) =>
          m.id === meeting.id
            ? { ...m, status: "processing", lastError: null, lastAttemptAt: attemptAt, retryCount: baseRetry, updatedAt: attemptAt }
            : m
        )
      );
      if (firebaseUid) {
        void patchMeetingInCloud(firebaseUid, meeting.id, {
          status: "processing",
          lastError: null,
          lastAttemptAt: attemptAt,
          retryCount: baseRetry,
        }).catch(() => {});
      }

      // Heartbeat keeps the claim fresh during long (5–10 min) jobs.
      const heartbeat =
        firebaseUid != null
          ? window.setInterval(() => {
              void refreshClaim(firebaseUid, meeting.id, deviceId).catch(() => {});
            }, 60_000)
          : null;

      try {
        const audioBlob = providedBlob || (await getAudioBlobWithCloudFallback(storageKey));
        if (!audioBlob) {
          throw new Error("Saved audio was not found in local or cloud storage.");
        }
        const mimeType = audioBlob.type || "audio/webm";

        const createdJob = await startProcessingJob(audioBlob, mimeType, meeting.accentPreference || "standard");
        setMeetings((prev) => prev.map((m) => (m.id === meeting.id ? { ...m, jobId: createdJob.jobId } : m)));

        const completed = await waitForProcessingJobCompletion(createdJob.jobId);
        if (completed.status !== "completed" || !completed.transcript) {
          throw new Error(completed.error || "Processing completed without a transcript.");
        }

        const transcriptSegments = normalizeTranscript(completed.transcript);
        const summary = normalizeSummary(completed.summary);
        const isPlaceholderTitle =
          !meeting.title || /transcrib|recording|failed|untitled|recovered|offline/i.test(meeting.title);
        const title = isPlaceholderTitle
          ? safeTitleFromTranscript(transcriptSegments, meeting.title || "Untitled Session")
          : meeting.title;

        // Persist the transcript to durable blob storage (IndexedDB locally,
        // Firebase Storage in the cloud) BEFORE touching Firestore. The doc
        // itself never carries the transcript — only the `transcriptStored`
        // flag — so a long recording can't exceed Firestore's 1 MiB limit.
        await saveTranscriptLocal(meeting.id, transcriptSegments);
        if (firebaseUid) {
          await saveTranscriptToCloud(firebaseUid, meeting.id, transcriptSegments);
        }

        const donePatch: Partial<MeetingNote> = {
          title,
          transcript: transcriptSegments,
          transcriptStored: true,
          summary,
          status: "completed",
          lastError: null,
          claim: null,
          jobId: null,
          updatedAt: Date.now(),
        };
        setMeetings((prev) =>
          prev.map((m) =>
            m.id === meeting.id ? { ...m, ...donePatch, syncStatus: firebaseUid ? "cloud" : "local" } : m
          )
        );
        // patchMeetingInCloud strips `transcript` automatically; only metadata
        // (+ the transcriptStored flag) reaches the Firestore document.
        if (firebaseUid) void patchMeetingInCloud(firebaseUid, meeting.id, donePatch).catch(() => {});
        setCompletedTranscriptionId(meeting.id);
        return true;
      } catch (err) {
        const msg = String((err as Error)?.message || err || "Transcription failed");
        const failPatch: Partial<MeetingNote> = {
          status: "failed",
          lastError: msg,
          retryCount: baseRetry + 1,
          claim: null,
          jobId: null,
          updatedAt: Date.now(),
        };
        setMeetings((prev) => prev.map((m) => (m.id === meeting.id ? { ...m, ...failPatch } : m)));
        if (firebaseUid) void patchMeetingInCloud(firebaseUid, meeting.id, failPatch).catch(() => {});
        throw err;
      } finally {
        inFlightRef.current.delete(meeting.id);
        if (heartbeat != null) window.clearInterval(heartbeat);
      }
    },
    [firebaseUid, deviceId, getAudioBlobWithCloudFallback, waitForProcessingJobCompletion]
  );

  // Entry point for brand-new audio (recording stop + file upload): create the
  // durable pending record, then transcribe it.
  const startProcessingForAudio = useCallback(
    async ({
      audioBlob,
      storageKey,
      accent,
      duration,
      inputSourceLabel,
      fallbackTitle,
      preferredTitle,
    }: {
      audioBlob: Blob;
      mimeType: string;
      storageKey: string;
      accent: AccentMode;
      duration: number;
      inputSourceLabel: string;
      fallbackTitle: string;
      preferredTitle?: string;
    }) => {
      setProcessingPhase("transcribe");
      setProcessingProgressOverride(5);
      const meeting = createPendingRecording({
        storageKey,
        duration,
        accent,
        inputSourceLabel,
        fallbackTitle,
        preferredTitle,
      });
      await processRecording(meeting, audioBlob);
    },
    [createPendingRecording, processRecording, setProcessingPhase]
  );

  // Manual retry of an existing recording (resets backoff).
  const retryRecording = useCallback(
    async (meeting: MeetingNote) => {
      await processRecording(meeting, undefined, { manual: true });
    },
    [processRecording]
  );

  // Keep refs in sync so the background scan reads the latest state.
  const meetingsRef = useRef(meetings);
  useEffect(() => { meetingsRef.current = meetings; }, [meetings]);
  useEffect(() => { isProcessingRef.current = isProcessing; }, [isProcessing]);

  // Background auto-retry: re-transcribe any pending/failed recording (eligible by
  // backoff + retry cap). Runs on app open, when coming online, and periodically.
  // The cross-device claim + same-device in-flight guard prevent duplicate work.
  const runAutoRetryScan = useCallback(async () => {
    if (autoRetryRunningRef.current || isProcessingRef.current) return;
    if (isRecording) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    autoRetryRunningRef.current = true;
    try {
      const candidates = meetingsRef.current.filter(
        (m) => m.audioStorageKey && !m.deletedAt && isRetryableNow(m, Date.now())
      );
      for (const candidate of candidates) {
        if (isProcessingRef.current || isRecording) break;
        const latest = meetingsRef.current.find((x) => x.id === candidate.id);
        if (!latest || !isRetryableNow(latest, Date.now())) continue;
        try {
          await processRecording(latest);
        } catch {
          // Failure is already recorded on the recording; keep going.
        }
      }
    } finally {
      autoRetryRunningRef.current = false;
    }
  }, [isRecording, processRecording]);

  useEffect(() => {
    void runAutoRetryScan();
    const interval = window.setInterval(() => void runAutoRetryScan(), 60_000);
    return () => window.clearInterval(interval);
  }, [runAutoRetryScan]);

  // ── Connectivity monitor: auto-transcribe offline recordings on reconnect ──
  const isOnline = useConnectivityMonitor(
    useCallback(async () => {
      // On reconnect: first push any audio that never reached the cloud, then run
      // the auto-retry scan to transcribe pending/failed recordings.
      if (firebaseUid) {
        const needUpload = meetingsRef.current.filter(
          (m) => m.audioStorageKey && m.audioUploaded === false && !m.deletedAt
        );
        for (const m of needUpload) {
          try {
            const blob = await getAudioBlobWithCloudFallback(m.audioStorageKey!);
            if (!blob) continue;
            await saveAudioToCloud(firebaseUid, m.audioStorageKey!, blob);
            setMeetings((prev) => prev.map((x) => (x.id === m.id ? { ...x, audioUploaded: true } : x)));
            await patchMeetingInCloud(firebaseUid, m.id, { audioUploaded: true });
          } catch (err) {
            console.warn("Reconnect audio re-upload failed:", err);
          }
        }
      }
      void runAutoRetryScan();
    }, [firebaseUid, getAudioBlobWithCloudFallback, runAutoRetryScan])
  );

  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  const startRecording = useCallback(async () => {
    if (isRecording || isProcessing) return;
    try {
      // Use the same mic acquisition path as diagnostics to avoid input drift.
      const micStream = await requestMicStream();
      const micTrack = micStream.getAudioTracks()[0];
      if (!micTrack) {
        throw new Error("No microphone track available. Check browser microphone permissions.");
      }
      micStreamRef.current = micStream;

      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {
          // no-op
        });
      }

      // 3. Create the Destination (The single mixed stream we will record)
      const destination = ctx.createMediaStreamDestination();
      const mixBus = ctx.createGain();
      mixBus.gain.value = MIX_BUS_GAIN;
      mixBus.connect(destination);

      // 4. Add Microphone to Mix
      const micSource = ctx.createMediaStreamSource(micStream);
      const micHighPass = ctx.createBiquadFilter();
      micHighPass.type = "highpass";
      micHighPass.frequency.value = 90;
      const micCompressor = ctx.createDynamicsCompressor();
      micCompressor.threshold.value = -36;
      micCompressor.knee.value = 24;
      micCompressor.ratio.value = 3.2;
      micCompressor.attack.value = 0.003;
      micCompressor.release.value = 0.22;
      const micGain = ctx.createGain();
      micGain.gain.value = MIC_RECORDING_GAIN;
      micSource.connect(micHighPass);
      micHighPass.connect(micCompressor);
      micCompressor.connect(micGain);
      micGain.connect(mixBus);

      // 5. Add System Audio to Mix (if shared)
      const currentDisplayStream = displayStreamRef.current;
      if (shareMeetingAudio && currentDisplayStream) {
        try {
          const displayAudioTracks = currentDisplayStream.getAudioTracks();
          if (displayAudioTracks.length > 0) {
            const systemStream = new MediaStream(displayAudioTracks);
            const systemSource = ctx.createMediaStreamSource(systemStream);
            const systemGain = ctx.createGain();
            systemGain.gain.value = SYSTEM_RECORDING_GAIN;
            systemSource.connect(systemGain);
            systemGain.connect(mixBus);
          }
        } catch (err) {
          console.warn("Could not mix system audio", err);
        }
      }

      // --- SILENT KEEPALIVE: Keep AudioContext alive on mobile/iOS without producing any sound ---
      // Using a ScriptProcessor with zero output instead of an oscillator avoids the audible hum.
      try {
        const silentProcessor = ctx.createScriptProcessor(256, 1, 1);
        silentProcessor.onaudioprocess = () => { /* intentionally silent */ };
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0; // absolute zero output - no sound emitted
        silentProcessor.connect(silentGain);
        silentGain.connect(ctx.destination);
        (ctx as any)._silentProcessor = silentProcessor;
        (ctx as any)._silentGain = silentGain;
      } catch (err) {
        console.warn("Silent keepalive setup failed (non-critical)", err);
      }
      // --- END SILENT KEEPALIVE ---

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -96;
      analyser.maxDecibels = -6;
      analyserRef.current = analyser;

      // FIX: Connect SOURCE to Analyser, NOT the Destination node
      micGain.connect(analyser);

      const recordingStream = destination.stream;
      const supportedMimeType = pickRecorderMimeType();
      const mediaRecorder = supportedMimeType
        ? new MediaRecorder(recordingStream, { mimeType: supportedMimeType })
        : new MediaRecorder(recordingStream);
      mediaRecorderRef.current = mediaRecorder;
      recordingMimeTypeRef.current = mediaRecorder.mimeType || "audio/webm";
      audioChunksRef.current = [];

      // AUTO-SAVE: Generate a Session ID
      const newSessionId = `session_${Date.now()}`;
      setCurrentSessionId(newSessionId);

      mediaRecorder.ondataavailable = async (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
          try {
            await appendAudioChunk(newSessionId, e.data);
          } catch (err) {
            console.error("Auto-save failed", err);
          }
        }
      };

      mediaRecorder.onerror = () => {
        showToast("Recorder error. Try again or switch browser.", "info");
      };

      mediaRecorder.onstart = () => {
        recordingStartedAtRef.current = Date.now();
        setRecordingTime(0);
        setIsRecording(true);
      };

      mediaRecorder.start(4000);
      void requestWakeLock();
      showToast("Recording started — saving automatically", "info");
    } catch (err) {
      cleanupRecordingResources();
      const message = err instanceof Error ? err.message : "Microphone access is required for ScribeAI.";
      showToast(message, "info");
    }
  }, [cleanupRecordingResources, isProcessing, isRecording, requestMicStream, requestWakeLock, shareMeetingAudio, showToast]);

  const stopRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;

    setIsRecording(false);
    setIsProcessing(true);
    setProcessingPhase("finalize");
    void releaseWakeLock();

    recorder.onstop = async () => {
      const startedAt = recordingStartedAtRef.current;
      const computedDuration = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 1000)) : recordingTime;
      let storageKey = "";

      try {
        setProcessingPhase("finalize");
        setRecordingTime(computedDuration);

        if (!audioChunksRef.current.length) {
          showToast("No audio captured. Keep screen awake and retry.", "info");
          return;
        }

        const recordedMimeType = recordingMimeTypeRef.current || "audio/webm";
        const transcriptionMimeType = normalizeMimeTypeForTranscription(recordedMimeType);
        const audioBlob = new Blob(audioChunksRef.current, { type: transcriptionMimeType });
        storageKey = `audio_${Date.now()}`;
        await saveAudioBlob(storageKey, audioBlob);

        // AUTO-SAVE CLEANUP: If successful, clear temp chunks
        if (currentSessionId) {
          await clearAudioChunks(currentSessionId);
          setCurrentSessionId(null);
        }

        // CLOUD-FIRST: the recording becomes a durable record (local + cloud) the
        // moment we stop — BEFORE transcription — so it can never be lost.
        const meeting = createPendingRecording({
          storageKey,
          duration: computedDuration,
          accent: accentMode,
          inputSourceLabel: inputSource,
          fallbackTitle: "New Recording",
          dateIso: new Date(startedAt || Date.now()).toISOString(),
        });

        if (!isOnline) {
          showToast("Saved. Will transcribe automatically when you're back online.", "info");
        } else {
          setProcessingPhase("transcribe");
          showToast("Saved — transcribing…", "info");
          try {
            await processRecording(meeting, audioBlob);
            showToast("Session processed", "success");
          } catch {
            showToast("Transcription failed — recording saved. It will retry automatically, or tap Retry.", "info");
          }
        }
      } catch (err) {
        // Reaching here means we couldn't even persist the audio locally.
        console.error(err);
        const message = String((err as Error)?.message || err || "Recording could not be saved");
        showToast(`Recording error: ${message}`, "info");
      } finally {
        setIsProcessing(false);
        setProcessingPhase(null);
        setIsRecording(false);

        // CLEANUP: Release Wake Lock and Stop Oscillator
        try {
          await releaseWakeLock();
          if (audioContextRef.current && (audioContextRef.current as any)._dummyOsc) {
            try { (audioContextRef.current as any)._dummyOsc.stop(); } catch { }
          }
          audioContextRef.current?.close();
        } catch {
          // ignore
        }
        audioContextRef.current = null;

        // CRITICAL: Stop all mic tracks to release the OS microphone and remove the browser tab indicator
        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((track) => track.stop());
          micStreamRef.current = null;
        }
      }
    };

    try {
      recorder.requestData();
    } catch {
      // no-op
    }
    recorder.stop();
  }, [accentMode, currentSessionId, inputSource, recordingTime, releaseWakeLock, setProcessingPhase, showToast, startProcessingForAudio]);

  const persistAndProcessUpload = useCallback(async (file: File): Promise<
    { durable: false; skipped: boolean } |
    { durable: true; skipped: boolean; processed: boolean; storageKey: string; meetingId: string }
  > => {
    if (uploadBusyRef.current || isProcessingRef.current || isProcessing || isRecording || mediaRecorderRef.current?.state === 'recording') return { durable: false, skipped: true };
    uploadBusyRef.current = true;
    let saved: { storageKey: string; meetingId: string } | null = null;
    try {
      setIsProcessing(true);
      setProcessingPhase("finalize");

      const mediaDuration = await getMediaDuration(file);
      const durationSeconds = mediaDuration !== null ? Math.max(0, Math.round(mediaDuration)) : 0;

      if (file.type.startsWith("video")) {
        if (mediaDuration !== null) {
          if (mediaDuration > MAX_AUDIO_DURATION_SECONDS) {
            showToast("Audio longer than 90 minutes is not recommended; please trim before upload.", "info");
          } else {
            showToast("Video validated; running transcription and analysis.", "info");
          }
        } else {
          showToast("Could not determine video duration; proceeding with processing.", "info");
        }
      }

      const mimeType = normalizeMimeType(file);
      const storageKey = `upload_${Date.now()}_${file.name || 'audio'}`;

      // A failed local commit must propagate; analysis is not an audio backup.
      await saveAudioBlob(storageKey, file);
      const titleFromName = (file.name || 'Uploaded Audio').replace(/\.[^/.]+$/, '');
      const meeting = createPendingRecording({
        storageKey, accent: accentMode, duration: durationSeconds,
        inputSourceLabel: "Uploaded File", fallbackTitle: "Uploaded Audio",
        preferredTitle: titleFromName || undefined, requireLocalLink: true,
      });
      saved = { storageKey, meetingId: meeting.id };
      showToast("Transcribing upload...", "info");
      const processed = await processRecording(meeting, file);
      if (processed) showToast('Upload processed', 'success');
      else showToast('Audio saved; processing skipped. Tap Retry when ready.', 'info');
      return { durable: true, skipped: !processed, processed, ...saved };
    } catch (err: any) {
      console.error(err);
      const msg = String(err?.message || err || 'Upload failed');
      showToast(saved ? `Audio saved; transcription failed: ${msg}. Tap Retry.` : `Upload failed: ${msg}`, 'info');
      return saved ? { durable: true, skipped: false, processed: false, ...saved } : { durable: false, skipped: false };
    } finally {
      uploadBusyRef.current = false;
      setIsProcessing(false);
      setProcessingPhase(null);
    }
  }, [accentMode, isProcessing, isRecording, setProcessingPhase, showToast, createPendingRecording, processRecording]);

  // Preserve the existing upload callback contract for every entry point.
  const handleUploadAudio = useCallback(async (file: File): Promise<void> => {
    await persistAndProcessUpload(file);
  }, [persistAndProcessUpload]);

  const handleShareMeetingAudio = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: true,
      });

      if (!stream.getAudioTracks().length) {
        stopStreamSafely(stream);
        showToast("No system audio detected. Enable meeting/tab audio and retry.", "info");
        return;
      }

      stream.getAudioTracks().forEach((track) => {
        track.addEventListener("ended", () => {
          setShareMeetingAudio(false);
          setDisplayStreamState(null);
          showToast("Meeting audio share ended", "info");
        });
      });

      stream.getVideoTracks().forEach((track) => track.stop());
      setDisplayStreamState(stream);
      setShareMeetingAudio(true);
      showToast("Meeting audio shared", "info");
    } catch {
      showToast("Meeting audio share cancelled", "info");
    }
  }, [setDisplayStreamState, showToast]);

  const clearRecapCooldownTimer = useCallback(() => {
    if (recapCooldownTimerRef.current !== null) {
      window.clearInterval(recapCooldownTimerRef.current);
      recapCooldownTimerRef.current = null;
    }
  }, []);

  const startRecapCooldown = useCallback(() => {
    recapCooldownUntilRef.current = Date.now() + AI_BRIEF_CLICK_COOLDOWN_MS;
    setRecapCooldownRemaining(Math.ceil(AI_BRIEF_CLICK_COOLDOWN_MS / 1000));
    clearRecapCooldownTimer();
    recapCooldownTimerRef.current = window.setInterval(() => {
      const remainingMs = recapCooldownUntilRef.current - Date.now();
      if (remainingMs <= 0) {
        setRecapCooldownRemaining(0);
        clearRecapCooldownTimer();
        return;
      }
      setRecapCooldownRemaining(Math.ceil(remainingMs / 1000));
    }, 1000);
  }, [clearRecapCooldownTimer]);

  useEffect(() => {
    return () => {
      clearRecapCooldownTimer();
    };
  }, [clearRecapCooldownTimer]);

  const recapWavBlobRef = useRef<Blob | null>(null);

  const playRecap = useCallback(async () => {
    if (!selectedMeeting?.summary) {
      showToast("No summary to recap", "info");
      return;
    }
    if (recapLoading) {
      showToast("AI brief is already processing. Please wait.", "info");
      return;
    }

    const currentHash = simpleHash(JSON.stringify(selectedMeeting.summary));

    // Check cache first
    try {
      const cached = await getRecapAudio(selectedMeeting.id);
      if (cached && cached.summaryHash === currentHash) {
        resetRecapState();
        const pcmBytes = decodeBase64ToUint8(cached.audioBase64);
        const wavBlob = buildWavBlob(pcmBytes, 24000);
        recapWavBlobRef.current = wavBlob;
        const url = URL.createObjectURL(wavBlob);
        setRecapAudioUrl(url);
        const audio = audioRef.current;
        if (audio) {
          audio.src = url;
          await audio.play();
        }
        showToast("Playing Neural Brief (cached)");
        return;
      }
    } catch {
      // Cache miss — proceed to API
    }

    const remainingMs = recapCooldownUntilRef.current - Date.now();
    if (remainingMs > 0) {
      const remainingSeconds = Math.ceil(remainingMs / 1000);
      showToast(`AI brief is processing. Retry in ${remainingSeconds}s.`, "info");
      return;
    }

    startRecapCooldown();
    setRecapLoading(true);
    try {
      const audioData = await generateAudioRecap(selectedMeeting.summary);
      if (!audioData) {
        showToast("No audio returned", "info");
        return;
      }
      // Cache the TTS result
      saveRecapAudio(selectedMeeting.id, audioData, currentHash).catch(() => {});
      resetRecapState();
      const pcmBytes = decodeBase64ToUint8(audioData);
      const wavBlob = buildWavBlob(pcmBytes, 24000);
      recapWavBlobRef.current = wavBlob;
      const url = URL.createObjectURL(wavBlob);
      setRecapAudioUrl(url);
      const audio = audioRef.current;
      if (audio) {
        audio.src = url;
        await audio.play();
      }
      showToast("Playing Neural Brief");
    } catch (err) {
      console.error("Playback error", err);
      showToast("Audio recap failed", "info");
    } finally {
      setRecapLoading(false);
    }
  }, [recapLoading, selectedMeeting, showToast, startRecapCooldown]);

  const toggleRecapPlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      await audio.play();
    } else {
      audio.pause();
    }
  }, []);

  const stopRecapPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setIsRecapPlaying(false);
  }, []);

  const seekRecap = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const tick = () => {
      const startedAt = recordingStartedAtRef.current;
      if (!startedAt) return;
      setRecordingTime(Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const micConfidenceState: "ok" | "warming" | "idle" =
    !diagnosticsEnabled ? "idle" : micConfidenceOk ? "ok" : micLevel >= MIC_CONFIDENCE_THRESHOLD ? "warming" : "idle";

  const systemConfidenceState: "ok" | "warming" | "idle" | "blocked" = !diagnosticsEnabled
    ? "idle"
    : !hasSystemDiagnosticsInput
      ? "blocked"
      : systemConfidenceOk
        ? "ok"
        : systemLevel >= SYSTEM_CONFIDENCE_THRESHOLD
          ? "warming"
          : "idle";

  const activeProcessingIndex = PROCESSING_PHASES.findIndex((phase) => phase.key === processingPhaseKey);
  const activeProcessingPhase = activeProcessingIndex >= 0 ? PROCESSING_PHASES[activeProcessingIndex] : null;
  const phaseBasedProgressPercent =
    activeProcessingIndex >= 0 ? Math.round(((activeProcessingIndex + 1) / PROCESSING_PHASES.length) * 100) : 0;
  const processingProgressPercent =
    processingProgressOverride !== null
      ? Math.max(0, Math.min(100, processingProgressOverride))
      : phaseBasedProgressPercent;
  const recapCoolingDown = recapCooldownRemaining > 0;

  const getBadgeClass = (state: "ok" | "warming" | "idle" | "blocked") => {
    if (state === "ok") return "border-emerald-500/40 bg-emerald-500/20 text-emerald-300";
    if (state === "warming") return "border-amber-500/40 bg-amber-500/20 text-amber-300";
    if (state === "blocked") return "border-rose-500/40 bg-rose-500/20 text-rose-300";
    return "border-slate-500/40 bg-slate-500/20 text-slate-300";
  };

  const layoutProps = {
    view,
    setView,
    theme,
    setTheme,
    searchQuery,
    setSearchQuery,
    toast,
    accountLabel,
    onSignOut,
    isAuthBusy,
  };

  const calendarProviders = [
    {
      id: "google",
      name: "Google Calendar",
      icon: "📅",
      description: "Sync Google Meet and Calendar events so Auto-Record can arm ahead of time.",
      connected: calendarConnected.google,
    },
    {
      id: "microsoft",
      name: "Microsoft 365 Calendar",
      icon: "📆",
      description: "Harvest Teams and Outlook invites for instant reminders.",
      connected: calendarConnected.microsoft,
    },
  ];

  const analyticsMetricList = [
    { key: "transcribe", label: "Transcriptions", accent: "from-violet-500/80 to-violet-500/60" },
    { key: "analyze", label: "Summaries", accent: "from-emerald-500/80 to-cyan-500/60" },
    { key: "ask", label: "Q&A", accent: "from-fuchsia-500/80 to-pink-500/60" },
    { key: "draftEmail", label: "Email drafts", accent: "from-orange-500/80 to-amber-500/60" },
    { key: "audioRecap", label: "Audio recaps", accent: "from-teal-500/80 to-sky-500/60" },
    { key: "support", label: "Support", accent: "from-rose-500/80 to-red-500/60" },
  ];

  /** -----------------------------
   * Views
   * ------------------------------ */

  return (
    <Layout {...layoutProps} isRecording={isRecording}>
      {view === "landing" && <HomeView meetings={meetings} setView={setView} onOpenMeeting={id => { setSelectedMeetingId(id); setView("details"); }} recoveryCount={sortedRecoverySessions.length} recoverySessionId={latestRecoverySessionId || null} restoringSessionId={restoringSessionId} onRecover={recoverSession} onDiscardRecovery={discardRecoverySession} />}
      {/* COMPLETION BANNER */}
      {completedTranscriptionId && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] animate-bounce-in">
          <div className="animate-completion-glow rounded-full">
            <button
              onClick={() => {
                setSelectedMeetingId(completedTranscriptionId);
                setCompletedTranscriptionId(null);
                setView("details");
              }}
              className="flex items-center gap-3 px-6 py-3.5 bg-violet-600 hover:bg-violet-500 text-white rounded-full shadow-[0_10px_40px_-10px_rgba(79,70,229,0.8)] border border-violet-400/30 transition-all font-semibold active:scale-95"
            >
              <span className="flex h-3 w-3 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-40"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
              </span>
              Transcription Ready. View Now.
              <span className="opacity-70 text-[10px] ml-1">→</span>
            </button>
          </div>
        </div>
      )}

      {/* AUTO-LISTEN BANNER (MVP) */}
      {autoListenEnabled && autoListenBannerId && nextAutoListenEvent && nextAutoListenEvent.id === autoListenBannerId && (
        <div className="max-w-7xl mx-auto mb-6">
          <div className="relative overflow-hidden rounded-[2rem] border border-violet-500/30 bg-violet-600/10 backdrop-blur-xl p-4 sm:p-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
                  <span className="text-[10px] font-black uppercase tracking-[0.25em] text-violet-400">
                    Auto-record armed
                  </span>
                </div>
                <div className="mt-2 font-black text-white text-base sm:text-lg leading-tight">
                  {nextAutoListenEvent.title || "Upcoming meeting"}
                </div>
                <div className="mt-1 text-[11px] font-bold text-slate-300">
                  Starts at {formatRecordedAt(nextAutoListenEvent.startTime)}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={async () => {
                    setView("recorder");
                    showToast("Ready to capture. Tap mic to allow access.", "info");
                    // Browser mic access still requires user gesture.
                    // We can safely start recording here because this click IS a gesture.
                    try {
                      await startRecording();
                    } catch {
                      // If permissions block, user can tap the mic button.
                    }
                  }}
                  disabled={isRecording || isProcessing}
                  className="px-5 py-3 rounded-2xl bg-violet-600 text-white text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-violet-700 transition disabled:opacity-50"
                >
                  Start Listening
                </button>
                {nextAutoListenEvent.joinUrl && (
                  <a
                    href={nextAutoListenEvent.joinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 rounded-2xl border border-white/20 bg-white/90 text-violet-500 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-white transition"
                  >
                    Join Meeting
                  </a>
                )}
                <button
                  onClick={() => {
                    setDismissedEventIds((prev) => Array.from(new Set([...prev, autoListenBannerId])));
                    setAutoListenBannerId(null);
                  }}
                  className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-white/80 text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DASHBOARD */}
      {view === "dashboard" && (
        <DashboardView cloudMeetings={cloudMeetings} filteredTeamFeed={filteredTeamFeed} formatDurationHMS={formatDurationHMS} formatRecordedAt={formatRecordedAt} formatTime={formatTime} isOnline={isOnline} personalMeetings={personalMeetings} retryRecording={retryRecording} setEnterpriseDetail={setEnterpriseDetail} setMeetings={setMeetings} setSelectedMeetingId={setSelectedMeetingId} setTeamFeedDateRange={setTeamFeedDateRange} setTeamFeedFilter={setTeamFeedFilter} setView={setView} setWorkspaceTab={setWorkspaceTab} showToast={showToast} syncToCloud={syncToCloud} teamFeedDateRange={teamFeedDateRange} teamFeedFilter={teamFeedFilter} teamFeedMeetings={teamFeedMeetings} Tooltip={Tooltip} workspaceTab={workspaceTab} />
      )}

      {/* RECORDER */}
      {view === "recorder" && (
        <RecorderView accentMode={accentMode} activeProcessingIndex={activeProcessingIndex} activeProcessingPhase={activeProcessingPhase} analyserRef={analyserRef} audioInputDevices={audioInputDevices} clearDisplayStream={clearDisplayStream} diagnosticsEnabled={diagnosticsEnabled} diagnosticsLoading={diagnosticsLoading} diagnosticsNote={diagnosticsNote} discardRecoverySession={discardRecoverySession} finalCaptions={finalCaptions} formatTime={formatTime} gateSensitivity={gateSensitivity} getBadgeClass={getBadgeClass} handleShareMeetingAudio={handleShareMeetingAudio} handleUploadAudio={handleUploadAudio} hasSystemDiagnosticsInput={hasSystemDiagnosticsInput} inputSource={inputSource} interimCaption={interimCaption} isOnline={isOnline} isProcessing={isProcessing} isRecording={isRecording} latestRecoverySessionId={latestRecoverySessionId} liveTranscriptSupported={liveTranscriptSupported} micConfidenceState={micConfidenceState} micLevel={micLevel} PROCESSING_PHASES={PROCESSING_PHASES} processingProgressPercent={processingProgressPercent} recordingTime={recordingTime} recoverSession={recoverSession} refreshAudioInputs={refreshAudioInputs} restoringSessionId={restoringSessionId} selectedMicDeviceId={selectedMicDeviceId} setAccentMode={setAccentMode} setGateSensitivity={setGateSensitivity} setInputSource={setInputSource} setSelectedMicDeviceId={setSelectedMicDeviceId} shareMeetingAudio={shareMeetingAudio} sortedRecoverySessions={sortedRecoverySessions} startDiagnostics={startDiagnostics} startRecording={startRecording} stopDiagnostics={stopDiagnostics} stopRecording={stopRecording} systemConfidenceState={systemConfidenceState} systemLevel={systemLevel} />
      )}





      {/* DETAILS */}
      {view === "details" && selectedMeeting && (
        <DetailsView audioRef={audioRef} downloadAudio={downloadAudio} firebaseUid={firebaseUid} formatMeetingForWhatsApp={formatMeetingForWhatsApp} formatRecordedAt={formatRecordedAt} formatTime={formatTime} isRecapPlaying={isRecapPlaying} playRecap={playRecap} recapAudioUrl={recapAudioUrl} recapCooldownRemaining={recapCooldownRemaining} recapCoolingDown={recapCoolingDown} recapDuration={recapDuration} recapLoading={recapLoading} recapWavBlobRef={recapWavBlobRef} seekRecap={seekRecap} selectedMeeting={selectedMeeting} setMeetings={setMeetings} setView={setView} showToast={showToast} stopRecapPlayback={stopRecapPlayback} syncToCloud={syncToCloud} toggleRecapPlayback={toggleRecapPlayback} />
      )}

      {/* INTEGRATIONS */}
      {view === "integrations" && (
        <IntegrationsView calendarProviders={calendarProviders} integrations={integrations} setIntegrations={setIntegrations} showToast={showToast} startOAuth={startOAuth} Tooltip={Tooltip} />
      )}

      {/* HELP */}
      {view === "help" && (
        <HelpView HELP_ARTICLES={HELP_ARTICLES} setActiveArticle={setActiveArticle} setIsSupportOpen={setIsSupportOpen} Tooltip={Tooltip} />
      )}

      {/* ANALYTICS */}
      {view === "analytics" && (
        <AnalyticsView accentMode={accentMode} analyticsError={analyticsError} analyticsLoading={analyticsLoading} analyticsMetricList={analyticsMetricList} analyticsMetrics={analyticsMetrics} cloudMeetings={cloudMeetings} fetchAnalytics={fetchAnalytics} meetings={meetings} personalMeetings={personalMeetings} />
      )}

      {/* SETTINGS */}
      {view === "settings" && (
        <SettingsView accentMode={accentMode} autoListenEnabled={autoListenEnabled} autoListenLeadMinutes={autoListenLeadMinutes} gateSensitivity={gateSensitivity} loadUpcomingEvents={loadUpcomingEvents} setAccentMode={setAccentMode} setAutoListenEnabled={setAutoListenEnabled} setAutoListenLeadMinutes={setAutoListenLeadMinutes} setGateSensitivity={setGateSensitivity} showToast={showToast} />
      )}

      {/* MODALS */}
      {activeArticle && (
        <FeatureDialog label="Help article" onClose={()=>setActiveArticle(null)}>
          <div className="max-w-xl w-full p-8 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-3xl space-y-5 relative">
            <button onClick={() => setActiveArticle(null)} className="absolute top-6 right-7 text-slate-500 hover:text-violet-400 font-black">
              ✕
            </button>
            <h2 className="text-2xl font-black text-violet-400">{activeArticle.title}</h2>
            <p className="text-base leading-relaxed text-slate-700 dark:text-slate-300 font-medium">{activeArticle.content}</p>
            <button aria-label="Close help article"
              onClick={() => setActiveArticle(null)}
              className="bg-violet-600 text-white px-7 py-3 rounded-xl font-black text-xs uppercase tracking-widest"
            >
              Acknowledge
            </button>
          </div>
        </FeatureDialog>
      )}

      {enterpriseDetail && (
        <FeatureDialog label="Shared meeting" onClose={()=>setEnterpriseDetail(null)}>
          <div className="max-w-xl w-full max-h-[80vh] overflow-y-auto p-8 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-3xl space-y-5 relative">
            <button aria-label="Close shared meeting"
              onClick={() => setEnterpriseDetail(null)}
              className="absolute top-6 right-7 text-slate-500 hover:text-violet-400 font-black"
            >
              ✕
            </button>
            <div className="space-y-1">
              <p className="text-[10px] font-black uppercase text-violet-400">{enterpriseDetail.type} &middot; {formatRecordedAt(enterpriseDetail.date)}</p>
              <h2 className="text-2xl font-black">{enterpriseDetail.title}</h2>
              <p className="text-[10px] font-bold text-slate-500">{formatTime(enterpriseDetail.duration)} &middot; Shared by {enterpriseDetail.sharedBy?.slice(0, 12) || "team member"}</p>
            </div>

            {enterpriseDetail.summary && typeof enterpriseDetail.summary === "object" && (
              <div className="space-y-4">
                {(enterpriseDetail.summary as AISummary).executiveSummary?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-violet-400 mb-2">Summary</p>
                    <ul className="space-y-1">
                      {(enterpriseDetail.summary as AISummary).executiveSummary.map((s, i) => (
                        <li key={i} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-medium">- {s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {(enterpriseDetail.summary as AISummary).actionItems?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-violet-400 mb-2">Action Items</p>
                    <ul className="space-y-1">
                      {(enterpriseDetail.summary as AISummary).actionItems.map((a, i) => (
                        <li key={i} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-medium">{"\u2610"} {a}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {(enterpriseDetail.summary as AISummary).decisions?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-violet-400 mb-2">Decisions</p>
                    <ul className="space-y-1">
                      {(enterpriseDetail.summary as AISummary).decisions.map((d, i) => (
                        <li key={i} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 font-medium">{"\u2713"} {d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {!enterpriseDetail.summary && (
              <p className="text-base leading-relaxed text-slate-700 dark:text-slate-300 font-medium italic">
                No summary available for this meeting.
              </p>
            )}

            <div className="flex items-center gap-3">
              <div className="flex-1 bg-violet-600/10 p-4 rounded-2xl flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
                <span className="text-[10px] font-black uppercase">{enterpriseDetail.teamStatus || "Shared"}</span>
              </div>
              <button
                onClick={() => {
                  const text = formatMeetingForWhatsApp(enterpriseDetail);
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                }}
                className="h-full px-5 py-4 rounded-2xl bg-green-600/10 border border-green-500/20 text-green-500 text-[9px] font-black uppercase tracking-widest hover:bg-green-600/20 transition-all"
              >
                WhatsApp
              </button>
            </div>
          </div>
        </FeatureDialog>
      )}

      {isSupportOpen && (
        <FeatureDialog label="App support" onClose={()=>setIsSupportOpen(false)}>
          <div className="max-w-3xl w-full h-[75vh] max-[360px]:h-[80vh] flex flex-col p-7 max-[360px]:p-4 rounded-[2.5rem] max-[360px]:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-3xl relative">
            <button aria-label="Close app support"
              onClick={() => setIsSupportOpen(false)}
              className="absolute top-6 right-7 text-slate-500 hover:text-violet-400 font-black"
            >
              ✕
            </button>

            <h2 className="text-2xl font-black mb-6">App support</h2>

            <div className="flex-1 overflow-y-auto space-y-3 mb-5 pr-2">
              {supportChat.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] p-4 rounded-2xl ${m.role === "user"
                      ? "bg-violet-600 text-white"
                      : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10"
                      }`}
                  >
                    <p className="text-xs font-bold leading-relaxed whitespace-pre-wrap">{m.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 bg-slate-50 dark:bg-white/5 p-3 rounded-2xl border border-slate-200 dark:border-white/10">
              <input
                type="text"
                value={supportInput}
                onChange={(e) => setSupportInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSupportSend()}
                aria-label="Question for app support" placeholder="Ask about ScribeAI..."
                className="flex-1 bg-transparent border-none outline-none text-slate-900 dark:text-white text-xs font-bold pl-2"
              />
              <button
                onClick={handleSupportSend}
                className="bg-violet-600 px-6 py-3 rounded-xl font-black text-[9px] uppercase tracking-widest text-white shadow-lg"
              >
                Send message
              </button>
            </div>
          </div>
        </FeatureDialog>
      )}

      {/* ── TEAM WORKSPACE ──────────────────────────────────────────────── */}
      {view === "team" && (
        <TeamWorkspaceView
          firebaseUid={firebaseUid}
          userEmail={accountLabel}
          meetings={meetings}
          showToast={showToast}
        />
      )}
    </Layout>
  );
};

export default App;
