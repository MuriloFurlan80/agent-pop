import React, { useEffect, useState } from "react";
import {
  Sliders,
  Sparkles,
  Cpu,
  Mic,
  Terminal,
  X,
  Upload,
  Check,
  Keyboard,
  FolderOpen,
  Copy,
  RefreshCw,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  AppConfig,
  AvatarDNA,
  AvatarRenderMode,
  AvatarState,
  ExpressionTestKind,
  EyeStyle,
  EyewearStyle,
  HairStyle,
  HeadwearStyle,
  IdeTargetKind,
  ImageSpriteLayout,
  MicDevice,
  MotionProfile,
  OutfitStyle,
  ProviderKind,
  SttProviderKind,
} from "../types";
import { AVATAR_PRESETS, PROVIDER_DEFAULTS } from "../lib/avatarPresets";
import { BUILTIN_MASCOTS, BuiltinMascot } from "../lib/mascotGallery";
import {
  CharacterBodyType,
  GemPopFormat,
  PromptSourceMode,
  buildUniversalGemPopPrompt,
} from "../lib/gemPopPrompt";
import {
  listMicrophones,
  testMicrophone,
  updateGlobalShortcut,
} from "../lib/tauriBridge";

interface SettingsModalProps {
  config: AppConfig;
  micLevel: number;
  processedFrames: Record<string, string>;
  detectedLayout: ImageSpriteLayout;
  onChange: (next: AppConfig) => void;
  onClose: () => void;
  onUploadPhoto: (file: File) => void;
  onSelectBuiltinMascot: (mascot: BuiltinMascot) => void;
  onGeneratePop: (prompt: string, useAttachedRef: boolean, format: GemPopFormat) => Promise<void>;
  onPreviewState: (state: AvatarState) => void;
  onPreviewExpression: (kind: ExpressionTestKind) => void;
  isModelingPhoto: boolean;
  isGeneratingPop: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  micLevel,
  processedFrames,
  detectedLayout,
  onChange,
  onClose,
  onUploadPhoto,
  onSelectBuiltinMascot,
  onGeneratePop,
  onPreviewState,
  onPreviewExpression,
  isModelingPhoto,
  isGeneratingPop,
}) => {
  const [tab, setTab] = useState<"geral" | "avatar">("avatar");
  const [shortcutFeedback, setShortcutFeedback] = useState<string>("");
  const [mics, setMics] = useState<MicDevice[]>([]);
  const [testingMic, setTestingMic] = useState(false);
  const [micTestMsg, setMicTestMsg] = useState<string>("");
  const [characterIdea, setCharacterIdea] = useState<string>("Patamon (Digimon)");
  const [bodyType, setBodyType] = useState<CharacterBodyType>("auto");
  const [sourceMode, setSourceMode] = useState<PromptSourceMode>("by-name");
  const [popFormat, setPopFormat] = useState<GemPopFormat>("sheet-2x2");
  const [promptLang, setPromptLang] = useState<"universal-en" | "pt-br">("universal-en");
  const [copyFeedback, setCopyFeedback] = useState<string>("");
  const [showAdvanced3D, setShowAdvanced3D] = useState(false);

  const refreshMics = () => {
    listMicrophones()
      .then((list) => {
        setMics(list);
        if (!config.audio.micDevice && list.length > 0) {
          const def = list.find((m) => m.isDefault) || list[0];
          onChange({
            ...config,
            audio: { ...config.audio, micDevice: def.id },
          });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshMics();
  }, []);

  const updateAi = (patch: Partial<AppConfig["ai"]>) =>
    onChange({ ...config, ai: { ...config.ai, ...patch } });

  const updateIde = (patch: Partial<AppConfig["ide"]>) =>
    onChange({ ...config, ide: { ...config.ide, ...patch } });

  const updateAudio = (patch: Partial<AppConfig["audio"]>) =>
    onChange({ ...config, audio: { ...config.audio, ...patch } });

  const updateAvatar = (patch: Partial<AvatarDNA>) =>
    onChange({ ...config, avatar: { ...config.avatar, ...patch } });

  const handleProviderSwitch = (provider: ProviderKind) => {
    const def = PROVIDER_DEFAULTS[provider];
    updateAi({
      provider,
      model: def.model,
      baseUrl: def.baseUrl,
    });
  };

  const applyShortcut = async () => {
    try {
      const msg = await updateGlobalShortcut(config.shortcut);
      setShortcutFeedback(msg);
    } catch (err) {
      setShortcutFeedback(String(err));
    }
  };

  const handleTestMic = async () => {
    setTestingMic(true);
    setMicTestMsg("Gravando 1,2s — fale algo no microfone...");
    try {
      const res = await testMicrophone(config.audio.micDevice);
      setMicTestMsg(res.message);
    } catch (err) {
      setMicTestMsg(`Erro no microfone: ${String(err)}`);
    } finally {
      setTestingMic(false);
    }
  };

  const currentUniversalPrompt = buildUniversalGemPopPrompt({
    characterName: characterIdea,
    bodyType,
    sourceMode,
    format: popFormat,
    language: promptLang,
  });

  const copyUniversalPrompt = async () => {
    await navigator.clipboard?.writeText(currentUniversalPrompt).catch(() => {});
    setCopyFeedback(
      popFormat === "sheet-2x2"
        ? "Prompt Universal 2×2 copiado! Cole em qualquer IA e arraste a imagem gerada pro Agent Pop."
        : "Prompt Universal (1 pose) copiado! Cole em qualquer IA e arraste o resultado pro Agent Pop."
    );
    setTimeout(() => setCopyFeedback(""), 5000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">Configurações do Agent Pop</div>
          <button className="icon-btn" onClick={onClose} title="Fechar">
            <X size={16} />
          </button>
        </div>

        {/* Simplified 2-Tab Layout: Geral (continuous scroll) + Avatar */}
        <div className="tabs">
          <button
            className={`tab-btn ${tab === "geral" ? "active" : ""}`}
            onClick={() => setTab("geral")}
          >
            <Sliders size={13} /> Geral (IA, Voz & IDE)
          </button>
          <button
            className={`tab-btn ${tab === "avatar" ? "active" : ""}`}
            onClick={() => setTab("avatar")}
          >
            <Sparkles size={13} /> Avatar & Mascotes
          </button>
        </div>

        <div className="modal-body">
          {tab === "geral" && (
            <div className="form-stack">
              {/* Section 1: AI Connection */}
              <div className="settings-section">
                <div className="settings-section-title">
                  <Cpu size={13} /> 1. Conexão de IA
                </div>
                <div className="grid-2">
                  <label className="field">
                    <span>Provedor</span>
                    <select
                      value={config.ai.provider}
                      onChange={(e) =>
                        handleProviderSwitch(e.target.value as ProviderKind)
                      }
                    >
                      {(Object.keys(PROVIDER_DEFAULTS) as ProviderKind[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {PROVIDER_DEFAULTS[k].label}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                  <label className="field">
                    <span>Modelo</span>
                    <input
                      type="text"
                      value={config.ai.model}
                      onChange={(e) => updateAi({ model: e.target.value })}
                    />
                  </label>
                </div>

                <label className="field">
                  <span>API Key</span>
                  <input
                    type="password"
                    value={config.ai.apiKey}
                    onChange={(e) => updateAi({ apiKey: e.target.value })}
                    placeholder={PROVIDER_DEFAULTS[config.ai.provider].placeholderKey}
                  />
                </label>

                <label className="field">
                  <span>Endpoint (Base URL)</span>
                  <input
                    type="text"
                    value={config.ai.baseUrl}
                    onChange={(e) => updateAi({ baseUrl: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span>Personalidade (System Prompt)</span>
                  <textarea
                    rows={2}
                    value={config.ai.systemPrompt}
                    onChange={(e) => updateAi({ systemPrompt: e.target.value })}
                  />
                </label>
              </div>

              {/* Section 2: Microphone & Voice */}
              <div className="settings-section">
                <div className="settings-section-title">
                  <Mic size={13} /> 2. Microfone & Voz
                </div>

                <label className="field">
                  <span>Microfone</span>
                  <div className="inline-row">
                    <select
                      value={config.audio.micDevice}
                      onChange={(e) => updateAudio({ micDevice: e.target.value })}
                    >
                      <option value="">Padrão automático do sistema</option>
                      {mics.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} {m.isDefault ? "(Padrão)" : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn-secondary"
                      onClick={refreshMics}
                      title="Recarregar microfones"
                    >
                      <RefreshCw size={13} />
                    </button>
                  </div>
                </label>

                <div className="inline-row" style={{ alignItems: "center" }}>
                  <button
                    className="btn-secondary"
                    style={{ padding: "6px 10px" }}
                    onClick={handleTestMic}
                    disabled={testingMic}
                  >
                    <Volume2 size={13} />
                    {testingMic ? "Ouvindo..." : "Testar Microfone"}
                  </button>
                  <div className="vu-track" style={{ flex: 1 }}>
                    <div
                      className="vu-fill"
                      style={{
                        width: `${Math.min(100, Math.round(micLevel * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                {micTestMsg && <small className="hint-text">{micTestMsg}</small>}

                <label className="field">
                  <span>Transcrição de Voz (STT)</span>
                  <select
                    value={config.audio.sttProvider}
                    onChange={(e) =>
                      updateAudio({ sttProvider: e.target.value as SttProviderKind })
                    }
                  >
                    <option value="auto">Automático (usa a mesma API acima)</option>
                    <option value="gemini">Google Gemini Áudio Nativo</option>
                    <option value="openai">OpenAI Whisper</option>
                    <option value="whisper-api">Whisper Custom (Groq / Local)</option>
                  </select>
                </label>

                {config.audio.sttProvider !== "auto" && (
                  <div className="grid-2">
                    <label className="field">
                      <span>API Key Voz (opcional)</span>
                      <input
                        type="password"
                        value={config.audio.sttApiKey}
                        onChange={(e) => updateAudio({ sttApiKey: e.target.value })}
                        placeholder="Se vazio usa a da IA"
                      />
                    </label>
                    <label className="field">
                      <span>Modelo STT</span>
                      <input
                        type="text"
                        value={config.audio.sttModel}
                        onChange={(e) => updateAudio({ sttModel: e.target.value })}
                        placeholder="whisper-1 / gemini-2.5-flash"
                      />
                    </label>
                  </div>
                )}

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={config.audio.autoSendVoice}
                    onChange={(e) =>
                      updateAudio({ autoSendVoice: e.target.checked })
                    }
                  />
                  <span>Enviar automaticamente assim que parar de falar</span>
                </label>
              </div>

              {/* Section 3: IDE & Global Shortcut */}
              <div className="settings-section">
                <div className="settings-section-title">
                  <Terminal size={13} /> 3. IDE & Atalho Global
                </div>

                <div className="grid-2">
                  <label className="field">
                    <span>IDE / Agente CLI</span>
                    <select
                      value={config.ide.target}
                      onChange={(e) =>
                        updateIde({ target: e.target.value as IdeTargetKind })
                      }
                    >
                      <option value="antigravity">Antigravity (Prioritário)</option>
                      <option value="claude-cli">Claude Code CLI</option>
                      <option value="codex-cli">OpenAI Codex CLI</option>
                      <option value="gemini-cli">Gemini CLI</option>
                      <option value="vscode">VS Code</option>
                      <option value="cursor">Cursor</option>
                      <option value="custom-cli">Comando Customizado</option>
                      <option value="none">Nenhum (só chat)</option>
                    </select>
                  </label>

                  <label className="field">
                    <span>
                      <FolderOpen size={11} style={{ marginRight: 3 }} />
                      Pasta do Projeto
                    </span>
                    <input
                      type="text"
                      value={config.ide.projectDir}
                      onChange={(e) => updateIde({ projectDir: e.target.value })}
                      placeholder="/home/usuario/projeto"
                    />
                  </label>
                </div>

                {config.ide.target === "custom-cli" && (
                  <label className="field">
                    <span>Comando Customizado (use {"{prompt}"})</span>
                    <input
                      type="text"
                      value={config.ide.customCommand}
                      onChange={(e) =>
                        updateIde({ customCommand: e.target.value })
                      }
                      placeholder='claude -p "{prompt}"'
                    />
                  </label>
                )}

                <label className="field">
                  <span>
                    <Keyboard size={11} style={{ marginRight: 3 }} />
                    Atalho Global Ouvinte
                  </span>
                  <div className="inline-row">
                    <input
                      type="text"
                      value={config.shortcut}
                      onChange={(e) =>
                        onChange({ ...config, shortcut: e.target.value })
                      }
                    />
                    <button className="btn-secondary" onClick={applyShortcut}>
                      <Check size={13} /> Aplicar
                    </button>
                  </div>
                  {shortcutFeedback && (
                    <small className="hint-text">{shortcutFeedback}</small>
                  )}
                </label>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={config.ide.autoDispatch}
                    onChange={(e) =>
                      updateIde({ autoDispatch: e.target.checked })
                    }
                  />
                  <span>Enviar automaticamente para a IDE em cada comando</span>
                </label>
              </div>
            </div>
          )}

          {tab === "avatar" && (
            <div className="form-stack">
              {/* Built-in 9 Mascots Pop Gallery */}
              <div className="gallery-section">
                <div className="prompt-gen-title">
                  Galeria de Mascotes Pop (1 clique para trocar)
                </div>
                <div className="mascot-gallery-grid">
                  {BUILTIN_MASCOTS.map((m) => {
                    const isActive =
                      config.avatar.renderMode === "image" &&
                      config.avatar.name.toLowerCase() === m.name.toLowerCase();
                    return (
                      <button
                        key={m.id}
                        className={`mascot-card ${isActive ? "active" : ""}`}
                        onClick={() => onSelectBuiltinMascot(m)}
                        title={`Ativar ${m.name} (${m.subtitle})`}
                      >
                        <div className="mascot-thumb-wrap">
                          <img
                            src={m.assetUrl}
                            alt={m.name}
                            className={
                              m.layout === "grid-2x2"
                                ? "mascot-thumb-quad"
                                : "mascot-thumb-single"
                            }
                          />
                        </div>
                        <span className="mascot-card-name">{m.name}</span>
                        <span className="mascot-card-sub">
                          {m.layout === "grid-2x2" ? "2×2" : "1 pose"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live 4-state preview strip + Live2D facial expression tests */}
              {config.avatar.renderMode === "image" && (
                <div className="form-stack" style={{ gap: 6 }}>
                  {detectedLayout === "grid-2x2" && processedFrames["0,0"] && (
                    <div className="sheet-preview-strip">
                      {(
                        [
                          ["0,0", "Ocioso", "idle"],
                          ["1,0", "Ouvindo", "listening"],
                          ["0,1", "Pensando", "thinking"],
                          ["1,1", "Falando", "speaking"],
                        ] as Array<[string, string, AvatarState]>
                      ).map(([key, label, st]) => (
                        <button
                          key={key}
                          className="sheet-cell-btn"
                          onClick={() => onPreviewState(st)}
                          title={`Testar estado "${label}"`}
                        >
                          <img src={processedFrames[key]} alt={label} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="inline-row">
                    <button
                      className="btn-secondary"
                      style={{ flex: 1, justifyContent: "center", padding: "5px 6px" }}
                      onClick={() => onPreviewExpression("wink")}
                    >
                      Piscadinha ;)
                    </button>
                    <button
                      className="btn-secondary"
                      style={{ flex: 1, justifyContent: "center", padding: "5px 6px" }}
                      onClick={() => onPreviewExpression("happy-eyes")}
                    >
                      Feliz ^_^
                    </button>
                    <button
                      className="btn-secondary"
                      style={{ flex: 1, justifyContent: "center", padding: "5px 6px" }}
                      onClick={() => onPreviewExpression("dizzy")}
                    >
                      Tonto @_@
                    </button>
                  </div>
                </div>
              )}

              {/* Name & Physics */}
              <div className="grid-2">
                <label className="field">
                  <span>Nome do Boneco</span>
                  <input
                    type="text"
                    value={config.avatar.name}
                    onChange={(e) => updateAvatar({ name: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Física / Movimento (60 FPS)</span>
                  <select
                    value={config.avatar.motionProfile || "winged"}
                    onChange={(e) =>
                      updateAvatar({
                        motionProfile: e.target.value as MotionProfile,
                      })
                    }
                  >
                    <option value="winged">Alado / Flutuante</option>
                    <option value="biped">Bípede (Indros / Impmon)</option>
                    <option value="quadruped">Quadrúpede (Luna / Wormmon)</option>
                    <option value="bouncy">Gelatina Extra (Pou)</option>
                  </select>
                </label>
              </div>

              <div className="grid-2">
                <label className="field">
                  <span>Modo</span>
                  <select
                    value={config.avatar.renderMode || "3d"}
                    onChange={(e) =>
                      updateAvatar({
                        renderMode: e.target.value as AvatarRenderMode,
                      })
                    }
                  >
                    <option value="image" disabled={!config.avatar.referenceImageDataUrl}>
                      Imagem Pop (2×2 / 1 Pose)
                    </option>
                    <option value="glb" disabled={!config.avatar.glbDataUrl}>
                      Modelo 3D Real (.glb)
                    </option>
                    <option value="3d">Boneco 3D Pop Nativo</option>
                  </select>
                </label>
                <label className="field">
                  <span>Layout da Imagem</span>
                  <select
                    value={config.avatar.spriteLayout || "auto"}
                    onChange={(e) =>
                      updateAvatar({
                        spriteLayout: e.target.value as ImageSpriteLayout,
                      })
                    }
                  >
                    <option value="auto">
                      Auto ({detectedLayout === "grid-2x2" ? "2×2" : "1 Pose"})
                    </option>
                    <option value="grid-2x2">Forçar 2×2 (4 poses)</option>
                    <option value="single">Forçar 1 Pose</option>
                  </select>
                </label>
              </div>

              {/* Upload Custom Image or GLB */}
              <div className="photo-box">
                <label className="upload-btn">
                  <Upload size={14} />
                  {isModelingPhoto
                    ? "Carregando..."
                    : "Subir outra Imagem Pop ou Modelo 3D (.glb)"}
                  <input
                    type="file"
                    accept="image/*,.glb,.gltf"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadPhoto(f);
                    }}
                  />
                </label>

                {config.avatar.referenceImageDataUrl && (
                  <div className="ref-preview-row">
                    <label className="toggle-row" style={{ flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={config.avatar.removeSolidBg ?? true}
                        onChange={(e) =>
                          updateAvatar({ removeSolidBg: e.target.checked })
                        }
                      />
                      <span>Recortar fundo branco ({config.avatar.bgThreshold ?? 38})</span>
                    </label>
                    {(config.avatar.removeSolidBg ?? true) && (
                      <input
                        type="range"
                        min={8}
                        max={75}
                        style={{ width: 90 }}
                        value={config.avatar.bgThreshold ?? 38}
                        onChange={(e) =>
                          updateAvatar({ bgThreshold: Number(e.target.value) })
                        }
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Universal GEM-POP-v1 Generator */}
              <div className="prompt-gen-card">
                <div className="prompt-gen-title">
                  Gerar Novo Personagem (Padrão GEM-POP-v1)
                </div>
                <input
                  type="text"
                  className="prompt-idea-input"
                  value={characterIdea}
                  onChange={(e) => setCharacterIdea(e.target.value)}
                  placeholder="Ex: Patamon, Indros, Goku, gato hacker..."
                />
                <div className="grid-2">
                  <select
                    className="prompt-idea-input"
                    value={bodyType}
                    onChange={(e) =>
                      setBodyType(e.target.value as CharacterBodyType)
                    }
                  >
                    <option value="auto">Espécie: Automático</option>
                    <option value="quadruped">Quadrúpede</option>
                    <option value="winged-creature">Alado / Mascote</option>
                    <option value="anime-humanoid">Anime / Humano</option>
                    <option value="robot-mascot">Robô / Mecha</option>
                  </select>
                  <select
                    className="prompt-idea-input"
                    value={popFormat}
                    onChange={(e) =>
                      setPopFormat(e.target.value as GemPopFormat)
                    }
                  >
                    <option value="sheet-2x2">Folha 2×2 (4 poses)</option>
                    <option value="single">Pose Única</option>
                  </select>
                </div>
                <div className="inline-row">
                  <button
                    className="upload-btn"
                    style={{ flex: 1, border: "none", padding: "6px 8px", fontSize: 11.5 }}
                    disabled={isGeneratingPop}
                    onClick={() =>
                      onGeneratePop(
                        currentUniversalPrompt,
                        sourceMode === "from-attached-image",
                        popFormat
                      )
                    }
                  >
                    <Wand2 size={13} />
                    {isGeneratingPop ? "Gerando..." : "Gerar Pop (API)"}
                  </button>
                  <button
                    className="btn-secondary"
                    style={{ padding: "6px 8px" }}
                    onClick={copyUniversalPrompt}
                  >
                    <Copy size={12} /> Copiar Prompt
                  </button>
                </div>
                {copyFeedback && (
                  <small className="hint-text" style={{ color: "#6ee7b7" }}>
                    {copyFeedback}
                  </small>
                )}
              </div>

              {/* Collapsible 3D Pop Native Customization */}
              <button
                className="btn-secondary"
                style={{ justifyContent: "center", padding: "6px" }}
                onClick={() => setShowAdvanced3D((v) => !v)}
              >
                {showAdvanced3D
                  ? "Esconder personalização do Boneco 3D nativo"
                  : "Personalizar Boneco 3D nativo (cores, cabelo, acessórios)"}
              </button>

              {showAdvanced3D && (
                <div className="form-stack">
                  <div className="preset-row">
                    {Object.entries(AVATAR_PRESETS).map(([key, preset]) => (
                      <button
                        key={key}
                        className="preset-chip"
                        onClick={() => updateAvatar({ ...preset, renderMode: "3d" })}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                  <div className="grid-2">
                    <label className="field">
                      <span>Cabelo</span>
                      <select
                        value={config.avatar.hairStyle}
                        onChange={(e) =>
                          updateAvatar({ hairStyle: e.target.value as HairStyle })
                        }
                      >
                        <option value="gem-crystal">Cristal</option>
                        <option value="spiky">Espetado</option>
                        <option value="bob">Bob</option>
                        <option value="long">Longo</option>
                        <option value="curly">Cacheado</option>
                        <option value="ponytail">Rabo de Cavalo</option>
                        <option value="messy">Bagunçado</option>
                        <option value="bald">Careca</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Acessório</span>
                      <select
                        value={config.avatar.headwear}
                        onChange={(e) =>
                          updateAvatar({
                            headwear: e.target.value as HeadwearStyle,
                          })
                        }
                      >
                        <option value="none">Nenhum</option>
                        <option value="headphones">Fones</option>
                        <option value="cat-ears">Orelhas de Gato</option>
                        <option value="beanie">Gorro</option>
                        <option value="cap">Boné</option>
                        <option value="halo">Auréola</option>
                        <option value="crown">Coroa</option>
                        <option value="gem-horns">Chifres Cristal</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Óculos</span>
                      <select
                        value={config.avatar.eyewear}
                        onChange={(e) =>
                          updateAvatar({ eyewear: e.target.value as EyewearStyle })
                        }
                      >
                        <option value="none">Nenhum</option>
                        <option value="round-glasses">Redondos</option>
                        <option value="square-glasses">Quadrados</option>
                        <option value="visor">Visor</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Roupa</span>
                      <select
                        value={config.avatar.outfitStyle}
                        onChange={(e) =>
                          updateAvatar({
                            outfitStyle: e.target.value as OutfitStyle,
                          })
                        }
                      >
                        <option value="hoodie">Moletom</option>
                        <option value="jacket">Jaqueta</option>
                        <option value="tshirt">Camiseta</option>
                        <option value="cape">Capa</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Olhos</span>
                      <select
                        value={config.avatar.eyeStyle}
                        onChange={(e) =>
                          updateAvatar({ eyeStyle: e.target.value as EyeStyle })
                        }
                      >
                        <option value="pop">Pop</option>
                        <option value="cat">Gatinho</option>
                        <option value="star">Estrela</option>
                        <option value="happy">Alegre</option>
                      </select>
                    </label>
                  </div>
                  <div className="color-grid">
                    <label className="color-item">
                      <span>Pele</span>
                      <input
                        type="color"
                        value={config.avatar.skinColor}
                        onChange={(e) => updateAvatar({ skinColor: e.target.value })}
                      />
                    </label>
                    <label className="color-item">
                      <span>Cabelo</span>
                      <input
                        type="color"
                        value={config.avatar.hairColor}
                        onChange={(e) => updateAvatar({ hairColor: e.target.value })}
                      />
                    </label>
                    <label className="color-item">
                      <span>Roupa</span>
                      <input
                        type="color"
                        value={config.avatar.outfitPrimary}
                        onChange={(e) =>
                          updateAvatar({ outfitPrimary: e.target.value })
                        }
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
