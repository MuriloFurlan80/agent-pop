export type CharacterBodyType =
  | "auto"
  | "quadruped"
  | "winged-creature"
  | "anime-humanoid"
  | "robot-mascot";

export type PromptSourceMode = "by-name" | "from-attached-image";
export type GemPopFormat = "sheet-2x2" | "single";

export interface GemPopPromptOptions {
  characterName: string;
  bodyType: CharacterBodyType;
  sourceMode: PromptSourceMode;
  format: GemPopFormat;
  language?: "universal-en" | "pt-br";
}

function anatomyRuleText(bodyType: CharacterBodyType, pt: boolean): string {
  if (pt) {
    switch (bodyType) {
      case "quadruped":
        return "MANTENHA ESTRITAMENTE a anatomia quadrúpede original do personagem (4 patinhas, corpo fofo, orelhas/cauda/asas originais). NÃO transforme em humano nem coloque sobre duas pernas.";
      case "winged-creature":
        return "MANTENHA ESTRITAMENTE a anatomia original da criatura com suas asas/orelhas/patas fofas (ex: estilo Patamon/mascote). NÃO transforme em humano.";
      case "anime-humanoid":
        return "Mantenha fielmente o rosto, cabelo, cores, roupas e acessórios icônicos do personagem de anime em proporção Chibi / Funko Pop fofa (cabeça grande estilizada, corpo pequeno).";
      case "robot-mascot":
        return "Mantenha fielmente o formato mecânico/mascote original (antenas, visor, corpo compacto) com acabamento vinil colecionável fofo.";
      default:
        return "MANTENHA ESTRITAMENTE a espécie, o tipo de corpo e a silhueta originais do personagem (se for quadrúpede como Patamon, mantenha quadrúpede; se tiver asas, mantenha as asas; se for personagem de anime humano, mantenha cabelo e roupas exatos). Aplique proporção fofa estilo boneco colecionável 3D Vinyl Pop / Chibi (cabeça levemente maior e expressiva, olhos brilhantes, vinil fosco suave) SEM transformar criaturas em humanos.";
    }
  }

  switch (bodyType) {
    case "quadruped":
      return "STRICTLY preserve the character's original quadruped anatomy (all four tiny paws, original ears, tail, wings, and species silhouette). NEVER turn the creature into a humanoid or bipedal figure.";
    case "winged-creature":
      return "STRICTLY preserve the character's original winged creature anatomy (wings, ears, paws, cute compact creature body). NEVER turn the creature into a humanoid.";
    case "anime-humanoid":
      return "Faithfully preserve the anime character's exact hairstyle, face details, outfit, colors, and iconic accessories using adorable collectible Chibi / Vinyl Pop proportions (oversized cute head, compact body).";
    case "robot-mascot":
      return "Faithfully preserve the robot/mascot silhouette, visor, colors, and proportions with a smooth collectible 3D vinyl toy finish.";
    default:
      return "STRICTLY preserve the character's original species, body type, and silhouette (if quadruped like Patamon, keep it quadruped; if winged, keep the wings; if an anime humanoid, keep exact hair, outfit, and accessories). Apply cute collectible 3D Vinyl Pop / Chibi proportions (proportionally large expressive head, cute compact body, glossy eyes, soft matte vinyl finish) WITHOUT turning creatures into humans.";
  }
}

/**
 * Generates a strict, self-contained GEM-POP-v1 contract prompt that ANY AI
 * (Gemini, ChatGPT, Midjourney, Flux, Grok, Ideogram, ComfyUI) can understand unambiguously.
 */
export function buildUniversalGemPopPrompt(opts: GemPopPromptOptions): string {
  const pt = opts.language === "pt-br";
  const name = opts.characterName.trim() || "Patamon (Digimon)";
  const targetDesc =
    opts.sourceMode === "from-attached-image"
      ? pt
        ? `o personagem EXATO mostrado na imagem de referência anexada${
            opts.characterName.trim() ? ` (${opts.characterName.trim()})` : ""
          }`
        : `the EXACT character shown in the attached reference image${
            opts.characterName.trim() ? ` (${opts.characterName.trim()})` : ""
          }`
      : name;

  const anatomy = anatomyRuleText(opts.bodyType, pt);

  if (pt) {
    if (opts.format === "sheet-2x2") {
      return [
        "[CONTRATO UNIVERSAL GEM-POP-v1 — FOLHA DE 4 EXPRESSÕES 2x2]",
        `Objetivo: Converter ${targetDesc} em um boneco colecionável 3D fofo estilo Vinyl Pop / Chibi pronto para o app Gem.`,
        `Regra de Anatomia: ${anatomy}`,
        "Layout Obrigatório (GEM-POP-v1-SHEET): Uma única imagem quadrada 1024x1024 dividida em uma grade invisível exata de 2 colunas x 2 linhas (4 células iguais de 512x512). PROIBIDO desenhar linhas divisórias, bordas, molduras, textos, letras ou rótulos.",
        "Fundo Obrigatório: Fundo 100% branco puro sólido (#FFFFFF), completamente uniforme, SEM sombra no chão, SEM gradiente e SEM cenário.",
        "Enquadramento: Corpo inteiro visível dentro de cada quadrante com pelo menos 12% de margem branca em todos os lados; manter exatamente o mesmo design, cores e tamanho nos 4 quadrantes:",
        "- Quadrante Superior Esquerdo (IDLE): De frente, pose calma e simpática com sorriso leve.",
        "- Quadrante Superior Direito (LISTENING): Expressão atenta e curiosa ouvindo, cabeça levemente inclinada, orelhas/olhos alertas.",
        "- Quadrante Inferior Esquerdo (THINKING): Expressão focada pensando/analisando, olhar pensativo.",
        "- Quadrante Inferior Direito (SPEAKING): Expressão feliz falando animado, boca aberta sorrindo, gesto empolgado.",
        "Estilo visual: Renderização 3D de boneco colecionável vinil fosco suave, iluminação de estúdio limpa, cores vibrantes e fiéis ao personagem.",
      ].join("\n");
    }

    return [
      "[CONTRATO UNIVERSAL GEM-POP-v1 — POSE ÚNICA]",
      `Objetivo: Converter ${targetDesc} em um boneco colecionável 3D fofo estilo Vinyl Pop / Chibi pronto para o app Gem.`,
      `Regra de Anatomia: ${anatomy}`,
      "Layout Obrigatório (GEM-POP-v1-SINGLE): Imagem quadrada 1024x1024, personagem de corpo inteiro centralizado olhando de frente com sorriso simpático, pelo menos 12% de margem livre em todos os lados sem cortar nenhuma parte.",
      "Fundo Obrigatório: Fundo 100% branco puro sólido (#FFFFFF), completamente liso, SEM sombra no chão, SEM texto e SEM moldura.",
      "Estilo visual: Renderização 3D de boneco colecionável vinil fosco suave, iluminação de estúdio limpa, cores fiéis ao personagem.",
    ].join("\n");
  }

  // Universal English prompt (highest accuracy across Gemini, ChatGPT, Midjourney, Flux, Grok)
  if (opts.format === "sheet-2x2") {
    return [
      "[GEM-POP-v1 UNIVERSAL AVATAR CONTRACT — 2x2 EXPRESSION SHEET]",
      `Task: Convert ${targetDesc} into an adorable collectible 3D Vinyl Pop / Chibi desktop companion sprite sheet.`,
      `Anatomy Rule: ${anatomy}`,
      "Layout (GEM-POP-v1-SHEET): A single 1024x1024 square image divided into an exact invisible 2x2 grid (4 equal 512x512 cells). STRICTLY NO grid lines, NO divider lines, NO borders, NO frames, NO text, and NO labels anywhere.",
      "Background: 100% flat pure solid white (#FFFFFF), completely uniform, NO ground shadows, NO floor, NO gradients, NO background scenery.",
      "Framing & Consistency: Full body fully visible inside every cell with at least 12% white margin on all sides (no clipped ears, wings, tails, or feet). Keep the exact same character design, colors, and scale across all 4 cells:",
      "- Top-Left (IDLE): Front-facing friendly neutral pose, gentle cute smile.",
      "- Top-Right (LISTENING): Attentive curious listening pose, slight head tilt, alert eyes/ears.",
      "- Bottom-Left (THINKING): Focused pondering pose, concentrated cute expression.",
      "- Bottom-Right (SPEAKING): Joyful animated talking pose, open smiling mouth, lively happy gesture.",
      "Style: Clean 3D collectible matte vinyl toy render, soft studio lighting, faithful vibrant colors.",
    ].join("\n");
  }

  return [
    "[GEM-POP-v1 UNIVERSAL AVATAR CONTRACT — SINGLE SPRITE]",
    `Task: Convert ${targetDesc} into an adorable collectible 3D Vinyl Pop / Chibi desktop companion figure.`,
    `Anatomy Rule: ${anatomy}`,
    "Layout (GEM-POP-v1-SINGLE): Single 1024x1024 square image, full body centered facing forward with a friendly cute expression, at least 12% empty margin on all sides with zero cropped ears, wings, tails, or feet.",
    "Background: 100% flat pure solid white (#FFFFFF), completely uniform, NO ground shadows, NO floor, NO text, NO borders.",
    "Style: Clean 3D collectible matte vinyl toy render, soft studio lighting, faithful vibrant colors.",
  ].join("\n");
}
