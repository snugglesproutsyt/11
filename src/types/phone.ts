export type PhoneAppId =
  | "home"
  | "phone"
  | "messages"
  | "clock"
  | "music"
  | "notes"
  | "camera"
  | "weather"
  | "calculator"
  | "settings";

export type SettingKey =
  | "wifi"
  | "bluetooth"
  | "airplaneMode"
  | "dnd"
  | "flashlight"
  | "darkMode"
  | "batterySaver"
  | "location"
  | "rotationLock";

export interface PhoneContact {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

export interface PhoneMessage {
  id: string;
  contactName: string;
  phone: string;
  direction: "incoming" | "outgoing";
  body: string;
  timestamp: string;
}

export interface PhoneAlarm {
  id: string;
  time: string; // HH:MM (24h)
  label: string;
  enabled: boolean;
}

export interface PhoneNote {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updatedAt: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  durationSeconds: number;
  bpm: number;
  baseFreq: number;
}

export interface PhonePhoto {
  id: string;
  caption: string;
  takenAt: string;
  palette: [string, string];
}

export interface ActiveCall {
  contactName: string;
  phone: string;
  startedAt: number;
  muted: boolean;
  speaker: boolean;
}

export interface PhoneTimer {
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  updatedAt: number;
}

export interface PhoneState {
  deviceName: string;
  batteryLevel: number;
  charging: boolean;
  wifi: boolean;
  wifiNetwork: string;
  bluetooth: boolean;
  airplaneMode: boolean;
  dnd: boolean;
  flashlight: boolean;
  darkMode: boolean;
  batterySaver: boolean;
  location: boolean;
  rotationLock: boolean;
  brightness: number; // 0 - 100
  volume: number; // 0 - 100
  muted: boolean;
  activeApp: PhoneAppId;
  assistantOverlayOpen: boolean;
  activeCall: ActiveCall | null;
  contacts: PhoneContact[];
  messages: PhoneMessage[];
  alarms: PhoneAlarm[];
  timer: PhoneTimer | null;
  notes: PhoneNote[];
  photos: PhonePhoto[];
  music: {
    playing: boolean;
    currentTrackIndex: number;
    tracks: MusicTrack[];
  };
}

export interface ActionReceipt {
  id: string;
  tool: string;
  label: string;
  detail: string;
  ok: boolean;
  timestamp: string;
}

export interface WebSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  actions?: ActionReceipt[];
  sources?: WebSource[];
  error?: boolean;
}
