import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Mic,
  Square,
  Settings,
  Minus,
  MessageSquare,
  Rocket,
  ImagePlus,
  Move,
  Trash2,
  Layers,
  Zap,
} from "lucide-react";
import { PopAvatar } from "./components/PopAvatar";
import { ImagePopAvatar } from "./components/ImagePopAvatar";
import { SettingsModal } from "./components/SettingsModal";
import {
  AntigravityStatus,
  AppConfig,
  AvatarDNA,
  AvatarState,
  ChatMessage,
  ImageSpriteLayout,
} from "./types";
import { DEFAULT_CONFIG, PROVIDER_DEFAULTS } from "./lib/avatarPresets";
import { GemPopFormat } from "./lib/gemPopPrompt";
import { prepareImageAndExtractLocalDNA } from "./lib/photoExtractor";
import {
  detectAntigravity,
  dispatchToIde,
  enforceAlwaysOnTop,
  generateGemPopImage,
  isTauriRuntime,
  listMicrophones,
  loadConfig,
  minimizeMainWindow,
  modelAvatarFromImage,
  saveConfig,
  sendAiChat,
  setWindowCompactSize,
  startMicRecording,
  startWindowDrag,
  stopAndTranscribeMic,
} from "./lib/tauriBridge";

export function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Oi! Eu sou o Agent Pop ✨ Use a bolinha de microfone 🎤 no canto direito para falar comigo, o botão ⚙️ acima dele para conectar suas APIs/avatar, ou arraste uma imagem AGENTPOP-v1 sobre mim!",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [highlightSettings, setHighlightSettings] = useState(false);
  const [speechBubble, setSpeechBubble] = useState<string>("");
  const [antigravity, setAntigravity] = useState<AntigravityStatus>({
    detected: false,
    running: false,
    statusLabel: "Verificando Antigravity...",
  });
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isModelingPhoto, setIsModelingPhoto] = useState(false);
  const [isGeneratingPop, setIsGeneratingPop] = useState(false);
  const [processedFrames, setProcessedFrames] = useState<Record<string, string>>({});
  const [detectedLayout, setDetectedLayout] = useState<ImageSpriteLayout>("single");
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const configRef = useRef<AppConfig>(config);
  const recordingRef = useRef<boolean>(false);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const antigravityRef = useRef<AntigravityStatus>(antigravity);
  const bubbleTimerRef = useRef<number | null>(null);

  configRef.current = config;
  recordingRef.current = isRecordingVoice;
  messagesRef.current = messages;
  antigravityRef.current = antigravity;

  const showBubble = (msg: string, ms = 4800) => {
    setSpeechBubble(msg);
    if (bubbleTimerRef.current) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    bubbleTimerRef.current = window.setTimeout(() => {
      setSpeechBubble((cur) => (cur === msg ? "" : cur));
    }, ms);
  };

  // Check if ANY AI API is configured OR Antigravity is detected
  const hasApiConfigured = (cfg: AppConfig) =>
    cfg.ai.provider === "ollama" || cfg.ai.apiKey.trim().length > 0;

  const hasVoiceSttReady = (cfg: AppConfig) => {
    if (cfg.audio.sttApiKey.trim().length > 0) return true;
    if (
      (cfg.ai.provider === "gemini" ||
        cfg.ai.provider === "openai" ||
        cfg.ai.provider === "custom") &&
      cfg.ai.apiKey.trim().length > 0
    ) {
      return true;
    }
    return false;
  };

  // Load persisted config, detect Antigravity (Priority #1), and detect default system mic
  useEffect(() => {
    Promise.all([
      loadConfig().catch(() => null),
      listMicrophones().catch(() => []),
      detectAntigravity().catch(() => ({
        detected: false,
        running: false,
        statusLabel: "Antigravity não detectado",
      })),
    ])
      .then(([loaded, mics, agy]) => {
        setAntigravity(agy);
        const defaultMic = mics.find((m) => m.isDefault)?.id || mics[0]?.id || "";

        if (loaded) {
          // If Antigravity is detected and user hasn't picked a different IDE explicitly, prioritize Antigravity!
          const prioritizedIde =
            agy.detected && (!loaded.ide?.target || loaded.ide.target === "none")
              ? { ...DEFAULT_CONFIG.ide, ...loaded.ide, target: "antigravity" as const, autoDispatch: true }
              : { ...DEFAULT_CONFIG.ide, ...loaded.ide };

          setConfig({
            ...DEFAULT_CONFIG,
            ...loaded,
            alwaysOnTop: true,
            ai: { ...DEFAULT_CONFIG.ai, ...loaded.ai },
            ide: prioritizedIde,
            audio: {
              ...DEFAULT_CONFIG.audio,
              ...(loaded.audio || {}),
              micDevice: loaded.audio?.micDevice || defaultMic,
            },
            avatar: { ...DEFAULT_CONFIG.avatar, ...loaded.avatar },
          });
        } else {
          setConfig((prev) => ({
            ...prev,
            alwaysOnTop: true,
            compactMode: true,
            ide: agy.detected
              ? { ...prev.ide, target: "antigravity", autoDispatch: true }
              : prev.ide,
            audio: { ...prev.audio, micDevice: defaultMic },
          }));
        }

        if (agy.detected) {
          showBubble(
            agy.running
              ? "Antigravity detectado e priorizado! Pronto para rodar."
              : "Antigravity detectado (prioritário)!",
            3800
          );
        }
      })
      .finally(() => {
        setConfigLoaded(true);
        enforceAlwaysOnTop().catch(() => {});
      });
  }, []);

  // Save config when changed
  useEffect(() => {
    if (!configLoaded) return;
    saveConfig({ ...config, alwaysOnTop: true }).catch(() => {});
  }, [config, configLoaded]);

  // Apply compact sizing (chat disabled/collapsed by default)
  useEffect(() => {
    if (!configLoaded) return;
    setWindowCompactSize(config.compactMode).catch(() => {});
  }, [config.compactMode, configLoaded]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const submitPromptText = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const curConfig = configRef.current;
    const agyDetected = antigravityRef.current.detected;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
    };
    const nextHistory = [...messagesRef.current, userMsg];
    setMessages(nextHistory);
    setInput("");

    // Priority #1: Antigravity if detected or configured!
    const shouldDispatchIde =
      (curConfig.ide.autoDispatch && curConfig.ide.target !== "none") ||
      (agyDetected && curConfig.ide.target === "antigravity");

    const aiReady = hasApiConfigured(curConfig);

    if (shouldDispatchIde && !aiReady) {
      await handleDispatchOnlyIde(text);
      return;
    }

    setAvatarState(shouldDispatchIde ? "executing" : "thinking");

    try {
      let ideSummary = "";
      if (shouldDispatchIde) {
        try {
          const ideRes = await dispatchToIde(curConfig.ide, text);
          ideSummary = ideRes.output
            ? `[${curConfig.ide.target}] ${ideRes.summary}\n${ideRes.output}`
            : `[${curConfig.ide.target}] ${ideRes.summary}`;
          showBubble(ideRes.summary, 4000);
        } catch (ideErr) {
          ideSummary = `[${curConfig.ide.target}] ${String(ideErr)}`;
        }
      }

      if (!aiReady) {
        const msg =
          "Não tem nenhuma API anexada! Aperte nas configurações ⚙️ ali no cantinho direito para conectar.";
        showBubble(msg, 5500);
        setHighlightSettings(true);
        setTimeout(() => setHighlightSettings(false), 4500);
        setMessages((prev) => [
          ...prev,
          {
            id: `no-key-${Date.now()}`,
            role: "assistant",
            content: msg,
            timestamp: Date.now(),
            ideResult: ideSummary || undefined,
          },
        ]);
        setAvatarState("idle");
        return;
      }

      const reply = await sendAiChat(
        curConfig.ai,
        nextHistory.slice(-14).map((m) => ({ role: m.role, content: m.content }))
      );

      setAvatarState("speaking");
      if (curConfig.compactMode) {
        showBubble(reply.length > 150 ? `${reply.slice(0, 147)}...` : reply, 6000);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: reply,
          timestamp: Date.now(),
          ideResult: ideSummary || undefined,
        },
      ]);

      const speakMs = Math.min(4200, Math.max(1200, reply.length * 24));
      setTimeout(() => setAvatarState("idle"), speakMs);
    } catch (err) {
      showBubble(String(err), 5000);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "system",
          content: String(err),
          timestamp: Date.now(),
        },
      ]);
      setAvatarState("idle");
    }
  };

  // Dedicated Listening Orb handler (bottom-right button ONLY — never triggered by clicking the mascot!)
  const handleListeningOrbClick = async () => {
    const curConfig = configRef.current;
    const agyDetected = antigravityRef.current.detected;

    // If already recording -> stop & transcribe!
    if (recordingRef.current) {
      setIsRecordingVoice(false);
      setMicLevel(0);
      setAvatarState("thinking");
      showBubble("Transcrevendo sua fala...", 4000);
      try {
        const res = await stopAndTranscribeMic(curConfig.ai, curConfig.audio);
        setInput(res.text);
        if (curConfig.audio.autoSendVoice) {
          await submitPromptText(res.text);
        } else {
          setAvatarState("idle");
          setConfig((p) => ({ ...p, compactMode: false }));
          setTimeout(() => inputRef.current?.focus(), 80);
          showBubble(`Entendi: "${res.text}"`, 4500);
        }
      } catch (err) {
        setAvatarState("idle");
        showBubble(String(err), 5500);
      }
      return;
    }

    // GUARD: If NO API is attached AND no Antigravity connected -> refuse listening & guide to top-right ⚙️!
    const apiReady = hasApiConfigured(curConfig);
    const sttReady = hasVoiceSttReady(curConfig);

    if (!apiReady && !agyDetected) {
      setHighlightSettings(true);
      setTimeout(() => setHighlightSettings(false), 4500);
      showBubble(
        "Não tem nenhuma API anexada! Aperte nas configurações ⚙️ no cantinho direito acima para conectar.",
        5500
      );
      return;
    }

    // If Antigravity is detected as priority #1, but no voice STT key is attached yet:
    // Open the chat bar connected to Antigravity and inform clearly without recording silently into a dead end!
    if (!sttReady) {
      setHighlightSettings(true);
      setTimeout(() => setHighlightSettings(false), 4000);
      if (agyDetected) {
        setConfig((p) => ({ ...p, compactMode: false }));
        setTimeout(() => inputRef.current?.focus(), 100);
        showBubble(
          "Antigravity detectado! Digite seu comando abaixo ou anexe uma API Gemini/Whisper em ⚙️ para falar por voz.",
          5500
        );
      } else {
        showBubble(
          "Anexe uma API Gemini ou OpenAI/Whisper em Configurações ⚙️ (aba Voz) para ativar o microfone.",
          5500
        );
      }
      return;
    }

    // Start real PipeWire/ALSA mic recording!
    try {
      await startMicRecording(curConfig.audio.micDevice);
      setIsRecordingVoice(true);
      setAvatarState("listening");
      showBubble("Estou ouvindo! Fale e clique na bolinha de novo para enviar.", 6000);
    } catch (err) {
      setIsRecordingVoice(false);
      setAvatarState("idle");
      showBubble(`Erro no microfone: ${String(err)}`, 5000);
    }
  };

  // Clicking the mascot itself NEVER enters listening mode — just a cute friendly reaction!
  const handleMascotClick = () => {
    setAvatarState("happy");
    setTimeout(() => {
      setAvatarState((cur) => (cur === "happy" ? "idle" : cur));
    }, 1100);
  };

  // Global shortcut Ctrl+Shift+G triggers the same guarded listening flow
  const triggerShortcutListen = () => {
    enforceAlwaysOnTop().catch(() => {});
    handleListeningOrbClick();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        triggerShortcutListen();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    let unlistenWake: (() => void) | null = null;
    let unlistenCompact: (() => void) | null = null;
    let unlistenSettings: (() => void) | null = null;
    let unlistenMicLevel: (() => void) | null = null;

    if (isTauriRuntime()) {
      import("@tauri-apps/api/event").then(async ({ listen }) => {
        unlistenWake = await listen("gem:wake-listen", () => triggerShortcutListen());
        unlistenCompact = await listen("gem:toggle-compact", () => {
          setConfig((prev) => ({ ...prev, compactMode: !prev.compactMode }));
        });
        unlistenSettings = await listen("gem:open-settings", () => {
          setConfig((prev) => ({ ...prev, compactMode: false }));
          setShowSettings(true);
        });
        unlistenMicLevel = await listen<number>("gem:mic-level", (ev) => {
          setMicLevel(typeof ev.payload === "number" ? ev.payload : 0);
        });
      });
    }

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unlistenWake?.();
      unlistenCompact?.();
      unlistenSettings?.();
      unlistenMicLevel?.();
    };
  }, []);

  const handleGeneratePop = async (
    prompt: string,
    useAttachedRef: boolean,
    format: GemPopFormat
  ) => {
    setIsGeneratingPop(true);
    setAvatarState("thinking");
    showBubble("Gerando boneco no padrão GEM-POP-v1 via IA...", 6000);
    try {
      let refB64: string | undefined;
      let refMime: string | undefined;
      const refUrl = configRef.current.avatar.referenceImageDataUrl;
      if (useAttachedRef && refUrl && refUrl.startsWith("data:")) {
        const match = refUrl.match(/^data:([^;]+);base64,(.*)$/);
        if (match) {
          refMime = match[1];
          refB64 = match[2];
        }
      }

      const generatedDataUrl = await generateGemPopImage(
        configRef.current.ai,
        prompt,
        refB64,
        refMime
      );

      setConfig((prev) => ({
        ...prev,
        avatar: {
          ...prev.avatar,
          renderMode: "image",
          spriteLayout: format === "sheet-2x2" ? "grid-2x2" : "single",
          removeSolidBg: true,
          referenceImageDataUrl: generatedDataUrl,
          summary:
            format === "sheet-2x2"
              ? "Gerado no padrão GEM-POP-v1 (4 expressões 2×2)"
              : "Gerado no padrão GEM-POP-v1 (Pose Única)",
        },
      }));
      setAvatarState("happy");
      showBubble("Boneco GEM-POP-v1 gerado e aplicado!", 4000);
      setTimeout(() => setAvatarState("idle"), 2600);
    } catch (err) {
      setAvatarState("idle");
      showBubble(String(err), 5500);
      setMessages((prev) => [
        ...prev,
        {
          id: `gen-err-${Date.now()}`,
          role: "system",
          content: String(err),
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsGeneratingPop(false);
    }
  };

  const handlePreviewState = (st: AvatarState) => {
    setAvatarState(st);
    setTimeout(() => setAvatarState("idle"), 2600);
  };

  const handlePhotoUpload = async (file: File) => {
    setIsModelingPhoto(true);
    setAvatarState("thinking");
    try {
      const { base64, mimeType, previewDataUrl, localDNA } =
        await prepareImageAndExtractLocalDNA(file, config.avatar);

      setConfig((prev) => ({ ...prev, avatar: localDNA }));
      setAvatarState("happy");
      showBubble("O boneco virou a sua imagem! ✨", 4200);

      const canUseVision =
        config.ai.provider === "ollama" || config.ai.apiKey.trim().length > 0;

      if (canUseVision && isTauriRuntime()) {
        modelAvatarFromImage(config.ai, base64, mimeType)
          .then((aiPatch) => {
            const merged: AvatarDNA = {
              ...localDNA,
              ...(aiPatch as Partial<AvatarDNA>),
              renderMode: "image",
              spriteLayout: localDNA.spriteLayout,
              removeSolidBg: localDNA.removeSolidBg,
              bgThreshold: localDNA.bgThreshold,
              referenceImageDataUrl: previewDataUrl,
            };
            setConfig((prev) => ({ ...prev, avatar: merged }));
          })
          .catch(() => {});
      }

      setTimeout(() => setAvatarState("idle"), 2600);
    } catch (err) {
      setAvatarState("idle");
      showBubble(`Erro ao ler imagem: ${String(err)}`, 4500);
    } finally {
      setIsModelingPhoto(false);
    }
  };

  const handleDispatchOnlyIde = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text) return;
    const curConfig = configRef.current;
    if (curConfig.ide.target === "none") {
      showBubble("Configure uma IDE ou CLI nas Configurações ⚙️ primeiro.", 4500);
      setShowSettings(true);
      return;
    }

    if (!promptText) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", content: text, timestamp: Date.now() },
      ]);
      setInput("");
    }

    setAvatarState("executing");
    try {
      const res = await dispatchToIde(curConfig.ide, text);
      showBubble(res.summary, 4200);
      setMessages((prev) => [
        ...prev,
        {
          id: `ide-${Date.now()}`,
          role: "assistant",
          content: res.output ? `${res.summary}\n\n${res.output}` : res.summary,
          timestamp: Date.now(),
          ideResult: curConfig.ide.target,
        },
      ]);
      setAvatarState("happy");
      setTimeout(() => setAvatarState("idle"), 2200);
    } catch (err) {
      showBubble(`Erro na IDE: ${String(err)}`, 5000);
      setMessages((prev) => [
        ...prev,
        {
          id: `ide-err-${Date.now()}`,
          role: "system",
          content: `Erro na IDE (${curConfig.ide.target}): ${String(err)}`,
          timestamp: Date.now(),
        },
      ]);
      setAvatarState("idle");
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await submitPromptText(input);
  };

  const useImageAvatar =
    config.avatar.renderMode === "image" && !!config.avatar.referenceImageDataUrl;
  const isConnected = hasApiConfigured(config) || antigravity.detected;

  return (
    <div
      className={`gem-shell ${config.compactMode ? "compact" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingImage(true);
      }}
      onDragLeave={() => setIsDraggingImage(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingImage(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith("image/")) {
          handlePhotoUpload(file);
        }
      }}
    >
      {/* Compact Top Drag & Window Controls */}
      <div className="floating-bar">
        <button
          className="drag-pill"
          onMouseDown={() => startWindowDrag()}
          title="Arraste para mover o Gem entre seus monitores"
        >
          <Move size={11} />
          <span className="gem-name">{config.avatar.name || "Agent Pop"}</span>
          <span className={`dot dot-${avatarState}`} />
          {antigravity.detected && (
            <span className="agy-mini-badge" title={antigravity.statusLabel}>
              <Zap size={10} /> AGY
            </span>
          )}
        </button>

        <div className="bar-actions">
          <label className="icon-btn" title="Subir imagem GEM-POP-v1">
            <ImagePlus size={13} />
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePhotoUpload(f);
              }}
            />
          </label>

          {config.avatar.referenceImageDataUrl && (
            <button
              className="icon-btn"
              onClick={() =>
                setConfig((p) => ({
                  ...p,
                  avatar: {
                    ...p.avatar,
                    renderMode: p.avatar.renderMode === "image" ? "3d" : "image",
                  },
                }))
              }
              title={
                useImageAvatar
                  ? "Alternar para Boneco 3D Pop"
                  : "Alternar para Boneco da Imagem"
              }
            >
              <Layers size={13} />
            </button>
          )}

          <button
            className={`icon-btn ${!config.compactMode ? "active-chat-btn" : ""}`}
            onClick={() =>
              setConfig((p) => ({ ...p, compactMode: !p.compactMode }))
            }
            title={config.compactMode ? "Abrir chat" : "Recolher chat"}
          >
            <MessageSquare size={13} />
          </button>

          {/* Explicit Minimize button — ONLY way the Gem minimizes */}
          <button
            className="icon-btn minimize-win-btn"
            onClick={() => minimizeMainWindow()}
            title="Minimizar janela do Gem"
          >
            <Minus size={14} />
          </button>
        </div>
      </div>

      {/* Speech Bubble (warns when no API attached, or shows status/reply) */}
      {speechBubble && (
        <div
          className={`speech-bubble ${highlightSettings ? "bubble-warn" : ""}`}
          onClick={() => setSpeechBubble("")}
        >
          {speechBubble}
        </div>
      )}

      {/* Mascot Stage + Right-Side Vertical Rail (Top-Right: ⚙️ Settings | Bottom-Right: 🎤 Listening Orb) */}
      <div className="avatar-stage">
        <div className="avatar-canvas-wrap">
          {useImageAvatar ? (
            <ImagePopAvatar
              dna={config.avatar}
              state={avatarState}
              micLevel={micLevel}
              compact={config.compactMode}
              onAvatarClick={handleMascotClick}
              onProcessed={(info) => {
                setDetectedLayout(info.detectedLayout);
                setProcessedFrames(info.frames);
              }}
            />
          ) : (
            <PopAvatar
              dna={config.avatar}
              state={avatarState}
              micLevel={micLevel}
              compact={config.compactMode}
              onAvatarClick={handleMascotClick}
            />
          )}
        </div>

        {/* Dedicated Right-Side Vertical Control Rail aligned with the mascot */}
        <div className="mascot-right-rail">
          {/* Top-right: Settings ⚙️ (same vertical line as Listen orb!) */}
          <button
            className={`rail-orb rail-settings ${highlightSettings ? "pulse-attention" : ""}`}
            onClick={() => {
              setHighlightSettings(false);
              if (config.compactMode) {
                setConfig((p) => ({ ...p, compactMode: false }));
              }
              setShowSettings(true);
            }}
            title="Configurações (conectar API, Antigravity, Voz e Avatar)"
          >
            <Settings size={16} />
          </button>

          {/* Bottom-right: Dedicated Listening Orb 🎤 */}
          <button
            className={`rail-orb rail-listen ${
              isRecordingVoice
                ? "is-recording"
                : isConnected
                ? "is-ready"
                : "is-unconfigured"
            }`}
            onClick={handleListeningOrbClick}
            title={
              isRecordingVoice
                ? "Parar gravação e enviar"
                : isConnected
                ? "Clique para o Gem te ouvir (Ctrl+Shift+G)"
                : "Nenhuma API anexada — clique para ver aviso"
            }
          >
            {isRecordingVoice ? <Square size={15} /> : <Mic size={18} />}
          </button>
        </div>

        {isRecordingVoice && (
          <div className="status-pill status-listening">
            <span className="rec-status-inner">
              <span className="rec-dot" />
              Ouvindo ({Math.round(micLevel * 100)}%)
            </span>
          </div>
        )}

        {isDraggingImage && (
          <div className="drop-overlay">
            <ImagePlus size={26} />
            <span>Solte a imagem GEM-POP-v1 para o Gem virar ela!</span>
          </div>
        )}
      </div>

      {/* Optional Expandable Chat Drawer (disabled/collapsed by default!) */}
      {!config.compactMode && (
        <div className="chat-glass">
          <div className="chat-meta">
            <span className="meta-chip">
              {antigravity.detected
                ? "Prioridade: Antigravity"
                : `${PROVIDER_DEFAULTS[config.ai.provider].label.split(" ")[0]} • ${config.ai.model}`}
            </span>
            <span className="meta-chip ide-chip">
              IDE: {config.ide.target}
            </span>
            <button
              className="clear-btn"
              onClick={() => setMessages([])}
              title="Limpar conversa"
            >
              <Trash2 size={12} />
            </button>
          </div>

          <div className="messages-list">
            {messages.map((m) => (
              <div key={m.id} className={`msg msg-${m.role}`}>
                <div className="msg-body">{m.content}</div>
                {m.ideResult && (
                  <div className="msg-ide-tag">
                    <Rocket size={11} /> {m.ideResult}
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {isRecordingVoice && (
            <div className="live-vu-bar">
              <div
                className="live-vu-fill"
                style={{
                  width: `${Math.max(8, Math.min(100, Math.round(micLevel * 100)))}%`,
                }}
              />
            </div>
          )}

          <form className="prompt-bar" onSubmit={handleSend}>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                antigravity.detected
                  ? "Mande um prompt para o Antigravity..."
                  : "Digite um comando ou use a bolinha de voz..."
              }
            />

            <button
              type="button"
              className="action-btn ide-send-btn"
              onClick={() => handleDispatchOnlyIde()}
              title={`Enviar prompt direto para ${config.ide.target}`}
            >
              <Rocket size={15} />
            </button>

            <button type="submit" className="send-btn" title="Enviar">
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          micLevel={micLevel}
          processedFrames={processedFrames}
          detectedLayout={detectedLayout}
          onChange={setConfig}
          onClose={() => setShowSettings(false)}
          onUploadPhoto={handlePhotoUpload}
          onGeneratePop={handleGeneratePop}
          onPreviewState={handlePreviewState}
          isModelingPhoto={isModelingPhoto}
          isGeneratingPop={isGeneratingPop}
        />
      )}
    </div>
  );
}

export default App;
