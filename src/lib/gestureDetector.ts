export type HandGestureType =
  | "open_palm"
  | "closed_fist"
  | "swipe_left"
  | "swipe_right"
  | "swipe_up"
  | "swipe_down"
  | "wave";

export interface GestureFrameAnalysis {
  detected: HandGestureType | null;
  confidence: number;
  handBox: { x: number; y: number; w: number; h: number } | null;
  centroid: { x: number; y: number } | null;
  motionEnergy: number;
}

interface HistorySample {
  t: number;
  cx: number;
  cy: number;
  areaRatio: number;
  fillRatio: number;
}

const SAMPLE_W = 96;
const SAMPLE_H = 72;

export class HandGestureDetector {
  private offscreen: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private prevLuma: Uint8Array | null = null;
  private history: HistorySample[] = [];
  private lastTriggerAt = 0;
  private steadyPalmFrames = 0;
  private steadyFistFrames = 0;

  constructor() {
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = SAMPLE_W;
    this.offscreen.height = SAMPLE_H;
    const context = this.offscreen.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("Could not initialize 2D gesture canvas context.");
    }
    this.ctx = context;
  }

  public reset() {
    this.prevLuma = null;
    this.history = [];
    this.steadyPalmFrames = 0;
    this.steadyFistFrames = 0;
  }

  public analyzeFrame(video: HTMLVideoElement): GestureFrameAnalysis {
    if (video.readyState < 2 || video.videoWidth === 0) {
      return {
        detected: null,
        confidence: 0,
        handBox: null,
        centroid: null,
        motionEnergy: 0,
      };
    }

    // Mirror horizontally so left/right matches natural hand motion
    this.ctx.save();
    this.ctx.translate(SAMPLE_W, 0);
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
    this.ctx.restore();

    const frame = this.ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const currLuma = new Uint8Array(SAMPLE_W * SAMPLE_H);

    let sumX = 0;
    let sumY = 0;
    let activeCount = 0;
    let motionCount = 0;
    let minX = SAMPLE_W;
    let minY = SAMPLE_H;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < SAMPLE_H; y++) {
      for (let x = 0; x < SAMPLE_W; x++) {
        const idx = y * SAMPLE_W + x;
        const p = idx * 4;
        const r = frame[p];
        const g = frame[p + 1];
        const b = frame[p + 2];

        const luma = (r * 77 + g * 150 + b * 29) >> 8;
        currLuma[idx] = luma;

        // YCbCr skin-tone heuristic
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin =
          r > 65 &&
          g > 35 &&
          b > 20 &&
          r > g &&
          r > b &&
          Math.abs(r - g) > 12 &&
          cb >= 77 &&
          cb <= 129 &&
          cr >= 133 &&
          cr <= 176;

        const diff = this.prevLuma ? Math.abs(luma - this.prevLuma[idx]) : 0;
        const isMoving = diff > 20;
        if (isMoving) motionCount++;

        if (isSkin || isMoving) {
          activeCount++;
          sumX += x;
          sumY += y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    this.prevLuma = currLuma;

    const totalPixels = SAMPLE_W * SAMPLE_H;
    const motionEnergy = motionCount / totalPixels;

    if (activeCount < 45) {
      this.steadyPalmFrames = 0;
      this.steadyFistFrames = 0;
      return {
        detected: null,
        confidence: 0,
        handBox: null,
        centroid: null,
        motionEnergy,
      };
    }

    const cx = sumX / activeCount / SAMPLE_W;
    const cy = sumY / activeCount / SAMPLE_H;
    const boxW = Math.max(1, maxX - minX + 1);
    const boxH = Math.max(1, maxY - minY + 1);
    const areaRatio = activeCount / totalPixels;
    const fillRatio = activeCount / (boxW * boxH);

    const handBox = {
      x: minX / SAMPLE_W,
      y: minY / SAMPLE_H,
      w: boxW / SAMPLE_W,
      h: boxH / SAMPLE_H,
    };
    const centroid = { x: cx, y: cy };

    const now = performance.now();
    this.history.push({ t: now, cx, cy, areaRatio, fillRatio });
    this.history = this.history.filter((s) => now - s.t <= 420);

    // Cooldown between discrete triggers (1150ms)
    const inCooldown = now - this.lastTriggerAt < 1150;
    let detected: HandGestureType | null = null;
    let confidence = 0;

    if (!inCooldown && this.history.length >= 4) {
      const oldest = this.history[0];
      const dx = cx - oldest.cx;
      const dy = cy - oldest.cy;

      // Check oscillation (wave) across recent samples
      let directionFlips = 0;
      let prevStep = 0;
      for (let i = 1; i < this.history.length; i++) {
        const step = this.history[i].cx - this.history[i - 1].cx;
        if (Math.abs(step) > 0.025) {
          if (prevStep !== 0 && Math.sign(step) !== Math.sign(prevStep)) {
            directionFlips++;
          }
          prevStep = step;
        }
      }

      if (directionFlips >= 2 && motionEnergy > 0.05) {
        detected = "wave";
        confidence = 0.86;
      } else if (Math.abs(dx) > 0.22 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        detected = dx > 0 ? "swipe_right" : "swipe_left";
        confidence = Math.min(0.95, 0.72 + Math.abs(dx));
      } else if (Math.abs(dy) > 0.2 && Math.abs(dy) > Math.abs(dx) * 1.4) {
        detected = dy < 0 ? "swipe_up" : "swipe_down";
        confidence = Math.min(0.95, 0.72 + Math.abs(dy));
      } else if (motionEnergy < 0.06 && areaRatio > 0.06 && areaRatio < 0.45) {
        // Steady hand pose discrimination: open palm has lower fillRatio (spread fingers)
        if (fillRatio < 0.56) {
          this.steadyPalmFrames += 1;
          this.steadyFistFrames = 0;
          if (this.steadyPalmFrames >= 9) {
            detected = "open_palm";
            confidence = 0.84;
          }
        } else if (fillRatio >= 0.62) {
          this.steadyFistFrames += 1;
          this.steadyPalmFrames = 0;
          if (this.steadyFistFrames >= 9) {
            detected = "closed_fist";
            confidence = 0.82;
          }
        }
      } else {
        this.steadyPalmFrames = Math.max(0, this.steadyPalmFrames - 1);
        this.steadyFistFrames = Math.max(0, this.steadyFistFrames - 1);
      }

      if (detected) {
        this.lastTriggerAt = now;
        this.history = [];
        this.steadyPalmFrames = 0;
        this.steadyFistFrames = 0;
      }
    }

    return {
      detected,
      confidence,
      handBox,
      centroid,
      motionEnergy,
    };
  }
}
