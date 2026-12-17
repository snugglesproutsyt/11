export type GeminiVoiceName = "Kore" | "Puck" | "Zephyr" | "Fenrir" | "Charon";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

let activeAudio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakWithGeminiTts(
  text: string,
  voice: GeminiVoiceName = "Kore",
  onStateChange?: (speaking: boolean) => void
): Promise<void> {
  stopSpeaking();
  const clean = text.replace(/[*_`#]/g, "").trim();
  if (!clean) return;

  onStateChange?.(true);

  try {
    const res = await fetch(`${API_BASE}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean, voice }),
    });
    const data = await res.json();
    if (!res.ok || !data?.audioBase64) {
      throw new Error(data?.error || "TTS request failed");
    }

    const mime = data.mimeType || "audio/wav";
    const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
    activeAudio = audio;

    await new Promise<void>((resolve) => {
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        onStateChange?.(false);
        resolve();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        onStateChange?.(false);
        resolve();
      };
      audio.play().catch(() => {
        if (activeAudio === audio) activeAudio = null;
        onStateChange?.(false);
        resolve();
      });
    });
  } catch {
    // Graceful fallback to browser speech synthesis
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(clean.slice(0, 600));
      utter.onend = () => onStateChange?.(false);
      utter.onerror = () => onStateChange?.(false);
      window.speechSynthesis.speak(utter);
    } else {
      onStateChange?.(false);
    }
  }
}

export interface AudioRecorderHandle {
  stopAndTranscribe: () => Promise<string>;
  cancel: () => void;
}

export async function startAudioCommandRecorder(): Promise<AudioRecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : MediaRecorder.isTypeSupported("audio/webm")
    ? "audio/webm"
    : "";

  const recorder = preferredMime
    ? new MediaRecorder(stream, { mimeType: preferredMime })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.start();

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop());
  };

  return {
    cancel: () => {
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
    },
    stopAndTranscribe: async () => {
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        };
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        }
      });

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = typeof reader.result === "string" ? reader.result : "";
          const idx = res.indexOf(",");
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error("Failed to encode audio"));
        reader.readAsDataURL(blob);
      });

      const res = await fetch(`${API_BASE}/api/transcribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: (blob.type || "audio/webm").split(";")[0],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Audio transcription failed.");
      }
      return String(data?.transcript || "").trim();
    },
  };
}
