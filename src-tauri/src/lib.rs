mod ai;
mod audio;
mod config;
mod ide;

use ai::ChatTurn;
use audio::{AudioState, MicDevice, MicTestResult, TranscriptionResult};
use config::{AiProviderConfig, AppConfig, AudioConfig, IdeConfig};
use ide::{AntigravityStatus, IdeDispatchResult};
use serde_json::Value;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[tauri::command]
fn load_app_config() -> Result<Option<AppConfig>, String> {
    config::load_config()
}

#[tauri::command]
fn save_app_config(cfg: AppConfig) -> Result<(), String> {
    config::save_config(&cfg)
}

#[tauri::command]
async fn send_ai_chat(
    provider_config: AiProviderConfig,
    history: Vec<ChatTurn>,
) -> Result<String, String> {
    ai::chat_with_provider(&provider_config, &history).await
}

#[tauri::command]
async fn model_avatar_from_image(
    provider_config: AiProviderConfig,
    image_base64: String,
    mime_type: String,
) -> Result<Value, String> {
    ai::analyze_avatar_image(&provider_config, &image_base64, &mime_type).await
}

#[tauri::command]
async fn generate_gem_pop_image(
    provider_config: AiProviderConfig,
    prompt: String,
    reference_image_base64: Option<String>,
    reference_mime_type: Option<String>,
) -> Result<String, String> {
    ai::generate_gem_pop_image(
        &provider_config,
        &prompt,
        reference_image_base64.as_deref(),
        reference_mime_type.as_deref(),
    )
    .await
}

#[tauri::command]
fn detect_antigravity() -> AntigravityStatus {
    ide::detect_antigravity()
}

#[tauri::command]
async fn dispatch_to_ide(
    ide_config: IdeConfig,
    prompt: String,
) -> Result<IdeDispatchResult, String> {
    ide::dispatch_prompt_to_ide(&ide_config, &prompt).await
}

#[tauri::command]
fn list_microphones() -> Vec<MicDevice> {
    audio::list_microphones()
}

#[tauri::command]
fn start_mic_recording(
    app: AppHandle,
    audio_state: State<'_, AudioState>,
    device_id: Option<String>,
) -> Result<(), String> {
    audio::start_recording(&app, &audio_state, device_id)
}

#[tauri::command]
async fn stop_and_transcribe_mic(
    audio_state: State<'_, AudioState>,
    provider_config: AiProviderConfig,
    audio_config: AudioConfig,
) -> Result<TranscriptionResult, String> {
    audio::stop_and_transcribe(&audio_state, &provider_config, &audio_config).await
}

#[tauri::command]
async fn test_microphone(
    app: AppHandle,
    audio_state: State<'_, AudioState>,
    device_id: Option<String>,
) -> Result<MicTestResult, String> {
    audio::test_microphone(&app, &audio_state, device_id).await
}

#[tauri::command]
fn minimize_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .minimize()
            .map_err(|e| format!("Erro ao minimizar janela: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn update_global_shortcut(app: AppHandle, shortcut: String) -> Result<String, String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let sc = shortcut.trim().to_string();
    if sc.is_empty() {
        return Ok("Atalho global desativado".into());
    }
    gs.register(sc.as_str()).map_err(|e| {
        format!(
            "Não foi possível registrar `{sc}` (em Wayland, vincule `agent-pop --toggle` no sistema): {e}"
        )
    })?;
    Ok(format!("Atalho `{sc}` ativo!"))
}

fn enforce_always_on_top(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_always_on_top(true);
        let _ = window.set_visible_on_all_workspaces(true);
    }
}

fn wake_and_listen(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_always_on_top(true);
        let _ = window.set_visible_on_all_workspaces(true);
        let _ = window.set_focus();
    }
    let _ = app.emit("gem:wake-listen", ());
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AudioState::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            wake_and_listen(app);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        wake_and_listen(app);
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            // Always keep Agent Pop above all windows across monitors unless the user explicitly minimizes it
            match event {
                WindowEvent::Moved(pos) => {
                    if !window.is_minimized().unwrap_or(false) {
                        let _ = window.set_always_on_top(true);
                        let _ = window.set_visible_on_all_workspaces(true);
                        let _ = window.emit("gem:window-moved", (pos.x, pos.y));
                    }
                }
                WindowEvent::Focused(_) | WindowEvent::Resized(_) => {
                    if !window.is_minimized().unwrap_or(false) {
                        let _ = window.set_always_on_top(true);
                        let _ = window.set_visible_on_all_workspaces(true);
                    }
                }
                _ => {}
            }
        })
        .setup(|app| {
            enforce_always_on_top(app.handle());

            // Register default or saved global shortcut (best-effort so Wayland never blocks startup)
            let saved_shortcut = config::load_config()
                .ok()
                .flatten()
                .map(|c| c.shortcut)
                .unwrap_or_else(|| "CommandOrControl+Shift+G".to_string());

            if !saved_shortcut.trim().is_empty() {
                let _ = app.global_shortcut().register(saved_shortcut.as_str());
            }

            // Build system tray
            let wake_i =
                MenuItem::with_id(app, "wake", "Ouvir agora (Ctrl+Shift+G)", true, None::<&str>)?;
            let show_i = MenuItem::with_id(
                app,
                "restore",
                "Restaurar Agent Pop no topo",
                true,
                None::<&str>,
            )?;
            let minimize_i = MenuItem::with_id(
                app,
                "minimize",
                "Minimizar janela do Agent Pop",
                true,
                None::<&str>,
            )?;
            let compact_i = MenuItem::with_id(
                app,
                "toggle_compact",
                "Alternar Modo Boneco",
                true,
                None::<&str>,
            )?;
            let settings_i =
                MenuItem::with_id(app, "settings", "Configurações", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Sair do Agent Pop", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &wake_i,
                    &show_i,
                    &minimize_i,
                    &compact_i,
                    &settings_i,
                    &quit_i,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Agent Pop — Assistente Virtual Pop (Ctrl+Shift+G)");

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "wake" => wake_and_listen(app),
                    "restore" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_always_on_top(true);
                            let _ = w.set_visible_on_all_workspaces(true);
                            let _ = w.set_focus();
                        }
                    }
                    "minimize" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.minimize();
                        }
                    }
                    "toggle_compact" => {
                        let _ = app.emit("gem:toggle-compact", ());
                    }
                    "settings" => {
                        wake_and_listen(app);
                        let _ = app.emit("gem:open-settings", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        wake_and_listen(tray.app_handle());
                    }
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_app_config,
            save_app_config,
            send_ai_chat,
            model_avatar_from_image,
            generate_gem_pop_image,
            detect_antigravity,
            dispatch_to_ide,
            list_microphones,
            start_mic_recording,
            stop_and_transcribe_mic,
            test_microphone,
            minimize_main_window,
            update_global_shortcut
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar o aplicativo Agent Pop");
}
