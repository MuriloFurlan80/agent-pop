use crate::config::IdeConfig;
use serde::Serialize;
use std::path::Path;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IdeDispatchResult {
    pub success: bool,
    pub summary: String,
    pub output: Option<String>,
    pub copied_to_clipboard: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AntigravityStatus {
    pub detected: bool,
    pub running: bool,
    pub binary_path: Option<String>,
    pub status_label: String,
}

pub fn detect_antigravity() -> AntigravityStatus {
    let bin = first_available(&["antigravity", "agy"]);

    // Also check standard installation/config directories
    let has_config_dir = dirs::home_dir()
        .map(|h| {
            h.join(".gemini/antigravity").exists()
                || h.join(".config/Antigravity").exists()
                || h.join(".antigravity").exists()
        })
        .unwrap_or(false);

    // Check if an Antigravity process is currently running
    #[cfg(not(target_os = "windows"))]
    let running = std::process::Command::new("pgrep")
        .args(["-fi", "antigravity"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    #[cfg(target_os = "windows")]
    let running = std::process::Command::new("tasklist")
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .to_lowercase()
                .contains("antigravity")
        })
        .unwrap_or(false);

    let detected = running || bin.is_some() || has_config_dir;
    let status_label = if running {
        "Antigravity ativo (Prioritário)".to_string()
    } else if bin.is_some() || has_config_dir {
        "Antigravity detectado (Prioritário)".to_string()
    } else {
        "Antigravity não detectado".to_string()
    };

    AntigravityStatus {
        detected,
        running,
        binary_path: bin,
        status_label,
    }
}

fn copy_to_clipboard(text: &str) -> bool {
    match arboard::Clipboard::new() {
        Ok(mut cb) => cb.set_text(text.to_string()).is_ok(),
        Err(_) => false,
    }
}

fn spawn_detached(bin: &str, args: &[&str], workdir: &str) -> Result<(), String> {
    let mut cmd = std::process::Command::new(bin);
    cmd.args(args);
    if !workdir.trim().is_empty() && Path::new(workdir).exists() {
        cmd.current_dir(workdir);
    }
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Não foi possível abrir `{bin}`: {e}"))
}

async fn run_cli_capture(bin: &str, args: &[String], workdir: &str) -> Result<String, String> {
    let mut cmd = Command::new(bin);
    cmd.args(args);
    if !workdir.trim().is_empty() && Path::new(workdir).exists() {
        cmd.current_dir(workdir);
    }
    let out = cmd
        .output()
        .await
        .map_err(|e| format!("Não foi possível executar `{bin}`: {e}"))?;

    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();

    if !out.status.success() {
        let err_text = if !stderr.is_empty() { stderr } else { stdout };
        return Err(format!("`{bin}` terminou com erro: {err_text}"));
    }
    Ok(if !stdout.is_empty() { stdout } else { stderr })
}

fn first_available(candidates: &[&str]) -> Option<String> {
    for c in candidates {
        #[cfg(target_os = "windows")]
        let check = std::process::Command::new("where").arg(c).output();
        #[cfg(not(target_os = "windows"))]
        let check = std::process::Command::new("which").arg(c).output();

        if let Ok(o) = check {
            if o.status.success() {
                return Some((*c).to_string());
            }
        }
    }
    None
}

fn split_command_template(
    template: &str,
    prompt: &str,
    project_dir: &str,
) -> Result<(String, Vec<String>), String> {
    let mut tokens = Vec::new();
    let mut cur = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut chars = template.chars().peekable();

    while let Some(c) = chars.next() {
        match c {
            '\'' if !in_double => in_single = !in_single,
            '"' if !in_single => in_double = !in_double,
            '\\' if in_double => {
                if let Some(next) = chars.next() {
                    cur.push(next);
                }
            }
            c if c.is_whitespace() && !in_single && !in_double => {
                if !cur.is_empty() {
                    tokens.push(std::mem::take(&mut cur));
                }
            }
            _ => cur.push(c),
        }
    }
    if in_single || in_double {
        return Err("Aspas não fechadas no comando customizado.".into());
    }
    if !cur.is_empty() {
        tokens.push(cur);
    }
    if tokens.is_empty() {
        return Err("Configure o comando customizado nas Configurações de IDE.".into());
    }

    let program = tokens.remove(0);
    let prog_lower = program.to_lowercase();
    if matches!(
        prog_lower.as_str(),
        "sh" | "/bin/sh"
            | "bash"
            | "/bin/bash"
            | "zsh"
            | "fish"
            | "cmd"
            | "cmd.exe"
            | "powershell"
            | "pwsh"
    ) {
        return Err(
            "Por segurança, o comando customizado executa o binário da CLI diretamente (sem sh/bash/cmd). Ex: `claude -p \"{prompt}\"`."
                .into(),
        );
    }

    let args = tokens
        .into_iter()
        .map(|tok| {
            tok.replace("{prompt}", prompt)
                .replace("{projectDir}", project_dir)
        })
        .collect();

    Ok((program, args))
}

pub async fn dispatch_prompt_to_ide(
    cfg: &IdeConfig,
    prompt: &str,
) -> Result<IdeDispatchResult, String> {
    let copied = if cfg.copy_prompt_to_clipboard {
        copy_to_clipboard(prompt)
    } else {
        false
    };

    let workdir = cfg.project_dir.trim();

    match cfg.target.as_str() {
        "none" => Ok(IdeDispatchResult {
            success: true,
            summary: "Nenhuma IDE ativa (modo apenas chat).".into(),
            output: None,
            copied_to_clipboard: copied,
        }),
        "antigravity" => {
            let bin = first_available(&["antigravity", "agy"])
                .unwrap_or_else(|| "antigravity".to_string());
            let args: Vec<&str> = if !workdir.is_empty() {
                vec![workdir]
            } else {
                vec![]
            };
            match spawn_detached(&bin, &args, workdir) {
                Ok(_) => Ok(IdeDispatchResult {
                    success: true,
                    summary: if copied {
                        format!("Antigravity (`{bin}`) aberto! Prompt copiado para a área de transferência (Ctrl+V no chat).")
                    } else {
                        format!("Antigravity (`{bin}`) aberto com sucesso.")
                    },
                    output: None,
                    copied_to_clipboard: copied,
                }),
                Err(e) => Err(format!(
                    "{e}. Dica: confirme se `antigravity` ou `agy` está no PATH ou configure um Comando Customizado."
                )),
            }
        }
        "vscode" => {
            let bin = first_available(&["code", "codium"]).unwrap_or_else(|| "code".to_string());
            let args: Vec<&str> = if !workdir.is_empty() {
                vec![workdir]
            } else {
                vec!["."]
            };
            spawn_detached(&bin, &args, workdir)?;
            Ok(IdeDispatchResult {
                success: true,
                summary: if copied {
                    format!("VS Code (`{bin}`) focado/aberto! Prompt copiado para colar (Ctrl+V).")
                } else {
                    format!("VS Code (`{bin}`) aberto.")
                },
                output: None,
                copied_to_clipboard: copied,
            })
        }
        "cursor" => {
            let bin = first_available(&["cursor"]).unwrap_or_else(|| "cursor".to_string());
            let args: Vec<&str> = if !workdir.is_empty() {
                vec![workdir]
            } else {
                vec!["."]
            };
            spawn_detached(&bin, &args, workdir)?;
            Ok(IdeDispatchResult {
                success: true,
                summary: if copied {
                    "Cursor aberto! Prompt copiado para a área de transferência (Ctrl+V).".into()
                } else {
                    "Cursor aberto.".into()
                },
                output: None,
                copied_to_clipboard: copied,
            })
        }
        "claude-cli" => {
            let output = run_cli_capture(
                "claude",
                &["-p".to_string(), prompt.to_string()],
                workdir,
            )
            .await?;
            Ok(IdeDispatchResult {
                success: true,
                summary: "Prompt executado no Claude Code CLI!".into(),
                output: Some(output),
                copied_to_clipboard: copied,
            })
        }
        "codex-cli" => {
            let output = run_cli_capture(
                "codex",
                &["exec".to_string(), prompt.to_string()],
                workdir,
            )
            .await?;
            Ok(IdeDispatchResult {
                success: true,
                summary: "Prompt executado no Codex CLI!".into(),
                output: Some(output),
                copied_to_clipboard: copied,
            })
        }
        "gemini-cli" => {
            let output = run_cli_capture(
                "gemini",
                &["-p".to_string(), prompt.to_string()],
                workdir,
            )
            .await?;
            Ok(IdeDispatchResult {
                success: true,
                summary: "Prompt executado no Gemini CLI!".into(),
                output: Some(output),
                copied_to_clipboard: copied,
            })
        }
        "custom-cli" => {
            let template = cfg.custom_command.trim();
            let (program, args) = split_command_template(template, prompt, workdir)?;
            let output = run_cli_capture(&program, &args, workdir).await?;

            Ok(IdeDispatchResult {
                success: true,
                summary: format!("Comando `{program}` executado com sucesso (sem shell)!"),
                output: Some(output),
                copied_to_clipboard: copied,
            })
        }
        other => Err(format!("Destino de IDE desconhecido: {other}")),
    }
}
