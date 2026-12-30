import { EyeCoords, ImageSpriteLayout, MascotRigProfile, MotionProfile } from "../types";

export interface BuiltinMascot {
  id: string;
  name: string;
  subtitle: string;
  assetUrl: string;
  layout: ImageSpriteLayout;
  motionProfile: MotionProfile;
  eyeCoords: EyeCoords;
  rigProfile: MascotRigProfile;
  auraColor: string;
  bgThreshold?: number;
}

export const BUILTIN_MASCOTS: BuiltinMascot[] = [
  {
    id: "patamon",
    name: "Patamon",
    subtitle: "2×2 • Alado Live2D (4 poses)",
    assetUrl: "/mascots/patamon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 39, ly: 45.5, rx: 60.5, ry: 45.5, size: 12 },
    rigProfile: {
      lidColor: "#ee9336",
      wingStartX: 0.21,
      wingYMin: 0.36,
      wingYMax: 0.96,
      wingFlapAmp: 0.085,
      neckY: 0.34,
    },
    auraColor: "#f59e0b",
    bgThreshold: 38,
  },
  {
    id: "indros",
    name: "Indros",
    subtitle: "2×2 • Bípede Linux Live2D",
    assetUrl: "/mascots/blue-dragon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "biped",
    eyeCoords: { lx: 48.5, ly: 35, rx: 67, ry: 34.5, size: 11 },
    rigProfile: {
      lidColor: "#3378c8",
      wingStartX: 0.23,
      wingYMin: 0.25,
      wingYMax: 0.68,
      wingFlapAmp: 0.068,
      neckY: 0.48,
    },
    auraColor: "#38bdf8",
    bgThreshold: 38,
  },
  {
    id: "wormmon",
    name: "Wormmon",
    subtitle: "2×2 • Antenas Live2D",
    assetUrl: "/mascots/wormmon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "quadruped",
    eyeCoords: { lx: 38.5, ly: 48, rx: 61, ry: 48, size: 12.5 },
    rigProfile: {
      lidColor: "#9cc24d",
      wingStartX: 0.19,
      wingYMin: 0.60,
      wingYMax: 0.98,
      wingFlapAmp: 0.075,
      neckY: 0.38,
    },
    auraColor: "#84cc16",
    bgThreshold: 38,
  },
  {
    id: "calumon",
    name: "Calumon",
    subtitle: "2×2 • Alado Live2D",
    assetUrl: "/mascots/calumon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 40, ly: 56, rx: 60, ry: 56, size: 12.5 },
    rigProfile: {
      lidColor: "#f3f4f6",
      wingStartX: 0.20,
      wingYMin: 0.34,
      wingYMax: 0.92,
      wingFlapAmp: 0.09,
      neckY: 0.28,
    },
    auraColor: "#c084fc",
    bgThreshold: 12,
  },
  {
    id: "impmon",
    name: "Impmon",
    subtitle: "2×2 • Bípede Live2D",
    assetUrl: "/mascots/impmon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "biped",
    eyeCoords: { lx: 37, ly: 36, rx: 60, ry: 36, size: 13 },
    rigProfile: {
      lidColor: "#f5f5f7",
      wingStartX: 0.22,
      wingYMin: 0.62,
      wingYMax: 0.96,
      wingFlapAmp: 0.06,
      neckY: 0.48,
    },
    auraColor: "#a855f7",
    bgThreshold: 38,
  },
  {
    id: "baby-dragon",
    name: "Dragão Bebê",
    subtitle: "2×2 • Alado Live2D",
    assetUrl: "/mascots/baby-dragon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 39, ly: 35, rx: 61, ry: 35, size: 12 },
    rigProfile: {
      lidColor: "#997cc4",
      wingStartX: 0.24,
      wingYMin: 0.26,
      wingYMax: 0.68,
      wingFlapAmp: 0.08,
      neckY: 0.46,
    },
    auraColor: "#8b5cf6",
    bgThreshold: 38,
  },
  {
    id: "luna",
    name: "Luna",
    subtitle: "2×2 • Felino Live2D",
    assetUrl: "/mascots/luna-2x2.png",
    layout: "grid-2x2",
    motionProfile: "quadruped",
    eyeCoords: { lx: 38.5, ly: 37.5, rx: 60.5, ry: 37.5, size: 14 },
    rigProfile: {
      lidColor: "#333650",
      lashColor: "#e4e0f7",
      wingStartX: 0.22,
      wingYMin: 0.64,
      wingYMax: 0.96,
      wingFlapAmp: 0.045,
      neckY: 0.48,
    },
    auraColor: "#f43f5e",
    bgThreshold: 38,
  },
  {
    id: "pou",
    name: "Pou",
    subtitle: "2×2 • Gelatina Live2D",
    assetUrl: "/mascots/pou-2x2.png",
    layout: "grid-2x2",
    motionProfile: "bouncy",
    eyeCoords: { lx: 30.5, ly: 23.5, rx: 67.5, ry: 23.5, size: 20.5 },
    rigProfile: {
      lidColor: "#deb992",
      lidGradientOverride: { top: "#e7cfb2", mid: "#dfbf95", bottom: "#d5af84" },
      wingStartX: 0.34,
      wingYMin: 0.68,
      wingYMax: 0.96,
      wingFlapAmp: 0.032,
      neckY: 0.42,
    },
    auraColor: "#eab308",
    bgThreshold: 38,
  },
  {
    id: "kero",
    name: "Kero-chan",
    subtitle: "Alado Live2D • 1 pose",
    assetUrl: "/mascots/kero-single.png",
    layout: "single",
    motionProfile: "winged",
    eyeCoords: { lx: 44, ly: 24, rx: 55, ry: 27, size: 8.5 },
    rigProfile: {
      lidColor: "#fed74a",
      skipBlinkOverlay: true,
      wingStartX: 0.20,
      wingYMin: 0.48,
      wingYMax: 0.90,
      wingFlapAmp: 0.085,
      neckY: 0.56,
    },
    auraColor: "#facc15",
    bgThreshold: 38,
  },
];

export function resolveEyeCoordsForName(name?: string): EyeCoords {
  const lower = (name || "").trim().toLowerCase();
  const match = BUILTIN_MASCOTS.find((m) => m.name.toLowerCase() === lower);
  return match?.eyeCoords || { lx: 39, ly: 42, rx: 61, ry: 42, size: 12 };
}

export function resolveRigProfileForName(name?: string): MascotRigProfile {
  const lower = (name || "").trim().toLowerCase();
  const match = BUILTIN_MASCOTS.find((m) => m.name.toLowerCase() === lower);
  return (
    match?.rigProfile || {
      lidColor: "#f1f5f9",
      wingStartX: 0.22,
      wingYMin: 0.38,
      wingYMax: 0.92,
      wingFlapAmp: 0.065,
      neckY: 0.42,
    }
  );
}
