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
    eyeCoords: { lx: 38.0, ly: 45.8, rx: 61.5, ry: 45.8, size: 11.4, w: 12.4, h: 11.6 },
    rigProfile: {
      lidColor: "#ee9336",
      lashColor: "#2d1c14",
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
    eyeCoords: { lx: 48.0, ly: 35.4, rx: 66.4, ry: 35.4, size: 11.5, w: 12.6, h: 12.6 },
    rigProfile: {
      lidColor: "#3378c8",
      lashColor: "#142448",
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
    eyeCoords: { lx: 37.8, ly: 48.2, rx: 61.8, ry: 48.2, size: 12.5, w: 12.8, h: 14.6 },
    rigProfile: {
      lidColor: "#9cc24d",
      lashColor: "#203014",
      wingStartX: 0.19,
      wingYMin: 0.6,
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
    eyeCoords: { lx: 39.0, ly: 55.0, rx: 60.5, ry: 55.0, size: 13.0, w: 12.8, h: 16.0 },
    rigProfile: {
      lidColor: "#f3f4f6",
      lashColor: "#37343e",
      wingStartX: 0.2,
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
    eyeCoords: { lx: 38.2, ly: 35.8, rx: 61.8, ry: 35.8, size: 13.0, w: 16.4, h: 12.6 },
    rigProfile: {
      lidColor: "#f5f5f7",
      lashColor: "#241a30",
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
    eyeCoords: { lx: 38.0, ly: 34.2, rx: 61.5, ry: 34.2, size: 12.2, w: 12.6, h: 13.8 },
    rigProfile: {
      lidColor: "#997cc4",
      lashColor: "#2c1e40",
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
    eyeCoords: { lx: 38.5, ly: 37.5, rx: 60.5, ry: 37.5, size: 14.0, w: 14.4, h: 16.0 },
    rigProfile: {
      lidColor: "#333650",
      lashColor: "#e4e0f7",
      isDarkFur: true,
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
    eyeCoords: { lx: 30.5, ly: 24.0, rx: 67.5, ry: 24.0, size: 19.5, w: 23.2, h: 18.2 },
    rigProfile: {
      lidColor: "#deb992",
      lashColor: "#423022",
      skipDarkSocket: true,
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
    subtitle: "2×2 • Alado Live2D (4 poses)",
    assetUrl: "/mascots/kero-2x2.png",
    layout: "grid-2x2",
    motionProfile: "winged",
    eyeCoords: { lx: 35.5, ly: 38.5, rx: 63.0, ry: 38.5, size: 14.5, w: 15.0, h: 17.8 },
    rigProfile: {
      lidColor: "#f7c95c",
      lashColor: "#442816",
      wingStartX: 0.2,
      wingYMin: 0.34,
      wingYMax: 0.66,
      wingFlapAmp: 0.088,
      neckY: 0.48,
    },
    auraColor: "#facc15",
    bgThreshold: 14,
  },
];

export function findBuiltinMascotByName(name?: string): BuiltinMascot | undefined {
  const lower = (name || "").trim().toLowerCase();
  return BUILTIN_MASCOTS.find((m) => m.name.toLowerCase() === lower);
}

export function resolveEyeCoordsForName(name?: string): EyeCoords {
  const match = findBuiltinMascotByName(name);
  return match?.eyeCoords || { lx: 39, ly: 42, rx: 61, ry: 42, size: 12, w: 13, h: 13 };
}

export function resolveRigProfileForName(name?: string): MascotRigProfile {
  const match = findBuiltinMascotByName(name);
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
