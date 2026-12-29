use crate::config::AiProviderConfig;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatTurn {
    pub role: String,
    pub content: String,
}

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(std::time::Duration::from_secs(90))
        .build()
        .map_err(|e| format!("Erro inicializando cliente HTTP: {e}"))
}

/// SEC-05: Enforce HTTPS for non-loopback endpoints so API keys never traverse plaintext HTTP.
pub fn validate_endpoint_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim().trim_end_matches('/');
    if trimmed.starts_with("https://") {
        return Ok(trimmed.to_string());
    }
    let is_loopback = trimmed.starts_with("http://127.0.0.1")
        || trimmed.starts_with("http://localhost")
        || trimmed.starts_with("http://[::1]");
    if is_loopback {
        return Ok(trimmed.to_string());
    }
    Err(format!(
        "URL insegura bloqueada (`{trimmed}`): use HTTPS para endpoints externos (HTTP só é permitido em localhost/127.0.0.1)."
    ))
}

pub async fn chat_with_provider(
    cfg: &AiProviderConfig,
    history: &[ChatTurn],
) -> Result<String, String> {
    let client = build_client()?;
    let base = cfg.base_url.trim_end_matches('/');

    match cfg.provider.as_str() {
        "gemini" => {
            if cfg.api_key.trim().is_empty() {
                return Err("Informe sua chave de API do Gemini nas Configurações.".into());
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://generativelanguage.googleapis.com/v1beta"
            } else {
                base
            })?;
            // SEC-04: Send Gemini API key via x-goog-api-key header (never in URL query string)
            let url = format!("{api_base}/models/{}:generateContent", cfg.model.trim());

            let contents: Vec<Value> = history
                .iter()
                .filter(|m| m.role == "user" || m.role == "assistant")
                .map(|m| {
                    let role = if m.role == "assistant" { "model" } else { "user" };
                    json!({
                        "role": role,
                        "parts": [{ "text": m.content }]
                    })
                })
                .collect();

            let body = json!({
                "systemInstruction": {
                    "parts": [{ "text": cfg.system_prompt }]
                },
                "contents": contents
            });

            let resp = client
                .post(&url)
                .header("x-goog-api-key", cfg.api_key.trim())
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha de rede no Gemini: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida do Gemini: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro desconhecido na API Gemini");
                return Err(format!("Gemini ({status}): {msg}"));
            }

            let text = data["candidates"][0]["content"]["parts"]
                .as_array()
                .map(|parts| {
                    parts
                        .iter()
                        .filter_map(|p| p["text"].as_str())
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .unwrap_or_default();

            if text.is_empty() {
                return Err("O Gemini retornou uma resposta vazia.".into());
            }
            Ok(text)
        }
        "anthropic" => {
            if cfg.api_key.trim().is_empty() {
                return Err("Informe sua chave de API da Anthropic nas Configurações.".into());
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://api.anthropic.com/v1"
            } else {
                base
            })?;
            let url = format!("{api_base}/messages");

            let messages: Vec<Value> = history
                .iter()
                .filter(|m| m.role == "user" || m.role == "assistant")
                .map(|m| json!({ "role": m.role, "content": m.content }))
                .collect();

            let body = json!({
                "model": cfg.model.trim(),
                "max_tokens": 1024,
                "system": cfg.system_prompt,
                "messages": messages
            });

            let resp = client
                .post(&url)
                .header("x-api-key", cfg.api_key.trim())
                .header("anthropic-version", "2023-06-01")
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha de rede na Anthropic: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida da Anthropic: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro na API Anthropic");
                return Err(format!("Anthropic ({status}): {msg}"));
            }

            let text = data["content"]
                .as_array()
                .map(|blocks| {
                    blocks
                        .iter()
                        .filter_map(|b| b["text"].as_str())
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .unwrap_or_default();

            Ok(text)
        }
        "ollama" => {
            let url = format!(
                "{}/api/chat",
                if base.is_empty() {
                    "http://127.0.0.1:11434"
                } else {
                    base
                }
            );

            let mut messages = vec![json!({ "role": "system", "content": cfg.system_prompt })];
            for m in history {
                if m.role == "user" || m.role == "assistant" {
                    messages.push(json!({ "role": m.role, "content": m.content }));
                }
            }

            let body = json!({
                "model": cfg.model.trim(),
                "messages": messages,
                "stream": false
            });

            let resp = client
                .post(&url)
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Não foi possível conectar ao Ollama em {url}: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida do Ollama: {e}"))?;

            if !status.is_success() {
                let msg = data["error"].as_str().unwrap_or("Erro no Ollama");
                return Err(format!("Ollama ({status}): {msg}"));
            }

            let text = data["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string();
            Ok(text)
        }
        _ => {
            // OpenAI & Custom OpenAI-Compatible (OpenRouter, Groq, LM Studio, DeepSeek...)
            if cfg.provider == "openai" && cfg.api_key.trim().is_empty() {
                return Err("Informe sua chave de API da OpenAI nas Configurações.".into());
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://api.openai.com/v1"
            } else {
                base
            })?;
            let url = format!("{api_base}/chat/completions");

            let mut messages = vec![json!({ "role": "system", "content": cfg.system_prompt })];
            for m in history {
                if m.role == "user" || m.role == "assistant" {
                    messages.push(json!({ "role": m.role, "content": m.content }));
                }
            }

            let body = json!({
                "model": cfg.model.trim(),
                "messages": messages
            });

            let mut req = client.post(&url).json(&body);
            if !cfg.api_key.trim().is_empty() {
                req = req.bearer_auth(cfg.api_key.trim());
            }

            let resp = req
                .send()
                .await
                .map_err(|e| format!("Falha de rede no provedor OpenAI-compatible: {e}"))?;

            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida da API: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro desconhecido na API");
                return Err(format!("API ({status}): {msg}"));
            }

            let text = data["choices"][0]["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string();
            Ok(text)
        }
    }
}

const AVATAR_VISION_PROMPT: &str = r##"Analise a imagem enviada e devolva APENAS um objeto JSON válido (sem markdown, sem crases) para modelar um boneco 3D fofo estilo Funko Pop / Chibi parecido com o sujeito ou personagem da imagem.

Use estritamente estes campos e valores permitidos:
{
  "name": "nome curto criativo (opcional)",
  "skinColor": "#RRGGBB",
  "hairStyle": "gem-crystal" | "spiky" | "bob" | "long" | "curly" | "ponytail" | "messy" | "bald",
  "hairColor": "#RRGGBB",
  "eyeColor": "#RRGGBB",
  "eyeStyle": "pop" | "happy" | "cat" | "star",
  "blushColor": "#RRGGBB",
  "outfitStyle": "hoodie" | "jacket" | "tshirt" | "cape",
  "outfitPrimary": "#RRGGBB",
  "outfitSecondary": "#RRGGBB",
  "shoesColor": "#RRGGBB",
  "eyewear": "none" | "round-glasses" | "square-glasses" | "visor",
  "eyewearColor": "#RRGGBB",
  "headwear": "none" | "headphones" | "cat-ears" | "beanie" | "cap" | "halo" | "crown" | "gem-horns",
  "headwearColor": "#RRGGBB",
  "auraColor": "#RRGGBB",
  "gemAccentColor": "#RRGGBB",
  "summary": "frase curta em português explicando os traços modelados da imagem"
}
"##;

fn extract_json_object(raw: &str) -> Result<Value, String> {
    let trimmed = raw.trim();
    if let Ok(v) = serde_json::from_str::<Value>(trimmed) {
        return Ok(v);
    }
    if let (Some(start), Some(end)) = (trimmed.find('{'), trimmed.rfind('}')) {
        if end > start {
            if let Ok(v) = serde_json::from_str::<Value>(&trimmed[start..=end]) {
                return Ok(v);
            }
        }
    }
    Err(format!("A IA não retornou JSON válido para o avatar: {trimmed}"))
}

pub async fn analyze_avatar_image(
    cfg: &AiProviderConfig,
    image_base64: &str,
    mime_type: &str,
) -> Result<Value, String> {
    let client = build_client()?;
    let base = cfg.base_url.trim_end_matches('/');

    let raw_text = match cfg.provider.as_str() {
        "gemini" => {
            if cfg.api_key.trim().is_empty() {
                return Err("Sem chave Gemini".into());
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://generativelanguage.googleapis.com/v1beta"
            } else {
                base
            })?;
            let url = format!("{api_base}/models/{}:generateContent", cfg.model.trim());

            let body = json!({
                "contents": [{
                    "role": "user",
                    "parts": [
                        { "text": AVATAR_VISION_PROMPT },
                        {
                            "inline_data": {
                                "mime_type": mime_type,
                                "data": image_base64
                            }
                        }
                    ]
                }],
                "generationConfig": {
                    "responseMimeType": "application/json"
                }
            });

            let resp = client
                .post(&url)
                .header("x-goog-api-key", cfg.api_key.trim())
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha visão Gemini: {e}"))?;
            let status = resp.status();
            let data: Value = resp.json().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                return Err(format!(
                    "Gemini Visão ({status}): {}",
                    data["error"]["message"].as_str().unwrap_or("erro")
                ));
            }
            data["candidates"][0]["content"]["parts"][0]["text"]
                .as_str()
                .unwrap_or("")
                .to_string()
        }
        "anthropic" => {
            if cfg.api_key.trim().is_empty() {
                return Err("Sem chave Anthropic".into());
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://api.anthropic.com/v1"
            } else {
                base
            })?;
            let url = format!("{api_base}/messages");
            let body = json!({
                "model": cfg.model.trim(),
                "max_tokens": 512,
                "messages": [{
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": mime_type,
                                "data": image_base64
                            }
                        },
                        { "type": "text", "text": AVATAR_VISION_PROMPT }
                    ]
                }]
            });
            let resp = client
                .post(&url)
                .header("x-api-key", cfg.api_key.trim())
                .header("anthropic-version", "2023-06-01")
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha visão Anthropic: {e}"))?;
            let status = resp.status();
            let data: Value = resp.json().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                return Err(format!("Anthropic Visão ({status})"));
            }
            data["content"][0]["text"].as_str().unwrap_or("").to_string()
        }
        "ollama" => {
            let url = format!(
                "{}/api/chat",
                if base.is_empty() {
                    "http://127.0.0.1:11434"
                } else {
                    base
                }
            );
            let body = json!({
                "model": cfg.model.trim(),
                "stream": false,
                "messages": [{
                    "role": "user",
                    "content": AVATAR_VISION_PROMPT,
                    "images": [image_base64]
                }]
            });
            let resp = client
                .post(&url)
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Falha visão Ollama: {e}"))?;
            let status = resp.status();
            let data: Value = resp.json().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                return Err(format!("Ollama Visão ({status})"));
            }
            data["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string()
        }
        _ => {
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://api.openai.com/v1"
            } else {
                base
            })?;
            let url = format!("{api_base}/chat/completions");
            let data_url = format!("data:{mime_type};base64,{image_base64}");
            let body = json!({
                "model": cfg.model.trim(),
                "messages": [{
                    "role": "user",
                    "content": [
                        { "type": "text", "text": AVATAR_VISION_PROMPT },
                        { "type": "image_url", "image_url": { "url": data_url } }
                    ]
                }]
            });
            let mut req = client.post(&url).json(&body);
            if !cfg.api_key.trim().is_empty() {
                req = req.bearer_auth(cfg.api_key.trim());
            }
            let resp = req
                .send()
                .await
                .map_err(|e| format!("Falha visão OpenAI-compatible: {e}"))?;
            let status = resp.status();
            let data: Value = resp.json().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                return Err(format!("API Visão ({status})"));
            }
            data["choices"][0]["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string()
        }
    };

    extract_json_object(&raw_text)
}

/// Generates or converts a character into a GEM-POP-v1 image directly via Gemini or OpenAI Image API.
/// Returns a `data:image/png;base64,...` URL ready to feed straight into Gem's normalizer.
pub async fn generate_gem_pop_image(
    cfg: &AiProviderConfig,
    prompt: &str,
    reference_image_base64: Option<&str>,
    reference_mime_type: Option<&str>,
) -> Result<String, String> {
    let client = build_client()?;
    let base = cfg.base_url.trim_end_matches('/');

    match cfg.provider.as_str() {
        "gemini" => {
            if cfg.api_key.trim().is_empty() {
                return Err(
                    "Informe sua API Key do Gemini em Configurações → IA para gerar o boneco direto aqui — ou clique em 'Copiar Prompt Universal' para colar em qualquer IA."
                        .into(),
                );
            }
            let api_base = validate_endpoint_url(if base.is_empty() {
                "https://generativelanguage.googleapis.com/v1beta"
            } else {
                base
            })?;

            // Try current Gemini image-generation models in order
            let models = [
                "gemini-2.5-flash-image",
                "gemini-2.0-flash-exp-image-generation",
            ];

            let mut parts = vec![json!({ "text": prompt })];
            if let Some(b64) = reference_image_base64 {
                if !b64.trim().is_empty() {
                    parts.push(json!({
                        "inline_data": {
                            "mime_type": reference_mime_type.unwrap_or("image/jpeg"),
                            "data": b64.trim()
                        }
                    }));
                }
            }

            let body = json!({
                "contents": [{ "role": "user", "parts": parts }],
                "generationConfig": {
                    "responseModalities": ["IMAGE", "TEXT"]
                }
            });

            let mut last_err = String::new();
            for model in models {
                let url = format!("{api_base}/models/{model}:generateContent");
                let resp = match client
                    .post(&url)
                    .header("x-goog-api-key", cfg.api_key.trim())
                    .json(&body)
                    .send()
                    .await
                {
                    Ok(r) => r,
                    Err(e) => {
                        last_err = format!("Falha de rede ({model}): {e}");
                        continue;
                    }
                };
                let status = resp.status();
                let data: Value = match resp.json().await {
                    Ok(v) => v,
                    Err(e) => {
                        last_err = format!("Resposta inválida ({model}): {e}");
                        continue;
                    }
                };
                if !status.is_success() {
                    let msg = data["error"]["message"]
                        .as_str()
                        .unwrap_or("erro ao gerar imagem");
                    last_err = format!("{model} ({status}): {msg}");
                    continue;
                }

                if let Some(c_parts) = data["candidates"][0]["content"]["parts"].as_array() {
                    for p in c_parts {
                        let inline = p.get("inlineData").or_else(|| p.get("inline_data"));
                        if let Some(img_obj) = inline {
                            if let Some(b64) = img_obj["data"].as_str() {
                                let mime = img_obj["mimeType"]
                                    .as_str()
                                    .or_else(|| img_obj["mime_type"].as_str())
                                    .unwrap_or("image/png");
                                return Ok(format!("data:{mime};base64,{b64}"));
                            }
                        }
                    }
                }
                last_err = format!("{model} respondeu sem imagem anexada.");
            }

            Err(format!(
                "Não foi possível gerar a imagem direto pelo Gemini ({last_err}). Você pode usar o botão 'Copiar Prompt Universal' e colar no Gemini Web / ChatGPT / Midjourney!"
            ))
        }
        "openai" | "custom" => {
            if cfg.provider == "openai" && cfg.api_key.trim().is_empty() {
                return Err(
                    "Informe sua API Key da OpenAI em Configurações → IA ou use 'Copiar Prompt Universal'."
                        .into(),
                );
            }
            let api_base = if base.is_empty() {
                "https://api.openai.com/v1"
            } else {
                base
            };
            let url = format!("{api_base}/images/generations");
            let body = json!({
                "model": "gpt-image-1",
                "prompt": prompt,
                "size": "1024x1024",
                "n": 1
            });

            let mut req = client.post(&url).json(&body);
            if !cfg.api_key.trim().is_empty() {
                req = req.bearer_auth(cfg.api_key.trim());
            }

            let resp = req
                .send()
                .await
                .map_err(|e| format!("Falha de rede na geração de imagem: {e}"))?;
            let status = resp.status();
            let data: Value = resp
                .json()
                .await
                .map_err(|e| format!("Resposta inválida da API de imagem: {e}"))?;

            if !status.is_success() {
                let msg = data["error"]["message"]
                    .as_str()
                    .unwrap_or("Erro ao gerar imagem");
                return Err(format!("API Imagem ({status}): {msg}"));
            }

            if let Some(b64) = data["data"][0]["b64_json"].as_str() {
                return Ok(format!("data:image/png;base64,{b64}"));
            }
            Err("A API não retornou b64_json. Use 'Copiar Prompt Universal' na sua IA preferida!".into())
        }
        other => Err(format!(
            "O provedor `{other}` não gera imagens via API direta. Clique em 'Copiar Prompt Universal GEM-POP-v1', cole na sua IA geradora preferida (Gemini, ChatGPT, Midjourney, Flux) e arraste o resultado no Gem!"
        )),
    }
}
