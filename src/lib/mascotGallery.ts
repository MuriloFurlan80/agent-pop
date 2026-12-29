import { ImageSpriteLayout } from "../types";

export interface BuiltinMascot {
  id: string;
  name: string;
  subtitle: string;
  assetUrl: string;
  layout: ImageSpriteLayout;
  auraColor: string;
  bgThreshold?: number;
}

export const BUILTIN_MASCOTS: BuiltinMascot[] = [
  {
    id: "patamon",
    name: "Patamon",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/patamon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#f59e0b",
    bgThreshold: 38,
  },
  {
    id: "blue-dragon",
    name: "Dragão Dev",
    subtitle: "2×2 • 4 expressões (notebook!)",
    assetUrl: "/mascots/blue-dragon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#38bdf8",
    bgThreshold: 38,
  },
  {
    id: "wormmon",
    name: "Wormmon",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/wormmon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#84cc16",
    bgThreshold: 38,
  },
  {
    id: "calumon",
    name: "Calumon",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/calumon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#c084fc",
    bgThreshold: 34,
  },
  {
    id: "impmon",
    name: "Impmon",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/impmon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#a855f7",
    bgThreshold: 38,
  },
  {
    id: "baby-dragon",
    name: "Dragão Bebê",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/baby-dragon-2x2.png",
    layout: "grid-2x2",
    auraColor: "#8b5cf6",
    bgThreshold: 38,
  },
  {
    id: "luna",
    name: "Luna",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/luna-2x2.png",
    layout: "grid-2x2",
    auraColor: "#f43f5e",
    bgThreshold: 38,
  },
  {
    id: "pou",
    name: "Pou",
    subtitle: "2×2 • 4 expressões",
    assetUrl: "/mascots/pou-2x2.png",
    layout: "grid-2x2",
    auraColor: "#eab308",
    bgThreshold: 38,
  },
  {
    id: "kero",
    name: "Kero-chan",
    subtitle: "Pose única (recorte limpo)",
    assetUrl: "/mascots/kero-single.png",
    layout: "single",
    auraColor: "#facc15",
    bgThreshold: 38,
  },
];
