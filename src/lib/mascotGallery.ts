import { ImageSpriteLayout, MotionProfile } from "../types";

export interface BuiltinMascot {
  id: string;
  name: string;
  subtitle: string;
  assetUrl: string;
  layout: ImageSpriteLayout;
  motionProfile: MotionProfile;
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
    auraColor: "#facc15",
    bgThreshold: 38,
  },
];
