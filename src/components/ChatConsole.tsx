import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Check,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Smartphone,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { GeminiVoiceName } from "../lib/voiceService.ts";
import type { ChatMessage } from "../types/phone.ts";

interface ChatConsoleProps {
  messages: ChatMessage[];
  isSending: boolean;
  isListening: boolean;
  isRecordingAudio: boolean;
  isSpeaking: boolean;
  voiceOutputEnabled: boolean;
  selectedVoice: GeminiVoiceName;
  speechSupported: boolean;
  onChangeVoice: (voice: GeminiVoiceName) => void;
  onToggleVoiceOutput: () => void;
  onToggleWebSpeech: () => void;
  onToggleAudioRecord: () => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  onSendMessage: (text: string) => void;
}

const STARTER_CARDS = [
  {
    title: "Control Phone Settings",
    prompt: "Turn on Do Not Disturb, set brightness to 40%, and turn on the flashlight",
  },
  {
    title: "Calls & Messaging",
    prompt: "Text Mom that I'll be home in 15 minutes",
  },
  {
    title: "Clock & Reminders",
    prompt: "Set an alarm for 07:30 labeled Morning Run and start a 3 minute timer",
  },
  {
    title: "Ask Any Question",
    prompt: "What are three practical tips for better sleep hygiene?",
  },
];

const QUICK_PROMPTS = [
  "Check phone status",
  "Play Midnight Rain on Music",
  "Take a photo with Camera",
  "What's the latest science news today?",
];

export const ChatConsole: React.FC<ChatConsoleProps> = ({
  messages,
  isSending,
  isListening,
  isRecordingAudio,
  isSpeaking,
  voiceOutputEnabled,
  selectedVoice,
  speechSupported,
  onChangeVoice,
  onToggleVoiceOutput,
  onToggleWebSpeech,
  onToggleAudioRecord,
  onSpeakMessage,
  onStopSpeaking,
  onSendMessage,
}) => {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const hasUserMessages = messages.some((m) => m.role === "user");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    onSendMessage(trimmed);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      {/* Gemini-Style Top Console Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 flex items-center justify-center text-white shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Gemini Phone Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Voice commands, neural TTS, and full device control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="TTS Voice"
            value={selectedVoice}
            onChange={(e) => onChangeVoice(e.target.value as GeminiVoiceName)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
          >
            <option value="Kore">Voice: Kore</option>
            <option value="Puck">Voice: Puck</option>
            <option value="Zephyr">Voice: Zephyr</option>
            <option value="Fenrir">Voice: Fenrir</option>
            <option value="Charon">Voice: Charon</option>
          </select>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3" /> Stop Audio
            </button>
          )}

          <button
            type="button"
            onClick={onToggleVoiceOutput}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              voiceOutputEnabled
                ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {voiceOutputEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{voiceOutputEnabled ? "Auto-Speak On" : "Auto-Speak Off"}</span>
          </button>
        </div>
      </div>

      {/* Main Viewport: Gemini Centered Launch Canvas OR Active Conversation */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {!hasUserMessages ? (
          <div className="h-full flex flex-col items-center justify-center max-w-xl mx-auto text-center space-y-7 py-4">
            {/* Glowing Voice Orb */}
            <button
              type="button"
              onClick={speechSupported ? onToggleWebSpeech : onToggleAudioRecord}
              className={`group relative w-20 h-20 rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
                isListening || isRecordingAudio
                  ? "bg-rose-600 text-white shadow-[0_0_32px_rgba(225,29,72,0.45)]"
                  : "bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400 text-white shadow-[0_0_32px_rgba(37,99,235,0.32)]"
              }`}
              title="Tap to speak a voice command"
            >
              {isListening || isRecordingAudio ? (
                <AudioLines className="w-8 h-8 animate-pulse" />
              ) : (
                <Sparkles className="w-8 h-8" />
              )}
            </button>

            <div className="space-y-2">
              <h3 className="text-2xl sm:text-3xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
                Hello, what can I help with?
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {isListening || isRecordingAudio
                  ? "Listening now — speak your question or phone command..."
                  : "Tap the orb to speak, pick a starter prompt, or type below to ask questions and control your phone."}
              </p>
            </div>

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(card.prompt)}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {card.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {msg.role === "user" ? "You" : "Gemini Assistant"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{msg.timestamp}</span>
                  {msg.role === "assistant" && !msg.error && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onSpeakMessage(msg.text)}
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" /> Listen
                      </button>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-slate-900 dark:bg-blue-600 text-white"
                      : msg.error
                      ? "bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800"
                      : "bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80"
                  }`}
                >
                  {msg.error && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 mb-1">
                      <AlertCircle className="w-3.5 h-3.5" /> Request Error
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{msg.text}</div>

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Phone actions executed
                      </div>
                      <div className="space-y-1.5">
                        {msg.actions.map((act) => (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100 min-w-0">
                              {act.ok ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <Smartphone className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              )}
                              <span className="truncate">{act.label}</span>
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[160px] shrink-0">
                              {act.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                        Sources
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {msg.sources.slice(0, 4).map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline max-w-[240px] truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.title || src.url}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex flex-col items-start">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  Gemini Assistant · Thinking
                </div>
                <div className="px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>Processing request...</span>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Quick Prompts Strip */}
      {hasUserMessages && (
        <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 overflow-x-auto">
          <div className="flex items-center gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSending}
                onClick={() => onSendMessage(prompt)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer with Web Speech Dictation + Gemini Audio Recording */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-end gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus-within:border-blue-600 dark:focus-within:border-blue-500 transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={
              isListening
                ? "Listening... speak now"
                : isRecordingAudio
                ? "Recording voice command... click stop to send"
                : "Ask Gemini or command your phone..."
            }
            className="flex-1 bg-transparent resize-none outline-none text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 py-1.5 max-h-[120px]"
          />

          {speechSupported && (
            <button
              type="button"
              onClick={onToggleWebSpeech}
              title={isListening ? "Stop live dictation" : "Live speech recognition"}
              className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                isListening
                  ? "bg-rose-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAudioRecord}
            title={
              isRecordingAudio
                ? "Stop & transcribe with Gemini"
                : "Record voice command (Gemini Transcribe)"
            }
            className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
              isRecordingAudio
                ? "bg-amber-600 text-white animate-pulse"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
            }`}
          >
            <AudioLines className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!input.trim() || isSending}
            onClick={submit}
            title="Send message"
            className="p-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white disabled:text-slate-500 transition-colors cursor-pointer shrink-0"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
