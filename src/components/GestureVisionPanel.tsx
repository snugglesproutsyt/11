import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Hand,
  Maximize2,
  Minimize2,
  Sparkles,
} from "lucide-react";
import {
  HandGestureDetector,
  type HandGestureType,
} from "../lib/gestureDetector.ts";

interface GestureVisionPanelProps {
  cameraActive: boolean;
  cameraStream: MediaStream | null;
  cameraError: string | null;
  lastGesture: { gesture: HandGestureType; label: string; time: string } | null;
  onToggleCamera: () => void;
  onGestureDetected: (gesture: HandGestureType) => void;
}

const GESTURE_GUIDE: Array<{
  gesture: HandGestureType;
  title: string;
  action: string;
}> = [
  { gesture: "open_palm", title: "Open Palm (Hold)", action: "Open Gemini Overlay" },
  { gesture: "swipe_left", title: "Swipe Left", action: "Next Music Track" },
  { gesture: "swipe_right", title: "Swipe Right", action: "Previous Track" },
  { gesture: "swipe_up", title: "Swipe Up", action: "Volume Up +15%" },
  { gesture: "swipe_down", title: "Swipe Down", action: "Volume Down -15%" },
  { gesture: "closed_fist", title: "Closed Fist (Hold)", action: "Pause / Mute" },
  { gesture: "wave", title: "Wave Hand", action: "Toggle Flashlight" },
];

export const GestureVisionPanel: React.FC<GestureVisionPanelProps> = ({
  cameraActive,
  cameraStream,
  cameraError,
  lastGesture,
  onToggleCamera,
  onGestureDetected,
}) => {
  const [expanded, setExpanded] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectorRef = useRef<HandGestureDetector | null>(null);
  const onGestureRef = useRef(onGestureDetected);
  onGestureRef.current = onGestureDetected;

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = cameraActive ? cameraStream : null;
    }
  }, [cameraActive, cameraStream]);

  useEffect(() => {
    if (!cameraActive || !cameraStream) {
      detectorRef.current?.reset();
      const ctx = overlayCanvasRef.current?.getContext("2d");
      if (ctx && overlayCanvasRef.current) {
        ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
      }
      return;
    }

    if (!detectorRef.current) {
      detectorRef.current = new HandGestureDetector();
    }

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      if (!video || !detectorRef.current) return;

      const result = detectorRef.current.analyzeFrame(video);

      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (result.handBox) {
            const x = result.handBox.x * canvas.width;
            const y = result.handBox.y * canvas.height;
            const w = result.handBox.w * canvas.width;
            const h = result.handBox.h * canvas.height;

            ctx.strokeStyle = result.detected ? "#3b82f6" : "rgba(59, 130, 246, 0.7)";
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, w, h);
          }
          if (result.centroid) {
            const cx = result.centroid.x * canvas.width;
            const cy = result.centroid.y * canvas.height;
            ctx.fillStyle = "#60a5fa";
            ctx.beginPath();
            ctx.arc(cx, cy, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (result.detected) {
        onGestureRef.current(result.detected);
      }
    }, 65);

    return () => window.clearInterval(interval);
  }, [cameraActive, cameraStream]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <Hand className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              24/7 Camera Gesture Control
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {cameraActive
                ? lastGesture
                  ? `Detected: ${lastGesture.label} · ${lastGesture.time}`
                  : "Always-on vision active across all screens"
                : "Camera standby — enable for hands-free gestures"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleCamera}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              cameraActive
                ? "bg-blue-600 text-white hover:bg-blue-500"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            {cameraActive ? (
              <>
                <Camera className="w-3.5 h-3.5" /> 24/7 On
              </>
            ) : (
              <>
                <CameraOff className="w-3.5 h-3.5" /> Enable 24/7 Cam
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Collapse panel" : "Expand panel"}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Keep video element mounted whenever cameraActive is true so detection runs 24/7 even when panel is collapsed */}
      <div className={expanded ? "p-4 space-y-3" : "hidden"}>
        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video border border-slate-800 flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover scale-x-[-1] ${
              cameraActive ? "block" : "hidden"
            }`}
          />
          <canvas
            ref={overlayCanvasRef}
            width={320}
            height={180}
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              cameraActive ? "block" : "hidden"
            }`}
          />

          {!cameraActive && (
            <div className="text-center px-4 py-6 space-y-2">
              <Camera className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-xs text-slate-400 max-w-[260px]">
                {cameraError
                  ? cameraError
                  : "Enable 24/7 Camera to control music, volume, flashlight, and open the Gemini overlay with hand gestures."}
              </p>
              <button
                type="button"
                onClick={onToggleCamera}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
              >
                Start 24/7 Camera Vision
              </button>
            </div>
          )}

          {cameraActive && lastGesture && (
            <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-lg bg-black/75 backdrop-blur-xs text-[11px] text-white flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="w-3 h-3 text-blue-400" />
                {lastGesture.label}
              </span>
              <span className="font-mono text-slate-300 tabular-nums">{lastGesture.time}</span>
            </div>
          )}
        </div>

        {/* Interactive Gesture Triggers / Cheat Sheet */}
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Hand gestures (tap any to test action)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {GESTURE_GUIDE.map((item) => (
              <button
                key={item.gesture}
                type="button"
                onClick={() => onGestureDetected(item.gesture)}
                className="text-left px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50 dark:bg-slate-950/60 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {item.title}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {item.action}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
