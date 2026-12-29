# GEM-POP-v1 — Especificação Universal de Avatar Pop/Chibi

Esta especificação define um **formato padrão único e sem ambiguidades** para que **qualquer IA** (Gemini, ChatGPT, Midjourney, Flux, Ideogram, ComfyUI, etc.) transforme **qualquer personagem** — seja um **quadrúpede** (ex: Patamon, Eevee, gato), uma **criatura alada/flutuante**, um **personagem de anime**, um **robô** ou uma **pessoa real** — em um boneco colecionável pronto para o aplicativo **Gem**.

---

## Princípio Central: Fidelidade de Espécie e Anatomia

O estilo **Gem Pop** estiliza as **proporções** (cabeça proporcionalmente grande e fofa, olhos expressivos, acabamento vinil 3D suave), **sem nunca distorcer a espécie ou a anatomia do personagem**:
- **Quadrúpedes** (ex: Patamon, cachorros, gatos) continuam **quadrúpedes** com suas patas, orelhas, cauda ou asas originais.
- **Personagens de anime / humanos** mantêm fielmente cabelo, rosto, roupas, cores e acessórios em proporção Chibi/Pop.
- **Robôs / criaturas flutuantes / mascotes** mantêm exatamente sua silhueta original.

---

## Dois Formatos Aceitos pelo Gem (Detecção Automática)

### 1. `GEM-POP-v1-SHEET` (Recomendado — 4 Expressões Vivas em 1 Imagem)
- **Dimensões:** `1024 × 1024 px` (proporção `1:1`).
- **Formato de arquivo:** `PNG` (com fundo transparente ou branco sólido `#FFFFFF`) ou `WebP` / `JPG` (com fundo branco puro `#FFFFFF`).
- **Grade:** Exatamente **2 colunas × 2 linhas** (`512 × 512 px` por quadrante), **sem bordas, sem linhas divisórias, sem molduras e sem texto/rótulos**.
- **Margem de segurança:** Mínimo de `10%` de espaço vazio ao redor do boneco dentro de cada quadrante (nenhuma orelha, asa, rabo ou pé pode encostar na borda do quadrante).
- **Mapeamento dos 4 quadrantes:**

| Quadrante | Coordenada | Estado no Gem | Expressão / Pose |
| :--- | :--- | :--- | :--- |
| **Superior Esquerdo** | `[0, 0]` | `IDLE` | Pose neutra simpática olhando para frente, leve sorriso |
| **Superior Direito** | `[1, 0]` | `LISTENING` | Expressão atenta/curiosa ouvindo (cabeça levemente inclinada, orelhas/asas atentas) |
| **Inferior Esquerdo** | `[0, 1]` | `THINKING / CODING` | Pensando ou focado trabalhando (expressão concentrada, patinha/mão no queixo ou ícone de ideia) |
| **Inferior Direito** | `[1, 1]` | `SPEAKING / HAPPY` | Falando animado e feliz (boca aberta sorrindo, gesto empolgado / asas abertas) |

### 2. `GEM-POP-v1-SINGLE` (1 Pose Única)
- **Dimensões:** `1024 × 1024 px` (`1:1`), corpo inteiro centralizado com margem de `12%` em todos os lados, fundo branco puro `#FFFFFF` ou transparente, sem sombra no chão e sem texto.

---

## Como o Gem Processa Automaticamente Qualquer Imagem Enviada

Ao arrastar ou enviar uma imagem no formato `GEM-POP-v1`, o motor `gemPopProcessor` do Gem executa automaticamente:
1. **Detecção automática de layout:** analisa os eixos centrais (`x = W/2`, `y = H/2`) para reconhecer se é `SINGLE` ou `SHEET 2×2` sem precisar renomear o arquivo.
2. **Recorte limpo de fundo sólido:** remove fundos lisos (branco, cinza claro, chroma) das bordas com suavização de contorno (*feathering*), preservando áreas brancas internas do personagem (olhos, dentes, pelagem).
3. **Normalização de escala e alinhamento de base:** recorta o *bounding box* de cada quadrante e alinha todos os 4 estados na mesma escala e linha de base — assim o personagem **nunca pula de posição nem muda de tamanho** quando muda de `IDLE` para `LISTENING`, `THINKING` ou `SPEAKING`.

---

## Bloco de Instrução Universal (Colável em Qualquer IA)

```text
[GEM-POP-v1 UNIVERSAL AVATAR CONTRACT]
Task: Convert the target character into a cute collectible 3D Vinyl Pop / Chibi desktop companion sprite sheet.
Character: <NOME DO PERSONAGEM OU "the exact character shown in the attached reference image">
Anatomy Rule: STRICTLY preserve the character's original species, body type, and silhouette (if quadruped like Patamon, keep it quadruped; if winged, keep the wings; if an anime human, keep exact hair, clothes, and accessories). Apply cute chibi/Pop vinyl proportions (slightly oversized expressive head, cute compact body, glossy expressive eyes, soft matte vinyl 3D finish) WITHOUT turning creatures into humans.
Layout: GEM-POP-v1-SHEET — single 1024x1024 square image divided into an exact invisible 2x2 grid (4 equal 512x512 cells), NO grid lines, NO borders, NO frames, NO text or labels anywhere.
Background: 100% flat pure solid white (#FFFFFF), completely uniform, NO ground shadows, NO gradients, NO props outside the character.
Cell Alignment: Full body visible inside every cell with at least 12% white margin on all sides; keep the exact same character design, colors, and scale across all 4 cells:
- Top-Left (IDLE): Front-facing cute neutral pose, gentle friendly smile.
- Top-Right (LISTENING): Attentive curious listening pose, slight head tilt, ears/eyes alert.
- Bottom-Left (THINKING): Focused thinking pose, thoughtful eyes, subtle pondering gesture.
- Bottom-Right (SPEAKING): Happy expressive talking pose, open smiling mouth, joyful energetic gesture.
```
