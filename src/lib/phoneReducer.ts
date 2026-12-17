import type {
  ActionReceipt,
  PhoneAppId,
  PhoneState,
  SettingKey,
} from "../types/phone.ts";

export const INITIAL_PHONE_STATE: PhoneState = {
  deviceName: "Pixel Studio Pro",
  batteryLevel: 84,
  charging: false,
  wifi: true,
  wifiNetwork: "HomeStudio_5G",
  bluetooth: true,
  airplaneMode: false,
  dnd: false,
  flashlight: false,
  darkMode: true,
  batterySaver: false,
  location: true,
  rotationLock: false,
  brightness: 82,
  volume: 65,
  muted: false,
  activeApp: "home",
  assistantOverlayOpen: false,
  activeCall: null,
  contacts: [
    { id: "c1", name: "Mom", phone: "+1 (555) 234-8910", relation: "Family" },
    { id: "c2", name: "Alex Rivera", phone: "+1 (555) 482-1903", relation: "Colleague" },
    { id: "c3", name: "Dr. Patel", phone: "+1 (555) 774-3321", relation: "Clinic" },
    { id: "c4", name: "Samira Chen", phone: "+1 (555) 908-4512", relation: "Friend" },
  ],
  messages: [
    {
      id: "m1",
      contactName: "Mom",
      phone: "+1 (555) 234-8910",
      direction: "incoming",
      body: "Are you still coming by for dinner around 7?",
      timestamp: "16:12",
    },
    {
      id: "m2",
      contactName: "Alex Rivera",
      phone: "+1 (555) 482-1903",
      direction: "incoming",
      body: "Deck slides are ready whenever you want to review.",
      timestamp: "15:40",
    },
  ],
  alarms: [
    { id: "a1", time: "07:00", label: "Morning Wakeup", enabled: true },
    { id: "a2", time: "08:30", label: "Standup Sync", enabled: false },
  ],
  timer: null,
  notes: [
    {
      id: "n1",
      title: "Grocery List",
      body: "Oat milk, sourdough bread, espresso beans, honeycrisp apples",
      pinned: true,
      updatedAt: "Today",
    },
    {
      id: "n2",
      title: "Weekend Reading",
      body: "Design of Everyday Things — Chapter 4 notes",
      pinned: false,
      updatedAt: "Yesterday",
    },
  ],
  photos: [
    {
      id: "p1",
      caption: "Studio Desk Light",
      takenAt: "14:20",
      palette: ["#1e293b", "#2563eb"],
    },
  ],
  music: {
    playing: false,
    currentTrackIndex: 0,
    tracks: [
      {
        id: "t1",
        title: "Midnight Rain",
        artist: "Kaito Waves",
        durationSeconds: 214,
        bpm: 78,
        baseFreq: 220,
      },
      {
        id: "t2",
        title: "Analog Morning",
        artist: "Nora Lin",
        durationSeconds: 196,
        bpm: 92,
        baseFreq: 261.63,
      },
      {
        id: "t3",
        title: "Kyoto Drift",
        artist: "Haru Collective",
        durationSeconds: 242,
        bpm: 84,
        baseFreq: 196,
      },
      {
        id: "t4",
        title: "Focus Pulse",
        artist: "Mono Transit",
        durationSeconds: 185,
        bpm: 108,
        baseFreq: 293.66,
      },
    ],
  },
};

function nowTimeStr(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function makeReceipt(
  tool: string,
  label: string,
  detail: string,
  ok = true
): ActionReceipt {
  return {
    id: `${tool}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tool,
    label,
    detail,
    ok,
    timestamp: nowTimeStr(),
  };
}

const VALID_APPS: PhoneAppId[] = [
  "home",
  "phone",
  "messages",
  "clock",
  "music",
  "notes",
  "camera",
  "weather",
  "calculator",
  "settings",
];

const SETTING_LABELS: Record<SettingKey, string> = {
  wifi: "Wi-Fi",
  bluetooth: "Bluetooth",
  airplaneMode: "Airplane Mode",
  dnd: "Do Not Disturb",
  flashlight: "Flashlight",
  darkMode: "Dark Mode",
  batterySaver: "Battery Saver",
  location: "Location Services",
  rotationLock: "Rotation Lock",
};

export function applyPhoneToolCall(
  state: PhoneState,
  toolName: string,
  rawArgs: Record<string, unknown> = {}
): { nextState: PhoneState; output: Record<string, unknown>; receipt: ActionReceipt } {
  const next: PhoneState = JSON.parse(JSON.stringify(state)) as PhoneState;

  switch (toolName) {
    case "get_phone_status": {
      const summary = {
        deviceName: next.deviceName,
        batteryLevel: next.batteryLevel,
        charging: next.charging,
        wifi: next.wifi,
        wifiNetwork: next.wifiNetwork,
        bluetooth: next.bluetooth,
        airplaneMode: next.airplaneMode,
        dnd: next.dnd,
        flashlight: next.flashlight,
        darkMode: next.darkMode,
        batterySaver: next.batterySaver,
        location: next.location,
        rotationLock: next.rotationLock,
        brightness: next.brightness,
        volume: next.volume,
        muted: next.muted,
        activeApp: next.activeApp,
        activeCall: next.activeCall,
        alarms: next.alarms,
        timer: next.timer,
        notesCount: next.notes.length,
        recentMessages: next.messages.slice(-4),
        music: {
          playing: next.music.playing,
          currentTrack: next.music.tracks[next.music.currentTrackIndex],
        },
      };
      return {
        nextState: next,
        output: summary,
        receipt: makeReceipt(toolName, "Inspected phone status", `Battery ${next.batteryLevel}% · ${next.activeApp}`),
      };
    }

    case "toggle_setting": {
      const setting = String(rawArgs.setting || "") as SettingKey;
      if (!(setting in SETTING_LABELS)) {
        return {
          nextState: next,
          output: { error: `Unknown setting "${setting}"` },
          receipt: makeReceipt(toolName, "Unknown setting", setting, false),
        };
      }
      const targetVal =
        typeof rawArgs.enabled === "boolean" ? rawArgs.enabled : !next[setting];
      next[setting] = targetVal;

      if (setting === "airplaneMode" && targetVal) {
        next.wifi = false;
        next.bluetooth = false;
      } else if ((setting === "wifi" || setting === "bluetooth") && targetVal) {
        next.airplaneMode = false;
      }

      const label = `${SETTING_LABELS[setting]} ${targetVal ? "enabled" : "disabled"}`;
      return {
        nextState: next,
        output: { setting, enabled: targetVal, airplaneMode: next.airplaneMode },
        receipt: makeReceipt(toolName, label, targetVal ? "On" : "Off"),
      };
    }

    case "set_brightness": {
      const val = Math.max(5, Math.min(100, Math.round(Number(rawArgs.level ?? 50))));
      next.brightness = val;
      return {
        nextState: next,
        output: { brightness: val },
        receipt: makeReceipt(toolName, "Brightness adjusted", `${val}%`),
      };
    }

    case "set_volume": {
      const muteArg = typeof rawArgs.muted === "boolean" ? rawArgs.muted : undefined;
      if (typeof rawArgs.level === "number" && !Number.isNaN(rawArgs.level)) {
        const val = Math.max(0, Math.min(100, Math.round(rawArgs.level)));
        next.volume = val;
        next.muted = val === 0 ? true : muteArg ?? false;
      } else if (muteArg !== undefined) {
        next.muted = muteArg;
      }
      const detail = next.muted ? "Muted" : `${next.volume}%`;
      return {
        nextState: next,
        output: { volume: next.volume, muted: next.muted },
        receipt: makeReceipt(toolName, next.muted ? "Audio muted" : "Volume adjusted", detail),
      };
    }

    case "open_app": {
      const requested = String(rawArgs.app || "home").toLowerCase() as PhoneAppId;
      if (!VALID_APPS.includes(requested)) {
        return {
          nextState: next,
          output: { error: `App "${requested}" not installed.` },
          receipt: makeReceipt(toolName, "App not found", requested, false),
        };
      }
      next.activeApp = requested;
      next.assistantOverlayOpen = false;
      const pretty = requested.charAt(0).toUpperCase() + requested.slice(1);
      return {
        nextState: next,
        output: { activeApp: requested },
        receipt: makeReceipt(toolName, `Opened ${pretty}`, "Foreground app"),
      };
    }

    case "open_assistant": {
      const open = typeof rawArgs.open === "boolean" ? rawArgs.open : true;
      next.assistantOverlayOpen = open;
      return {
        nextState: next,
        output: { assistantOverlayOpen: open },
        receipt: makeReceipt(
          toolName,
          open ? "Opened Assistant overlay" : "Closed Assistant overlay",
          open ? "Gemini overlay active" : "Dismissed"
        ),
      };
    }

    case "send_message": {
      const recipientRaw = String(rawArgs.recipient || "").trim();
      const body = String(rawArgs.message || "").trim();
      if (!recipientRaw || !body) {
        return {
          nextState: next,
          output: { error: "Recipient and message body are required." },
          receipt: makeReceipt(toolName, "Message failed", "Missing recipient or text", false),
        };
      }
      const matched = next.contacts.find(
        (c) =>
          c.name.toLowerCase().includes(recipientRaw.toLowerCase()) ||
          c.phone.replace(/\D/g, "").includes(recipientRaw.replace(/\D/g, "") || "___")
      );
      const contactName = matched ? matched.name : recipientRaw;
      const phone = matched ? matched.phone : recipientRaw;
      const msg = {
        id: `m_${Date.now()}`,
        contactName,
        phone,
        direction: "outgoing" as const,
        body,
        timestamp: nowTimeStr(),
      };
      next.messages.push(msg);
      next.activeApp = "messages";
      return {
        nextState: next,
        output: { sent: true, to: contactName, phone, body, timestamp: msg.timestamp },
        receipt: makeReceipt(toolName, `Text sent to ${contactName}`, body),
      };
    }

    case "make_call": {
      const recipientRaw = String(rawArgs.recipient || "").trim();
      if (!recipientRaw) {
        return {
          nextState: next,
          output: { error: "Recipient is required to place a call." },
          receipt: makeReceipt(toolName, "Call failed", "No recipient provided", false),
        };
      }
      if (next.airplaneMode) {
        return {
          nextState: next,
          output: { error: "Cannot place call while Airplane Mode is enabled." },
          receipt: makeReceipt(toolName, "Call blocked", "Airplane Mode is on", false),
        };
      }
      const matched = next.contacts.find(
        (c) =>
          c.name.toLowerCase().includes(recipientRaw.toLowerCase()) ||
          c.phone.replace(/\D/g, "").includes(recipientRaw.replace(/\D/g, "") || "___")
      );
      const contactName = matched ? matched.name : recipientRaw;
      const phone = matched ? matched.phone : recipientRaw;
      next.activeCall = {
        contactName,
        phone,
        startedAt: Date.now(),
        muted: false,
        speaker: false,
      };
      next.activeApp = "phone";
      return {
        nextState: next,
        output: { calling: true, contactName, phone },
        receipt: makeReceipt(toolName, `Calling ${contactName}`, phone),
      };
    }

    case "end_call": {
      const prevCall = next.activeCall;
      next.activeCall = null;
      return {
        nextState: next,
        output: { ended: Boolean(prevCall), previousContact: prevCall?.contactName ?? null },
        receipt: makeReceipt(
          toolName,
          prevCall ? `Ended call with ${prevCall.contactName}` : "No active call",
          prevCall ? "Disconnected" : "Idle"
        ),
      };
    }

    case "set_alarm": {
      const action = String(rawArgs.action || "create");
      const time = String(rawArgs.time || "07:00").trim();
      const label = String(rawArgs.label || "Alarm").trim();

      if (action === "delete") {
        const before = next.alarms.length;
        next.alarms = next.alarms.filter(
          (a) =>
            a.time !== time &&
            a.label.toLowerCase() !== label.toLowerCase()
        );
        const removed = before - next.alarms.length;
        next.activeApp = "clock";
        return {
          nextState: next,
          output: { removedCount: removed, alarms: next.alarms },
          receipt: makeReceipt(toolName, removed > 0 ? "Alarm removed" : "No matching alarm", time),
        };
      }

      if (action === "toggle") {
        const idx = next.alarms.findIndex(
          (a) => a.time === time || a.label.toLowerCase() === label.toLowerCase()
        );
        if (idx >= 0) {
          next.alarms[idx].enabled =
            typeof rawArgs.enabled === "boolean" ? rawArgs.enabled : !next.alarms[idx].enabled;
          next.activeApp = "clock";
          return {
            nextState: next,
            output: { alarm: next.alarms[idx] },
            receipt: makeReceipt(
              toolName,
              `Alarm ${next.alarms[idx].enabled ? "enabled" : "disabled"}`,
              `${next.alarms[idx].time} · ${next.alarms[idx].label}`
            ),
          };
        }
      }

      const existing = next.alarms.find((a) => a.time === time);
      if (existing) {
        existing.label = label || existing.label;
        existing.enabled = true;
      } else {
        next.alarms.push({
          id: `a_${Date.now()}`,
          time,
          label,
          enabled: true,
        });
      }
      next.activeApp = "clock";
      return {
        nextState: next,
        output: { alarmSet: { time, label, enabled: true }, alarms: next.alarms },
        receipt: makeReceipt(toolName, `Alarm set for ${time}`, label),
      };
    }

    case "set_timer": {
      const action = String(rawArgs.action || "start");
      const label = String(rawArgs.label || "Timer").trim();
      if (action === "reset" || action === "cancel") {
        next.timer = null;
        next.activeApp = "clock";
        return {
          nextState: next,
          output: { timer: null },
          receipt: makeReceipt(toolName, "Timer cleared", "Reset"),
        };
      }
      if (action === "pause" && next.timer) {
        next.timer.running = false;
        next.timer.updatedAt = Date.now();
        next.activeApp = "clock";
        return {
          nextState: next,
          output: { timer: next.timer },
          receipt: makeReceipt(toolName, "Timer paused", `${next.timer.remainingSeconds}s left`),
        };
      }
      const duration = Math.max(1, Math.round(Number(rawArgs.durationSeconds ?? 60)));
      next.timer = {
        label,
        totalSeconds: duration,
        remainingSeconds: duration,
        running: true,
        updatedAt: Date.now(),
      };
      next.activeApp = "clock";
      const mins = Math.floor(duration / 60);
      const secs = duration % 60;
      const fmt = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
      return {
        nextState: next,
        output: { timer: next.timer },
        receipt: makeReceipt(toolName, `Timer started (${fmt})`, label),
      };
    }

    case "add_note": {
      const title = String(rawArgs.title || "Quick Note").trim();
      const body = String(rawArgs.body || "").trim();
      const pinned = Boolean(rawArgs.pinned);
      const note = {
        id: `n_${Date.now()}`,
        title,
        body: body || title,
        pinned,
        updatedAt: nowTimeStr(),
      };
      next.notes.unshift(note);
      next.activeApp = "notes";
      return {
        nextState: next,
        output: { added: note, totalNotes: next.notes.length },
        receipt: makeReceipt(toolName, `Saved note "${title}"`, body || "Added to Notes"),
      };
    }

    case "control_music": {
      const action = String(rawArgs.action || "play");
      const query = String(rawArgs.trackQuery || "").trim().toLowerCase();

      if (query) {
        const matchIdx = next.music.tracks.findIndex(
          (t) =>
            t.title.toLowerCase().includes(query) ||
            t.artist.toLowerCase().includes(query)
        );
        if (matchIdx >= 0) {
          next.music.currentTrackIndex = matchIdx;
        }
      }

      if (action === "next") {
        next.music.currentTrackIndex =
          (next.music.currentTrackIndex + 1) % next.music.tracks.length;
        next.music.playing = true;
      } else if (action === "previous") {
        next.music.currentTrackIndex =
          (next.music.currentTrackIndex - 1 + next.music.tracks.length) %
          next.music.tracks.length;
        next.music.playing = true;
      } else if (action === "pause") {
        next.music.playing = false;
      } else {
        next.music.playing = true;
      }
      next.activeApp = "music";
      const track = next.music.tracks[next.music.currentTrackIndex];
      return {
        nextState: next,
        output: { playing: next.music.playing, track },
        receipt: makeReceipt(
          toolName,
          next.music.playing ? `Playing "${track.title}"` : `Paused "${track.title}"`,
          track.artist
        ),
      };
    }

    case "take_photo": {
      const caption = String(rawArgs.caption || "Quick Snapshot").trim();
      const palettes: Array<[string, string]> = [
        ["#0f172a", "#2563eb"],
        ["#1e293b", "#0ea5e9"],
        ["#18181b", "#4f46e5"],
      ];
      const palette = palettes[next.photos.length % palettes.length];
      const photo = {
        id: `p_${Date.now()}`,
        caption,
        takenAt: nowTimeStr(),
        palette,
      };
      next.photos.unshift(photo);
      next.activeApp = "camera";
      return {
        nextState: next,
        output: { captured: photo, totalPhotos: next.photos.length },
        receipt: makeReceipt(toolName, "Photo captured", caption),
      };
    }

    default:
      return {
        nextState: next,
        output: { error: `Unknown tool ${toolName}` },
        receipt: makeReceipt(toolName, "Unknown action", toolName, false),
      };
  }
}
