use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EyeCoords {
    pub lx: f32,
    pub ly: f32,
    pub rx: f32,
    pub ry: f32,
    pub size: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LidGradientOverride {
    pub top: String,
    pub mid: String,
    pub bottom: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MascotRigProfile {
    pub lid_color: String,
    #[serde(default)]
    pub lash_color: Option<String>,
    #[serde(default)]
    pub lid_gradient_override: Option<LidGradientOverride>,
    #[serde(default)]
    pub skip_blink_overlay: Option<bool>,
    pub wing_start_x: f32,
    pub wing_y_min: f32,
    pub wing_y_max: f32,
    pub wing_flap_amp: f32,
    pub neck_y: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AvatarDNA {
    pub name: String,
    #[serde(default)]
    pub render_mode: Option<String>,
    #[serde(default)]
    pub sprite_layout: Option<String>,
    #[serde(default)]
    pub motion_profile: Option<String>,
    #[serde(default)]
    pub eye_coords: Option<EyeCoords>,
    #[serde(default)]
    pub rig_profile: Option<MascotRigProfile>,
    #[serde(default)]
    pub remove_solid_bg: Option<bool>,
    #[serde(default)]
    pub bg_threshold: Option<u32>,
    pub skin_color: String,
    pub hair_style: String,
    pub hair_color: String,
    pub eye_color: String,
    pub eye_style: String,
    pub blush_color: String,
    pub outfit_style: String,
    pub outfit_primary: String,
    pub outfit_secondary: String,
    pub shoes_color: String,
    pub eyewear: String,
    pub eyewear_color: String,
    pub headwear: String,
    pub headwear_color: String,
    pub aura_color: String,
    pub gem_accent_color: String,
    #[serde(default)]
    pub summary: Option<String>,
    #[serde(default)]
    pub reference_image_data_url: Option<String>,
    #[serde(default)]
    pub glb_data_url: Option<String>,
    #[serde(default)]
    pub show_reference_badge: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProviderConfig {
    pub provider: String,
    pub api_key: String,
    pub model: String,
    pub base_url: String,
    pub system_prompt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdeConfig {
    pub target: String,
    pub auto_dispatch: bool,
    pub project_dir: String,
    pub custom_command: String,
    pub copy_prompt_to_clipboard: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioConfig {
    #[serde(default)]
    pub mic_device: String,
    #[serde(default = "default_true")]
    pub auto_send_voice: bool,
    #[serde(default = "default_auto")]
    pub stt_provider: String,
    #[serde(default)]
    pub stt_api_key: String,
    #[serde(default)]
    pub stt_model: String,
    #[serde(default)]
    pub stt_base_url: String,
}

fn default_true() -> bool {
    true
}

fn default_auto() -> String {
    "auto".to_string()
}

impl Default for AudioConfig {
    fn default() -> Self {
        Self {
            mic_device: String::new(),
            auto_send_voice: true,
            stt_provider: "auto".to_string(),
            stt_api_key: String::new(),
            stt_model: String::new(),
            stt_base_url: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub ai: AiProviderConfig,
    pub ide: IdeConfig,
    #[serde(default)]
    pub audio: AudioConfig,
    pub avatar: AvatarDNA,
    pub shortcut: String,
    #[serde(default = "default_true")]
    pub always_on_top: bool,
    #[serde(default = "default_true")]
    pub auto_listen_voice_on_shortcut: bool,
    pub compact_mode: bool,
}

pub fn config_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "Não foi possível localizar diretório de configuração".to_string())?;
    let dir = base.join("agent-pop");
    fs::create_dir_all(&dir).map_err(|e| format!("Erro criando pasta de config: {e}"))?;
    Ok(dir.join("config.json"))
}

pub fn load_config() -> Result<Option<AppConfig>, String> {
    let path = config_path()?;
    if path.exists() {
        let raw = fs::read_to_string(&path).map_err(|e| format!("Erro lendo config: {e}"))?;
        let parsed: AppConfig =
            serde_json::from_str(&raw).map_err(|e| format!("Config JSON inválido: {e}"))?;
        return Ok(Some(parsed));
    }
    // Seamless migration from previous `gem-companion` config folder if present
    if let Some(base) = dirs::config_dir() {
        let legacy = base.join("gem-companion").join("config.json");
        if legacy.exists() {
            if let Ok(raw) = fs::read_to_string(&legacy) {
                if let Ok(parsed) = serde_json::from_str::<AppConfig>(&raw) {
                    return Ok(Some(parsed));
                }
            }
        }
    }
    Ok(None)
}

pub fn save_config(cfg: &AppConfig) -> Result<(), String> {
    let path = config_path()?;
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Erro serializando config: {e}"))?;
    #[cfg(unix)]
    {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        // Atomic 0o600 creation avoids TOCTOU window where config could be world-readable
        let mut f = fs::OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .mode(0o600)
            .open(&path)
            .map_err(|e| format!("Erro salvando config com permissão 0600: {e}"))?;
        f.write_all(json.as_bytes())
            .map_err(|e| format!("Erro escrevendo config: {e}"))?;
    }
    #[cfg(not(unix))]
    {
        fs::write(&path, json).map_err(|e| format!("Erro salvando config: {e}"))?;
    }
    Ok(())
}
