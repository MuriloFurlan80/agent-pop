import React, { useEffect, useState } from "react";
import {
  Cpu,
  Terminal,
  Sparkles,
  Mic,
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
  EyeStyle,
  EyewearStyle,
  HairStyle,
  HeadwearStyle,
  IdeTargetKind,
  ImageSpriteLayout,
  MicDevice,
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
  isModelingPhoto,
  isGeneratingPop,
}) => {
  const [tab, setTab] = useState<"ai" | "mic" | "ide" | "avatar">("avatar");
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
        ? "Contrato Universal GEM-POP-v1 (2×2 — 4 expressões) copiado! Cole em qualquer IA (Gemini, ChatGPT, Midjourney, Flux) e arraste a imagem gerada pro Gem."
        : "Contrato Universal GEM-POP-v1 (Pose Única) copiado! Cole em qualquer IA e arraste a imagem gerada pro Gem."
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

        <div className="tabs">
          <button
            className={`tab-btn ${tab === "ai" ? "active" : ""}`}
            onClick={() => setTab("ai")}
          >
            <Cpu size={13} /> IA
          </button>
          <button
            className={`tab-btn ${tab === "mic" ? "active" : ""}`}
            onClick={() => setTab("mic")}
          >
            <Mic size={13} /> Voz
          </button>
          <button
            className={`tab-btn ${tab === "ide" ? "active" : ""}`}
            onClick={() => setTab("ide")}
          >
            <Terminal size={13} /> IDE
          </button>
          <button
            className={`tab-btn ${tab === "avatar" ? "active" : ""}`}
            onClick={() => setTab("avatar")}
          >
            <Sparkles size={13} /> Avatar
          </button>
        </div>

        <div className="modal-body">
          {tab === "ai" && (
            <div className="form-stack">
              <label className="field">
                <span>Provedor de IA</span>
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
                  placeholder="ex: gemini-2.5-flash, gpt-4o, claude-3-5-sonnet-latest, llama3.2"
                />
              </label>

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
                <span>Base URL (Endpoint)</span>
                <input
                  type="text"
                  value={config.ai.baseUrl}
                  onChange={(e) => updateAi({ baseUrl: e.target.value })}
                />
              </label>

              <label className="field">
                <span>Personalidade (System Prompt)</span>
                <textarea
                  rows={3}
                  value={config.ai.systemPrompt}
                  onChange={(e) => updateAi({ systemPrompt: e.target.value })}
                />
              </label>
            </div>
          )}

          {tab === "mic" && (
            <div className="form-stack">
              <label className="field">
                <span>Microfone do Sistema (PipeWire / ALSA / Windows)</span>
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

              <div className="mic-test-card">
                <div className="inline-row" style={{ alignItems: "center" }}>
                  <button
                    className="upload-btn"
                    style={{ flex: 1, border: "none" }}
                    onClick={handleTestMic}
                    disabled={testingMic}
                  >
                    <Volume2 size={14} />
                    {testingMic ? "Ouvindo teste..." : "Testar Microfone Agora"}
                  </button>
                </div>
                <div className="vu-track">
                  <div
                    className="vu-fill"
                    style={{ width: `${Math.min(100, Math.round(micLevel * 100))}%` }}
                  />
                </div>
                {micTestMsg && <small className="hint-text">{micTestMsg}</small>}
              </div>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={config.audio.autoSendVoice}
                  onChange={(e) =>
                    updateAudio({ autoSendVoice: e.target.checked })
                  }
                />
                <span>
                  Enviar automaticamente para o Gem/IDE assim que parar de falar
                </span>
              </label>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={config.autoListenVoiceOnShortcut}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      autoListenVoiceOnShortcut: e.target.checked,
                    })
                  }
                />
                <span>Ativar microfone automaticamente ao usar Ctrl+Shift+G</span>
              </label>

              <div className="divider" />

              <label className="field">
                <span>Motor de Transcrição de Voz (STT)</span>
                <select
                  value={config.audio.sttProvider}
                  onChange={(e) =>
                    updateAudio({ sttProvider: e.target.value as SttProviderKind })
                  }
                >
                  <option value="auto">
                    Automático (usa a mesma API configurada na aba IA)
                  </option>
                  <option value="gemini">Google Gemini Áudio Nativo</option>
                  <option value="openai">OpenAI Whisper (whisper-1)</option>
                  <option value="whisper-api">
                    Whisper Custom (Groq / Local Whisper Server)
                  </option>
                </select>
                <small className="hint-text">
                  Com Gemini ou OpenAI já configurados na aba IA, sua voz funciona
                  direto sem precisar de outra chave!
                </small>
              </label>

              {config.audio.sttProvider !== "auto" && (
                <>
                  <label className="field">
                    <span>API Key de Voz (opcional — se vazio usa a da aba IA)</span>
                    <input
                      type="password"
                      value={config.audio.sttApiKey}
                      onChange={(e) => updateAudio({ sttApiKey: e.target.value })}
                      placeholder="Mesma da aba IA ou chave própria (ex: Groq gsk_...)"
                    />
                  </label>
                  <div className="grid-2">
                    <label className="field">
                      <span>Modelo STT</span>
                      <input
                        type="text"
                        value={config.audio.sttModel}
                        onChange={(e) => updateAudio({ sttModel: e.target.value })}
                        placeholder={
                          config.audio.sttProvider === "gemini"
                            ? "gemini-2.5-flash"
                            : "whisper-1"
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Base URL STT</span>
                      <input
                        type="text"
                        value={config.audio.sttBaseUrl}
                        onChange={(e) => updateAudio({ sttBaseUrl: e.target.value })}
                        placeholder="Opcional (ex: https://api.groq.com/openai/v1)"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === "ide" && (
            <div className="form-stack">
              <label className="field">
                <span>IDE ou Agente CLI conectado</span>
                <select
                  value={config.ide.target}
                  onChange={(e) =>
                    updateIde({ target: e.target.value as IdeTargetKind })
                  }
                >
                  <option value="antigravity">Antigravity (IDE)</option>
                  <option value="claude-cli">Claude Code CLI (`claude -p`)</option>
                  <option value="codex-cli">OpenAI Codex CLI (`codex exec`)</option>
                  <option value="gemini-cli">Gemini CLI (`gemini -p`)</option>
                  <option value="vscode">VS Code (`code`)</option>
                  <option value="cursor">Cursor (`cursor`)</option>
                  <option value="custom-cli">Comando Customizado</option>
                  <option value="none">Nenhum (só chat com o Gem)</option>
                </select>
              </label>

              <label className="field">
                <span>
                  <FolderOpen size={12} style={{ marginRight: 4 }} />
                  Pasta do Projeto (Working Dir)
                </span>
                <input
                  type="text"
                  value={config.ide.projectDir}
                  onChange={(e) => updateIde({ projectDir: e.target.value })}
                  placeholder="/home/usuario/meu-projeto ou C:\projetos\app"
                />
              </label>

              {config.ide.target === "custom-cli" && (
                <label className="field">
                  <span>
                    Comando Customizado (use {"{prompt}"} e {"{projectDir}"})
                  </span>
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

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={config.ide.autoDispatch}
                  onChange={(e) =>
                    updateIde({ autoDispatch: e.target.checked })
                  }
                />
                <span>
                  Disparar automaticamente para a IDE/CLI em cada prompt enviado
                </span>
              </label>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={config.ide.copyPromptToClipboard}
                  onChange={(e) =>
                    updateIde({ copyPromptToClipboard: e.target.checked })
                  }
                />
                <span>Copiar prompt para área de transferência ao abrir IDE</span>
              </label>

              <div className="divider" />

              <label className="field">
                <span>
                  <Keyboard size={12} style={{ marginRight: 4 }} />
                  Atalho Global Ouvinte
                </span>
                <div className="inline-row">
                  <input
                    type="text"
                    value={config.shortcut}
                    onChange={(e) =>
                      onChange({ ...config, shortcut: e.target.value })
                    }
                    placeholder="CommandOrControl+Shift+G"
                  />
                  <button className="btn-secondary" onClick={applyShortcut}>
                    <Check size={14} /> Aplicar
                  </button>
                </div>
                {shortcutFeedback && (
                  <small className="hint-text">{shortcutFeedback}</small>
                )}
                <small className="hint-text">
                  O Gem está configurado para ficar <b>sempre acima dos monitores</b>{" "}
                  e só minimizar quando você clicar no botão <b>—</b> da janela.
                </small>
              </label>
            </div>
          )}

          {tab === "avatar" && (
            <div className="form-stack">
              {/* Renameable Character Name */}
              <label className="field">
                <span>Nome do Boneco</span>
                <input
                  type="text"
                  value={config.avatar.name}
                  onChange={(e) => updateAvatar({ name: e.target.value })}
                  placeholder="Ex: Agent Pop, Patamon, Meu Mascote..."
                />
              </label>

              {/* Mode selector: Image Doll vs 3D Pop vs Real 3D GLB */}
              <div className="grid-2">
                <label className="field">
                  <span>Modo do Boneco</span>
                  <select
                    value={config.avatar.renderMode || "3d"}
                    onChange={(e) =>
                      updateAvatar({
                        renderMode: e.target.value as AvatarRenderMode,
                      })
                    }
                  >
                    <option value="image" disabled={!config.avatar.referenceImageDataUrl}>
                      Boneco da Imagem (Sprite 2×2 / 1 Pose)
                    </option>
                    <option value="glb" disabled={!config.avatar.glbDataUrl}>
                      Modelo 3D Real (.glb / .gltf)
                    </option>
                    <option value="3d">Boneco 3D Pop Nativo (Three.js)</option>
                  </select>
                </label>

                <label className="field">
                  <span>Formato da Imagem</span>
                  <select
                    value={config.avatar.spriteLayout || "auto"}
                    onChange={(e) =>
                      updateAvatar({
                        spriteLayout: e.target.value as ImageSpriteLayout,
                      })
                    }
                  >
                    <option value="auto">
                      Detecção Automática ({detectedLayout === "grid-2x2" ? "2×2 detectado!" : "Pose Única"})
                    </option>
                    <option value="grid-2x2">Forçar Folha 2×2 (4 expressões)</option>
                    <option value="single">Forçar Pose Única</option>
                  </select>
                </label>
              </div>

              {/* Live 4-state preview strip for GEM-POP-v1 2x2 sheets */}
              {config.avatar.renderMode === "image" &&
                detectedLayout === "grid-2x2" &&
                processedFrames["0,0"] && (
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
                        title={`Testar estado "${label}" no Gem`}
                      >
                        <img src={processedFrames[key]} alt={label} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}

              {/* Built-in 9 Mascots Pop Gallery (1-click switch!) */}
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
                    <img
                      src={config.avatar.referenceImageDataUrl}
                      alt="Referência"
                      className="ref-thumb"
                    />
                    <div style={{ flex: 1 }}>
                      <div className="hint-text">
                        {config.avatar.summary || "Boneco usando sua imagem!"}
                      </div>
                      <label className="toggle-row" style={{ marginTop: 5 }}>
                        <input
                          type="checkbox"
                          checked={config.avatar.removeSolidBg ?? true}
                          onChange={(e) =>
                            updateAvatar({ removeSolidBg: e.target.checked })
                          }
                        />
                        <span>Recortar fundo sólido e alinhar base automaticamente</span>
                      </label>
                      {(config.avatar.removeSolidBg ?? true) && (
                        <label className="field" style={{ marginTop: 4 }}>
                          <span>Sensibilidade do recorte: {config.avatar.bgThreshold ?? 38}</span>
                          <input
                            type="range"
                            min={14}
                            max={85}
                            value={config.avatar.bgThreshold ?? 38}
                            onChange={(e) =>
                              updateAvatar({ bgThreshold: Number(e.target.value) })
                            }
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Universal GEM-POP-v1 Converter & Prompt Builder (works with ANY AI & ANY species!) */}
              <div className="prompt-gen-card">
                <div className="prompt-gen-title">
                  Estúdio Padrão GEM-POP-v1 (Qualquer Personagem & Qualquer IA)
                </div>
                <small className="hint-text">
                  Preserva fielmente a espécie e anatomia (ex: Patamon quadrúpede/alado,
                  personagem de anime, mascote ou foto) no padrão exato que o Gem recorta
                  e anima sozinho:
                </small>

                <input
                  type="text"
                  className="prompt-idea-input"
                  value={characterIdea}
                  onChange={(e) => setCharacterIdea(e.target.value)}
                  placeholder="Ex: Patamon (Digimon), Goku, Luffy, gato caramelo..."
                />

                <div className="grid-2">
                  <label className="field">
                    <span>Anatomia / Espécie</span>
                    <select
                      value={bodyType}
                      onChange={(e) =>
                        setBodyType(e.target.value as CharacterBodyType)
                      }
                    >
                      <option value="auto">Automático (preserva espécie)</option>
                      <option value="quadruped">Quadrúpede (Patamon, gato...)</option>
                      <option value="winged-creature">Criatura Alada / Mascote</option>
                      <option value="anime-humanoid">Personagem de Anime / Humano</option>
                      <option value="robot-mascot">Robô / Mecha</option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Origem do Personagem</span>
                    <select
                      value={sourceMode}
                      onChange={(e) =>
                        setSourceMode(e.target.value as PromptSourceMode)
                      }
                    >
                      <option value="by-name">Por Nome / Descrição</option>
                      <option value="from-attached-image">
                        Converter Imagem Anexada
                      </option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Formato GEM-POP-v1</span>
                    <select
                      value={popFormat}
                      onChange={(e) =>
                        setPopFormat(e.target.value as GemPopFormat)
                      }
                    >
                      <option value="sheet-2x2">Folha 2×2 (4 expressões vivas)</option>
                      <option value="single">Pose Única (1024×1024)</option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Idioma do Contrato</span>
                    <select
                      value={promptLang}
                      onChange={(e) =>
                        setPromptLang(e.target.value as "universal-en" | "pt-br")
                      }
                    >
                      <option value="universal-en">Universal Inglês (top precisão)</option>
                      <option value="pt-br">Português (BR)</option>
                    </select>
                  </label>
                </div>

                <div className="inline-row">
                  <button
                    className="upload-btn"
                    style={{ flex: 1, border: "none", padding: "7px 9px", fontSize: 11.5 }}
                    disabled={isGeneratingPop}
                    onClick={() =>
                      onGeneratePop(
                        currentUniversalPrompt,
                        sourceMode === "from-attached-image",
                        popFormat
                      )
                    }
                    title="Usa sua API Gemini ou OpenAI configurada para gerar e aplicar o Pop direto aqui!"
                  >
                    <Wand2 size={13} />
                    {isGeneratingPop ? "Gerando Pop..." : "Converter / Gerar Pop (API)"}
                  </button>

                  <button
                    className="btn-secondary"
                    style={{ padding: "7px 9px" }}
                    onClick={copyUniversalPrompt}
                    title="Copia o contrato universal GEM-POP-v1 para colar em qualquer IA"
                  >
                    <Copy size={13} /> Copiar p/ Qualquer IA
                  </button>
                </div>

                {copyFeedback && (
                  <small className="hint-text" style={{ color: "#6ee7b7" }}>
                    {copyFeedback}
                  </small>
                )}
              </div>

              <div className="divider" />

              {/* 3D Pop Customization */}
              <div className="preset-row">
                {Object.entries(AVATAR_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    className="preset-chip"
                    onClick={() => updateAvatar({ ...preset, renderMode: "3d" })}
                  >
                    3D: {preset.name}
                  </button>
                ))}
              </div>

              <div className="grid-2">
                <label className="field">
                  <span>Cabelo (3D)</span>
                  <select
                    value={config.avatar.hairStyle}
                    onChange={(e) =>
                      updateAvatar({ hairStyle: e.target.value as HairStyle })
                    }
                  >
                    <option value="gem-crystal">Gem Cristal</option>
                    <option value="spiky">Espetado</option>
                    <option value="bob">Chanel / Bob</option>
                    <option value="long">Longo</option>
                    <option value="curly">Cacheado / Fluffy</option>
                    <option value="ponytail">Rabo de Cavalo</option>
                    <option value="messy">Bagunçado</option>
                    <option value="bald">Careca</option>
                  </select>
                </label>

                <label className="field">
                  <span>Acessório (3D)</span>
                  <select
                    value={config.avatar.headwear}
                    onChange={(e) =>
                      updateAvatar({
                        headwear: e.target.value as HeadwearStyle,
                      })
                    }
                  >
                    <option value="none">Nenhum</option>
                    <option value="headphones">Fones Neon</option>
                    <option value="cat-ears">Orelhas de Gato</option>
                    <option value="beanie">Gorro</option>
                    <option value="cap">Boné</option>
                    <option value="halo">Auréola</option>
                    <option value="crown">Coroa</option>
                    <option value="gem-horns">Chifres Cristal</option>
                  </select>
                </label>

                <label className="field">
                  <span>Óculos / Visor (3D)</span>
                  <select
                    value={config.avatar.eyewear}
                    onChange={(e) =>
                      updateAvatar({ eyewear: e.target.value as EyewearStyle })
                    }
                  >
                    <option value="none">Nenhum</option>
                    <option value="round-glasses">Óculos Redondos</option>
                    <option value="square-glasses">Óculos Quadrados</option>
                    <option value="visor">Visor Cyber</option>
                  </select>
                </label>

                <label className="field">
                  <span>Roupa (3D)</span>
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
                    <option value="cape">Capa Herói</option>
                  </select>
                </label>

                <label className="field">
                  <span>Olhos (3D)</span>
                  <select
                    value={config.avatar.eyeStyle}
                    onChange={(e) =>
                      updateAvatar({ eyeStyle: e.target.value as EyeStyle })
                    }
                  >
                    <option value="pop">Funko Pop Clássico</option>
                    <option value="cat">Gatinho</option>
                    <option value="star">Brilho Estrela</option>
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
                    onChange={(e) =>
                      updateAvatar({ skinColor: e.target.value })
                    }
                  />
                </label>
                <label className="color-item">
                  <span>Cabelo</span>
                  <input
                    type="color"
                    value={config.avatar.hairColor}
                    onChange={(e) =>
                      updateAvatar({ hairColor: e.target.value })
                    }
                  />
                </label>
                <label className="color-item">
                  <span>Roupa 1</span>
                  <input
                    type="color"
                    value={config.avatar.outfitPrimary}
                    onChange={(e) =>
                      updateAvatar({ outfitPrimary: e.target.value })
                    }
                  />
                </label>
                <label className="color-item">
                  <span>Roupa 2</span>
                  <input
                    type="color"
                    value={config.avatar.outfitSecondary}
                    onChange={(e) =>
                      updateAvatar({ outfitSecondary: e.target.value })
                    }
                  />
                </label>
                <label className="color-item">
                  <span>Acessório</span>
                  <input
                    type="color"
                    value={config.avatar.headwearColor}
                    onChange={(e) =>
                      updateAvatar({ headwearColor: e.target.value })
                    }
                  />
                </label>
                <label className="color-item">
                  <span>Aura</span>
                  <input
                    type="color"
                    value={config.avatar.auraColor}
                    onChange={(e) =>
                      updateAvatar({ auraColor: e.target.value })
                    }
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
