# Guia de Empacotamento Debian / Ubuntu (APT, `.deb`, Repositório Assinado e PPA)

Este guia descreve as dependências oficiais, o processo de assinatura GPG e as opções de distribuição do **Gem (`gem-companion`)** para **Debian 12/13** e **Ubuntu 22.04/24.04+**.

---

## 1. Metadados `DEBIAN/control` de Referência

O Tauri v2 gera o `.deb` automaticamente a partir de `src-tauri/tauri.conf.json`, mas para repositórios APT profissionais e PPAs, os campos abaixo devem estar alinhados:

```control
Package: gem-companion
Version: 0.1.0-1
Architecture: amd64
Maintainer: Murilo <maintainer@example.com>
Section: utils
Priority: optional
Homepage: https://github.com/OWNER/gem-companion
Depends: libwebkit2gtk-4.1-0, libgtk-3-0 | libgtk-3-0t64, libayatana-appindicator3-1, libc6 (>= 2.35)
Recommends: pipewire-bin, pulseaudio-utils, alsa-utils
Suggests: libsecret-1-0, gnome-keyring
Description: Gem — Assistente virtual 3D Pop multi-IA com ponte para IDEs
 Companheiro virtual flutuante estilo Pop/Chibi em 3D (Three.js)
 construído com Tauri v2 (Rust + React/TypeScript).
 Suporta Gemini, OpenAI, Claude, Ollama local, transcrição de voz em RAM
 e integração de produtividade com IDEs e agentes CLI.
```

### Notas sobre Dependências entre Versões (Debian/Ubuntu)
- **Ubuntu 24.04 (`noble`) e Debian 13 (`trixie`) — Transição `t64`:** o pacote `libgtk-3-0t64` fornece `Provides: libgtk-3-0`, portanto declarar `libgtk-3-0` (ou `libgtk-3-0 | libgtk-3-0t64`) mantém compatibilidade com Bookworm e Noble.
- **Ubuntu 22.04 (`jammy`):** não possui `libwebkit2gtk-4.1-0` nos repositórios padrão (usa 4.0). O alvo recomendado para pacotes oficiais `.deb` é **Ubuntu 24.04 LTS+** e **Debian 12 (Bookworm)+**.
- **Captura de Áudio (`Recommends`):**
  - `pipewire-bin`: fornece `pw-record` (captura principal).
  - `pulseaudio-utils`: fornece `pactl` (listagem de microfones).
  - `alsa-utils`: fornece `arecord` (fallback).

---

## 2. Build e Validação Local do `.deb`

```bash
# Instalar dependências de compilação no Ubuntu 24.04 / Debian 12+
sudo apt update
sudo apt install -y \
  build-essential curl wget file pkg-config libssl-dev \
  libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf lintian dpkg-sig

# Compilar apenas o bundle .deb
npm ci
npm run tauri build -- --bundles deb
```

### Inspeção e Qualidade (`dpkg-deb` + `lintian`)
```bash
DEB_FILE=$(ls src-tauri/target/release/bundle/deb/gem-companion_*.deb | head -n1)

# Verificar metadados e dependências
dpkg-deb -I "$DEB_FILE"

# Verificar arquivos instalados e permissões
dpkg-deb -c "$DEB_FILE"

# Rodar auditoria Debian Policy
lintian --display-info --pedantic "$DEB_FILE"
```

---

## 3. Geração de Chave GPG para Assinatura de Release

Crie uma chave GPG dedicada exclusivamente à assinatura de pacotes (nunca use sua chave pessoal sem subchave separada):

```bash
# Criar chave RSA 4096 bits (ou Ed25519) com validade definida (ex.: 2 anos)
gpg --full-generate-key

# Listar o Key ID / Fingerprint
gpg --list-secret-keys --keyid-format=long

# Exportar chave pública em formato ASCII-armored (para os usuários)
gpg --armor --export <KEY_ID> > gem-companion-archive-keyring.asc

# Converter para formato binário .gpg (padrão moderno /usr/share/keyrings/)
gpg --dearmor < gem-companion-archive-keyring.asc > gem-companion.gpg
```

---

## 4. Assinatura Individual do `.deb` (`dpkg-sig`)

Para downloads diretos do `.deb` via GitHub Releases:

```bash
# Assinar o arquivo .deb embutindo assinatura GPG
dpkg-sig -k <KEY_ID> --sign builder "$DEB_FILE"

# Verificar assinatura
dpkg-sig --verify "$DEB_FILE"
```

> **Dica:** mantenha também um arquivo `SHA256SUMS.txt` assinado (`gpg --clearsign SHA256SUMS.txt`) para conferência rápida por usuários e scripts de automação.

---

## 5. Publicação de Repositório APT Próprio Assinado (`reprepro`)

Hospedar seu próprio repositório APT estático (em **GitHub Pages**, **Cloudflare R2** ou **S3 + CDN**) é a forma mais rápida e confiável de oferecer `sudo apt install gem-companion` com atualizações automáticas via `apt upgrade`.

### 5.1. Estrutura do Repositório

```bash
mkdir -p apt-repo/conf
```

Crie `apt-repo/conf/distributions`:

```text
Origin: Gem Companion
Label: Gem Companion APT Repository
Codename: stable
Architectures: amd64
Components: main
Description: Repositório oficial APT do Gem (Assistente Virtual 3D Pop multi-IA)
SignWith: <KEY_ID>
```

Crie `apt-repo/conf/options`:

```text
verbose
basedir .
ask-passphrase
```

### 5.2. Importação e Assinatura Automática

```bash
# Importar o novo pacote .deb (gera Packages, Release, Release.gpg e InRelease)
reprepro -b apt-repo includedeb stable "$DEB_FILE"

# Copiar a chave pública para a raiz do repositório
cp gem-companion-archive-keyring.asc apt-repo/gem-companion.asc
```

Publique as pastas `apt-repo/dists/`, `apt-repo/pool/` e `apt-repo/gem-companion.asc` no seu servidor HTTPS.

### 5.3. Instalação pelo Usuário Final (Formato Moderno DEB822 — sem `apt-key`)

> **Atenção:** `apt-key` foi removido/depreciado no Debian 12+ e Ubuntu 24.04+. Use sempre `signed-by` em `/usr/share/keyrings/`.

```bash
# 1. Instalar a chave pública oficial
curl -fsSL https://SEU-DOMINIO/apt/gem-companion.asc \
  | sudo gpg --dearmor -o /usr/share/keyrings/gem-companion.gpg

# 2. Adicionar o repositório no formato DEB822
sudo tee /etc/apt/sources.list.d/gem-companion.sources > /dev/null <<'EOF'
Types: deb
URIs: https://SEU-DOMINIO/apt
Suites: stable
Components: main
Signed-By: /usr/share/keyrings/gem-companion.gpg
EOF

# 3. Atualizar índice e instalar
sudo apt update
sudo apt install gem-companion
```

---

## 6. Publicação via Ubuntu PPA (Launchpad)

Caso deseje distribuir por um PPA oficial (`ppa:seu-usuario/gem-companion`):

1. Crie conta no [Launchpad](https://launchpad.net/), cadastre sua chave GPG pública e assine o *Ubuntu Code of Conduct*.
2. **Restrição importante dos builders do Launchpad:** o ambiente de build não possui acesso à internet. Portanto, um pacote fonte (`debian/`) para PPA precisa incluir:
   - Dependências Rust empacotadas via `cargo vendor` (e `.cargo/config.toml` apontando para `vendor/`).
   - Cache offline de módulos Node (`npm ci --offline`) ou pré-build de assets reproduzíveis em `debian/rules`.
3. Gere o pacote fonte assinado e envie via `dput`:

```bash
# Gerar pacote fonte assinado (.dsc, .tar.xz, .changes)
dpkg-buildpackage -S -sa -k<KEY_ID>

# Enviar para o PPA (ex.: Ubuntu 24.04 noble)
dput ppa:seu-usuario/gem-companion ../gem-companion_0.1.0-1_source.changes
```

> **Recomendação prática:** para projetos Tauri v2 (Rust + Node), iniciar com **Repositório APT Assinado via `reprepro` + CI/CD (GitHub Actions)** e **Snap Store** oferece manutenção muito mais simples e confiável do que manter tarballs vendored no PPA.
