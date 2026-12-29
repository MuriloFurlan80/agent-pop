# Auditoria de Segurança, Privacidade e Checklist de Publicação em Lojas — Gem

> **Escopo da Auditoria:** Código-fonte Tauri v2 (`src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/default.json`, `src-tauri/src/{config,ide,audio,ai,lib}.rs`) e manifestos de empacotamento (`packaging/`).  
> **Público-alvo:** Engenheiros de Release, Mantenedores e Revisores de Lojas (AUR, APT, DNF/COPR, Snap Store, Winget/Microsoft Store).

---

## 1. Resumo Executivo da Auditoria de Segurança

A tabela abaixo consolida os achados concretos identificados no código atual, ordenados por severidade:

| ID | Severidade | Arquivo / Linha | Achado Concreto | Ação Recomendada |
| :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | **CRÍTICA** | `src-tauri/src/ide.rs:249-269` | **Injeção de Comando (RCE)** em `custom-cli`: usa `sh -c` / `cmd /C` substituindo apenas `"` por `\"` em `{prompt}` e interpolando `{projectDir}` sem sanitização. | Eliminar `sh -c` / `cmd /C`; passar prompt via `env`/`stdin` + tokenização `argv` (`shell-words`) e exigir confirmação explícita. |
| **SEC-02** | **CRÍTICA** | `src-tauri/tauri.conf.json:13,34` | **CSP desabilitada (`"csp": null`)** combinada com `"withGlobalTauri": true`. Qualquer XSS na WebView ganha acesso total aos comandos Tauri IPC (incluindo `dispatch_to_ide` e leitura de API keys). | Configurar política CSP restritiva e desabilitar `withGlobalTauri` (usar imports ES `@tauri-apps/api`). |
| **SEC-03** | **ALTA** | `src-tauri/src/config.rs:45,71,134-144` | **Chaves de API em texto plano** (`api_key`, `stt_api_key`) em `config.json`; janela TOCTOU antes do `chmod 0o600` no Unix; sem proteção DPAPI/ACL no Windows; chaves retornam ao frontend WebView. | Migrar segredos para o cofre do SO (`keyring`: Secret Service/`libsecret`/KWallet e Windows Credential Manager) e manter chaves apenas no backend Rust. |
| **SEC-04** | **ALTA** | `src-tauri/src/ai.rs:32,317,539`<br>`src-tauri/src/audio.rs:428` | **API Key do Gemini na Query String (`?key=...`)**: falhas HTTP do `reqwest` incluem a URL inteira na mensagem de erro, vazando a chave para a UI/logs/proxies. | Trocar `?key={api_key}` pelo cabeçalho HTTP `x-goog-api-key`. |
| **SEC-05** | **MÉDIA** | `src-tauri/src/ai.rs`<br>`src-tauri/src/audio.rs` | **Ausência de validação HTTPS** para `base_url` customizada: permite envio de chaves, voz e fotos via `http://` em texto claro para hosts remotos. | Exigir `https://` para qualquer host não-loopback (permitir `http://` somente em `127.0.0.1` / `localhost` / `[::1]`). |
| **SEC-06** | **MÉDIA** | `src-tauri/src/audio.rs:152-288,489` | **Ciclo de vida e hardening de áudio:** captura em RAM é excelente (zero arquivos em disco), mas faltam `zeroize` do buffer PCM/WAV, `Drop` para encerrar `pw-record`/`arecord`/`ffmpeg` se o app fechar gravando, boundary multipart aleatório e validação de `device_id`/`model`. | Zerar buffers em memória após envio, implementar `Drop` em `RecordingSession`, usar `reqwest::multipart` e validar parâmetros. |
| **SEC-07** | **MÉDIA** | `src-tauri/capabilities/default.json:22` | **Permissão `opener:default` ampla:** pode abrir URLs ou esquemas não previstos caso acionada indevidamente. | Restringir escopo do plugin `opener` exclusivamente para URLs `https://` necessárias. |
| **SEC-08** | **MÉDIA** | `src-tauri/src/lib.rs:124-189`<br>`packaging/linux/configure-kde-always-on-top.sh` | **Compatibilidade Wayland / Sandboxes (Snap Strict / Flatpak):** `global-shortcut` e `always-on-top` não funcionam nativamente sem Portais; script KWin edita `~/.config/kwinrulesrc` (bloqueado em sandboxes); execução direta de IDEs do host é bloqueada em Snap `strict`. | Adotar XDG Desktop Portals (`GlobalShortcuts`), documentar modo de integração em Snap `strict` (clipboard / URI / daemon local) e manter script KWin estritamente opcional. |
| **SEC-09** | **BAIXA** | Raiz do repositório | **Falta de metadados obrigatórios de loja:** ausência de arquivo `LICENSE` (MIT), `PRIVACY.md` (Política de Privacidade) e `com.gem.companion.metainfo.xml` (AppStream). | Criar `LICENSE`, `PRIVACY.md` e AppStream XML antes de submeter para AUR, COPR, Snap Store e Microsoft Store. |

---

## 2. Análise Detalhada dos Achados e Correções Recomendadas

### 2.1. SEC-01 — Injeção de Comandos em `custom-cli` (`src-tauri/src/ide.rs:249-269`)

**O que existe hoje:**
```rust
let safe_prompt = prompt.replace('"', "\\\"");
let filled = template
    .replace("{prompt}", &safe_prompt)
    .replace("{projectDir}", workdir);

// Linux/macOS: sh -c <filled>
// Windows:     cmd /C <filled>
```

**Por que é crítico:**
Escapar apenas `"` **não neutraliza** metacaracteres de shell. Se `prompt` contiver `$(comando)`, crases `` `comando` ``, `;`, `&&`, `|` ou quebras de linha (por exemplo, via **Prompt Injection** embutido em uma resposta de IA ou transcrição de voz), o sistema executará comandos arbitrários com as permissões do usuário. No Windows (`cmd /C`), `&`, `|`, `%VAR%` e `^` produzem o mesmo risco. O campo `{projectDir}` também é inserido sem validação.

**Correção recomendada:**
1. **Nunca invoque `sh -c` ou `cmd /C` com entrada interpolada.**
2. Faça o parse do template de comando em `(binario, argumentos)` usando a crate `shell-words` (sem shell intermediário), substituindo `{prompt}` e `{projectDir}` **após** a tokenização em elementos individuais do `Vec<String>`.
3. Alternativamente (ainda mais seguro), passe o prompt via variável de ambiente (`cmd.env("GEM_PROMPT", prompt)`) ou `stdin` (`Stdio::piped()`).
4. Exiba um diálogo de confirmação visual com prévia do comando antes de executar `custom-cli` (especialmente se `auto_dispatch` estiver ativo).
5. Nos demais alvos (`claude-cli`, `codex-cli`, `gemini-cli`), o código atual já passa `prompt` diretamente via `Command::new(bin).args(...)` sem shell — **esse padrão é seguro e deve ser mantido**.

---

### 2.2. SEC-02 — Content Security Policy (`csp: null`) e `withGlobalTauri` (`src-tauri/tauri.conf.json`)

**O que existe hoje:**
- `"withGlobalTauri": true` (linha 13)
- `"csp": null` (linha 34)

**Risco:**
Sem CSP, qualquer script injetado (XSS por renderização de resposta da IA, SVG/HTML em avatar, ou dependência npm comprometida) pode exfiltrar dados para servidores externos e chamar `window.__TAURI__.core.invoke("dispatch_to_ide", ...)` diretamente.

**Correção recomendada em `src-tauri/tauri.conf.json`:**
- Definir `"withGlobalTauri": false` (o frontend já importa `@tauri-apps/api` como módulo ES).
- Configurar uma CSP compatível com React + Three.js (WebGL) + pré-visualização de avatares em `data:`/`blob:`:

```json
"security": {
  "csp": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
}
```
> **Nota:** Como todas as chamadas HTTP para Gemini, OpenAI, Anthropic e Ollama são feitas pelo **backend Rust** (`reqwest`), o WebView **não precisa** de `connect-src` para a internet externa! Isso cria uma barreira excelente contra exfiltração via XSS.

---

### 2.3. SEC-03 — Proteção de Chaves de API (`src-tauri/src/config.rs`)

**O que existe hoje:**
- `ai.apiKey` e `audio.sttApiKey` são salvas em texto claro em `~/.config/gem-companion/config.json` (Linux) e `%APPDATA%\gem-companion\config.json` (Windows).
- No Unix, `fs::write(&path, json)` grava o arquivo primeiro com a `umask` padrão (frequentemente `0644`, legível por outros usuários) e só depois aplica `chmod 0o600` (janela TOCTOU). A pasta `gem-companion/` também fica com `0755`.
- No Windows, o arquivo não possui criptografia DPAPI nem ACL restrita.
- O comando `load_app_config` retorna a chave inteira para o JavaScript da WebView.

**Correção recomendada (Arquitetura Segura de Credenciais):**
1. **Cofre Nativo do Sistema Operacional (`keyring` crate no Rust):**
   - **Linux:** Secret Service D-Bus (`libsecret` / GNOME Keyring / KDE KWallet). No Snap, adicionar o plug `password-manager-service`.
   - **Windows:** Windows Credential Manager (protegido via DPAPI por usuário).
   - **macOS (futuro):** Apple Keychain.
   - Armazenar em `config.json` apenas metadados não sensíveis (`provider`, `model`, `baseUrl`, `avatar`, etc.).
2. **Fallback seguro caso o daemon de Keyring não esteja disponível (ex.: ambientes Linux mínimos / WM sem Secret Service):**
   - Criar pasta com permissão `0o700` e arquivo de forma atômica via `std::os::unix::fs::OpenOptionsExt::mode(0o600)` antes de gravar qualquer byte.
   - Avisar claramente o usuário na UI que o Keyring do sistema não foi detectado.
3. **Nunca enviar chaves em texto plano ao frontend:**
   - Expor apenas `hasApiKey: bool` e um sufixo mascarado (ex.: `•••••a9F2`), gravando novas chaves por um comando dedicado `set_provider_api_key(provider, key)`.

---

### 2.4. SEC-04 e SEC-05 — Segurança de Rede e APIs de IA (`ai.rs` e `audio.rs`)

1. **Mover chave do Gemini da URL para Header HTTP:**
   - **Atual (inseguro):** `format!("{base}/models/{model}:generateContent?key={api_key}")`
   - **Correto:** enviar `client.post(&url).header("x-goog-api-key", api_key)` sem `?key=` na URL.
   - Evita vazamento da chave em erros do `reqwest`, logs de proxy corporativo e histórico de rede.
2. **Validar protocolo HTTPS em `base_url`:**
   - Bloquear `http://` sempre que o host **não** for `localhost`, `127.0.0.1` ou `[::1]`.
   - Usar `reqwest` com `rustls-tls` (já está ativo em `Cargo.toml` — excelente escolha pois evita dependência frágil de OpenSSL do sistema e impõe TLS moderno!).

---

### 2.5. SEC-06 — Privacidade de Áudio (RAM vs. Disco) (`src-tauri/src/audio.rs`)

**Pontos positivos já presentes no código:**
- A captura (`pw-record`, `arecord` ou `ffmpeg`) é feita via `stdout` em pipe diretamente para um `Vec<u8>` na memória RAM.
- Existe limite máximo de **90 segundos (~2,88 MB)** para evitar esgotamento de memória.
- **Nenhum arquivo `.wav` ou `.pcm` é gravado em disco temporário (`/tmp`)**, evitando vazamento residual em SSDs/backups.

**Melhorias obrigatórias para auditoria de privacidade e lojas:**
1. **Zerar memória após transcrição:** usar a crate `zeroize` nos buffers `pcm` e `wav` logo após o envio HTTP/erro para que amostras de voz não permaneçam no heap liberado.
2. **Garantir encerramento do microfone (`Drop`):** implementar `Drop` para `RecordingSession` matando o processo filho (`pw-record`/`arecord`/`ffmpeg`) caso a janela ou app feche abruptamente durante uma gravação, evitando processo órfão mantendo o microfone aberto.
3. **Consentimento explícito e indicador visual:**
   - Sempre exibir indicador visual claro de "Microfone Ativo / Gravando" enquanto o pipe de áudio estiver aberto.
   - Informar ao usuário, na primeira ativação, para qual provedor o áudio será enviado (ex.: Google Gemini ou OpenAI Whisper) e oferecer opção de transcrição 100% local (ex.: servidor Whisper local compatível com OpenAI em `http://127.0.0.1`).
4. **Hardening de parâmetros:**
   - Substituir o boundary fixo `"----GemAudioBoundary987654321"` pelo recurso `multipart` nativo do `reqwest` (ou boundary aleatório) e rejeitar caracteres `\r` ou `\n` em `model`.
   - Validar `device_id` (Windows `ffmpeg` / Linux `pw-record`) contra argumentos malformados.

---

### 2.6. SEC-07 e SEC-08 — Capabilities, Wayland Portals e Sandboxing

1. **Capabilities (`src-tauri/capabilities/default.json`):**
   - Trocar `"opener:default"` por escopo restrito (`opener:allow-open-url` com lista explícita de domínios `https://` permitidos, como documentação/repositório oficial), impedindo abertura arbitrária de caminhos locais (`file://`) ou executáveis.
2. **Wayland e XDG Desktop Portals:**
   - Atalhos globais no Wayland não funcionam via hooks X11; devem evoluir para o portal `org.freedesktop.portal.GlobalShortcuts` (ou manter a orientação oficial de vincular `gem-companion --toggle` nas configurações do compositor).
   - O modelo de segurança do Wayland proíbe janelas comuns de se forçarem permanentemente acima de outras (`always-on-top`) sem consentimento do compositor. O script `packaging/linux/configure-kde-always-on-top.sh` funciona em instalações nativas (`.deb`, `.rpm`, Arch), mas **não funciona dentro de Snap `strict` nem Flatpak** porque modifica `~/.config/kwinrulesrc`. Ele deve permanecer estritamente opt-in para instalações nativas.
3. **Snap Confinement (`strict`) vs. Ponte de IDE:**
   - Em um pacote Snap com `confinement: strict`, o aplicativo roda isolado do sistema de arquivos raiz do host e **não consegue executar diretamente** `/usr/bin/code`, `cursor`, `antigravity` ou `claude`.
   - **Opções recomendadas para Snap Store:**
     - **Recomendada (mantém `strict` e aprovação rápida):** usar a área de transferência (`arboard`), abertura via XDG Portal (`xdg-open` / URIs registradas como `vscode://`), ou um utilitário ponte local opcional executado fora do Snap.
     - **Não recomendada sem forte justificativa:** solicitar `confinement: classic` à Canonical (processo rigoroso de revisão manual reservado quase exclusivamente a IDEs, editores de texto e compiladores).

---

## 3. Mapa de Privacidade de Dados (LGPD / GDPR / Lojas)

Para publicar na Snap Store, Microsoft Store e repositórios públicos, mantenha uma página/arquivo `PRIVACY.md` respondendo claramente:

| Dado | Onde fica armazenado? | Sai da máquina do usuário? | Observação |
| :--- | :--- | :--- | :--- |
| **Configurações do App e DNA do Avatar** | Local (`config.json`) | Não | Permanece exclusivamente no dispositivo do usuário. |
| **Chaves de API (IA e STT)** | Local (migrar para OS Keyring) | Somente ao provedor escolhido via HTTPS | Nunca enviadas para servidores do Gem (não há backend próprio). |
| **Mensagens do Chat** | Memória da sessão | Sim, apenas para o provedor de IA configurado (ou 100% local com Ollama) | Sujeito à política de privacidade do provedor escolhido pelo usuário. |
| **Imagem de Referência do Avatar** | Local (`data URL` se salva no DNA) | Somente se o usuário acionar modelagem/geração por IA na nuvem | Extração local de paleta/silhueta não envia imagem para a rede. |
| **Áudio do Microfone** | **Apenas RAM** (máx. 90s, sem disco) | Sim, apenas para o provedor STT configurado (Gemini/Whisper) quando o usuário grava | Pode ser 100% local usando endpoint Whisper local em `127.0.0.1`. |
| **Telemetria / Analytics** | Nenhum | **Não existe telemetria** | O Gem não coleta analytics, crash reports automáticos nem rastreamento. |

---

## 4. Checklist de Validação Passo a Passo por Loja / Distribuição

### 4.1. Pacman / AUR (Arch Linux, CachyOS, Manjaro)
Arquivo: `packaging/arch/PKGBUILD`

- [ ] Adicionar arquivo `LICENSE` (texto integral da licença MIT) na raiz do repositório e criar tag versionada (ex.: `v0.1.0`).
- [ ] Atualizar `url=` no `PKGBUILD` com a URL pública definitiva do repositório GitHub.
- [ ] Substituir o placeholder de `sha256sums` pelo hash real da tarball da tag usando `updpkgsums` (**nunca** publicar `'SKIP'` em pacote estável).
- [ ] Conferir `depends` (`webkit2gtk-4.1`, `gtk3`, `libayatana-appindicator`, `hicolor-icon-theme`) e `optdepends` (`pipewire`, `libpulse`, `alsa-utils`, `libsecret`).
- [ ] Compilar em chroot limpo (`extra-x86_64-build` do pacote `devtools`) para garantir ausência de dependências implícitas.
- [ ] Validar com `namcap PKGBUILD` e `namcap gem-companion-*.pkg.tar.zst` (corrigir todos os erros `E:` e revisar avisos `W:`).
- [ ] Gerar `.SRCINFO` atualizado (`makepkg --printsrcinfo > .SRCINFO`) e verificar que `pkgver`/`pkgrel` batem exatamente com `PKGBUILD`.
- [ ] Testar instalação limpa (`sudo pacman -U gem-companion-*.pkg.tar.zst`), abertura via menu (`.desktop`), ícone na bandeja, microfone e desinstalação (`sudo pacman -Rns gem-companion`).

### 4.2. APT / Debian & Ubuntu (`.deb`, Repositório Assinado e PPA)
Guia: `packaging/debian/control.notes.md`

- [ ] Garantir dependências corretas em `tauri.conf.json` e `control`: `libwebkit2gtk-4.1-0`, `libgtk-3-0`, `libayatana-appindicator3-1`, além de `Recommends` de áudio (`pipewire-bin`, `pulseaudio-utils`, `alsa-utils`).
- [ ] Testar build no **Ubuntu 24.04 LTS (`noble`)** e validar instalação também em **Debian 12 (`bookworm`)** e **Ubuntu 24.04**.
- [ ] Auditar o pacote com `lintian --display-info --pedantic gem-companion_*.deb`.
- [ ] Validar `packaging/linux/gem-companion.desktop` com `desktop-file-validate`.
- [ ] Gerar chave GPG dedicada para releases e assinar o `.deb` (`dpkg-sig`) e o repositório APT (`reprepro` gerando `InRelease` + `Release.gpg`).
- [ ] Publicar instruções de instalação usando exclusivamente o formato **DEB822 (`.sources`) + `Signed-By: /usr/share/keyrings/gem-companion.gpg`** (nunca usar `apt-key`).
- [ ] Verificar instalação limpa em container/VM (`docker run --rm -it ubuntu:24.04`) sem erros de dependências quebradas (`apt --fix-broken`).

### 4.3. DNF / Fedora & Fedora COPR (`.rpm`)
Arquivo: `packaging/fedora/gem-companion.spec`

- [ ] Atualizar `URL:` no `.spec` e descomentar `%license LICENSE` assim que o arquivo `LICENSE` existir na raiz do repositório.
- [ ] Validar `.spec` e `.rpm` gerados com `rpmlint packaging/fedora/gem-companion.spec ~/rpmbuild/RPMS/*/*.rpm` (zero erros críticos).
- [ ] Testar build isolado com `mock -r fedora-41-x86_64 --rebuild gem-companion-*.src.rpm` (ou Fedora 40/42).
- [ ] Confirmar que `webkit2gtk4.1`, `gtk3`, `libayatana-appindicator-gtk3` estão em `Requires` e `pipewire-utils` / `pulseaudio-utils` em `Recommends`.
- [ ] No **Fedora COPR**: habilitar chroots alvo (`fedora-40-x86_64`, `fedora-41-x86_64`, `fedora-42-x86_64`, `aarch64`) e configurar Webhook/SCM para rebuild automático a cada tag `v*`.
- [ ] Se mirar os repositórios oficiais do Fedora (Koji) no futuro: empacotar dependências vendored (`cargo vendor` + cache offline do npm) para build 100% sem rede.
- [ ] Testar em sessão Fedora Wayland (GNOME e KDE Plasma): renderização WebGL, bandeja do sistema, microfone (`pw-record`) e remoção limpa via `sudo dnf remove gem-companion`.

### 4.4. Snap Store (Ubuntu Software — `core24` Strict)
Arquivo: `packaging/snap/snapcraft.yaml`

- [ ] Confirmar `base: core24`, `confinement: strict` e `grade: stable`.
- [ ] Revisar plugs mínimos (`desktop`, `desktop-legacy`, `wayland`, `x11`, `opengl`, `network`, `audio-record`, `home`) — não adicionar plugs desnecessários (como `system-observe` ou `network-control`).
- [ ] Construir pacote limpo via LXD (`snapcraft pack --use-lxd`) e instalar localmente com `sudo snap install --dangerous gem-companion_*.snap`.
- [ ] Testar permissões em tempo real com `snappy-debug` em outro terminal (`sudo snappy-debug`) para detectar qualquer negação AppArmor/seccomp inesperada.
- [ ] Testar conexão do plug de microfone: `sudo snap connect gem-companion:audio-record` e validar captura de áudio (`pw-record` / `pactl` / `arecord`).
- [ ] Registrar o nome `gem-companion` no [Snapcraft Dashboard](https://snapcraft.io/), preencher título, resumo, descrição, capturas de tela (16:9), ícone 256×256+, categoria e link da Política de Privacidade (`PRIVACY.md`).
- [ ] Publicar primeiro no canal `edge`/`candidate`, validar em Ubuntu 24.04 LTS limpo (Wayland e X11) e só então promover para `stable`.
- [ ] Se desejar auto-conexão de `audio-record` ou `password-manager-service`, abrir pedido fundamentado na categoria *store-requests* em `forum.snapcraft.io`.

### 4.5. Windows (Winget, Microsoft Store e SmartScreen)
Workflow: `.github/workflows/release.yml`

- [ ] **Corrigir SEC-01, SEC-02, SEC-03 e SEC-04 antes de distribuir binários públicos.**
- [ ] **Assinatura de Código Authenticode (Obrigatória contra SmartScreen):**
  - Configurar certificado Code Signing (EV ou **Azure Trusted Signing**) no CI para assinar tanto `gem-companion.exe` quanto os instaladores `.msi` e NSIS `.exe` com carimbo de tempo RFC 3161 (`signtool.exe` / configuração `bundle.windows` no `tauri.conf.json`).
  - Sem assinatura Authenticode, o Windows Defender SmartScreen exibirá tela vermelha/azul bloqueando a maioria dos usuários.
- [ ] **Validação do WebView2 e Áudio no Windows:**
  - Confirmar comportamento de `webviewInstallMode: downloadBootstrapper` em Windows 10 limpo sem WebView2 pré-instalado.
  - Atenção ao `src-tauri/src/audio.rs:152-176`: atualmente o Windows depende de `ffmpeg` no `PATH` para gravação nativa! Antes de publicar na Microsoft Store / Winget, considerar captura nativa via crate Rust (`cpal` / WASAPI) para eliminar a dependência externa de `ffmpeg`.
- [ ] **Publicação no Winget (`microsoft/winget-pkgs`):**
  - Publicar GitHub Release estável com `.msi` ou `.exe` e `SHA256SUMS.txt`.
  - Gerar manifesto Winget (`wingetcreate new <URL_DO_INSTALADOR>`) com `InstallerType: wix` (MSI) ou `nullsoft` (NSIS), `Silent` switches (`/quiet` ou `/S`), `Publisher`, `License: MIT` e `InstallerSha256`.
  - Validar localmente com `winget validate --manifest <pasta>` e `winget install --manifest <pasta>`, e abrir PR em `microsoft/winget-pkgs`.
- [ ] **Publicação na Microsoft Store (Partner Center):**
  - Empacotar como **MSIX** (ou submeter Win32 tradicional via Partner Center com instalador assinado).
  - Declarar explicitamente a capacidade de **Microfone** (`microphone`) e linkar a Política de Privacidade (`PRIVACY.md`).
  - Rodar **Windows App Certification Kit (WACK)** sem falhas antes da submissão.
  - Escanear os artefatos finais no VirusTotal / Microsoft Defender Submission Portal para prevenir falsos positivos de antivírus em binários Rust recém-compilados.

---

## 5. Plano de Ação Priorizado Antes da Release `v1.0.0`

1. **Bloqueadores de Segurança (Fazer primeiro):**
   - [ ] Eliminar `sh -c` / `cmd /C` em `src-tauri/src/ide.rs` (**SEC-01**).
   - [ ] Ativar CSP restritiva e definir `"withGlobalTauri": false` em `src-tauri/tauri.conf.json` (**SEC-02**).
   - [ ] Migrar `api_key` e `stt_api_key` para o cofre do SO via `keyring` (**SEC-03**).
   - [ ] Mover API key do Gemini de `?key=` para header `x-goog-api-key` (**SEC-04**).
   - [ ] Enforçar `https://` em `base_url` remota (**SEC-05**) e `zeroize` + `Drop` em `audio.rs` (**SEC-06**).
2. **Conformidade de Lojas e Legalidade:**
   - [ ] Adicionar `LICENSE` (MIT), `PRIVACY.md` e AppStream XML (`com.gem.companion.metainfo.xml`) (**SEC-09**).
   - [ ] Restringir escopo de `opener` em `src-tauri/capabilities/default.json` (**SEC-07**).
   - [ ] Substituir `ffmpeg` no Windows por captura nativa WASAPI (`cpal`) para instalação zero-dependência.
3. **Automação e Assinatura de Releases:**
   - [ ] Configurar secrets no GitHub Actions (`SNAPCRAFT_STORE_CREDENTIALS`, `GPG_PRIVATE_KEY`, `GPG_PASSPHRASE` e certificado Authenticode Windows).
   - [ ] Testar pipeline completo `.github/workflows/release.yml` com uma tag de pré-lançamento (`v0.1.0-rc.1`).
