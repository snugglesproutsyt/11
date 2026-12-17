import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { applyPhoneToolCall, INITIAL_PHONE_STATE } from "./src/lib/phoneReducer.ts";
import type { ActionReceipt, PhoneState, WebSource } from "./src/types/phone.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const PHONE_TOOLS = [
  { type: "google_search" as const },
  {
    type: "function" as const,
    name: "get_phone_status",
    description:
      "Read the current phone hardware status, settings, battery level, active app, alarms, timer, recent messages, and music playback state.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "toggle_setting",
    description:
      "Turn a phone hardware or system setting on or off.",
    parameters: {
      type: "object",
      properties: {
        setting: {
          type: "string",
          description:
            "Setting key: wifi, bluetooth, airplaneMode, dnd, flashlight, darkMode, batterySaver, location, or rotationLock.",
          enum: [
            "wifi",
            "bluetooth",
            "airplaneMode",
            "dnd",
            "flashlight",
            "darkMode",
            "batterySaver",
            "location",
            "rotationLock",
          ],
        },
        enabled: {
          type: "boolean",
          description:
            "True to turn on, false to turn off. Omit to toggle the current value.",
        },
      },
      required: ["setting"],
    },
  },
  {
    type: "function" as const,
    name: "set_brightness",
    description: "Set the phone display brightness percentage from 5 to 100.",
    parameters: {
      type: "object",
      properties: {
        level: {
          type: "number",
          description: "Brightness level between 5 and 100.",
        },
      },
      required: ["level"],
    },
  },
  {
    type: "function" as const,
    name: "set_volume",
    description: "Set the phone volume level from 0 to 100, or mute/unmute audio.",
    parameters: {
      type: "object",
      properties: {
        level: {
          type: "number",
          description: "Volume level from 0 to 100.",
        },
        muted: {
          type: "boolean",
          description: "Whether audio should be muted.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "open_app",
    description:
      "Open an app on the phone screen: home, phone, messages, clock, music, notes, camera, weather, calculator, or settings.",
    parameters: {
      type: "object",
      properties: {
        app: {
          type: "string",
          enum: [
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
          ],
          description: "The app ID to bring to the foreground.",
        },
      },
      required: ["app"],
    },
  },
  {
    type: "function" as const,
    name: "open_assistant",
    description:
      "Open or close the floating Gemini-style voice assistant overlay on the phone screen.",
    parameters: {
      type: "object",
      properties: {
        open: {
          type: "boolean",
          description: "True to open the assistant overlay, false to dismiss it.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "send_message",
    description: "Send a text/SMS message to a contact name or phone number.",
    parameters: {
      type: "object",
      properties: {
        recipient: {
          type: "string",
          description: "Contact name (e.g., Mom, Alex Rivera) or phone number.",
        },
        message: {
          type: "string",
          description: "Text message body to send.",
        },
      },
      required: ["recipient", "message"],
    },
  },
  {
    type: "function" as const,
    name: "make_call",
    description: "Start a phone call to a contact name or phone number.",
    parameters: {
      type: "object",
      properties: {
        recipient: {
          type: "string",
          description: "Contact name or phone number to call.",
        },
      },
      required: ["recipient"],
    },
  },
  {
    type: "function" as const,
    name: "end_call",
    description: "Hang up and end the currently active phone call.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "set_alarm",
    description: "Create, toggle, or delete an alarm in the Clock app.",
    parameters: {
      type: "object",
      properties: {
        time: {
          type: "string",
          description: "24-hour time string in HH:MM format, e.g. 07:30 or 18:15.",
        },
        label: {
          type: "string",
          description: "Short label for the alarm.",
        },
        action: {
          type: "string",
          enum: ["create", "toggle", "delete"],
          description: "Action to perform on the alarm.",
        },
        enabled: {
          type: "boolean",
          description: "Used with toggle to explicitly turn on or off.",
        },
      },
      required: ["time"],
    },
  },
  {
    type: "function" as const,
    name: "set_timer",
    description: "Start, pause, or reset a countdown timer.",
    parameters: {
      type: "object",
      properties: {
        durationSeconds: {
          type: "number",
          description: "Timer length in seconds (e.g., 300 for 5 minutes).",
        },
        label: {
          type: "string",
          description: "Optional label for the timer.",
        },
        action: {
          type: "string",
          enum: ["start", "pause", "reset"],
          description: "Timer control action.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "add_note",
    description: "Save a new note or reminder in the Notes app.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short title of the note.",
        },
        body: {
          type: "string",
          description: "Content or reminder details.",
        },
        pinned: {
          type: "boolean",
          description: "Whether to pin the note at the top.",
        },
      },
      required: ["title", "body"],
    },
  },
  {
    type: "function" as const,
    name: "control_music",
    description: "Play, pause, skip, or select a music track on the phone.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["play", "pause", "next", "previous"],
          description: "Playback command.",
        },
        trackQuery: {
          type: "string",
          description: "Optional track title or artist name to play.",
        },
      },
      required: ["action"],
    },
  },
  {
    type: "function" as const,
    name: "take_photo",
    description: "Open the Camera app and capture a photo snapshot.",
    parameters: {
      type: "object",
      properties: {
        caption: {
          type: "string",
          description: "Short description for the captured snapshot.",
        },
      },
    },
  },
];

function buildSystemInstruction(phoneState: PhoneState): string {
  const contactList = phoneState.contacts
    .map((c) => `${c.name} (${c.phone})`)
    .join(", ");
  const trackList = phoneState.music.tracks
    .map((t) => `"${t.title}" by ${t.artist}`)
    .join(", ");

  return `You are PocketPilot, a sharp, helpful personal AI assistant that both answers user questions accurately and controls the user's connected phone interface through function tools.

Current phone snapshot:
- Device: ${phoneState.deviceName} | Battery: ${phoneState.batteryLevel}% | Active app: ${phoneState.activeApp}
- Settings: Wi-Fi=${phoneState.wifi}, Bluetooth=${phoneState.bluetooth}, AirplaneMode=${phoneState.airplaneMode}, DND=${phoneState.dnd}, Flashlight=${phoneState.flashlight}, DarkMode=${phoneState.darkMode}, BatterySaver=${phoneState.batterySaver}, Brightness=${phoneState.brightness}%, Volume=${phoneState.volume}% (Muted=${phoneState.muted})
- Contacts: ${contactList}
- Music library: ${trackList}
- Alarms: ${phoneState.alarms.map((a) => `${a.time} (${a.label}, ${a.enabled ? "on" : "off"})`).join("; ") || "None"}

Guidelines:
1. For general knowledge, factual, math, coding, or current-events questions, answer clearly and directly. Use Google Search when up-to-date information is needed.
2. When the user asks to inspect or change anything on their phone (settings, brightness, volume, apps, messages, calls, alarms, timers, notes, music, camera), invoke the appropriate phone control tool(s) immediately instead of only describing what to do.
3. You may chain multiple phone tools in a single turn when the user asks for multiple actions (e.g. "turn on Do Not Disturb, dim the screen to 30%, and set an alarm for 7am").
4. After executing tool calls, give a concise, natural confirmation summarizing what changed or answering their question. Never fabricate tool results.`;
}

function extractSources(steps: any[] | undefined): WebSource[] {
  const seen = new Set<string>();
  const sources: WebSource[] = [];
  for (const step of steps ?? []) {
    if (step?.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block?.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann?.type === "url_citation" && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin === "capacitor://localhost" ||
        origin === "http://localhost" ||
        origin === "https://localhost")
    ) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/tts", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "Gemini API key not configured." });
        return;
      }
      const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voice = typeof req.body?.voice === "string" ? req.body.voice : "Kore";
      if (!rawText) {
        res.status(400).json({ error: "Text is required." });
        return;
      }
      // Keep spoken TTS crisp and fast for assistant replies
      const cleanText = rawText.replace(/[*_`#]/g, "").slice(0, 900);

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: cleanText,
            annotations: [
              {
                type: "speech_metadata",
                style: "Warm, concise, helpful voice assistant",
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "en-US",
              voice,
            },
          ],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        res.status(502).json({ error: "No audio returned by TTS model." });
        return;
      }

      res.json({
        audioBase64: audioData,
        mimeType: interaction.output_audio?.mime_type || "audio/wav",
      });
    } catch (err: any) {
      console.error("TTS endpoint error:", err);
      res.status(500).json({ error: err?.message || "TTS generation failed." });
    }
  });

  app.post("/api/transcribe", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: "Gemini API key not configured." });
        return;
      }
      const audioBase64 =
        typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
      const mimeType =
        typeof req.body?.mimeType === "string" ? req.body.mimeType : "audio/webm";
      if (!audioBase64) {
        res.status(400).json({ error: "Audio payload is required." });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: "text",
            text: "Transcribe the spoken voice command verbatim. Output only the spoken words.",
          },
        ],
        store: false,
      });

      res.json({ transcript: (interaction.output_text ?? "").trim() });
    } catch (err: any) {
      console.error("Transcribe endpoint error:", err);
      res.status(500).json({ error: err?.message || "Transcription failed." });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            "Gemini API key is not configured. Please check Settings > Secrets.",
        });
        return;
      }

      const message =
        typeof req.body?.message === "string" ? req.body.message.trim() : "";
      if (!message) {
        res.status(400).json({ error: "Message is required." });
        return;
      }

      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const historyTurns = rawHistory
        .slice(-12)
        .filter(
          (item: any) =>
            item &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.text === "string" &&
            item.text.trim().length > 0
        )
        .map((item: { role: "user" | "assistant"; text: string }) =>
          item.role === "user"
            ? {
                type: "user_input" as const,
                content: [{ type: "text" as const, text: item.text }],
              }
            : {
                type: "model_output" as const,
                content: [{ type: "text" as const, text: item.text }],
              }
        );

      let workingState: PhoneState =
        req.body?.phoneState && typeof req.body.phoneState === "object"
          ? (req.body.phoneState as PhoneState)
          : INITIAL_PHONE_STATE;

      const systemInstruction = buildSystemInstruction(workingState);

      const inputSequence: any[] = [
        ...historyTurns,
        { type: "user_input" as const, content: [{ type: "text" as const, text: message }] },
      ];

      const executedActions: ActionReceipt[] = [];
      const collectedSources: WebSource[] = [];

      let currentInteraction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputSequence,
        system_instruction: systemInstruction,
        tools: PHONE_TOOLS,
        store: false,
      });

      for (const s of extractSources(currentInteraction.steps as any[])) {
        if (!collectedSources.some((x) => x.url === s.url)) {
          collectedSources.push(s);
        }
      }

      let rounds = 0;
      while (rounds < 5) {
        const steps = (currentInteraction.steps ?? []) as any[];
        const functionCalls = steps.filter(
          (step) => step?.type === "function_call"
        );

        if (functionCalls.length === 0) {
          break;
        }

        rounds += 1;
        const resultSteps = functionCalls.map((call) => {
          const { nextState, output, receipt } = applyPhoneToolCall(
            workingState,
            call.name,
            (call.arguments ?? {}) as Record<string, unknown>
          );
          workingState = nextState;
          executedActions.push(receipt);

          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        });

        inputSequence.push(...steps, ...resultSteps);

        currentInteraction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: inputSequence,
          system_instruction: buildSystemInstruction(workingState),
          tools: PHONE_TOOLS,
          store: false,
        });

        for (const s of extractSources(currentInteraction.steps as any[])) {
          if (!collectedSources.some((x) => x.url === s.url)) {
            collectedSources.push(s);
          }
        }
      }

      const replyText =
        currentInteraction.output_text?.trim() ||
        (executedActions.length > 0
          ? `Done. ${executedActions.map((a) => a.label).join(". ")}.`
          : "I processed your request, though no response text was returned.");

      res.json({
        reply: replyText,
        updatedPhoneState: workingState,
        actions: executedActions,
        sources: collectedSources,
      });
    } catch (err: any) {
      console.error("Chat endpoint error:", err);
      const status = typeof err?.status === "number" ? err.status : 500;
      const errMsg =
        err?.message || "Failed to reach the AI assistant. Please try again.";
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: errMsg,
      });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PocketPilot server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
