# Padrão Oficial de Avatar do Gem (`GEM-AVATAR`)

Quando você envia ou arrasta qualquer imagem para o **Gem**, o boneco se transforma diretamente na imagem enviada (com recorte automático de fundo sólido e animações 2.5D interativas).

Para deixar o resultado perfeito — e super fácil de gerar em qualquer IA (Gemini, ChatGPT, Midjourney, Flux) — criamos **dois formatos padrão**:

---

## 1. Formato Simples — `GEM-AVATAR-SINGLE` (1 imagem)
- **Resolução recomendada:** `1024×1024` (quadrada `1:1`), PNG (transparente) ou JPG/PNG com **fundo branco sólido liso (`#FFFFFF`)**.
- **Enquadramento:** boneco de corpo inteiro centralizado, sem encostar nas bordas e sem sombra no chão.
- **Como o Gem anima:** recorta o fundo automaticamente, aplica respiração suave, inclinação 3D seguindo o mouse, ondas de voz reativas ao microfone, pulo ao clicar e efeitos de pensamento/execução.

### Prompt pronto para qualquer IA (1 imagem):
```text
Crie um boneco colecionável 3D fofo estilo Funko Pop / Chibi de corpo inteiro de [DESCREVA SEU PERSONAGEM].
PADRÃO GEM-AVATAR-SINGLE:
- Proporção chibi cabeçuda (cabeça grande fofa, corpo pequeno, olhos grandes expressivos).
- Personagem centralizado de frente, corpo inteiro visível dos pés à cabeça, sem cortar nenhuma parte nas bordas.
- Fundo 100% sólido branco puro (#FFFFFF), liso, sem sombras no chão, sem texto e sem moldura.
- Renderização 3D estilo vinil fosco suave, iluminação de estúdio limpa, formato quadrado 1024x1024.
```

---

## 2. Formato Expressões — `GEM-AVATAR-GRID-2X2` (4 poses/estados em 1 imagem!)
Este é o formato **mais fácil para qualquer IA manter o mesmo personagem consistente** enquanto o Gem troca de expressão em tempo real!

- **Resolução recomendada:** `1024×1024` (grade exata `2 colunas × 2 linhas`, sem linhas divisórias e sem texto), fundo branco sólido `#FFFFFF` ou transparente.
- **Mapeamento automático dos quadrantes:**

| Quadrante | Posição | Estado no Gem |
| :--- | :--- | :--- |
| **Superior Esquerdo** | `[0, 0]` | **Ocioso (`idle`)** — parado sorrindo de frente |
| **Superior Direito** | `[1, 0]` | **Ouvindo (`listening`)** — atento/ouvindo seu microfone |
| **Inferior Esquerdo** | `[0, 1]` | **Pensando / Executando (`thinking` / `executing`)** — pensando ou codando |
| **Inferior Direito** | `[1, 1]` | **Falando / Feliz (`speaking` / `happy`)** — boca aberta falando animado |

> **Dica:** Se o nome do arquivo contiver `2x2`, `grid` ou `sprite` (ex: `meu-gem-2x2.png`), o Gem ativa automaticamente o modo **Folha 2×2** ao arrastar a imagem! Você também pode alternar manualmente em **Configurações → Avatar**.

### Prompt pronto para qualquer IA (Folha 2×2 com 4 expressões):
```text
Crie uma folha de sprites 2x2 (grade exatamente 2 colunas por 2 linhas, 1024x1024) com o MESMO boneco colecionável 3D estilo Funko Pop / Chibi de corpo inteiro de [DESCREVA SEU PERSONAGEM].
PADRÃO GEM-AVATAR-GRID-2X2 (4 quadrantes iguais, sem linhas divisórias, sem texto, fundo 100% sólido branco puro #FFFFFF):
- Quadrante superior esquerdo (IDLE): parado de frente, sorriso leve simpático.
- Quadrante superior direito (LISTENING): expressão atenta e curiosa, inclinado levemente ouvindo.
- Quadrante inferior esquerdo (THINKING/CODING): pensando ou digitando em um mini holograma flutuante.
- Quadrante inferior direito (SPEAKING/HAPPY): falando animado com boca aberta sorrindo e mão acenando.
Regras obrigatórias: exatamente o mesmo personagem, roupas e cores nos 4 quadrantes; cada boneco centralizado dentro do seu quadrante sem encostar nas bordas; sem sombras no chão; sem texto ou rótulos.
```
