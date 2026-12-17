import React, { useState } from "react";
import { Check, Link2, X } from "lucide-react";

interface DeviceBridgeModalProps {
  open: boolean;
  webhookUrl: string;
  onSaveWebhook: (url: string) => void;
  onClose: () => void;
}

export const DeviceBridgeModal: React.FC<DeviceBridgeModalProps> = ({
  open,
  webhookUrl,
  onSaveWebhook,
  onClose,
}) => {
  const [draft, setDraft] = useState(webhookUrl);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  if (!open) return null;

  const handleTest = async () => {
    if (!draft.trim()) {
      setTestStatus("Enter a webhook URL first.");
      return;
    }
    setTestStatus("Sending test ping...");
    try {
      const res = await fetch(draft.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "PocketPilot",
          action: "ping",
          timestamp: new Date().toISOString(),
        }),
      });
      setTestStatus(
        res.ok
          ? "Webhook responded successfully."
          : `Endpoint returned HTTP ${res.status}.`
      );
    } catch {
      setTestStatus(
        "Could not reach endpoint from this browser (check CORS or local network access)."
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Real Phone Webhook Bridge
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Every command controls the live virtual phone immediately. To also
              forward actions to a physical phone via Home Assistant, Tasker, or
              Pushcut / Apple Shortcuts, paste your webhook endpoint below.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="webhook-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Webhook Endpoint URL (Optional)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="webhook-input"
                type="url"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="https://your-device-bridge.example/webhook"
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={handleTest}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test Ping
            </button>
          </div>
          {testStatus && (
            <p className="text-xs text-slate-600 dark:text-slate-400">{testStatus}</p>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <div className="font-medium text-slate-800 dark:text-slate-200">
            Payload forwarded on each phone command:
          </div>
          <pre className="font-mono text-[11px] overflow-x-auto text-slate-700 dark:text-slate-300">
{`{ "source": "PocketPilot", "actions": [...], "phoneState": {...} }`}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setDraft("");
              onSaveWebhook("");
              onClose();
            }}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Disconnect
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveWebhook(draft.trim());
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" /> Save Bridge
          </button>
        </div>
      </div>
    </div>
  );
};
