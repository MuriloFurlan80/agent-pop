export type AvatarState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "executing"
  | "happy";

export type AvatarRenderMode = "3d" | "image" | "glb";
export type ImageSpriteLayout = "auto" | "single" | "grid-2x2";
export type MotionProfile = "winged" | "biped" | "quadruped" | "bouncy";

export type HairStyle =
  | "gem-crystal"
  | "spiky"
  | "bob"
  | "long"
  | "curly"
  | "ponytail"
  | "messy"
  | "bald";

export type EyeStyle = "pop" | "happy" | "cat" | "star";

export type OutfitStyle = "hoodie" | "jacket" | "tshirt" | "cape";

export type EyewearStyle = "none" | "round-glasses" | "square-glasses" | "visor";

export type HeadwearStyle =
  | "none"
  | "headphones"
  | "cat-ears"
  | "beanie"
  | "cap"
  | "halo"
  | "crown"
  | "gem-horns";

export interface EyeCoords {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  size: number;
  /** Exact horizontal eye coverage percentage (for wide/almond eyes like Impmon/Pou) */
  w?: number;
  /** Exact vertical eye coverage percentage (for tall oval eyes like Calumon/Wormmon/Kero) */
  h?: number;
}

export interface MascotRigProfile {
  /** Fallback eyelid skin/fur color */
  lidColor: string;
  /** Optional lash stroke color (e.g. light lavender for dark-furred Luna) */
  lashColor?: string;
  /** True when mascot fur is dark (e.g. Luna) so dark skin pixels are kept during inpainting */
  isDarkFur?: boolean;
  /** True when eye sits inside a dark shadowed socket (e.g. Pou) */
  skipDarkSocket?: boolean;
  /** Skip blinking overlay when base sprite already has closed happy eyes */
  skipBlinkOverlay?: boolean;
  /** Horizontal distance from center (0..0.5) where wings/ears/antennae begin flapping */
  wingStartX: number;
  /** Vertical UV band [0=bottom, 1=top] for wing/ear/antennae flapping */
  wingYMin: number;
  wingYMax: number;
  /** Flap amplitude in UV units */
  wingFlapAmp: number;
  /** Neck vertical UV threshold [0=bottom, 1=top] above which head tilts independently */
  neckY: number;
}

export type ExpressionTestKind = "wink" | "happy-eyes" | "dizzy";

export interface AvatarDNA {
  name: string;
  renderMode?: AvatarRenderMode;
  spriteLayout?: ImageSpriteLayout;
  motionProfile?: MotionProfile;
  eyeCoords?: EyeCoords;
  rigProfile?: MascotRigProfile;
  removeSolidBg?: boolean;
  bgThreshold?: number;
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  eyeStyle: EyeStyle;
  blushColor: string;
  outfitStyle: OutfitStyle;
  outfitPrimary: string;
  outfitSecondary: string;
  shoesColor: string;
  eyewear: EyewearStyle;
  eyewearColor: string;
  headwear: HeadwearStyle;
  headwearColor: string;
  auraColor: string;
  gemAccentColor: string;
  summary?: string;
  referenceImageDataUrl?: string;
  glbDataUrl?: string;
  showReferenceBadge?: boolean;
}

export type ProviderKind =
  | "gemini"
  | "openai"
  | "anthropic"
  | "ollama"
  | "custom";

export interface AiProviderConfig {
  provider: ProviderKind;
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
}

export type IdeTargetKind =
  | "none"
  | "antigravity"
  | "vscode"
  | "cursor"
  | "claude-cli"
  | "codex-cli"
  | "gemini-cli"
  | "custom-cli";

export interface IdeConfig {
  target: IdeTargetKind;
  autoDispatch: boolean;
  projectDir: string;
  customCommand: string;
  copyPromptToClipboard: boolean;
}

export type SttProviderKind = "auto" | "gemini" | "openai" | "whisper-api";

export interface AudioConfig {
  micDevice: string;
  autoSendVoice: boolean;
  sttProvider: SttProviderKind;
  sttApiKey: string;
  sttModel: string;
  sttBaseUrl: string;
}

export interface MicDevice {
  id: string;
  label: string;
  isDefault: boolean;
}

export interface TranscriptionResult {
  text: string;
  durationSec: number;
  peakLevel: number;
}

export interface MicTestResult {
  ok: boolean;
  peakLevel: number;
  message: string;
}

export interface AppConfig {
  ai: AiProviderConfig;
  ide: IdeConfig;
  audio: AudioConfig;
  avatar: AvatarDNA;
  shortcut: string;
  alwaysOnTop: boolean;
  autoListenVoiceOnShortcut: boolean;
  compactMode: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  ideResult?: string;
  imageUrl?: string;
  generatedPopUrl?: string;
  promptToCopy?: string;
}

export interface IdeDispatchResult {
  success: boolean;
  summary: string;
  output?: string;
  copiedToClipboard: boolean;
}

export interface AntigravityStatus {
  detected: boolean;
  running: boolean;
  binaryPath?: string | null;
  statusLabel: string;
}
