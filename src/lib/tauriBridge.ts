import {
  AppConfig,
  AiProviderConfig,
  AntigravityStatus,
  AudioConfig,
  IdeConfig,
  IdeDispatchResult,
  MicDevice,
  MicTestResult,
  TranscriptionResult,
} from "../types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const LOCAL_STORAGE_KEY = "gem_companion_config_v2";

export async function loadConfig(): Promise<AppConfig | null> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<AppConfig | null>("load_app_config");
  }
  const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as AppConfig) : null;
}

export async function saveConfig(cfg: AppConfig): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("save_app_config", { cfg });
    return;
  }
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cfg));
}

export async function sendAiChat(
  providerConfig: AiProviderConfig,
  history: Array<{ role: string; content: string }>
): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<string>("send_ai_chat", {
      providerConfig,
      history,
    });
  }
  throw new Error(
    "Modo preview no navegador: execute via `npm run tauri dev` para chamar APIs sem bloqueio de CORS."
  );
}

export async function modelAvatarFromImage(
  providerConfig: AiProviderConfig,
  imageBase64: string,
  mimeType: string
): Promise<Record<string, unknown>> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<Record<string, unknown>>("model_avatar_from_image", {
      providerConfig,
      imageBase64,
      mimeType,
    });
  }
  throw new Error("Vision API requer execução no aplicativo desktop Tauri.");
}

export async function generateGemPopImage(
  providerConfig: AiProviderConfig,
  prompt: string,
  referenceImageBase64?: string,
  referenceMimeType?: string
): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<string>("generate_gem_pop_image", {
      providerConfig,
      prompt,
      referenceImageBase64: referenceImageBase64 || null,
      referenceMimeType: referenceMimeType || null,
    });
  }
  throw new Error("Geração de imagem via API requer execução no app desktop Tauri.");
}

export async function detectAntigravity(): Promise<AntigravityStatus> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<AntigravityStatus>("detect_antigravity");
  }
  return {
    detected: false,
    running: false,
    binaryPath: null,
    statusLabel: "Preview no navegador",
  };
}

export async function dispatchToIde(
  ideConfig: IdeConfig,
  prompt: string
): Promise<IdeDispatchResult> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<IdeDispatchResult>("dispatch_to_ide", {
      ideConfig,
      prompt,
    });
  }
  await navigator.clipboard?.writeText(prompt).catch(() => {});
  return {
    success: true,
    summary: `Preview: prompt copiado (alvo configurado: ${ideConfig.target}).`,
    copiedToClipboard: true,
  };
}

export async function listMicrophones(): Promise<MicDevice[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<MicDevice[]>("list_microphones");
  }
  return [{ id: "default", label: "Microfone padrão do navegador", isDefault: true }];
}

export async function startMicRecording(deviceId?: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("start_mic_recording", {
      deviceId: deviceId && deviceId.trim() ? deviceId : null,
    });
    return;
  }
  throw new Error("Gravação nativa PipeWire/ALSA requer o app Tauri.");
}

export async function stopAndTranscribeMic(
  providerConfig: AiProviderConfig,
  audioConfig: AudioConfig
): Promise<TranscriptionResult> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<TranscriptionResult>("stop_and_transcribe_mic", {
      providerConfig,
      audioConfig,
    });
  }
  throw new Error("Transcrição nativa requer o app Tauri.");
}

export async function testMicrophone(deviceId?: string): Promise<MicTestResult> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<MicTestResult>("test_microphone", {
      deviceId: deviceId && deviceId.trim() ? deviceId : null,
    });
  }
  return {
    ok: false,
    peakLevel: 0,
    message: "Execute pelo app Tauri (`npm run tauri dev`) para testar o microfone nativo.",
  };
}

export async function updateGlobalShortcut(shortcut: string): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<string>("update_global_shortcut", { shortcut });
  }
  return `Atalho salvo (${shortcut})`;
}

export async function enforceAlwaysOnTop(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  await win.setAlwaysOnTop(true).catch(() => {});
  await win.setVisibleOnAllWorkspaces(true).catch(() => {});
}

export async function setWindowCompactSize(compact: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (compact) {
    await win.setSize(new LogicalSize(300, 300));
  } else {
    await win.setSize(new LogicalSize(420, 640));
  }
}

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().startDragging();
}

export async function minimizeMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("minimize_main_window");
}
