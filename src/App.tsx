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
  Trash2,
  Layers,
  Zap,
  Paperclip,
  Download,
  Copy,
  Check,
  X,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { PopAvatar } from "./components/PopAvatar";
import { ImagePopAvatar } from "./components/ImagePopAvatar";
import { GlbAvatar } from "./components/GlbAvatar";
import { SettingsModal } from "./components/SettingsModal";
import {
  AntigravityStatus,
  AppConfig,
  AvatarDNA,
  AvatarState,
  ChatMessage,
  ExpressionTestKind,
  ImageSpriteLayout,
} from "./types";
import { DEFAULT_CONFIG, PROVIDER_DEFAULTS } from "./lib/avatarPresets";
import { BuiltinMascot, findBuiltinMascotByName } from "./lib/mascotGallery";
import { GemPopFormat, buildUniversalGemPopPrompt } from "./lib/gemPopPrompt";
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
        "Oi! Eu sou o Agent Pop ✨ Arraste-me pela tela clicando direto em mim, use 🎤 para falar, ⚙️ para configurar, ou anexe uma foto de personagem no chat (📎) para transformar em Pop!",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [pendingChatImage, setPendingChatImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [showExtraTools, setShowExtraTools] = useState(false);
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
  const [expressionTrigger, setExpressionTrigger] = useState<{
    kind: ExpressionTestKind;
    seq: number;
  } | null>(null);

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
          const prioritizedIde =
            agy.detected && (!loaded.ide?.target || loaded.ide.target === "none")
              ? {
                  ...DEFAULT_CONFIG.ide,
                  ...loaded.ide,
                  target: "antigravity" as const,
                  autoDispatch: true,
                }
              : { ...DEFAULT_CONFIG.ide, ...loaded.ide };

          // Migrate old default "Gem" or "Dragão Dev" names cleanly
          const rawName = loaded.avatar?.name?.trim() || "";
          const migratedName =
            !rawName || rawName === "Gem"
              ? "Agent Pop"
              : rawName === "Dragão Dev"
              ? "Indros"
              : rawName;

          // Always refresh calibrated eyeCoords & rigProfile for built-in mascots so stale config.json values never cause eye bugs!
          const matchedBuiltin = findBuiltinMascotByName(migratedName);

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
            avatar: {
              ...DEFAULT_CONFIG.avatar,
              ...loaded.avatar,
              name: migratedName,
              ...(matchedBuiltin
                ? {
                    eyeCoords: matchedBuiltin.eyeCoords,
                    rigProfile: matchedBuiltin.rigProfile,
                    bgThreshold: matchedBuiltin.bgThreshold ?? loaded.avatar?.bgThreshold ?? 38,
                    motionProfile: matchedBuiltin.motionProfile,
                  }
                : {}),
            },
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
            3600
          );
        }
      })
      .finally(() => {
        setConfigLoaded(true);
        enforceAlwaysOnTop().catch(() => {});
      });
  }, []);

  useEffect(() => {
    if (!configLoaded) return;
    saveConfig({ ...config, alwaysOnTop: true }).catch(() => {});
  }, [config, configLoaded]);

  useEffect(() => {
    if (!configLoaded) return;
    setWindowCompactSize(config.compactMode).catch(() => {});
  }, [config.compactMode, configLoaded]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const attachChatImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const { base64, mimeType, previewDataUrl } = await prepareImageAndExtractLocalDNA(
      file,
      configRef.current.avatar
    );
    setPendingChatImage({
      dataUrl: previewDataUrl,
      base64,
      mimeType,
      name: file.name || "imagem.png",
    });
    if (configRef.current.compactMode) {
      setConfig((p) => ({ ...p, compactMode: false }));
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const applyPopImageDirectly = (dataUrl: string, nameHint?: string) => {
    setConfig((prev) => ({
      ...prev,
      avatar: {
        ...prev.avatar,
        name: nameHint || prev.avatar.name,
        renderMode: "image",
        spriteLayout: "auto",
        removeSolidBg: true,
        referenceImageDataUrl: dataUrl,
        summary: "Boneco Pop GEM-POP-v1 aplicado!",
      },
    }));
    setAvatarState("happy");
    showBubble("Novo boneco Pop aplicado com sucesso! ✨", 3800);
    setTimeout(() => setAvatarState("idle"), 2400);
  };

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const submitPromptText = async (rawText: string) => {
    const text = rawText.trim();
    const attachedImg = pendingChatImage;
    if (!text && !attachedImg) return;

    const curConfig = configRef.current;
    const agyDetected = antigravityRef.current.detected;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text || "Transforme o personagem desta imagem em um boneco Agent Pop (2×2).",
      timestamp: Date.now(),
      imageUrl: attachedImg?.dataUrl,
    };
    const nextHistory = [...messagesRef.current, userMsg];
    setMessages(nextHistory);
    setInput("");
    setPendingChatImage(null);

    // If user attached a character photo in the chat -> interpret & convert to GEM-POP-v1 2x2!
    if (attachedImg) {
      const popPrompt = buildUniversalGemPopPrompt({
        characterName: text,
        bodyType: "auto",
        sourceMode: "from-attached-image",
        format: "sheet-2x2",
        language: "universal-en",
      });

      const canGenerateDirect =
        (curConfig.ai.provider === "gemini" || curConfig.ai.provider === "openai") &&
        curConfig.ai.apiKey.trim().length > 0;

      if (!canGenerateDirect) {
        setMessages((prev) => [
          ...prev,
          {
            id: `pop-guide-${Date.now()}`,
            role: "assistant",
            content:
              "Recebi a foto do personagem! Como nenhuma API geradora de imagem (Gemini/OpenAI) está anexada em ⚙️, clique abaixo para copiar o Prompt Universal GEM-POP-v1, cole junto com essa foto na sua IA preferida, baixe a folha 2×2 gerada e arraste aqui em cima de mim!",
            timestamp: Date.now(),
            promptToCopy: popPrompt,
          },
        ]);
        showBubble("Prompt Universal pronto no chat! Cole na sua IA ou anexe API em ⚙️.", 5000);
        return;
      }

      setAvatarState("thinking");
      showBubble("Convertendo a imagem no padrão Agent Pop 2×2 via IA...", 6500);
      try {
        const generatedUrl = await generateGemPopImage(
          curConfig.ai,
          popPrompt,
          attachedImg.base64,
          attachedImg.mimeType
        );
        applyPopImageDirectly(generatedUrl);
        setMessages((prev) => [
          ...prev,
          {
            id: `pop-gen-${Date.now()}`,
            role: "assistant",
            content:
              "Pronto! Interpretei a imagem, gerei o boneco no padrão GEM-POP-v1 (4 expressões 2×2) e já apliquei em mim! Você também pode baixar o arquivo PNG abaixo:",
            timestamp: Date.now(),
            generatedPopUrl: generatedUrl,
          },
        ]);
      } catch (err) {
        setAvatarState("idle");
        setMessages((prev) => [
          ...prev,
          {
            id: `pop-err-${Date.now()}`,
            role: "assistant",
            content: `Não consegui gerar direto pela API (${String(err)}). Copie o Prompt Universal abaixo para gerar em qualquer IA e depois arraste o arquivo aqui:`,
            timestamp: Date.now(),
            promptToCopy: popPrompt,
          },
        ]);
      }
      return;
    }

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

  // Dedicated Listening Orb handler (bottom-right button ONLY)
  const handleListeningOrbClick = async () => {
    const curConfig = configRef.current;
    const agyDetected = antigravityRef.current.detected;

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

    if (!sttReady) {
      setHighlightSettings(true);
      setTimeout(() => setHighlightSettings(false), 4000);
      if (agyDetected) {
        setConfig((p) => ({ ...p, compactMode: false }));
        setTimeout(() => inputRef.current?.focus(), 100);
        showBubble(
          "Antigravity detectado! Digite abaixo ou anexe uma API Gemini/Whisper em ⚙️ para falar por voz.",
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

  const handleSelectBuiltinMascot = async (mascot: BuiltinMascot) => {
    try {
      const resp = await fetch(mascot.assetUrl);
      if (!resp.ok) throw new Error(`Mascote ${mascot.name} não encontrado`);
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Erro lendo mascote"));
        reader.readAsDataURL(blob);
      });
      setConfig((prev) => ({
        ...prev,
        avatar: {
          ...prev.avatar,
          name: mascot.name,
          renderMode: "image",
          spriteLayout: mascot.layout,
          motionProfile: mascot.motionProfile,
          eyeCoords: mascot.eyeCoords,
          rigProfile: mascot.rigProfile,
          removeSolidBg: true,
          bgThreshold: mascot.bgThreshold ?? 38,
          auraColor: mascot.auraColor,
          referenceImageDataUrl: dataUrl,
          summary: `${mascot.name} — ${mascot.subtitle}`,
        },
      }));
      // Start cleanly in idle (0,0) so switching mascots never triggers misaligned 1,1 + happyEyes!
      setAvatarState("idle");
      showBubble(`${mascot.name} ativado! (${mascot.subtitle}) ✨`, 3600);
    } catch (err) {
      showBubble(`Erro ao carregar ${mascot.name}: ${String(err)}`, 4500);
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
      // Support real 3D .glb / .gltf models!
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".glb") || lower.endsWith(".gltf")) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Erro lendo modelo 3D"));
          reader.readAsDataURL(file);
        });
        setConfig((prev) => ({
          ...prev,
          avatar: {
            ...prev.avatar,
            renderMode: "glb",
            glbDataUrl: dataUrl,
            summary: `Modelo 3D real carregado: ${file.name}`,
          },
        }));
        setAvatarState("happy");
        showBubble(`Modelo 3D (${file.name}) carregado no Agent Pop!`, 4200);
        setTimeout(() => setAvatarState("idle"), 2400);
        return;
      }

      const { base64, mimeType, previewDataUrl, localDNA } =
        await prepareImageAndExtractLocalDNA(file, config.avatar);

      setConfig((prev) => ({ ...prev, avatar: localDNA }));
      setAvatarState("happy");
      showBubble("Imagem aplicada! Arraste-me pela tela clicando em mim.", 4200);

      const canUseVision =
        config.ai.provider === "ollama" || config.ai.apiKey.trim().length > 0;

      if (canUseVision && isTauriRuntime()) {
        modelAvatarFromImage(config.ai, base64, mimeType)
          .then((aiPatch) => {
            const merged: AvatarDNA = {
              ...localDNA,
              ...(aiPatch as Partial<AvatarDNA>),
              name: configRef.current.avatar.name,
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
      showBubble(`Erro ao ler arquivo: ${String(err)}`, 4500);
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

  const renderMode = config.avatar.renderMode || "3d";
  const useGlbAvatar = renderMode === "glb" && !!config.avatar.glbDataUrl;
  const useImageAvatar =
    renderMode === "image" && !!config.avatar.referenceImageDataUrl;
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
        if (
          file &&
          (file.type.startsWith("image/") ||
            file.name.toLowerCase().endsWith(".glb") ||
            file.name.toLowerCase().endsWith(".gltf"))
        ) {
          handlePhotoUpload(file);
        }
      }}
    >
      {/* Ultra-Clean Transparent Centered Name Label ONLY */}
      <div className="floating-bar centered-bar">
        {editingName ? (
          <div className="transparent-name-label editing-name-pill">
            <input
              autoFocus
              className="inline-name-input"
              value={config.avatar.name}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  avatar: { ...p.avatar, name: e.target.value },
                }))
              }
              onBlur={() => setEditingName(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") setEditingName(false);
              }}
            />
          </div>
        ) : (
          <button
            className="transparent-name-label"
            onMouseDown={(e) => {
              if (e.detail === 1) startWindowDrag();
            }}
            onDoubleClick={() => setEditingName(true)}
            title="Clique duas vezes para renomear o mascote"
          >
            {config.avatar.name || "Agent Pop"}
          </button>
        )}
      </div>

      {/* Speech Bubble */}
      {speechBubble && (
        <div
          className={`speech-bubble ${highlightSettings ? "bubble-warn" : ""}`}
          onClick={() => setSpeechBubble("")}
        >
          {speechBubble}
        </div>
      )}

      {/* Mascot Stage (CLICK & DRAG DIRECTLY ON THE DOLL TO MOVE IT ANYWHERE!) */}
      <div className="avatar-stage">
        <div
          className="avatar-canvas-wrap draggable-doll"
          onMouseDown={(e) => {
            // For 3D / GLB avatars drag directly; for ImagePopAvatar, let its smart shake-vs-drag detector decide!
            if (!useImageAvatar && e.button === 0) {
              e.preventDefault();
              window.getSelection()?.removeAllRanges();
              startWindowDrag();
            }
          }}
        >
          {useGlbAvatar ? (
            <GlbAvatar
              dna={config.avatar}
              state={avatarState}
              micLevel={micLevel}
              compact={config.compactMode}
            />
          ) : useImageAvatar ? (
            <ImagePopAvatar
              dna={config.avatar}
              state={avatarState}
              micLevel={micLevel}
              compact={config.compactMode}
              expressionTrigger={expressionTrigger}
              onRequestWindowDrag={() => startWindowDrag()}
              onDizzyTrigger={() => {
                showBubble("Aii... fiquei tonto!! 😵‍💫", 3400);
              }}
              onProcessed={(info) => {
                setDetectedLayout(info.detectedLayout);
                setProcessedFrames(info.frames);
                if (!info.hasCleanBackground) {
                  showBubble(
                    "Essa imagem tem cenário de fundo! Para ficar um Pop limpo sem quadrado, envie a foto no chat (📎) ou use o exemplo Patamon 2×2 em ⚙️.",
                    6500
                  );
                }
              }}
            />
          ) : (
            <PopAvatar
              dna={config.avatar}
              state={avatarState}
              micLevel={micLevel}
              compact={config.compactMode}
            />
          )}
        </div>

        {/* Dedicated Right-Side Vertical Control Rail: Top ⚙️ -> Below it ▾ Tools -> Bottom 🎤 Listen */}
        <div className="mascot-right-rail">
          <div className="rail-top-group">
            <button
              className={`rail-orb rail-settings ${highlightSettings ? "pulse-attention" : ""}`}
              onClick={() => {
                setHighlightSettings(false);
                if (config.compactMode) {
                  setConfig((p) => ({ ...p, compactMode: false }));
                }
                setShowSettings(true);
              }}
              title="Configurações (Geral e Avatar)"
            >
              <Settings size={16} />
            </button>

            {/* Options Orb styled identically to ⚙️ right underneath it */}
            <div className="rail-tools-anchor">
              <button
                className={`rail-orb rail-settings ${showExtraTools ? "rail-tools-open" : ""}`}
                onClick={() => setShowExtraTools((v) => !v)}
                title={
                  showExtraTools
                    ? "Esconder opções"
                    : "Opções (Antigravity, Imagem, 3D, Chat, Minimizar)"
                }
              >
                {showExtraTools ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>

              {showExtraTools && (
                <div className="bar-actions rail-tools-popover">
                  {antigravity.detected && (
                    <span className="agy-mini-badge" title={antigravity.statusLabel}>
                      <Zap size={9} /> AGY
                    </span>
                  )}
                  <label className="icon-btn" title="Subir imagem GEM-POP-v1 ou modelo 3D (.glb)">
                    <ImagePlus size={13} />
                    <input
                      type="file"
                      accept="image/*,.glb,.gltf"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handlePhotoUpload(f);
                          setShowExtraTools(false);
                        }
                      }}
                    />
                  </label>

                  {(config.avatar.referenceImageDataUrl || config.avatar.glbDataUrl) && (
                    <button
                      className="icon-btn"
                      onClick={() =>
                        setConfig((p) => {
                          const modes: Array<"3d" | "image" | "glb"> = ["3d"];
                          if (p.avatar.referenceImageDataUrl) modes.push("image");
                          if (p.avatar.glbDataUrl) modes.push("glb");
                          const idx = modes.indexOf(p.avatar.renderMode || "3d");
                          const nextMode = modes[(idx + 1) % modes.length];
                          return {
                            ...p,
                            avatar: { ...p.avatar, renderMode: nextMode },
                          };
                        })
                      }
                      title="Alternar modo do boneco (Imagem / 3D Pop / GLB)"
                    >
                      <Layers size={13} />
                    </button>
                  )}

                  <button
                    className={`icon-btn ${!config.compactMode ? "active-chat-btn" : ""}`}
                    onClick={() => {
                      setConfig((p) => ({ ...p, compactMode: !p.compactMode }));
                      setShowExtraTools(false);
                    }}
                    title={config.compactMode ? "Abrir chat" : "Recolher chat"}
                  >
                    <MessageSquare size={13} />
                  </button>

                  <button
                    className="icon-btn minimize-win-btn"
                    onClick={() => {
                      setShowExtraTools(false);
                      minimizeMainWindow();
                    }}
                    title="Minimizar janela do Agent Pop"
                  >
                    <Minus size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>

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
                ? "Clique para o Agent Pop te ouvir (Ctrl+Shift+G)"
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
            <span>Solte sua imagem GEM-POP-v1 ou modelo .glb aqui!</span>
          </div>
        )}
      </div>

      {/* Expandable Chat Drawer (accepts image attachments 📎 & Ctrl+V!) */}
      {!config.compactMode && (
        <div className="chat-glass">
          <div className="chat-meta">
            <span className="meta-chip">
              {antigravity.detected
                ? "Prioridade: Antigravity"
                : `${PROVIDER_DEFAULTS[config.ai.provider].label.split(" ")[0]} • ${config.ai.model}`}
            </span>
            <span className="meta-chip ide-chip">IDE: {config.ide.target}</span>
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
                {m.imageUrl && (
                  <img
                    src={m.imageUrl}
                    alt="Imagem enviada"
                    className="msg-attached-img"
                  />
                )}
                <div className="msg-body">{m.content}</div>
                {m.generatedPopUrl && (
                  <div className="msg-pop-card">
                    <img
                      src={m.generatedPopUrl}
                      alt="Pop gerado"
                      className="msg-generated-img"
                    />
                    <div className="inline-row" style={{ marginTop: 6 }}>
                      <button
                        className="btn-secondary"
                        style={{ flex: 1, justifyContent: "center", padding: "5px 7px" }}
                        onClick={() => applyPopImageDirectly(m.generatedPopUrl!)}
                      >
                        <Check size={12} /> Aplicar no Boneco
                      </button>
                      <button
                        className="btn-secondary"
                        style={{ padding: "5px 7px" }}
                        onClick={() =>
                          downloadDataUrl(m.generatedPopUrl!, "agent-pop-2x2.png")
                        }
                      >
                        <Download size={12} /> Baixar PNG
                      </button>
                    </div>
                  </div>
                )}
                {m.promptToCopy && (
                  <button
                    className="btn-secondary"
                    style={{ marginTop: 7, padding: "5px 8px", width: "100%", justifyContent: "center" }}
                    onClick={() => {
                      navigator.clipboard?.writeText(m.promptToCopy!).catch(() => {});
                      showBubble(
                        "Prompt Universal copiado! Cole com a foto na sua IA preferida e arraste o Pop gerado aqui.",
                        4800
                      );
                    }}
                  >
                    <Copy size={12} /> Copiar Prompt Universal GEM-POP-v1
                  </button>
                )}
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

          {pendingChatImage && (
            <div className="pending-img-bar">
              <img src={pendingChatImage.dataUrl} alt="Anexo" className="pending-thumb" />
              <span className="pending-name">
                Foto anexada: {pendingChatImage.name} (envie para virar Pop!)
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPendingChatImage(null)}
                title="Remover anexo"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <form className="prompt-bar" onSubmit={handleSend}>
            <label
              className="action-btn"
              title="Anexar foto de personagem no chat para converter em Pop"
            >
              <Paperclip size={14} />
              <input
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachChatImageFile(f);
                  e.target.value = "";
                }}
              />
            </label>

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                const item = Array.from(e.clipboardData?.items || []).find((i) =>
                  i.type.startsWith("image/")
                );
                const f = item?.getAsFile();
                if (f) {
                  e.preventDefault();
                  attachChatImageFile(f);
                }
              }}
              placeholder={
                pendingChatImage
                  ? "Descreva o personagem ou aperte Enter para virar Pop..."
                  : antigravity.detected
                  ? "Mande um prompt ou anexe uma foto (📎 / Ctrl+V)..."
                  : "Digite ou anexe uma foto (📎 / Ctrl+V)..."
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
          onSelectBuiltinMascot={handleSelectBuiltinMascot}
          onGeneratePop={handleGeneratePop}
          onPreviewState={handlePreviewState}
          onPreviewExpression={(kind) =>
            setExpressionTrigger({ kind, seq: Date.now() })
          }
          isModelingPhoto={isModelingPhoto}
          isGeneratingPop={isGeneratingPop}
        />
      )}
    </div>
  );
}

export default App;
