import { useCallback, useEffect, useRef, useState } from "react";
import { Moon, RotateCcw, Sun } from "lucide-react";
import { ChatConsole } from "./components/ChatConsole.tsx";
import { DeviceBridgeModal } from "./components/DeviceBridgeModal.tsx";
import { GestureVisionPanel } from "./components/GestureVisionPanel.tsx";
import { PhoneViewport } from "./components/PhoneViewport.tsx";
import type { HandGestureType } from "./lib/gestureDetector.ts";
import { applyPhoneToolCall, INITIAL_PHONE_STATE } from "./lib/phoneReducer.ts";
import { soundEngine, triggerHaptic } from "./lib/soundEngine.ts";
import {
  type AudioRecorderHandle,
  type GeminiVoiceName,
  speakWithGeminiTts,
  startAudioCommandRecorder,
  stopSpeaking,
} from "./lib/voiceService.ts";
import type { ActionReceipt, ChatMessage, PhoneAppId, PhoneState } from "./types/phone.ts";

const STORAGE_PHONE_KEY = "pocketpilot_phone_state_v1";
const STORAGE_CHAT_KEY = "pocketpilot_chat_history_v1";
const STORAGE_WEBHOOK_KEY = "pocketpilot_webhook_url_v1";
const STORAGE_THEME_KEY = "pocketpilot_theme_v1";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome_1",
  role: "assistant",
  timestamp: nowLabel(),
  text: "Hi! Ask me any question or tell me what to do on your phone—like setting alarms, sending texts, toggling Wi-Fi or Do Not Disturb, adjusting brightness, playing music, or taking a note.",
};

type NavSection = "console" | "apps" | "history" | "bridge";

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function App() {
  const [darkUi, setDarkUi] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === "dark";
    } catch {
      return false;
    }
  });

  const [phoneState, setPhoneState] = useState<PhoneState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PHONE_KEY);
      if (saved) {
        return { ...INITIAL_PHONE_STATE, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_PHONE_STATE;
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CHAT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [WELCOME_MESSAGE];
  });

  const [webhookUrl, setWebhookUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_WEBHOOK_KEY) || "";
    } catch {
      return "";
    }
  });

  const [isSending, setIsSending] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>("Kore");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSection>("console");
  const [mobileTab, setMobileTab] = useState<"chat" | "phone">("chat");
  const [bridgeModalOpen, setBridgeModalOpen] = useState(false);

  // 24/7 Camera & Gesture state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [gestureLog, setGestureLog] = useState<ActionReceipt[]>([]);
  const [lastGesture, setLastGesture] = useState<{
    gesture: HandGestureType;
    label: string;
    time: string;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recorderRef = useRef<AudioRecorderHandle | null>(null);
  const phoneStateRef = useRef(phoneState);
  phoneStateRef.current = phoneState;

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkUi) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkUi ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [darkUi]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PHONE_KEY, JSON.stringify(phoneState));
    } catch {
      // ignore
    }
  }, [phoneState]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach((t) => t.stop());
      stopSpeaking();
    };
  }, [cameraStream]);

  const allActionReceipts: ActionReceipt[] = [
    ...gestureLog,
    ...messages.flatMap((m) => m.actions ?? []),
  ].slice(0, 60);

  const latestAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && !m.error);

  const forwardWebhook = useCallback(
    async (actions: ActionReceipt[], updatedState: PhoneState) => {
      if (!webhookUrl || actions.length === 0) return;
      try {
        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "PocketPilot",
            actions,
            phoneState: updatedState,
            timestamp: new Date().toISOString(),
          }),
        });
      } catch {
        // Non-blocking physical device webhook forwarding
      }
    },
    [webhookUrl]
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: "user",
        text,
        timestamp: nowLabel(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsSending(true);

      try {
        const res = await fetch(`${API_BASE}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: messages.map((m) => ({ role: m.role, text: m.text })),
            phoneState: phoneStateRef.current,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Server error (${res.status})`);
        }

        if (data.updatedPhoneState) {
          setPhoneState(data.updatedPhoneState);
        }

        const actions: ActionReceipt[] = Array.isArray(data.actions) ? data.actions : [];
        if (actions.length > 0) {
          soundEngine.playTone(587.33, 0.08, "sine", 0.12);
          forwardWebhook(actions, data.updatedPhoneState ?? phoneStateRef.current);
        }

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.reply,
          timestamp: nowLabel(),
          actions,
          sources: Array.isArray(data.sources) ? data.sources : [],
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (voiceOutputEnabled) {
          speakWithGeminiTts(data.reply, selectedVoice, setIsSpeaking);
        }
      } catch (err: any) {
        const errMsg: ChatMessage = {
          id: `err_${Date.now()}`,
          role: "assistant",
          text:
            err?.message ||
            "Unable to reach the assistant right now. Please try again.",
          timestamp: nowLabel(),
          error: true,
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsSending(false);
      }
    },
    [forwardWebhook, messages, selectedVoice, voiceOutputEnabled]
  );

  const handleToggleWebSpeech = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    stopSpeaking();
    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        handleSendMessage(transcript);
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }, [handleSendMessage, isListening]);

  const handleToggleAudioRecord = useCallback(async () => {
    if (isRecordingAudio && recorderRef.current) {
      setIsRecordingAudio(false);
      try {
        const transcript = await recorderRef.current.stopAndTranscribe();
        recorderRef.current = null;
        if (transcript) {
          handleSendMessage(transcript);
        }
      } catch (err: any) {
        recorderRef.current = null;
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: "assistant",
            text: err?.message || "Could not transcribe audio command.",
            timestamp: nowLabel(),
            error: true,
          },
        ]);
      }
      return;
    }

    stopSpeaking();
    try {
      const handle = await startAudioCommandRecorder();
      recorderRef.current = handle;
      setIsRecordingAudio(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "assistant",
          text: "Microphone access was denied or unavailable.",
          timestamp: nowLabel(),
          error: true,
        },
      ]);
    }
  }, [handleSendMessage, isRecordingAudio]);

  const handleToggle247Camera = useCallback(async () => {
    if (cameraActive) {
      cameraStream?.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
      setCameraActive(false);
      return;
    }

    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      setCameraStream(stream);
      setCameraActive(true);
    } catch {
      setCameraError(
        "Camera permission blocked or no camera detected. You can still test gestures below."
      );
      setCameraActive(false);
    }
  }, [cameraActive, cameraStream]);

  const handleGestureDetected = useCallback(
    (gesture: HandGestureType) => {
      triggerHaptic(25);
      const time = nowLabel();

      setPhoneState((prev) => {
        let res: ReturnType<typeof applyPhoneToolCall>;
        let label = "";

        switch (gesture) {
          case "open_palm":
            label = "Open Palm · Opened Gemini";
            res = applyPhoneToolCall(prev, "open_assistant", { open: true });
            break;
          case "swipe_left":
            label = "Swipe Left · Next Track";
            res = applyPhoneToolCall(prev, "control_music", { action: "next" });
            break;
          case "swipe_right":
            label = "Swipe Right · Previous Track";
            res = applyPhoneToolCall(prev, "control_music", { action: "previous" });
            break;
          case "swipe_up":
            label = "Swipe Up · Volume Up";
            res = applyPhoneToolCall(prev, "set_volume", {
              level: Math.min(100, prev.volume + 15),
              muted: false,
            });
            break;
          case "swipe_down":
            label = "Swipe Down · Volume Down";
            res = applyPhoneToolCall(prev, "set_volume", {
              level: Math.max(0, prev.volume - 15),
            });
            break;
          case "closed_fist":
            label = "Closed Fist · Pause / Mute";
            res = prev.music.playing
              ? applyPhoneToolCall(prev, "control_music", { action: "pause" })
              : applyPhoneToolCall(prev, "set_volume", { muted: !prev.muted });
            break;
          case "wave":
            label = "Wave · Toggle Flashlight";
            res = applyPhoneToolCall(prev, "toggle_setting", {
              setting: "flashlight",
            });
            break;
        }

        soundEngine.playTone(660, 0.08, "sine", 0.14);
        setLastGesture({ gesture, label, time });
        setGestureLog((logs) => [res.receipt, ...logs].slice(0, 30));
        forwardWebhook([res.receipt], res.nextState);
        return res.nextState;
      });
    },
    [forwardWebhook]
  );

  const handleResetSession = () => {
    stopSpeaking();
    setMessages([{ ...WELCOME_MESSAGE, id: `w_${Date.now()}`, timestamp: nowLabel() }]);
    setPhoneState(INITIAL_PHONE_STATE);
    setGestureLog([]);
    soundEngine.stopMusic();
  };

  const handleNavClick = (section: NavSection) => {
    if (section === "bridge") {
      setBridgeModalOpen(true);
      return;
    }
    setActiveNav(section);
  };

  const quickAppShortcuts: Array<{ id: PhoneAppId; label: string; desc: string }> = [
    { id: "phone", label: "Phone & Dialer", desc: "Start or hang up calls with contacts" },
    { id: "messages", label: "Messages", desc: "Read threads and send texts by voice or chat" },
    { id: "clock", label: "Clock & Timers", desc: "Manage alarms and live countdown timers" },
    { id: "music", label: "Music Player", desc: "Play, pause, or skip ambient tracks" },
    { id: "notes", label: "Notes", desc: "Capture reminders and checklists" },
    { id: "camera", label: "Camera", desc: "Snap snapshots or open live viewfinder" },
    { id: "settings", label: "Device Settings", desc: "Toggle Wi-Fi, DND, flashlight, and brightness" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1400px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveNav("console");
            }}
            className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            PocketPilot
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => handleNavClick("console")}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeNav === "console"
                  ? "text-slate-900 dark:text-white underline underline-offset-8 decoration-blue-600 decoration-2"
                  : ""
              }`}
            >
              Chat Assistant
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("apps")}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeNav === "apps"
                  ? "text-slate-900 dark:text-white underline underline-offset-8 decoration-blue-600 decoration-2"
                  : ""
              }`}
            >
              Phone Apps
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("history")}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeNav === "history"
                  ? "text-slate-900 dark:text-white underline underline-offset-8 decoration-blue-600 decoration-2"
                  : ""
              }`}
            >
              Action Log
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("bridge")}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Device Bridge
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleResetSession}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Session
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col gap-4">
        {/* Workspace Utility Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {phoneState.deviceName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Battery {phoneState.batteryLevel}%</span>
            <span aria-hidden="true">·</span>
            <span>{phoneState.dnd ? "Do Not Disturb" : phoneState.wifi ? "Wi-Fi Connected" : "Offline"}</span>
            <span aria-hidden="true">·</span>
            <span>{cameraActive ? "24/7 Camera Active" : "Camera Standby"}</span>
            {webhookUrl && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  Webhook Bridge Linked
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex lg:hidden items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMobileTab("chat")}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  mobileTab === "chat"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Assistant
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("phone")}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  mobileTab === "phone"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Phone & Cam
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDarkUi((d) => !d)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              {darkUi ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkUi ? "Light" : "Dark"}</span>
            </button>
            <button
              type="button"
              onClick={() => setPhoneState(INITIAL_PHONE_STATE)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Phone</span>
            </button>
          </div>
        </div>

        {/* Balanced 2-Column Studio Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Gemini-Style Chat Console / Apps / Action Log */}
          <section
            className={`lg:col-span-7 min-h-[620px] lg:h-[780px] ${
              mobileTab === "chat" ? "block" : "hidden lg:block"
            }`}
          >
            {activeNav === "console" && (
              <ChatConsole
                messages={messages}
                isSending={isSending}
                isListening={isListening}
                isRecordingAudio={isRecordingAudio}
                isSpeaking={isSpeaking}
                voiceOutputEnabled={voiceOutputEnabled}
                selectedVoice={selectedVoice}
                speechSupported={speechSupported}
                onChangeVoice={setSelectedVoice}
                onToggleVoiceOutput={() => {
                  if (voiceOutputEnabled) stopSpeaking();
                  setVoiceOutputEnabled((v) => !v);
                }}
                onToggleWebSpeech={handleToggleWebSpeech}
                onToggleAudioRecord={handleToggleAudioRecord}
                onSpeakMessage={(text) =>
                  speakWithGeminiTts(text, selectedVoice, setIsSpeaking)
                }
                onStopSpeaking={() => {
                  stopSpeaking();
                  setIsSpeaking(false);
                }}
                onSendMessage={handleSendMessage}
              />
            )}

            {activeNav === "apps" && (
              <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-semibold">Phone Apps Directory</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Launch any app directly or trigger it through voice or chat
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav("console")}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                  >
                    Back to Assistant
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 overflow-y-auto">
                  {quickAppShortcuts.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPhoneState((prev) => ({
                          ...prev,
                          activeApp: item.id,
                          assistantOverlayOpen: false,
                        }));
                        setMobileTab("phone");
                      }}
                      className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/50 dark:bg-slate-950/40 transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {item.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeNav === "history" && (
              <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-semibold">Phone Action Log</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Every voice, chat, and hand-gesture device command executed
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav("console")}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                  >
                    Back to Assistant
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto mt-4">
                  {allActionReceipts.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        No phone actions executed yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                        Speak a command, use a hand gesture, or ask PocketPilot to toggle a setting.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 font-medium">Action</th>
                          <th className="py-2.5 font-medium">Detail</th>
                          <th className="py-2.5 font-medium text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allActionReceipts.map((act) => (
                          <tr
                            key={act.id}
                            className="border-b border-slate-100 dark:border-slate-800/70"
                          >
                            <td className="py-3 font-medium text-slate-900 dark:text-slate-100">
                              {act.label}
                            </td>
                            <td className="py-3 text-slate-600 dark:text-slate-400">
                              {act.detail}
                            </td>
                            <td className="py-3 text-right font-mono tabular-nums text-slate-500">
                              {act.timestamp}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Live Interactive Phone + Always-On 24/7 Camera Gesture HUD */}
          <aside
            className={`lg:col-span-5 flex flex-col items-center gap-5 ${
              mobileTab === "phone" ? "flex" : "hidden lg:flex"
            }`}
          >
            <PhoneViewport
              phoneState={phoneState}
              sharedCameraStream={cameraStream}
              cameraActive={cameraActive}
              isAssistantThinking={isSending}
              isListening={isListening || isRecordingAudio}
              latestAssistantMessage={latestAssistantMessage}
              onUpdateState={setPhoneState}
              onOpenBridgeModal={() => setBridgeModalOpen(true)}
              onEnable247Camera={handleToggle247Camera}
              onSendAssistantPrompt={handleSendMessage}
              onToggleVoiceListening={
                speechSupported ? handleToggleWebSpeech : handleToggleAudioRecord
              }
            />

            <div className="w-full max-w-[380px]">
              <GestureVisionPanel
                cameraActive={cameraActive}
                cameraStream={cameraStream}
                cameraError={cameraError}
                lastGesture={lastGesture}
                onToggleCamera={handleToggle247Camera}
                onGestureDetected={handleGestureDetected}
              />
            </div>
          </aside>
        </div>
      </main>

      <DeviceBridgeModal
        open={bridgeModalOpen}
        webhookUrl={webhookUrl}
        onSaveWebhook={(url) => {
          setWebhookUrl(url);
          try {
            localStorage.setItem(STORAGE_WEBHOOK_KEY, url);
          } catch {
            // ignore
          }
        }}
        onClose={() => setBridgeModalOpen(false)}
      />
    </div>
  );
}
