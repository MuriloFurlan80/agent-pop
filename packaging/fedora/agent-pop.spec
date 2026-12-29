# Spec file RPM para Fedora (DNF) e Fedora COPR
#
# Build local de teste:
#   mkdir -p ~/rpmbuild/{BUILD,RPMS,SOURCES,SPECS,SRPMS}
#   git archive --format=tar.gz --prefix=agent-pop-0.1.0/ HEAD \
#     -o ~/rpmbuild/SOURCES/agent-pop-0.1.0.tar.gz
#   cp packaging/fedora/agent-pop.spec ~/rpmbuild/SPECS/
#   rpmbuild -ba ~/rpmbuild/SPECS/agent-pop.spec
#
# Nota para Fedora COPR / Mock:
#   - No COPR, habilite "Enable internet access during builds" OU gere tarballs
#     vendored (`cargo vendor` + cache offline do npm) para builds 100% offline
#     (obrigatório para inclusão futura nos repositórios oficiais do Fedora / Koji).

Name:           agent-pop
Version:        0.1.0
Release:        1%{?dist}
Summary:        Gem — Assistente virtual 3D Pop multi-IA com ponte para IDEs

License:        MIT
# Substitua pela URL pública oficial do repositório antes de publicar no COPR
URL:            https://github.com/OWNER/agent-pop
Source0:        %{url}/archive/refs/tags/v%{version}.tar.gz#/%{name}-%{version}.tar.gz

ExclusiveArch:  x86_64 aarch64

BuildRequires:  cargo
BuildRequires:  rust >= 1.77
BuildRequires:  nodejs >= 20
BuildRequires:  npm
BuildRequires:  pkgconfig(webkit2gtk-4.1)
BuildRequires:  pkgconfig(gtk+-3.0)
BuildRequires:  libayatana-appindicator-gtk3-devel
BuildRequires:  openssl-devel
BuildRequires:  desktop-file-utils

Requires:       webkit2gtk4.1
Requires:       gtk3
Requires:       libayatana-appindicator-gtk3
Requires:       hicolor-icon-theme

# Captura de áudio nativa no Fedora (PipeWire `pw-record` + `pactl` + fallback ALSA)
Recommends:     pipewire-utils
Recommends:     pulseaudio-utils
Suggests:       alsa-utils

# Mantém tabelas de linha para geração limpa do pacote debuginfo no Fedora
%global _dwz_low_mem_die_limit 0

%description
Gem é um companheiro virtual flutuante estilo Funko Pop / Chibi em 3D (Three.js)
construído com Tauri v2 (Rust + React/TypeScript).

Oferece suporte multi-IA (Google Gemini, OpenAI, Anthropic Claude, Ollama local
e provedores compatíveis com OpenAI), transcrição de voz em memória sem gravação
temporária em disco e ponte de produtividade para IDEs e agentes CLI.

%prep
%autosetup -n %{name}-%{version}

%build
export CARGO_PROFILE_RELEASE_STRIP=false
export CARGO_PROFILE_RELEASE_DEBUG=line-tables-only

npm ci
npm run tauri build -- --no-bundle

%install
# Binário principal
install -Dm0755 src-tauri/target/release/%{name} \
    %{buildroot}%{_bindir}/%{name}

# Entrada de menu Desktop
install -Dm0644 packaging/linux/%{name}.desktop \
    %{buildroot}%{_datadir}/applications/%{name}.desktop

# Ícones hicolor em múltiplas resoluções
install -Dm0644 src-tauri/icons/32x32.png \
    %{buildroot}%{_datadir}/icons/hicolor/32x32/apps/%{name}.png
install -Dm0644 src-tauri/icons/128x128.png \
    %{buildroot}%{_datadir}/icons/hicolor/128x128/apps/%{name}.png
install -Dm0644 src-tauri/icons/128x128@2x.png \
    %{buildroot}%{_datadir}/icons/hicolor/256x256/apps/%{name}.png

# Script auxiliar opcional para regra KWin (KDE Plasma 6)
install -Dm0755 packaging/linux/configure-kde-always-on-top.sh \
    %{buildroot}%{_datadir}/%{name}/configure-kde-always-on-top.sh

%check
desktop-file-validate %{buildroot}%{_datadir}/applications/%{name}.desktop

%files
%doc README.md
# Descomente a linha abaixo assim que o arquivo LICENSE for adicionado à raiz do projeto:
# %license LICENSE
%{_bindir}/%{name}
%{_datadir}/applications/%{name}.desktop
%{_datadir}/icons/hicolor/32x32/apps/%{name}.png
%{_datadir}/icons/hicolor/128x128/apps/%{name}.png
%{_datadir}/icons/hicolor/256x256/apps/%{name}.png
%dir %{_datadir}/%{name}
%{_datadir}/%{name}/configure-kde-always-on-top.sh

%changelog
* Tue Dec 29 2026 Murilo <maintainer@example.com> - 0.1.0-1
- Empacotamento inicial RPM do Gem para Fedora DNF / COPR
- Dependências de runtime: webkit2gtk4.1, gtk3, libayatana-appindicator-gtk3
- Dependências recomendadas de áudio: pipewire-utils e pulseaudio-utils
