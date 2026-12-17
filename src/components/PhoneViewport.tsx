import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Battery,
  BatteryCharging,
  Bell,
  Bluetooth,
  Calculator as CalcIcon,
  Camera,
  Check,
  ChevronLeft,
  Clock,
  CloudSun,
  FileText,
  Flashlight,
  Home,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Music,
  Pause,
  Phone,
  PhoneOff,
  Plane,
  Plus,
  Send,
  Settings,
  Signal,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { soundEngine, triggerHaptic } from "../lib/soundEngine.ts";
import type { ChatMessage, PhoneAppId, PhoneState, SettingKey } from "../types/phone.ts";

const WALLPAPER_URL = "/src/assets/images/phone_wallpaper_mineral_1797511840144.jpg";

interface PhoneViewportProps {
  phoneState: PhoneState;
  sharedCameraStream: MediaStream | null;
  cameraActive: boolean;
  isAssistantThinking: boolean;
  isListening: boolean;
  latestAssistantMessage?: ChatMessage;
  onUpdateState: (updater: (prev: PhoneState) => PhoneState) => void;
  onOpenBridgeModal: () => void;
  onEnable247Camera: () => void;
  onSendAssistantPrompt: (text: string) => void;
  onToggleVoiceListening: () => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const PhoneViewport: React.FC<PhoneViewportProps> = ({
  phoneState,
  sharedCameraStream,
  cameraActive,
  isAssistantThinking,
  isListening,
  latestAssistantMessage,
  onUpdateState,
  onOpenBridgeModal,
  onEnable247Camera,
  onSendAssistantPrompt,
  onToggleVoiceListening,
}) => {
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [screenAwake, setScreenAwake] = useState(true);
  const [wallpaperError, setWallpaperError] = useState(false);
  const [overlayInput, setOverlayInput] = useState("");
  const [currentTime, setCurrentTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
  );
  const [currentDate, setCurrentDate] = useState(() =>
    new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
  );
  const [callSeconds, setCallSeconds] = useState(0);

  // Local app interaction states
  const [dialInput, setDialInput] = useState("");
  const [selectedContact, setSelectedContact] = useState<string>("Mom");
  const [draftSms, setDraftSms] = useState("");
  const [newAlarmTime, setNewAlarmTime] = useState("07:45");
  const [newAlarmLabel, setNewAlarmLabel] = useState("Morning Focus");
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteBody, setNewNoteBody] = useState("");
  const [calcDisplay, setCalcDisplay] = useState("0");
  const [calcPending, setCalcPending] = useState<{ op: string; val: number } | null>(null);
  const [calcResetNext, setCalcResetNext] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [localCamStream, setLocalCamStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
      );
      setCurrentDate(
        now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
      );
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!phoneState.activeCall) {
      setCallSeconds(0);
      return;
    }
    const tick = () => {
      if (phoneState.activeCall) {
        setCallSeconds(Math.floor((Date.now() - phoneState.activeCall.startedAt) / 1000));
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phoneState.activeCall]);

  useEffect(() => {
    if (!phoneState.timer || !phoneState.timer.running) return;
    const id = window.setInterval(() => {
      onUpdateState((prev) => {
        if (!prev.timer || !prev.timer.running) return prev;
        const nextRem = prev.timer.remainingSeconds - 1;
        if (nextRem <= 0) {
          soundEngine.playTimerDone();
          triggerHaptic(120);
          return {
            ...prev,
            timer: {
              ...prev.timer,
              remainingSeconds: 0,
              running: false,
              updatedAt: Date.now(),
            },
          };
        }
        return {
          ...prev,
          timer: {
            ...prev.timer,
            remainingSeconds: nextRem,
            updatedAt: Date.now(),
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phoneState.timer?.running, onUpdateState]);

  const currentTrack = phoneState.music.tracks[phoneState.music.currentTrackIndex];
  useEffect(() => {
    soundEngine.setVolume(phoneState.volume, phoneState.muted);
  }, [phoneState.volume, phoneState.muted]);

  useEffect(() => {
    if (phoneState.music.playing && currentTrack) {
      soundEngine.startMusic(
        currentTrack.baseFreq,
        currentTrack.bpm,
        phoneState.volume,
        phoneState.muted
      );
    } else {
      soundEngine.stopMusic();
    }
    return () => {
      soundEngine.stopMusic();
    };
  }, [phoneState.music.playing, phoneState.music.currentTrackIndex]);

  // Share the 24/7 camera stream in the Phone Camera app whenever available
  const effectiveCamStream = sharedCameraStream || localCamStream;
  useEffect(() => {
    if (phoneState.activeApp === "camera" && videoRef.current) {
      videoRef.current.srcObject = effectiveCamStream;
    }
  }, [phoneState.activeApp, effectiveCamStream]);

  useEffect(() => {
    if (phoneState.activeApp !== "camera" && localCamStream) {
      localCamStream.getTracks().forEach((t) => t.stop());
      setLocalCamStream(null);
    }
  }, [phoneState.activeApp, localCamStream]);

  const toggleSetting = (key: SettingKey) => {
    triggerHaptic(15);
    onUpdateState((prev) => {
      const nextVal = !prev[key];
      const updated = { ...prev, [key]: nextVal };
      if (key === "airplaneMode" && nextVal) {
        updated.wifi = false;
        updated.bluetooth = false;
      } else if ((key === "wifi" || key === "bluetooth") && nextVal) {
        updated.airplaneMode = false;
      }
      return updated;
    });
  };

  const openApp = (app: PhoneAppId) => {
    triggerHaptic(12);
    setControlCenterOpen(false);
    setScreenAwake(true);
    onUpdateState((prev) => ({
      ...prev,
      activeApp: app,
      assistantOverlayOpen: false,
    }));
  };

  const toggleAssistantOverlay = (force?: boolean) => {
    triggerHaptic(18);
    setControlCenterOpen(false);
    setScreenAwake(true);
    onUpdateState((prev) => ({
      ...prev,
      assistantOverlayOpen: typeof force === "boolean" ? force : !prev.assistantOverlayOpen,
    }));
  };

  const handleToggleCameraAppStream = async () => {
    if (sharedCameraStream) return;
    if (localCamStream) {
      localCamStream.getTracks().forEach((t) => t.stop());
      setLocalCamStream(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setLocalCamStream(stream);
    } catch {
      onEnable247Camera();
    }
  };

  const handleTakePhoto = () => {
    soundEngine.playShutter();
    triggerHaptic(25);
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 180);
    onUpdateState((prev) => ({
      ...prev,
      photos: [
        {
          id: `p_${Date.now()}`,
          caption: `Capture ${prev.photos.length + 1}`,
          takenAt: currentTime,
          palette: ["#0f172a", "#2563eb"],
        },
        ...prev.photos,
      ],
    }));
  };

  const handleCalcPress = (btn: string) => {
    if (btn === "C") {
      setCalcDisplay("0");
      setCalcPending(null);
      setCalcResetNext(false);
      return;
    }
    if (["+", "-", "×", "÷"].includes(btn)) {
      setCalcPending({ op: btn, val: parseFloat(calcDisplay) || 0 });
      setCalcResetNext(true);
      return;
    }
    if (btn === "=") {
      if (!calcPending) return;
      const cur = parseFloat(calcDisplay) || 0;
      let res = cur;
      if (calcPending.op === "+") res = calcPending.val + cur;
      if (calcPending.op === "-") res = calcPending.val - cur;
      if (calcPending.op === "×") res = calcPending.val * cur;
      if (calcPending.op === "÷") res = cur === 0 ? 0 : calcPending.val / cur;
      setCalcDisplay(String(Number(res.toFixed(6))));
      setCalcPending(null);
      setCalcResetNext(true);
      return;
    }
    if (calcResetNext) {
      setCalcDisplay(btn === "." ? "0." : btn);
      setCalcResetNext(false);
      return;
    }
    if (btn === "." && calcDisplay.includes(".")) return;
    setCalcDisplay(calcDisplay === "0" && btn !== "." ? btn : calcDisplay + btn);
  };

  const submitOverlayPrompt = () => {
    const trimmed = overlayInput.trim();
    if (!trimmed || isAssistantThinking) return;
    setOverlayInput("");
    onSendAssistantPrompt(trimmed);
  };

  const isDarkScreen =
    phoneState.darkMode ||
    phoneState.activeApp === "home" ||
    phoneState.activeApp === "camera";
  const dimOpacity = Math.max(0, (100 - phoneState.brightness) / 135);

  const appGrid: Array<{
    id: PhoneAppId;
    label: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { id: "phone", label: "Phone", icon: <Phone className="w-5 h-5" />, accent: "bg-emerald-600 text-white" },
    { id: "messages", label: "Messages", icon: <MessageSquare className="w-5 h-5" />, accent: "bg-blue-600 text-white" },
    { id: "clock", label: "Clock", icon: <Clock className="w-5 h-5" />, accent: "bg-slate-800 text-white" },
    { id: "music", label: "Music", icon: <Music className="w-5 h-5" />, accent: "bg-rose-600 text-white" },
    { id: "notes", label: "Notes", icon: <FileText className="w-5 h-5" />, accent: "bg-amber-500 text-slate-950" },
    { id: "camera", label: "Camera", icon: <Camera className="w-5 h-5" />, accent: "bg-zinc-700 text-white" },
    { id: "weather", label: "Weather", icon: <CloudSun className="w-5 h-5" />, accent: "bg-sky-500 text-white" },
    { id: "calculator", label: "Calc", icon: <CalcIcon className="w-5 h-5" />, accent: "bg-slate-700 text-white" },
    { id: "settings", label: "Settings", icon: <Settings className="w-5 h-5" />, accent: "bg-slate-600 text-white" },
  ];

  const threadMessages = phoneState.messages.filter(
    (m) => m.contactName.toLowerCase() === selectedContact.toLowerCase()
  );

  return (
    <div className="flex flex-col items-center select-none">
      {/* Hardware Device Shell */}
      <div className="relative">
        {phoneState.flashlight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-52 h-24 rounded-full bg-amber-100/70 dark:bg-amber-200/40 blur-2xl transition-opacity duration-200"
          />
        )}

        {/* Side Hardware Volume + Assistant/Power Buttons */}
        <button
          type="button"
          title="Volume Up"
          onClick={() =>
            onUpdateState((prev) => ({
              ...prev,
              muted: false,
              volume: Math.min(100, prev.volume + 10),
            }))
          }
          className="absolute -left-[5px] top-28 w-[4px] h-10 rounded-l bg-slate-600 hover:bg-slate-500 transition-colors cursor-pointer"
        />
        <button
          type="button"
          title="Volume Down"
          onClick={() =>
            onUpdateState((prev) => ({
              ...prev,
              volume: Math.max(0, prev.volume - 10),
              muted: prev.volume - 10 <= 0,
            }))
          }
          className="absolute -left-[5px] top-42 w-[4px] h-10 rounded-l bg-slate-600 hover:bg-slate-500 transition-colors cursor-pointer"
        />
        {/* Side Power / Assistant Trigger */}
        <button
          type="button"
          title="Open Gemini Assistant Overlay"
          onClick={() => toggleAssistantOverlay()}
          className="absolute -right-[5px] top-32 w-[4px] h-14 rounded-r bg-blue-500 hover:bg-blue-400 transition-colors cursor-pointer"
        />

        {/* Phone Outer Bezel */}
        <div className="relative w-[332px] sm:w-[348px] h-[680px] rounded-[46px] bg-slate-900 p-[10px] shadow-2xl ring-1 ring-slate-700/80">
          {/* Inner Screen Viewport */}
          <div
            className={`relative w-full h-full rounded-[36px] overflow-hidden flex flex-col transition-colors duration-200 ${
              isDarkScreen ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
            }`}
          >
            {/* Screen Brightness Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-200"
              style={{ opacity: screenAwake ? dimOpacity : 0.96 }}
            />

            {/* Screen Sleep Overlay */}
            {!screenAwake && (
              <button
                type="button"
                onClick={() => setScreenAwake(true)}
                className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/85 text-slate-300 cursor-pointer"
              >
                <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums">
                  {currentTime}
                </span>
                <span className="mt-2 text-xs text-slate-400">Tap screen to wake</span>
              </button>
            )}

            {/* Top Status Bar + Dynamic Cutout */}
            <div className="relative z-30 flex items-center justify-between px-5 pt-3 pb-2 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setControlCenterOpen((v) => !v)}
                className="font-mono tabular-nums hover:opacity-80 cursor-pointer"
                title="Open Control Center"
              >
                {currentTime}
              </button>

              {/* Dynamic Cutout with live Camera/Voice indicator */}
              <button
                type="button"
                onClick={() => toggleAssistantOverlay()}
                title="Summon Gemini Overlay"
                className="w-28 h-5 rounded-full bg-black flex items-center justify-center gap-2 px-2 cursor-pointer ring-1 ring-white/15"
              >
                <span className="w-2 h-2 rounded-full bg-slate-800" />
                {cameraActive && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                    title="24/7 Camera Active"
                  />
                )}
                {isListening && <Mic className="w-2.5 h-2.5 text-rose-400" />}
                {phoneState.music.playing && (
                  <Music className="w-2.5 h-2.5 text-blue-400" />
                )}
                {phoneState.activeCall && (
                  <Phone className="w-2.5 h-2.5 text-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setControlCenterOpen((v) => !v)}
                className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
                title="Open Control Center"
              >
                {phoneState.dnd && <Moon className="w-3 h-3 text-indigo-400" />}
                {phoneState.bluetooth && <Bluetooth className="w-3 h-3 text-blue-400" />}
                {phoneState.airplaneMode ? (
                  <Plane className="w-3 h-3 text-amber-400" />
                ) : (
                  <>
                    <Signal className="w-3 h-3" />
                    {phoneState.wifi ? (
                      <Wifi className="w-3 h-3" />
                    ) : (
                      <WifiOff className="w-3 h-3 opacity-50" />
                    )}
                  </>
                )}
                <span className="flex items-center gap-0.5 font-mono text-[10px] tabular-nums">
                  {phoneState.batteryLevel}%
                  {phoneState.charging ? (
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Battery className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
            </div>

            {/* Active In-Call Banner */}
            {phoneState.activeCall && phoneState.activeApp !== "phone" && (
              <button
                type="button"
                onClick={() => openApp("phone")}
                className="relative z-20 mx-3 mb-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-medium flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{phoneState.activeCall.contactName}</span>
                </span>
                <span className="font-mono tabular-nums">{formatSeconds(callSeconds)}</span>
              </button>
            )}

            {/* Quick Control Center Sheet */}
            {controlCenterOpen && (
              <div className="absolute inset-x-0 top-10 bottom-0 z-30 bg-slate-950/92 backdrop-blur-md text-slate-100 p-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-tight text-slate-300">
                      Quick Controls
                    </span>
                    <button
                      type="button"
                      onClick={() => setControlCenterOpen(false)}
                      className="text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                    >
                      Done
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { key: "wifi", label: "Wi-Fi", icon: <Wifi className="w-4 h-4" /> },
                        { key: "bluetooth", label: "Bluetooth", icon: <Bluetooth className="w-4 h-4" /> },
                        { key: "airplaneMode", label: "Airplane", icon: <Plane className="w-4 h-4" /> },
                        { key: "dnd", label: "Focus / DND", icon: <Moon className="w-4 h-4" /> },
                        { key: "flashlight", label: "Flashlight", icon: <Flashlight className="w-4 h-4" /> },
                        { key: "darkMode", label: "Dark Mode", icon: <SlidersHorizontal className="w-4 h-4" /> },
                      ] as Array<{ key: SettingKey; label: string; icon: React.ReactNode }>
                    ).map((item) => {
                      const active = phoneState[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleSetting(item.key)}
                          className={`p-3 rounded-2xl flex flex-col items-start gap-2 transition-colors cursor-pointer ${
                            active
                              ? "bg-blue-600 text-white"
                              : "bg-slate-800/90 text-slate-300 hover:bg-slate-800"
                          }`}
                        >
                          {item.icon}
                          <span className="text-[11px] font-medium truncate w-full text-left">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3 pt-2">
                    <div className="bg-slate-900 rounded-2xl p-3 border border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                        <span className="flex items-center gap-1.5">
                          <Sun className="w-3.5 h-3.5" /> Brightness
                        </span>
                        <span className="font-mono tabular-nums">{phoneState.brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={phoneState.brightness}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            brightness: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-blue-500 cursor-pointer"
                      />
                    </div>

                    <div className="bg-slate-900 rounded-2xl p-3 border border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({ ...prev, muted: !prev.muted }))
                          }
                          className="flex items-center gap-1.5 hover:text-white cursor-pointer"
                        >
                          {phoneState.muted ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          Volume
                        </button>
                        <span className="font-mono tabular-nums">
                          {phoneState.muted ? "Muted" : `${phoneState.volume}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={phoneState.muted ? 0 : phoneState.volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          onUpdateState((prev) => ({
                            ...prev,
                            volume: v,
                            muted: v === 0,
                          }));
                        }}
                        className="w-full accent-blue-500 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setControlCenterOpen(false);
                    openApp("settings");
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Open Full Device Settings
                </button>
              </div>
            )}

            {/* Main Active App Content */}
            <div className="relative flex-1 overflow-y-auto flex flex-col">
              {/* HOME SCREEN */}
              {phoneState.activeApp === "home" && (
                <div className="relative flex-1 flex flex-col justify-between p-4">
                  <div className="absolute inset-0 -z-10 bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950">
                    {!wallpaperError && (
                      <img
                        src={WALLPAPER_URL}
                        alt="Phone home screen wallpaper"
                        referrerPolicy="no-referrer"
                        onError={() => setWallpaperError(true)}
                        className="w-full h-full object-cover opacity-90"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/60" />
                  </div>

                  {/* Date & Clock */}
                  <div className="pt-2 px-1 text-white">
                    <div className="text-xs text-slate-200/90 font-medium">{currentDate}</div>
                    <div className="font-mono text-4xl font-semibold tracking-tight tabular-nums mt-0.5">
                      {currentTime}
                    </div>
                    {(phoneState.timer || phoneState.music.playing) && (
                      <div className="mt-3 space-y-2">
                        {phoneState.timer && (
                          <button
                            type="button"
                            onClick={() => openApp("clock")}
                            className="w-full px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2 text-slate-200">
                              <Clock className="w-3.5 h-3.5 text-blue-400" />
                              {phoneState.timer.label}
                            </span>
                            <span className="font-mono tabular-nums font-semibold">
                              {formatSeconds(phoneState.timer.remainingSeconds)}
                            </span>
                          </button>
                        )}
                        {phoneState.music.playing && currentTrack && (
                          <button
                            type="button"
                            onClick={() => openApp("music")}
                            className="w-full px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2 truncate text-slate-200">
                              <Music className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span className="truncate">{currentTrack.title}</span>
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">Playing</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* App Grid */}
                  <div className="grid grid-cols-3 gap-x-4 gap-y-4 py-4">
                    {appGrid.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => openApp(app.id)}
                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                      >
                        <div
                          className={`w-13 h-13 rounded-2xl flex items-center justify-center shadow-md transition-transform duration-150 group-hover:scale-105 group-active:scale-95 ${app.accent}`}
                        >
                          {app.icon}
                        </div>
                        <span className="text-[11px] font-medium text-white/95 drop-shadow">
                          {app.label}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Bottom Dock with Gemini-style Assistant Orb */}
                  <div className="rounded-3xl bg-white/12 backdrop-blur-md border border-white/15 px-3 py-2.5 flex items-center justify-around">
                    <button
                      type="button"
                      onClick={() => openApp("phone")}
                      title="Phone"
                      className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Phone className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openApp("messages")}
                      title="Messages"
                      className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <MessageSquare className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAssistantOverlay(true)}
                      title="Open Gemini Assistant Overlay"
                      className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Sparkles className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openApp("settings")}
                      title="Settings"
                      className="w-11 h-11 rounded-2xl bg-slate-600 text-white flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Settings className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {/* PHONE APP */}
              {phoneState.activeApp === "phone" && (
                <div className="flex-1 flex flex-col p-4">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Phone</span>
                    <span className="w-10" />
                  </div>

                  {phoneState.activeCall ? (
                    <div className="flex-1 flex flex-col items-center justify-between py-6">
                      <div className="text-center">
                        <div className="w-16 h-16 rounded-full bg-emerald-600/20 text-emerald-500 flex items-center justify-center mx-auto mb-3 text-xl font-semibold">
                          {phoneState.activeCall.contactName.charAt(0)}
                        </div>
                        <h4 className="text-lg font-semibold">
                          {phoneState.activeCall.contactName}
                        </h4>
                        <p className="text-xs opacity-60 mt-0.5 font-mono">
                          {phoneState.activeCall.phone}
                        </p>
                        <p className="mt-3 text-sm font-mono tabular-nums text-emerald-500">
                          Connected · {formatSeconds(callSeconds)}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) =>
                              prev.activeCall
                                ? {
                                    ...prev,
                                    activeCall: {
                                      ...prev.activeCall,
                                      muted: !prev.activeCall.muted,
                                    },
                                  }
                                : prev
                            )
                          }
                          className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer ${
                            phoneState.activeCall.muted
                              ? "bg-blue-600 text-white"
                              : "bg-slate-800 text-slate-200"
                          }`}
                          title="Mute"
                        >
                          {phoneState.activeCall.muted ? (
                            <MicOff className="w-5 h-5" />
                          ) : (
                            <Mic className="w-5 h-5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({ ...prev, activeCall: null }))
                          }
                          className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                          title="End Call"
                        >
                          <PhoneOff className="w-6 h-6" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-xs font-medium opacity-60 mb-2">
                          Quick Contacts
                        </div>
                        <div className="space-y-1.5">
                          {phoneState.contacts.map((c) => (
                            <div
                              key={c.id}
                              className={`flex items-center justify-between p-2.5 rounded-xl border ${
                                isDarkScreen
                                  ? "border-slate-800 bg-slate-900/60"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{c.name}</div>
                                <div className="text-[11px] opacity-60 font-mono truncate">
                                  {c.phone}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                                  title="Dial on real device"
                                  className="px-2 py-1 text-[10px] rounded-lg border border-slate-500/30 hover:bg-slate-500/10"
                                >
                                  Real
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (phoneState.airplaneMode) return;
                                    soundEngine.playTone(440, 0.12);
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      activeCall: {
                                        contactName: c.name,
                                        phone: c.phone,
                                        startedAt: Date.now(),
                                        muted: false,
                                        speaker: false,
                                      },
                                    }));
                                  }}
                                  className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-500 cursor-pointer"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-500/20">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={dialInput}
                            onChange={(e) => setDialInput(e.target.value)}
                            placeholder="Enter number or name"
                            className={`flex-1 px-3 py-2 rounded-xl text-xs border outline-none ${
                              isDarkScreen
                                ? "bg-slate-900 border-slate-800 text-white"
                                : "bg-white border-slate-200 text-slate-900"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!dialInput.trim() || phoneState.airplaneMode) return;
                              onUpdateState((prev) => ({
                                ...prev,
                                activeCall: {
                                  contactName: dialInput.trim(),
                                  phone: dialInput.trim(),
                                  startedAt: Date.now(),
                                  muted: false,
                                  speaker: false,
                                },
                              }));
                              setDialInput("");
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                          >
                            Call
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* MESSAGES APP */}
              {phoneState.activeApp === "messages" && (
                <div className="flex-1 flex flex-col p-4 min-h-0">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Messages</span>
                    <span className="w-10" />
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-slate-500/20">
                    {phoneState.contacts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedContact(c.name)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedContact === c.name
                            ? "bg-blue-600 text-white"
                            : isDarkScreen
                            ? "bg-slate-800 text-slate-300"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 py-1">
                    {threadMessages.length === 0 ? (
                      <p className="text-xs opacity-50 text-center py-8">
                        No messages with {selectedContact} yet.
                      </p>
                    ) : (
                      threadMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            msg.direction === "outgoing" ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                              msg.direction === "outgoing"
                                ? "bg-blue-600 text-white"
                                : isDarkScreen
                                ? "bg-slate-800 text-slate-100"
                                : "bg-slate-200 text-slate-900"
                            }`}
                          >
                            {msg.body}
                          </div>
                          <span className="text-[10px] opacity-50 mt-0.5 font-mono">
                            {msg.timestamp}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftSms}
                      onChange={(e) => setDraftSms(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && draftSms.trim()) {
                          const contact = phoneState.contacts.find(
                            (c) => c.name === selectedContact
                          );
                          onUpdateState((prev) => ({
                            ...prev,
                            messages: [
                              ...prev.messages,
                              {
                                id: `m_${Date.now()}`,
                                contactName: selectedContact,
                                phone: contact?.phone || selectedContact,
                                direction: "outgoing",
                                body: draftSms.trim(),
                                timestamp: currentTime,
                              },
                            ],
                          }));
                          setDraftSms("");
                        }
                      }}
                      placeholder={`Text ${selectedContact}...`}
                      className={`flex-1 px-3 py-2 rounded-xl text-xs border outline-none ${
                        isDarkScreen
                          ? "bg-slate-900 border-slate-800 text-white"
                          : "bg-white border-slate-200 text-slate-900"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!draftSms.trim()) return;
                        const contact = phoneState.contacts.find(
                          (c) => c.name === selectedContact
                        );
                        onUpdateState((prev) => ({
                          ...prev,
                          messages: [
                            ...prev.messages,
                            {
                              id: `m_${Date.now()}`,
                              contactName: selectedContact,
                              phone: contact?.phone || selectedContact,
                              direction: "outgoing",
                              body: draftSms.trim(),
                              timestamp: currentTime,
                            },
                          ],
                        }));
                        setDraftSms("");
                      }}
                      className="p-2 rounded-xl bg-blue-600 text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* CLOCK APP */}
              {phoneState.activeApp === "clock" && (
                <div className="flex-1 flex flex-col p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Clock & Timers</span>
                    <span className="w-10" />
                  </div>

                  <div
                    className={`p-3 rounded-2xl border ${
                      isDarkScreen
                        ? "bg-slate-900 border-slate-800"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs opacity-70 mb-1">
                      <span>{phoneState.timer ? phoneState.timer.label : "Countdown Timer"}</span>
                      <span className="font-mono">
                        {phoneState.timer?.running ? "Running" : phoneState.timer ? "Paused" : "Idle"}
                      </span>
                    </div>
                    <div className="font-mono text-3xl font-semibold tabular-nums my-1">
                      {phoneState.timer
                        ? formatSeconds(phoneState.timer.remainingSeconds)
                        : "00:00"}
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      {phoneState.timer ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) =>
                                prev.timer
                                  ? {
                                      ...prev,
                                      timer: { ...prev.timer, running: !prev.timer.running },
                                    }
                                  : prev
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                          >
                            {phoneState.timer.running ? "Pause" : "Resume"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({ ...prev, timer: null }))
                            }
                            className="px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-medium cursor-pointer"
                          >
                            Reset
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({
                              ...prev,
                              timer: {
                                label: "Quick 3m Timer",
                                totalSeconds: 180,
                                remainingSeconds: 180,
                                running: true,
                                updatedAt: Date.now(),
                              },
                            }))
                          }
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                        >
                          Start 3m Timer
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="text-xs font-medium opacity-60 mb-2">Alarms</div>
                    <div className="flex-1 overflow-y-auto space-y-2">
                      {phoneState.alarms.map((alarm) => (
                        <div
                          key={alarm.id}
                          className={`p-3 rounded-2xl border flex items-center justify-between ${
                            isDarkScreen
                              ? "bg-slate-900 border-slate-800"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          <div>
                            <div className="font-mono text-lg font-semibold tabular-nums">
                              {alarm.time}
                            </div>
                            <div className="text-[11px] opacity-65">{alarm.label}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateState((prev) => ({
                                  ...prev,
                                  alarms: prev.alarms.filter((a) => a.id !== alarm.id),
                                }))
                              }
                              className="p-1.5 opacity-50 hover:opacity-100 cursor-pointer"
                              title="Delete alarm"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateState((prev) => ({
                                  ...prev,
                                  alarms: prev.alarms.map((a) =>
                                    a.id === alarm.id ? { ...a, enabled: !a.enabled } : a
                                  ),
                                }))
                              }
                              className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                                alarm.enabled ? "bg-blue-600" : "bg-slate-600"
                              }`}
                            >
                              <div
                                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                                  alarm.enabled ? "translate-x-4" : "translate-x-0"
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex items-center gap-1.5">
                      <input
                        type="time"
                        value={newAlarmTime}
                        onChange={(e) => setNewAlarmTime(e.target.value)}
                        className={`px-2 py-1.5 rounded-lg text-xs border font-mono ${
                          isDarkScreen
                            ? "bg-slate-900 border-slate-800 text-white"
                            : "bg-white border-slate-200 text-slate-900"
                        }`}
                      />
                      <input
                        type="text"
                        value={newAlarmLabel}
                        onChange={(e) => setNewAlarmLabel(e.target.value)}
                        placeholder="Label"
                        className={`flex-1 min-w-0 px-2 py-1.5 rounded-lg text-xs border ${
                          isDarkScreen
                            ? "bg-slate-900 border-slate-800 text-white"
                            : "bg-white border-slate-200 text-slate-900"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            alarms: [
                              ...prev.alarms,
                              {
                                id: `a_${Date.now()}`,
                                time: newAlarmTime,
                                label: newAlarmLabel || "Alarm",
                                enabled: true,
                              },
                            ],
                          }))
                        }
                        className="p-2 rounded-lg bg-blue-600 text-white cursor-pointer"
                        title="Add alarm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MUSIC APP */}
              {phoneState.activeApp === "music" && currentTrack && (
                <div className="flex-1 flex flex-col justify-between p-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Music</span>
                    <span className="w-10" />
                  </div>

                  <div className="text-center space-y-3 my-2">
                    <div className="w-36 h-36 mx-auto rounded-3xl bg-gradient-to-br from-slate-800 via-blue-900 to-slate-950 border border-white/10 flex items-center justify-center shadow-lg">
                      <Music
                        className={`w-12 h-12 text-blue-300 ${
                          phoneState.music.playing ? "animate-pulse" : ""
                        }`}
                      />
                    </div>
                    <div>
                      <h4 className="text-base font-semibold">{currentTrack.title}</h4>
                      <p className="text-xs opacity-65">{currentTrack.artist}</p>
                    </div>

                    <div className="flex items-center justify-center gap-5 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            music: {
                              ...prev.music,
                              playing: true,
                              currentTrackIndex:
                                (prev.music.currentTrackIndex - 1 + prev.music.tracks.length) %
                                prev.music.tracks.length,
                            },
                          }))
                        }
                        className="p-2.5 rounded-full hover:bg-slate-500/20 cursor-pointer"
                      >
                        <SkipBack className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            music: { ...prev.music, playing: !prev.music.playing },
                          }))
                        }
                        className="w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer shadow-md"
                      >
                        {phoneState.music.playing ? (
                          <Pause className="w-6 h-6" />
                        ) : (
                          <Music className="w-6 h-6" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            music: {
                              ...prev.music,
                              playing: true,
                              currentTrackIndex:
                                (prev.music.currentTrackIndex + 1) % prev.music.tracks.length,
                            },
                          }))
                        }
                        className="p-2.5 rounded-full hover:bg-slate-500/20 cursor-pointer"
                      >
                        <SkipForward className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] opacity-60 font-medium">Up Next</div>
                    {phoneState.music.tracks.map((track, idx) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({
                            ...prev,
                            music: {
                              ...prev.music,
                              playing: true,
                              currentTrackIndex: idx,
                            },
                          }))
                        }
                        className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between text-xs cursor-pointer ${
                          idx === phoneState.music.currentTrackIndex
                            ? "bg-blue-600/20 text-blue-400 font-medium"
                            : "hover:bg-slate-500/10"
                        }`}
                      >
                        <span className="truncate">{track.title}</span>
                        <span className="text-[11px] opacity-60 font-mono tabular-nums">
                          {formatSeconds(track.durationSeconds)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* NOTES APP */}
              {phoneState.activeApp === "notes" && (
                <div className="flex-1 flex flex-col p-4 min-h-0">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Notes</span>
                    <span className="w-10" />
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 mb-3">
                    {phoneState.notes.map((note) => (
                      <div
                        key={note.id}
                        className={`p-3 rounded-2xl border ${
                          isDarkScreen
                            ? "bg-slate-900 border-slate-800"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{note.title}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                notes: prev.notes.filter((n) => n.id !== note.id),
                              }))
                            }
                            className="opacity-50 hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs opacity-75 mt-1 leading-relaxed">{note.body}</p>
                        <div className="text-[10px] opacity-45 mt-1.5 font-mono">
                          {note.updatedAt}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-500/20">
                    <input
                      type="text"
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                      placeholder="Note title"
                      className={`w-full px-3 py-1.5 rounded-xl text-xs border outline-none ${
                        isDarkScreen
                          ? "bg-slate-900 border-slate-800 text-white"
                          : "bg-white border-slate-200 text-slate-900"
                      }`}
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newNoteBody}
                        onChange={(e) => setNewNoteBody(e.target.value)}
                        placeholder="Details..."
                        className={`flex-1 px-3 py-1.5 rounded-xl text-xs border outline-none ${
                          isDarkScreen
                            ? "bg-slate-900 border-slate-800 text-white"
                            : "bg-white border-slate-200 text-slate-900"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
                          onUpdateState((prev) => ({
                            ...prev,
                            notes: [
                              {
                                id: `n_${Date.now()}`,
                                title: newNoteTitle.trim() || "Quick Note",
                                body: newNoteBody.trim() || newNoteTitle.trim(),
                                pinned: false,
                                updatedAt: currentTime,
                              },
                              ...prev.notes,
                            ],
                          }));
                          setNewNoteTitle("");
                          setNewNoteBody("");
                        }}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* CAMERA APP */}
              {phoneState.activeApp === "camera" && (
                <div className="flex-1 flex flex-col justify-between p-4 bg-black text-white">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-400 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSetting("flashlight")}
                      className={`p-1.5 rounded-full cursor-pointer ${
                        phoneState.flashlight
                          ? "bg-amber-400 text-slate-950"
                          : "bg-slate-800 text-slate-300"
                      }`}
                      title="Toggle Flash"
                    >
                      <Flashlight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="relative flex-1 my-3 rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex flex-col items-center justify-center">
                    {shutterFlash && (
                      <div className="absolute inset-0 z-20 bg-white/90" />
                    )}
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover scale-x-[-1] ${
                        effectiveCamStream ? "block" : "hidden"
                      }`}
                    />
                    {!effectiveCamStream && (
                      <div className="text-center px-4 space-y-3">
                        <Camera className="w-10 h-10 text-slate-500 mx-auto" />
                        <p className="text-xs text-slate-400">
                          Tap below to enable live camera feed or capture a virtual snapshot.
                        </p>
                        <button
                          type="button"
                          onClick={handleToggleCameraAppStream}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                        >
                          Enable Live Camera
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between px-2">
                    <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-mono tabular-nums">
                      {phoneState.photos.length}
                    </div>
                    <button
                      type="button"
                      onClick={handleTakePhoto}
                      className="w-14 h-14 rounded-full border-4 border-white bg-white/20 hover:bg-white/30 active:scale-95 transition-transform cursor-pointer"
                      title="Take Photo"
                    />
                    <button
                      type="button"
                      onClick={handleToggleCameraAppStream}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-[10px] text-slate-300 cursor-pointer"
                    >
                      {effectiveCamStream ? (sharedCameraStream ? "24/7" : "Stop") : "Cam"}
                    </button>
                  </div>
                </div>
              )}

              {/* WEATHER APP */}
              {phoneState.activeApp === "weather" && (
                <div className="flex-1 flex flex-col justify-between p-4 bg-gradient-to-b from-sky-600 to-slate-900 text-white">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-sky-100 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-xs font-medium text-sky-100">
                      Location {phoneState.location ? "On" : "Off"}
                    </span>
                  </div>

                  <div className="text-center my-4">
                    <CloudSun className="w-12 h-12 mx-auto text-amber-200 mb-2" />
                    <div className="text-sm font-medium">Local Forecast</div>
                    <div className="font-mono text-5xl font-semibold tabular-nums mt-1">
                      21°
                    </div>
                    <div className="text-xs text-sky-100/80 mt-1">
                      Partly Cloudy · H: 23° L: 14°
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/25 backdrop-blur-md p-3 space-y-2 text-xs">
                    {[
                      { day: "Today", cond: "Clear", hi: "23°", lo: "14°" },
                      { day: "Tomorrow", cond: "Breezy", hi: "20°", lo: "13°" },
                      { day: "Saturday", cond: "Sunny", hi: "24°", lo: "15°" },
                    ].map((row) => (
                      <div key={row.day} className="flex items-center justify-between">
                        <span>{row.day}</span>
                        <span className="text-sky-100/70">{row.cond}</span>
                        <span className="font-mono tabular-nums">
                          {row.hi} / {row.lo}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CALCULATOR APP */}
              {phoneState.activeApp === "calculator" && (
                <div className="flex-1 flex flex-col justify-between p-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Calculator</span>
                    <span className="w-10" />
                  </div>

                  <div className="text-right font-mono text-4xl font-semibold tabular-nums truncate py-4 px-2">
                    {calcDisplay}
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[
                      "C", "÷", "×", "-",
                      "7", "8", "9", "+",
                      "4", "5", "6", "=",
                      "1", "2", "3", "0",
                    ].map((btn) => {
                      const isOp = ["+", "-", "×", "÷", "="].includes(btn);
                      return (
                        <button
                          key={btn}
                          type="button"
                          onClick={() => handleCalcPress(btn)}
                          className={`h-12 rounded-2xl text-sm font-semibold cursor-pointer transition-colors ${
                            isOp
                              ? "bg-blue-600 text-white hover:bg-blue-500"
                              : btn === "C"
                              ? "bg-slate-600 text-white"
                              : isDarkScreen
                              ? "bg-slate-800 text-white hover:bg-slate-700"
                              : "bg-slate-200 text-slate-900 hover:bg-slate-300"
                          }`}
                        >
                          {btn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SETTINGS APP */}
              {phoneState.activeApp === "settings" && (
                <div className="flex-1 flex flex-col p-4 min-h-0">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      onClick={() => openApp("home")}
                      className="flex items-center gap-1 text-xs font-medium text-blue-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Home
                    </button>
                    <span className="text-sm font-semibold">Settings</span>
                    <span className="w-10" />
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                    {(
                      [
                        { key: "wifi", label: "Wi-Fi", sub: phoneState.wifi ? phoneState.wifiNetwork : "Off" },
                        { key: "bluetooth", label: "Bluetooth", sub: phoneState.bluetooth ? "Connected" : "Off" },
                        { key: "airplaneMode", label: "Airplane Mode", sub: phoneState.airplaneMode ? "Enabled" : "Off" },
                        { key: "dnd", label: "Do Not Disturb", sub: phoneState.dnd ? "Silenced" : "Off" },
                        { key: "flashlight", label: "Flashlight", sub: phoneState.flashlight ? "On" : "Off" },
                        { key: "darkMode", label: "Dark Appearance", sub: phoneState.darkMode ? "Dark" : "Light" },
                        { key: "batterySaver", label: "Battery Saver", sub: `${phoneState.batteryLevel}%` },
                        { key: "location", label: "Location", sub: phoneState.location ? "Allowed" : "Off" },
                      ] as Array<{ key: SettingKey; label: string; sub: string }>
                    ).map((item) => (
                      <div
                        key={item.key}
                        className={`px-3 py-2.5 rounded-xl border flex items-center justify-between ${
                          isDarkScreen
                            ? "bg-slate-900 border-slate-800"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-medium">{item.label}</div>
                          <div className="text-[10px] opacity-60">{item.sub}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSetting(item.key)}
                          className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                            phoneState[item.key] ? "bg-blue-600" : "bg-slate-600"
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full bg-white transition-transform ${
                              phoneState[item.key] ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={onOpenBridgeModal}
                      className="w-full mt-2 py-2.5 px-3 rounded-xl bg-blue-600/15 text-blue-500 border border-blue-500/30 text-xs font-medium flex items-center justify-between cursor-pointer"
                    >
                      <span>Configure Real Phone Bridge</span>
                      <Bell className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* GEMINI-STYLE FLOATING ASSISTANT OVERLAY SHEET */}
              {phoneState.assistantOverlayOpen && (
                <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/45 backdrop-blur-[2px]">
                  <div
                    onClick={() => toggleAssistantOverlay(false)}
                    className="flex-1 cursor-pointer"
                  />
                  <div className="relative rounded-t-3xl bg-slate-950 text-slate-100 border-t border-blue-400/60 shadow-[0_-12px_40px_rgba(37,99,235,0.28)] p-4 space-y-3">
                    {/* Top Handle & Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 flex items-center justify-center">
                          <Sparkles className="w-3.5 h-3.5 text-white" />
                        </div>
                        <span className="text-xs font-semibold tracking-tight text-white">
                          Gemini Phone Assistant
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleAssistantOverlay(false)}
                        className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        title="Dismiss"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Latest Response / Listening State */}
                    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 max-h-40 overflow-y-auto space-y-2">
                      {isAssistantThinking ? (
                        <div className="flex items-center gap-2 text-xs text-blue-300">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Thinking and updating device...</span>
                        </div>
                      ) : isListening ? (
                        <div className="flex items-center gap-2 text-xs text-rose-300">
                          <Mic className="w-3.5 h-3.5 animate-pulse" />
                          <span>Listening for your voice command...</span>
                        </div>
                      ) : latestAssistantMessage ? (
                        <>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            {latestAssistantMessage.text}
                          </p>
                          {latestAssistantMessage.actions &&
                            latestAssistantMessage.actions.length > 0 && (
                              <div className="pt-1.5 border-t border-slate-800 space-y-1">
                                {latestAssistantMessage.actions.slice(0, 3).map((act) => (
                                  <div
                                    key={act.id}
                                    className="flex items-center gap-1.5 text-[11px] text-emerald-400"
                                  >
                                    <Check className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{act.label}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                        </>
                      ) : (
                        <p className="text-xs text-slate-400">
                          Ask a question or speak a command to control this phone.
                        </p>
                      )}
                    </div>

                    {/* Quick Overlay Action Shortcuts */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {[
                        "Turn on flashlight",
                        "Play music",
                        "Set 5m timer",
                        "Dim screen to 40%",
                      ].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onSendAssistantPrompt(q)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-blue-500 text-[11px] text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>

                    {/* Overlay Input & Mic Orb */}
                    <div className="flex items-center gap-2 rounded-2xl bg-slate-900 border border-slate-800 px-3 py-1.5 focus-within:border-blue-500">
                      <input
                        type="text"
                        value={overlayInput}
                        onChange={(e) => setOverlayInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            submitOverlayPrompt();
                          }
                        }}
                        placeholder="Ask Gemini..."
                        className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 outline-none py-1.5"
                      />
                      <button
                        type="button"
                        onClick={onToggleVoiceListening}
                        title="Speak command"
                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                          isListening
                            ? "bg-rose-600 text-white"
                            : "bg-slate-800 text-blue-400 hover:bg-slate-700"
                        }`}
                      >
                        {isListening ? (
                          <MicOff className="w-3.5 h-3.5" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!overlayInput.trim() || isAssistantThinking}
                        onClick={submitOverlayPrompt}
                        className="p-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white disabled:text-slate-600 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Home Gesture Bar */}
            <div className="relative z-30 py-2 flex justify-center bg-transparent">
              <button
                type="button"
                onClick={() => openApp("home")}
                title="Go to Home Screen"
                className="w-28 h-1 rounded-full bg-slate-400/60 hover:bg-slate-300 transition-colors cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Quick Device Controls Strip beneath the phone */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400">
        <button
          type="button"
          onClick={() => toggleAssistantOverlay()}
          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 cursor-pointer font-medium"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {phoneState.assistantOverlayOpen ? "Close Gemini" : "Open like Gemini"}
        </button>
        <button
          type="button"
          onClick={() => openApp("home")}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center gap-1.5 cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" /> Home
        </button>
        <button
          type="button"
          onClick={() => setControlCenterOpen((v) => !v)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center gap-1.5 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" /> Controls
        </button>
      </div>
    </div>
  );
};
