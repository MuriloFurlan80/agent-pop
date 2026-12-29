# Agent Pop

Companheiro virtual flutuante estilo Funko Pop / Chibi (3D Three.js + Avatar 2.5D a partir de imagem) construído com **Tauri v2 (Rust + React/TypeScript)** para **Linux (Arch/CachyOS, Debian/Ubuntu, Fedora, Snap)** e **Windows**, sob licença **MIT**.

## Recursos

- **Padrão Universal `GEM-POP-v1` ([docs/GEM_POP_SPEC_V1.md](docs/GEM_POP_SPEC_V1.md)):** converta qualquer personagem — inclusive criaturas quadrúpedes/aladas (como Patamon), personagens de anime ou mascotes — mantendo fielmente espécie e anatomia. Suporta **Pose Única** e **Folha 2×2 (4 expressões vivas: Ocioso, Ouvindo, Pensando, Falando)** com detecção automática, recorte de fundo sólido e alinhamento de base.
- **Prioridade Antigravity + Multi-IA:** detecta automaticamente o **Antigravity** instalado/ativo como destino prioritário e suporta **Google Gemini**, **OpenAI (GPT/Codex)**, **Anthropic (Claude)**, **Ollama (local)** e endpoints **OpenAI-compatible**, além de CLIs (`claude`, `codex`, `gemini`, `vscode`, `cursor`).
- **Interface discreta e focada:** inicia apenas com o mascote flutuante sempre no topo (*always-on-top*), botão explícito **Minimizar (`—`)**, coluna lateral direita com **Configurações (⚙️)** e **Bolinha de Voz (🎤)** dedicada (avisa automaticamente se nenhuma API estiver conectada).
- **Microfone nativo (Linux PipeWire/ALSA):** seletor de microfone, medidor de volume ao vivo (VU meter) e transcrição de voz via Gemini Áudio ou Whisper API (áudio mantido apenas em RAM e zerado após transcrição).
- **Segurança & Auditoria ([docs/SEGURANCA_E_LOJAS.md](docs/SEGURANCA_E_LOJAS.md)):** CSP estrita, `withGlobalTauri: false`, chave Gemini enviada via header `x-goog-api-key`, bloqueio de HTTP externo não-local, execução de CLI sem shell intermediário e `config.json` com permissão atômica `0600`.

## Como rodar localmente

```bash
npm install
npm run tauri dev
```

## Empacotamento Multiplataforma

- **Arch / CachyOS (Pacman / AUR):** `packaging/arch/PKGBUILD`
- **Debian / Ubuntu (APT / `.deb`):** `npm run tauri build` + `packaging/debian/control.notes.md`
- **Fedora (DNF / `.rpm`):** `packaging/fedora/agent-pop.spec`
- **Ubuntu Store (Snap `core24` strict):** `packaging/snap/snapcraft.yaml`
- **Windows (`.exe` NSIS / `.msi`):** `npm run tauri build` no Windows ou via `.github/workflows/release.yml`

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE).
