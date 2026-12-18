import fs from "fs";
import path from "path";
import type {
  AIMathProfile,
  AISketchBlueprint,
  AISketchRule,
  AITaughtSketchExample,
  VisualSketchFingerprint,
} from "./src/types/aiSketch";

const DATA_DIR = path.join(process.cwd(), "data");
const KNOWLEDGE_FILE = path.join(DATA_DIR, "local_ai_knowledge.json");
const DATASET_SEED_FILE = path.join(
  process.cwd(),
  "public",
  "assets",
  "aistudio",
  "upvc_ai_dataset_10_samples_4eeda06a.json"
);

export interface BackendKnowledgeState {
  version: number;
  updatedAt: string;
  mathProfile: AIMathProfile;
  rules: AISketchRule[];
  examples: AITaughtSketchExample[];
  datasetSeedCount: number;
}

export const DEFAULT_BACKEND_MATH_PROFILE: AIMathProfile = {
  sootNotationMode: "dot_1_to_7",
  dotMeansSoot: true,
  bareNumberDefaultUnit: "inch",
  mmAutoThreshold: 200,
  clearanceDeductionMm: 0,
  roundingStepMm: 1,
  customMathExplanation:
    "इमेज में संख्या के ऊपर छोटा अंक (1..7 सूत) हो तो (मुख्य संख्या + सूत÷8) × 25.4 = mm। बिना यूनिट >200 तो mm और ≤200 तो इंच।",
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function isLowConfidenceAutoFix(ex: AITaughtSketchExample): boolean {
  const isFix = String(ex?.id || "").startsWith("fix-ex-");
  const f0 = ex?.blueprint?.frames?.[0];
  return (
    isFix &&
    !ex?.visualFingerprint &&
    Boolean(f0) &&
    f0?.series === "sliding_62" &&
    (f0?.verticalMullionsMm?.length || 0) === 0 &&
    (f0?.pockets?.length || 0) === 1
  );
}

function loadSeedDataset(): {
  rules: AISketchRule[];
  examples: AITaughtSketchExample[];
  mathProfile?: Partial<AIMathProfile>;
} {
  try {
    if (!fs.existsSync(DATASET_SEED_FILE)) {
      return { rules: [], examples: [] };
    }
    const raw = JSON.parse(fs.readFileSync(DATASET_SEED_FILE, "utf-8"));
    const rawSamples: AITaughtSketchExample[] = Array.isArray(raw?.samples) ? raw.samples : [];
    const cleanSamples = rawSamples.filter((s) => s?.id && s?.blueprint && !isLowConfidenceAutoFix(s));
    const rules: AISketchRule[] = Array.isArray(raw?.rules) ? raw.rules : [];
    return {
      rules,
      examples: cleanSamples,
      mathProfile: raw?.mathProfile,
    };
  } catch (err) {
    console.warn("Could not read dataset seed file:", err);
    return { rules: [], examples: [] };
  }
}

let cachedKnowledge: BackendKnowledgeState | null = null;

export function loadBackendKnowledge(): BackendKnowledgeState {
  if (cachedKnowledge) return cachedKnowledge;

  ensureDataDir();
  const seed = loadSeedDataset();
  let saved: Partial<BackendKnowledgeState> | null = null;

  if (fs.existsSync(KNOWLEDGE_FILE)) {
    try {
      saved = JSON.parse(fs.readFileSync(KNOWLEDGE_FILE, "utf-8"));
    } catch {
      saved = null;
    }
  }

  // Merge rules & examples (saved user items first, plus any seed items missing)
  const ruleMap = new Map<string, AISketchRule>();
  for (const r of saved?.rules || []) {
    if (r?.id) ruleMap.set(r.id, r);
  }
  for (const r of seed.rules) {
    if (r?.id && !ruleMap.has(r.id)) ruleMap.set(r.id, r);
  }

  const exMap = new Map<string, AITaughtSketchExample>();
  for (const ex of saved?.examples || []) {
    if (ex?.id && ex?.blueprint && !isLowConfidenceAutoFix(ex)) {
      exMap.set(ex.id, ex);
    }
  }
  for (const ex of seed.examples) {
    if (ex?.id && !exMap.has(ex.id)) {
      // Strip heavy thumbnails when storing purely on server if missing, or keep compact
      exMap.set(ex.id, ex);
    }
  }

  const merged: BackendKnowledgeState = {
    version: 1,
    updatedAt: saved?.updatedAt || new Date().toISOString(),
    mathProfile: {
      ...DEFAULT_BACKEND_MATH_PROFILE,
      ...(seed.mathProfile || {}),
      ...(saved?.mathProfile || {}),
    },
    rules: Array.from(ruleMap.values()),
    examples: Array.from(exMap.values()).sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    ),
    datasetSeedCount: seed.examples.length,
  };

  cachedKnowledge = merged;
  if (!fs.existsSync(KNOWLEDGE_FILE)) {
    persistKnowledge(merged);
  }
  return merged;
}

function persistKnowledge(state: BackendKnowledgeState): void {
  try {
    ensureDataDir();
    // Avoid bloating disk with huge data URLs if > 40 examples: keep thumbnails for top 25, strip for older ones
    const compactExamples = state.examples.slice(0, 60).map((ex, idx) =>
      idx < 25
        ? ex
        : {
            ...ex,
            thumbnailDataUrl: ex.thumbnailDataUrl?.slice(0, 128) === ex.thumbnailDataUrl ? ex.thumbnailDataUrl : "",
          }
    );
    fs.writeFileSync(
      KNOWLEDGE_FILE,
      JSON.stringify(
        {
          ...state,
          examples: compactExamples,
        },
        null,
        2
      ),
      "utf-8"
    );
  } catch (err) {
    console.warn("Failed to persist backend knowledge:", err);
  }
}

export function syncKnowledgeFromClient(payload: {
  rules?: AISketchRule[];
  examples?: AITaughtSketchExample[];
  mathProfile?: Partial<AIMathProfile>;
}): BackendKnowledgeState {
  const current = loadBackendKnowledge();

  const ruleMap = new Map<string, AISketchRule>();
  for (const r of payload.rules || []) {
    if (r?.id && r?.symbolOrPattern && r?.meaning) ruleMap.set(r.id, r);
  }
  for (const r of current.rules) {
    if (r?.id && !ruleMap.has(r.id)) ruleMap.set(r.id, r);
  }

  const exMap = new Map<string, AITaughtSketchExample>();
  for (const ex of payload.examples || []) {
    if (ex?.id && ex?.blueprint && !isLowConfidenceAutoFix(ex)) {
      exMap.set(ex.id, ex);
    }
  }
  for (const ex of current.examples) {
    if (ex?.id && !exMap.has(ex.id)) {
      exMap.set(ex.id, ex);
    }
  }

  const updated: BackendKnowledgeState = {
    version: 1,
    updatedAt: new Date().toISOString(),
    mathProfile: payload.mathProfile
      ? { ...current.mathProfile, ...payload.mathProfile }
      : current.mathProfile,
    rules: Array.from(ruleMap.values()),
    examples: Array.from(exMap.values()).sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    ),
    datasetSeedCount: current.datasetSeedCount,
  };

  cachedKnowledge = updated;
  persistKnowledge(updated);
  return updated;
}

// =========================================================================
// BACKEND WORKSHOP MATH ENGINE: (N + S/8) * 25.4 & >200mm Auto Threshold
// =========================================================================

export interface BackendParsedDim {
  mm: number;
  rawMm: number;
  unitDetected: "inch_soot" | "feet_inch_soot" | "feet" | "inch" | "cm" | "mm";
  explanationHindi: string;
}

function applyShopAdj(rawMm: number, profile: AIMathProfile): number {
  const after = rawMm + (Number(profile.clearanceDeductionMm) || 0);
  const step = profile.roundingStepMm === 5 ? 5 : 1;
  return Math.max(100, Math.round(after / step) * step);
}

export function parseBackendDimensionToken(
  tokenRaw: string,
  profile: AIMathProfile = DEFAULT_BACKEND_MATH_PROFILE
): BackendParsedDim | null {
  const threshold = Number(profile.mmAutoThreshold) > 50 ? Number(profile.mmAutoThreshold) : 200;
  const dotMode = profile.sootNotationMode === "dot_1_to_7" || Boolean(profile.dotMeansSoot);

  const cleaned = (tokenRaw || "")
    .trim()
    .replace(/\^\s*([0-7])\b/g, " $1s")
    .replace(/⁰/g, " 0s")
    .replace(/¹/g, " 1s")
    .replace(/²/g, " 2s")
    .replace(/³/g, " 3s")
    .replace(/⁴/g, " 4s")
    .replace(/⁵/g, " 5s")
    .replace(/⁶/g, " 6s")
    .replace(/⁷/g, " 7s")
    .replace(/′|’/g, "'")
    .replace(/″|”|“/g, '"')
    .replace(/½/g, " 4s")
    .replace(/¼/g, " 2s")
    .replace(/¾/g, " 6s")
    .replace(/इंच|inch|inches|in\b/gi, '"')
    .replace(/सूत|soot|sut|s\b/gi, "s")
    .replace(/फुट|फ़ुट|feet|foot|ft\b/gi, "'");

  if (!cleaned) return null;

  const mmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (mmMatch) {
    const rawMm = parseFloat(mmMatch[1]);
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "mm",
      explanationHindi: `${rawMm} mm`,
    };
  }

  const cmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*cm$/i);
  if (cmMatch) {
    const cmVal = parseFloat(cmMatch[1]);
    const rawMm = cmVal * 10;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "cm",
      explanationHindi: `${cmVal} cm = ${finalMm} mm`,
    };
  }

  // Feet/inch/soot or OCR apostrophe guard on >24 (e.g. 40'1 -> 40 + 1/8 inch)
  const ftIn = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*(?:"|-|\s)?\s*(?:(\d+(?:\.\d+)?)\s*s)?)?$/i
  );
  if (ftIn) {
    const ft = parseFloat(ftIn[1] || "0");
    let inches = parseFloat(ftIn[2] || "0");
    let soot = parseFloat(ftIn[3] || "0");

    if (ft > 24 && !/ft|feet|foot|फुट|फ़ुट/i.test(tokenRaw || "")) {
      if (inches >= 1 && inches <= 7 && soot === 0 && ft <= threshold) {
        const totalIn = ft + inches / 8;
        const rawMm = totalIn * 25.4;
        const finalMm = applyShopAdj(rawMm, profile);
        return {
          mm: finalMm,
          rawMm,
          unitDetected: "inch_soot",
          explanationHindi: `(${ft} + ${inches}÷8) = ${totalIn.toFixed(3).replace(/\.?0+$/, "")}" × 25.4 = ${finalMm} mm`,
        };
      }
      if (inches === 0 && soot === 0) {
        const rawMm = ft <= threshold ? ft * 25.4 : ft;
        const finalMm = applyShopAdj(rawMm, profile);
        return {
          mm: finalMm,
          rawMm,
          unitDetected: ft <= threshold ? "inch" : "mm",
          explanationHindi: ft <= threshold ? `${ft}" × 25.4 = ${finalMm} mm` : `${finalMm} mm`,
        };
      }
    }

    const totalIn = ft * 12 + inches + soot * 0.125;
    const rawMm = totalIn * 25.4;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "feet_inch_soot",
      explanationHindi: `${ft}' ${inches}" = ${finalMm} mm`,
    };
  }

  // Explicit 8th fraction: 40 1/8
  const fracMatch = cleaned.match(/^(\d+)\s*(?:\+|\s|-)?\s*([1-7])\s*\/\s*8\s*"?$/);
  if (fracMatch) {
    const inches = parseInt(fracMatch[1], 10);
    const soot = parseInt(fracMatch[2], 10);
    const totalIn = inches + soot / 8;
    const rawMm = totalIn * 25.4;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "inch_soot",
      explanationHindi: `(${inches} + ${soot}÷8) = ${totalIn.toFixed(3).replace(/\.?0+$/, "")}" × 25.4 = ${finalMm} mm`,
    };
  }

  // Inch + soot dash/space/superscript: 40 1s, 48-4
  const inSoot = cleaned.match(/^(\d+)\s*(?:"|-|\s)\s*(\d+(?:\.\d+)?)\s*s?$/i);
  if (inSoot) {
    const inches = parseInt(inSoot[1], 10);
    const soot = parseFloat(inSoot[2]);
    const totalIn = inches + soot / 8;
    const rawMm = totalIn * 25.4;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "inch_soot",
      explanationHindi: `(${inches} + ${soot}÷8) = ${totalIn.toFixed(3).replace(/\.?0+$/, "")}" × 25.4 = ${finalMm} mm`,
    };
  }

  // Dot notation: 48.4 or 48.125
  const dotMatch = cleaned.match(/^(\d+)\.(\d+)\s*"?$/);
  if (dotMatch) {
    const whole = parseInt(dotMatch[1], 10);
    const fracStr = dotMatch[2];
    const decVal = parseFloat(`${whole}.${fracStr}`);
    if (!cleaned.includes('"') && decVal > threshold) {
      const finalMm = applyShopAdj(decVal, profile);
      return {
        mm: finalMm,
        rawMm: decVal,
        unitDetected: "mm",
        explanationHindi: `${decVal} > ${threshold} ⇒ सीधा ${finalMm} mm`,
      };
    }
    if (dotMode && fracStr.length === 1) {
      const s = parseInt(fracStr, 10);
      if (s >= 1 && s <= 7 && whole <= threshold) {
        const totalIn = whole + s / 8;
        const rawMm = totalIn * 25.4;
        const finalMm = applyShopAdj(rawMm, profile);
        return {
          mm: finalMm,
          rawMm,
          unitDetected: "inch_soot",
          explanationHindi: `(${whole} + ${s}÷8) × 25.4 = ${finalMm} mm`,
        };
      }
    }
    const rawMm = decVal * 25.4;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: "inch",
      explanationHindi: `${decVal}" × 25.4 = ${finalMm} mm`,
    };
  }

  // Plain integer: >200 = mm, <=200 = inch
  const plain = cleaned.match(/^(\d+)\s*"?$/);
  if (plain) {
    const val = parseInt(plain[1], 10);
    const hasQuote = cleaned.includes('"');
    if (!hasQuote && val > threshold) {
      const finalMm = applyShopAdj(val, profile);
      return {
        mm: finalMm,
        rawMm: val,
        unitDetected: "mm",
        explanationHindi: `${val} > ${threshold} ⇒ सीधा ${finalMm} mm`,
      };
    }
    const unit = hasQuote ? "inch" : profile.bareNumberDefaultUnit;
    const rawMm = unit === "feet" ? val * 304.8 : unit === "mm" ? val : val * 25.4;
    const finalMm = applyShopAdj(rawMm, profile);
    return {
      mm: finalMm,
      rawMm,
      unitDetected: unit,
      explanationHindi:
        unit === "inch"
          ? `${val}" (≤${threshold}) × 25.4 = ${finalMm} mm`
          : `${val} ${unit} = ${finalMm} mm`,
    };
  }

  return null;
}

export function extractBackendSizePair(
  text: string,
  profile: AIMathProfile = DEFAULT_BACKEND_MATH_PROFILE
): { width: BackendParsedDim; height: BackendParsedDim; matchedText: string } | null {
  if (!text) return null;
  const pairRe =
    /(\d+(?:\.\d+|-\d+)?(?:\s*[⁰¹²³⁴⁵⁶⁷]|\s*\^\s*[0-7]|\s*\d+\s*\/\s*8|\s*\d+\s*(?:s|सूत)|\s*(?:mm|cm|ft|feet|inch|in|"|'))?)\s*(?:×|x|X|\*|by)\s*(\d+(?:\.\d+|-\d+)?(?:\s*[⁰¹²³⁴⁵⁶⁷]|\s*\^\s*[0-7]|\s*\d+\s*\/\s*8|\s*\d+\s*(?:s|सूत)|\s*(?:mm|cm|ft|feet|inch|in|"|'))?)/gi;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(text)) !== null) {
    const w = parseBackendDimensionToken(m[1], profile);
    const h = parseBackendDimensionToken(m[2], profile);
    if (w && h && w.mm >= 200 && h.mm >= 200 && w.mm <= 8000 && h.mm <= 5000) {
      return { width: w, height: h, matchedText: m[0] };
    }
  }
  return null;
}

// =========================================================================
// BACKEND VISUAL & MEMORY MATCHING ENGINE
// =========================================================================

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

export interface MemoryMatchCandidate {
  example: AITaughtSketchExample;
  visualPercent: number;
  textPercent: number;
  totalScore: number;
}

export function matchLearnedKnowledgeOnBackend(params: {
  fingerprint?: VisualSketchFingerprint;
  ocrText: string;
  userHint: string;
  extraClientExamples?: AITaughtSketchExample[];
}): {
  topMatches: MemoryMatchCandidate[];
  bestMatch: MemoryMatchCandidate | null;
  totalIndexedExamples: number;
} {
  const knowledge = loadBackendKnowledge();
  const map = new Map<string, AITaughtSketchExample>();
  for (const ex of params.extraClientExamples || []) {
    if (ex?.id && ex?.blueprint && !isLowConfidenceAutoFix(ex)) map.set(ex.id, ex);
  }
  for (const ex of knowledge.examples) {
    if (ex?.id && !map.has(ex.id)) map.set(ex.id, ex);
  }

  const allExamples = Array.from(map.values());
  const fp = params.fingerprint;
  const queryCombined = `${params.ocrText || ""}\n${params.userHint || ""}`.trim().toLowerCase();

  const scored: MemoryMatchCandidate[] = [];

  for (const example of allExamples) {
    const bp = example.blueprint;
    const f0 = bp?.frames?.[0];
    if (!f0) continue;

    const bpCols = (f0.verticalMullionsMm?.length || 0) + 1;
    const bpRows = (f0.horizontalTransomsMm?.length || 0) + 1;

    let visualScore = 30;
    if (fp && example.visualFingerprint) {
      const exFp = example.visualFingerprint;
      const gSim = cosineSimilarity(fp.grid16, exFp.grid16);
      const eSim = cosineSimilarity(fp.edge8, exFp.edge8);
      const hSim = cosineSimilarity(fp.hProj16, exFp.hProj16);
      const vSim = cosineSimilarity(fp.vProj16, exFp.vProj16);
      const aspectDiff = Math.abs((fp.aspectRatio || 1) - (exFp.aspectRatio || 1));
      const aspectSim = Math.max(0, 1 - aspectDiff / 0.85);
      const gridBonus =
        fp.detectedCols === exFp.detectedCols && fp.detectedRows === exFp.detectedRows ? 1 : 0.25;
      visualScore =
        (gSim * 0.4 + eSim * 0.2 + ((hSim + vSim) / 2) * 0.2 + aspectSim * 0.1 + gridBonus * 0.1) *
        100;
    } else if (fp) {
      const totalW = Math.max(
        200,
        (bp.frames || []).reduce((acc, f) => acc + (f.widthMm || 0), 0)
      );
      const maxH = Math.max(200, ...(bp.frames || []).map((f) => f.heightMm || 200));
      const exAspect = totalW / maxH;
      const gridMatches = bpCols === fp.detectedCols && bpRows === fp.detectedRows;
      visualScore = gridMatches
        ? 72
        : Math.abs(exAspect - (fp.aspectRatio || 1)) < 0.18
          ? 52
          : 25;
    }

    // Structural guard: don't match 1x1 slider sketch against 3x2 casement
    if (fp) {
      if (fp.detectedRows >= 2 && fp.detectedCols >= 2 && bpRows === 1 && bp.frames.length === 1) {
        visualScore = Math.min(visualScore, 35);
      }
      if (fp.detectedCols === 1 && fp.detectedRows === 1 && bpRows >= 2 && bpCols >= 2) {
        visualScore = Math.min(visualScore, 38);
      }
    }

    const exText = `${example.title} ${example.userNote} ${example.sourceDimensionText || ""} ${example.ocrText || ""} ${bp.summaryHindi}`.toLowerCase();
    let textScore = 0;
    if (queryCombined.length > 0) {
      const words = queryCombined
        .replace(/[^\p{L}\p{N}.'"-]+/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2);
      if (words.length > 0) {
        let hits = 0;
        for (const w of words) {
          if (exText.includes(w)) hits++;
        }
        textScore = (hits / words.length) * 100;
      }
      if (
        example.sourceDimensionText &&
        queryCombined.includes(example.sourceDimensionText.trim().toLowerCase())
      ) {
        textScore = Math.max(textScore, 95);
      }
    }

    const totalScore = example.visualFingerprint
      ? Math.round(visualScore * 0.78 + textScore * 0.22)
      : Math.round(visualScore * 0.55 + textScore * 0.45);

    scored.push({
      example,
      visualPercent: Math.round(visualScore),
      textPercent: Math.round(textScore),
      totalScore,
    });
  }

  scored.sort((a, b) => b.totalScore - a.totalScore);
  return {
    topMatches: scored.slice(0, 3),
    bestMatch: scored[0] || null,
    totalIndexedExamples: allExamples.length,
  };
}
