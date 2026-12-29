import { EyeCoords, ImageSpriteLayout, MotionProfile } from "../types";

export interface BuiltinMascot {
  id: string;
  name: string;
  subtitle: string;
  assetUrl: string;
  layout: ImageSpriteLayout;
  motionProfile: MotionProfile;
  eyeCoords: EyeCoords;
  auraColor: string;
  bgThreshold?: number;
}

export const BUILTIN_MASCOTS: BuiltinMascot[] = [
  {
    id: "patamon",
    name: "Patamon",
    subtitle: "2×2 • Alado (4 poses)",
    assetUrl: "/mascots/patamon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 39, ly: 45.5, rx: 60.5, ry: 45.5, size: 12 },
    auraColor: "#f59e0b",
    bgThreshold: 38,
  },
  {
    id: "indros",
    name: "Indros",
    subtitle: "2×2 • Bípede Linux (4 poses)",
    assetUrl: "/mascots/blue-dragon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "biped",
    eyeCoords: { lx: 48.5, ly: 35, rx: 67, ry: 34.5, size: 11 },
    auraColor: "#38bdf8",
    bgThreshold: 38,
  },
  {
    id: "wormmon",
    name: "Wormmon",
    subtitle: "2×2 • Quadrúpede (4 poses)",
    assetUrl: "/mascots/wormmon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "quadruped",
    eyeCoords: { lx: 38.5, ly: 48, rx: 61, ry: 48, size: 12.5 },
    auraColor: "#84cc16",
    bgThreshold: 38,
  },
  {
    id: "calumon",
    name: "Calumon",
    subtitle: "2×2 • Alado (4 poses)",
    assetUrl: "/mascots/calumon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 40, ly: 56, rx: 60, ry: 56, size: 12.5 },
    auraColor: "#c084fc",
    bgThreshold: 12,
  },
  {
    id: "impmon",
    name: "Impmon",
    subtitle: "2×2 • Bípede (4 poses)",
    assetUrl: "/mascots/impmon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "biped",
    eyeCoords: { lx: 37, ly: 36, rx: 60, ry: 36, size: 13 },
    auraColor: "#a855f7",
    bgThreshold: 38,
  },
  {
    id: "baby-dragon",
    name: "Dragão Bebê",
    subtitle: "2×2 • Alado (4 poses)",
    assetUrl: "/mascots/baby-dragon-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 39, ly: 35, rx: 61, ry: 35, size: 12 },
    auraColor: "#8b5cf6",
    bgThreshold: 38,
  },
  {
    id: "luna",
    name: "Luna",
    subtitle: "2×2 • Felino (4 poses)",
    assetUrl: "/mascots/luna-2x2.png",
    layout: "grid-2x2",
    motionProfile: "quadruped",
    eyeCoords: { lx: 38.5, ly: 37.5, rx: 60.5, ry: 37.5, size: 14 },
    auraColor: "#f43f5e",
    bgThreshold: 38,
  },
  {
    id: "pou",
    name: "Pou",
    subtitle: "2×2 • Gelatina (4 poses)",
    assetUrl: "/mascots/pou-2x2.png",
    layout: "grid-2x2",
    motionProfile: "bouncy",
    eyeCoords: { lx: 30.5, ly: 23.5, rx: 67.5, ry: 23.5, size: 20.5 },
    auraColor: "#eab308",
    bgThreshold: 38,
  },
  {
    id: "kero",
    name: "Kero-chan",
    subtitle: "Alado • 1 pose",
    assetUrl: "/mascots/kero-single.png",
    layout: "single",
    motionProfile: "winged",
    eyeCoords: { lx: 44, ly: 24, rx: 55, ry: 27, size: 8.5 },
    auraColor: "#facc15",
    bgThreshold: 38,
  },
];

export function resolveEyeCoordsForName(name?: string): EyeCoords {
  const lower = (name || "").trim().toLowerCase();
  const match = BUILTIN_MASCOTS.find((m) => m.name.toLowerCase() === lower);
  return match?.eyeCoords || { lx: 39, ly: 42, rx: 61, ry: 42, size: 12 };
}
