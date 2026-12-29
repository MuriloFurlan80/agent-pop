use crate::ai::validate_endpoint_url;
use crate::config::{AiProviderConfig, AudioConfig};
use reqwest::Client;
use serde::Serialize;
use serde_json::{json, Value};
use std::io::Read;
use std::process::{Child, Command, Stdio};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MicDevice {
    pub id: String,
    pub label: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptionResult {
    pub text: String,
    pub duration_sec: f32,
    pub peak_level: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MicTestResult {
    pub ok: bool,
    pub peak_level: f32,
    pub message: String,
}

pub struct RecordingSession {
    child: Option<Child>,
    stop_flag: Arc<AtomicBool>,
    pcm_buffer: Arc<Mutex<Vec<u8>>>,
    peak_level: Arc<Mutex<f32>>,
    reader_handle: Option<thread::JoinHandle<()>>,
}

impl Drop for RecordingSession {
    fn drop(&mut self) {
        self.stop_flag.store(true, Ordering::Relaxed);
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        if let Ok(mut buf) = self.pcm_buffer.lock() {
            buf.fill(0);
            buf.clear();
        }
    }
}

#[derive(Default)]
pub struct AudioState {
    pub session: Mutex<Option<RecordingSession>>,
}

pub fn list_microphones() -> Vec<MicDevice> {
    let mut devices = Vec::new();

    #[cfg(not(target_os = "windows"))]
    {
        let default_source = Command::new("pactl")
            .args(["get-default-source"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .unwrap_or_default();

        if let Ok(out) = Command::new("pactl")
            .args(["list", "sources"])
            .output()
        {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let mut current_name: Option<String> = None;
                let mut current_desc: Option<String> = None;

                let flush = |name: &mut Option<String>,
                             desc: &mut Option<String>,
                             list: &mut Vec<MicDevice>| {
                    if let Some(id) = name.take() {
                        let label = desc.take().unwrap_or_else(|| id.clone());
                        if !id.ends_with(".monitor") {
                            let is_def = !default_source.is_empty() && id == default_source;
                            list.push(MicDevice {
                                id,
                                label,
                                is_default: is_def,
                            });
                        }
                    } else {
                        desc.take();
                    }
                };

                for line in text.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with("Source #") {
                        flush(&mut current_name, &mut current_desc, &mut devices);
                    } else if let Some(rest) = trimmed.strip_prefix("Name:") {
                        current_name = Some(rest.trim().to_string());
                    } else if let Some(rest) = trimmed.strip_prefix("Description:") {
                        current_desc = Some(rest.trim().to_string());
                    }
                }
                flush(&mut current_name, &mut current_desc, &mut devices);
            }
        }
    }

    if devices.is_empty() {
        devices.push(MicDevice {
            id: "default".into(),
            label: "Microfone padrão do sistema".into(),
            is_default: true,
        });
    } else {
        // Put default microphone first
        devices.sort_by(|a, b| b.is_default.cmp(&a.is_default));
    }

    devices
}

fn spawn_capture_process(device_id: Option<&str>) -> Result<Child, String> {
    #[cfg(not(target_os = "windows"))]
    {
        // Prefer PipeWire native `pw-record` (Arch/CachyOS, Fedora, modern Debian/Ubuntu)
        let mut pw = Command::new("pw-record");
        pw.args(["--rate", "16000", "--channels", "1", "--format", "s16"]);
        if let Some(dev) = device_id {
            let trimmed = dev.trim();
            if !trimmed.is_empty() && trimmed != "default" {
                pw.args(["--target", trimmed]);
            }
        }
        pw.arg("-")
            .stdout(Stdio::piped())
            .stderr(Stdio::null());

        if let Ok(child) = pw.spawn() {
            return Ok(child);
        }

        // Fallback to ALSA `arecord`
        let mut ar = Command::new("arecord");
        ar.args(["-q", "-f", "S16_LE", "-r", "16000", "-c", "1", "-t", "raw"])
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        ar.spawn().map_err(|e| {
            format!(
                "Não foi possível iniciar captura de áudio (`pw-record` ou `arecord`): {e}"
            )
        })
    }

    #[cfg(target_os = "windows")]
    {
        let dev = device_id
            .map(|s| s.trim())
            .filter(|s| !s.is_empty() && *s != "default")
            .unwrap_or("default");
        let mut ff = Command::new("ffmpeg");
        ff.args([
            "-f",
            "dshow",
            "-i",
            &format!("audio={dev}"),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-f",
            "s16le",
            "-",
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
        ff.spawn()
            .map_err(|e| format!("No Windows, instale `ffmpeg` ou use a voz integrada: {e}"))
    }
}

pub fn start_recording(
    app: &AppHandle,
    state: &AudioState,
    device_id: Option<String>,
) -> Result<(), String> {
    // Stop any previous recording first
    let _ = stop_recording_raw(state);

    let mut child = spawn_capture_process(device_id.as_deref())?;
    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Falha ao abrir fluxo de áudio do microfone".to_string())?;

    let stop_flag = Arc::new(AtomicBool::new(false));
    let pcm_buffer = Arc::new(Mutex::new(Vec::<u8>::with_capacity(16000 * 2 * 10)));
    let peak_level = Arc::new(Mutex::new(0.0f32));

    let stop_clone = stop_flag.clone();
    let buf_clone = pcm_buffer.clone();
    let peak_clone = peak_level.clone();
    let app_clone = app.clone();

    let handle = thread::spawn(move || {
        // 16kHz * 2 bytes/sample = 32000 bytes/sec; 2560 bytes ~= 80ms chunks
        let mut chunk = [0u8; 2560];
        let mut skipped_wav_header = false;
        while !stop_clone.load(Ordering::Relaxed) {
            match stdout.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => {
                    let mut slice = &chunk[..n];
                    // pw-record writes a 44-byte WAV header at the very start when outputting to stdout
                    if !skipped_wav_header {
                        skipped_wav_header = true;
                        if slice.len() >= 44 && &slice[0..4] == b"RIFF" {
                            slice = &slice[44..];
                        }
                    }
                    if slice.is_empty() {
                        continue;
                    }

                    // Append PCM bytes (limit to 90s ~ 2.88MB to stay light)
                    if let Ok(mut buf) = buf_clone.lock() {
                        if buf.len() < 16000 * 2 * 90 {
                            buf.extend_from_slice(slice);
                        }
                    }

                    // Calculate RMS level for live UI meter & avatar wave
                    let mut sum_sq: f64 = 0.0;
                    let mut samples = 0usize;
                    for pair in slice.chunks_exact(2) {
                        let s = i16::from_le_bytes([pair[0], pair[1]]) as f64 / 32768.0;
                        sum_sq += s * s;
                        samples += 1;
                    }
                    if samples > 0 {
                        let rms = (sum_sq / samples as f64).sqrt() as f32;
                        let level = (rms * 4.5).min(1.0);
                        if let Ok(mut p) = peak_clone.lock() {
                            if level > *p {
                                *p = level;
                            }
                        }
                        let _ = app_clone.emit("gem:mic-level", level);
                    }
                }
                Err(_) => break,
            }
        }
        let _ = app_clone.emit("gem:mic-level", 0.0f32);
    });

    let mut guard = state.session.lock().map_err(|_| "Audio lock error".to_string())?;
    *guard = Some(RecordingSession {
        child: Some(child),
        stop_flag,
        pcm_buffer,
        peak_level,
        reader_handle: Some(handle),
    });

    Ok(())
}

fn stop_recording_raw(state: &AudioState) -> Result<(Vec<u8>, f32), String> {
    let mut guard = state.session.lock().map_err(|_| "Audio lock error".to_string())?;
    let Some(mut sess) = guard.take() else {
        return Ok((Vec::new(), 0.0));
    };

    sess.stop_flag.store(true, Ordering::Relaxed);
    if let Some(mut child) = sess.child.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    if let Some(handle) = sess.reader_handle.take() {
        let _ = handle.join();
    }

    let pcm = sess
        .pcm_buffer
        .lock()
        .map(|b| b.clone())
        .unwrap_or_default();
    let peak = sess.peak_level.lock().map(|p| *p).unwrap_or(0.0);
    Ok((pcm, peak))
}

pub fn build_wav_16k_mono(pcm: &[u8]) -> Vec<u8> {
    let data_len = pcm.len() as u32;
    let file_len = 36u32.saturating_add(data_len);
    let mut wav = Vec::with_capacity(44 + pcm.len());
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&file_len.to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes()); // PCM chunk size
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM format
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&16000u32.to_le_bytes()); // 16kHz
    wav.extend_from_slice(&32000u32.to_le_bytes()); // byte rate
    wav.extend_from_slice(&2u16.to_le_bytes()); // block align
    wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    wav.extend_from_slice(pcm);
    wav
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((input.len() + 2) / 3 * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

pub async fn test_microphone(
    app: &AppHandle,
    state: &AudioState,
    device_id: Option<String>,
) -> Result<MicTestResult, String> {
    start_recording(app, state, device_id)?;
    tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
    let (pcm, peak) = stop_recording_raw(state)?;
    let duration = pcm.len() as f32 / 32000.0;
    if pcm.is_empty() {
        return Ok(MicTestResult {
            ok: false,
            peak_level: 0.0,
            message: "Nenhum áudio recebido do microfone selecionado.".into(),
        });
    }
    let msg = if peak > 0.04 {
        format!(
            "Microfone funcionando! ({:.1}s captados, nível {:.0}%)",
            duration,
            peak * 100.0
        )
    } else {
        format!(
            "Microfone conectado ({:.1}s), mas o som ficou muito baixo ({:.0}%). Fale durante o teste ou verifique o ganho.",
            duration,
            peak * 100.0
        )
    };
    Ok(MicTestResult {
        ok: true,
        peak_level: peak,
        message: msg,
    })
}

pub async fn stop_and_transcribe(
    state: &AudioState,
    ai_cfg: &AiProviderConfig,
    audio_cfg: &AudioConfig,
) -> Result<TranscriptionResult, String> {
    let (mut pcm, peak) = stop_recording_raw(state)?;
    let duration_sec = pcm.len() as f32 / 32000.0;

    if duration_sec < 0.2 {
        pcm.fill(0);
        return Err("Gravação muito curta — clique no microfone, fale e clique novamente para enviar.".into());
    }

    let mut wav = build_wav_16k_mono(&pcm);
    // Wipe raw PCM from RAM immediately after WAV assembly
    pcm.fill(0);

    // Resolve which STT backend to use: explicit override or active AI provider
    let stt_mode = if audio_cfg.stt_provider == "auto" || audio_cfg.stt_provider.is_empty() {
        ai_cfg.provider.as_str()
    } else {
        audio_cfg.stt_provider.as_str()
    };

    let api_key = if !audio_cfg.stt_api_key.trim().is_empty() {
        audio_cfg.stt_api_key.trim()
    } else {
        ai_cfg.api_key.trim()
    };

    let client = Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("Erro HTTP: {e}"))?;

    let text = match stt_mode {
        "gemini" => {
            if api_key.is_empty() {
                return Err(
                    "Configure sua API Key do Gemini (em Configurações → IA ou Microfone) para transcrever sua voz."
                        .into(),
                );
            }
            let base = validate_endpoint_url(if !audio_cfg.stt_base_url.trim().is_empty() {
                audio_cfg.stt_base_url.trim()
            } else if !ai_cfg.base_url.trim().is_empty() && ai_cfg.provider == "gemini" {
                ai_cfg.base_url.trim()
            } else {
                "https://generativelanguage.googleapis.com/v1beta"
            })?;
            let model = if !audio_cfg.stt_model.trim().is_empty() {
                audio_cfg.stt_model.trim()
            } else if ai_cfg.provider == "gemini" && !ai_cfg.model.trim().is_empty() {
                ai_cfg.model.trim()
            } else {
                "gemini-2.5-flash"
            };

            let b64 = base64_encode(&wav);
            wav.fill(0);
            // SEC-04: Use x-goog-api-key header instead of query parameter
            let url = format!("{base}/models/{model}:generateContent");
            let body = json!({
                "contents": [{
                    "role": "user",
                    "parts": [
                        {
                            "text": "Transcreva fielmente em português do Brasil o que foi falado neste áudio. Retorne APENAS o texto transcrito, sem comentários, sem aspas extras."
                        },
                        {
                            "inline_data": {
                                "mime_type": "audio/wav",
                                "data": b64
                            }
                        }
                    ]
                }]
            });

            let resp = client
                .post(&url)
                .header("x-goog-api-key", api_key)
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha ao enviar áudio pro Gemini: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida do Gemini STT: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro na transcrição Gemini");
                return Err(format!("Gemini Voz ({status}): {msg}"));
            }

            data["candidates"][0]["content"]["parts"][0]["text"]
                .as_str()
                .unwrap_or("")
                .trim()
                .to_string()
        }
        "openai" | "whisper-api" | "custom" => {
            let base = validate_endpoint_url(if !audio_cfg.stt_base_url.trim().is_empty() {
                audio_cfg.stt_base_url.trim()
            } else if !ai_cfg.base_url.trim().is_empty()
                && (ai_cfg.provider == "openai" || ai_cfg.provider == "custom")
            {
                ai_cfg.base_url.trim()
            } else {
                "https://api.openai.com/v1"
            })?;
            let model = if !audio_cfg.stt_model.trim().is_empty() {
                audio_cfg.stt_model.trim()
            } else {
                "whisper-1"
            };

            let url = format!("{base}/audio/transcriptions");
            let boundary = "----GemAudioBoundary987654321";
            let mut body_bytes = Vec::with_capacity(wav.len() + 512);
            body_bytes.extend_from_slice(
                format!(
                    "--{boundary}\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n{model}\r\n"
                )
                .as_bytes(),
            );
            body_bytes.extend_from_slice(
                format!(
                    "--{boundary}\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\npt\r\n"
                )
                .as_bytes(),
            );
            body_bytes.extend_from_slice(
                format!(
                    "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"voice.wav\"\r\nContent-Type: audio/wav\r\n\r\n"
                )
                .as_bytes(),
            );
            body_bytes.extend_from_slice(&wav);
            body_bytes.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());

            let mut req = client
                .post(&url)
                .header(
                    "Content-Type",
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(body_bytes);

            if !api_key.is_empty() {
                req = req.bearer_auth(api_key);
            }

            let resp = req
                .send()
                .await
                .map_err(|e| format!("Falha ao enviar áudio para transcrição Whisper: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida da API Whisper: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro na API Whisper");
                return Err(format!("Whisper ({status}): {msg}"));
            }

            data["text"].as_str().unwrap_or("").trim().to_string()
        }
        other => {
            return Err(format!(
                "O provedor `{other}` não possui transcrição de áudio direta. Em Configurações → Microfone, selecione Gemini ou Whisper API (OpenAI/Groq) para transcrição de voz."
            ));
        }
    };

    if text.is_empty() {
        return Err("Não entendi nenhuma fala nesse áudio — tente falar um pouco mais alto.".into());
    }

    Ok(TranscriptionResult {
        text,
        duration_sec,
        peak_level: peak,
    })
}
