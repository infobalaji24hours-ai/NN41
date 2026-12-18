import { GoogleGenAI } from "@google/genai";
import type { AIMathProfile } from "./src/types/aiSketch";
import {
  extractBackendSizePair,
  loadBackendKnowledge,
  parseBackendDimensionToken,
} from "./serverKnowledgeStore";

export const GEMINI_CAD_MODEL = "gemini-4-hydrogen";
export const GEMINI_CAD_DISPLAY_NAME = "Gemini 4 Hydrogen (Multimodal CAD Vision)";

export interface AnalyzeSketchRequestPayload {
  imageDataUrl: string;
  userHint?: string;
  ocrText?: string;
  spatialOcr?: {
    fullText?: string;
    insideBoxText?: string;
    bottomTopWidthText?: string;
    leftRightHeightText?: string;
  };
  geom?: {
    aspectRatio?: number;
    detectedCols?: number;
    detectedRows?: number;
    hasTopLight?: boolean;
  };
  mathProfile?: {
    sootNotationMode?: string;
    mmAutoThreshold?: number;
    bareNumberDefaultUnit?: string;
    clearanceDeductionMm?: number;
    roundingStepMm?: number;
    customMathExplanation?: string;
  };
  taughtRules?: Array<{
    symbolOrPattern: string;
    meaning: string;
    category?: string;
    enabled?: boolean;
  }>;
  referenceExamples?: Array<{
    title: string;
    userNote?: string;
    thumbnailDataUrl?: string;
    summary?: string;
  }>;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/.exec((dataUrl || "").trim());
  if (!match) return null;
  return {
    mimeType: match[1],
    base64: match[2].replace(/\s+/g, ""),
  };
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedKey = "";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  if (!cachedAiClient || cachedKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }
  return cachedAiClient;
}

export function isGeminiConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  return Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY");
}

export const GEMINI_CAD_FALLBACK_MODEL = "gemini-3.5-flash-lite";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientGeminiError(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || "").toLowerCase();
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("high demand") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("rate limit")
  );
}

async function runInteractionWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${timeoutMs}ms`) as Error & { status?: number };
          err.status = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function analyzeSketchWithGeminiLLM(payload: AnalyzeSketchRequestPayload) {
  const tStart = Date.now();
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      "GEMINI_API_KEY कॉन्फ़िगर नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY जोड़ें, या लोकल Multi-AI मोड उपयोग करें।"
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const mainImage = parseDataUrl(payload.imageDataUrl);
  if (!mainImage) {
    const err = new Error("अमान्य इमेज डेटा। कृपया सही JPG/PNG स्केच फोटो अपलोड करें।") as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const knowledge = loadBackendKnowledge();
  const rawProfile = payload.mathProfile || {};
  const resolvedSootMode: AIMathProfile["sootNotationMode"] =
    rawProfile.sootNotationMode === "decimal_0125" || rawProfile.sootNotationMode === "dot_1_to_7"
      ? rawProfile.sootNotationMode
      : knowledge.mathProfile.sootNotationMode;
  const resolvedUnit: AIMathProfile["bareNumberDefaultUnit"] =
    rawProfile.bareNumberDefaultUnit === "feet" ||
    rawProfile.bareNumberDefaultUnit === "mm" ||
    rawProfile.bareNumberDefaultUnit === "inch"
      ? rawProfile.bareNumberDefaultUnit
      : knowledge.mathProfile.bareNumberDefaultUnit;
  const mathProfile: AIMathProfile = {
    ...knowledge.mathProfile,
    sootNotationMode: resolvedSootMode,
    dotMeansSoot: resolvedSootMode === "dot_1_to_7",
    bareNumberDefaultUnit: resolvedUnit,
    mmAutoThreshold: Number(rawProfile.mmAutoThreshold) || knowledge.mathProfile.mmAutoThreshold || 200,
    clearanceDeductionMm:
      rawProfile.clearanceDeductionMm !== undefined
        ? Number(rawProfile.clearanceDeductionMm) || 0
        : knowledge.mathProfile.clearanceDeductionMm,
    roundingStepMm: rawProfile.roundingStepMm === 5 ? 5 : knowledge.mathProfile.roundingStepMm,
    customMathExplanation:
      rawProfile.customMathExplanation || knowledge.mathProfile.customMathExplanation,
  };
  const mmThreshold = mathProfile.mmAutoThreshold;
  const clearanceDeduction = mathProfile.clearanceDeductionMm;
  const roundingStep = mathProfile.roundingStepMm === 5 ? 5 : 1;

  const mergedRules =
    payload.taughtRules && payload.taughtRules.length > 0 ? payload.taughtRules : knowledge.rules;
  const activeRulesText = mergedRules
    .filter((r) => r.enabled !== false && r.symbolOrPattern)
    .slice(0, 25)
    .map((r) => `- "${r.symbolOrPattern}" => ${r.meaning}`)
    .join("\n");

  const mergedRefs =
    payload.referenceExamples && payload.referenceExamples.length > 0
      ? payload.referenceExamples
      : knowledge.examples.slice(0, 4).map((ex) => ({
          title: ex.title,
          userNote: ex.userNote,
          summary: ex.blueprint?.summaryHindi,
        }));

  // Keep references as lightweight text summaries (attaching multiple extra images bloats latency from ~5s to >300s!)
  const refSummaryText = mergedRefs
    .slice(0, 4)
    .map(
      (ex, idx) =>
        `Example ${idx + 1}: ${ex.title}${ex.userNote ? ` (${ex.userNote})` : ""}${ex.summary ? ` -> ${ex.summary}` : ""}`
    )
    .join("\n");

  const localHintSummary = [
    payload.spatialOcr?.insideBoxText ? `Inside-box hint: "${payload.spatialOcr.insideBoxText}"` : "",
    payload.spatialOcr?.bottomTopWidthText ? `Width margin hint: "${payload.spatialOcr.bottomTopWidthText}"` : "",
    payload.spatialOcr?.leftRightHeightText ? `Height margin hint: "${payload.spatialOcr.leftRightHeightText}"` : "",
    payload.geom?.detectedCols || payload.geom?.detectedRows
      ? `Geometry pre-scan: ${payload.geom?.detectedCols || 1} col(s) x ${payload.geom?.detectedRows || 1} row(s), aspect=${Number(payload.geom?.aspectRatio || 1).toFixed(2)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const systemInstruction = `You are a master Indian uPVC & Aluminium Window/Door Fabrication CAD Engineer.
Your job is to inspect hand-drawn notebook/site sketches, WhatsApp photos, or paper measurement sheets and output an exact structured CAD blueprint JSON.

CRITICAL WORKSHOP DIMENSION & SOOT MATH RULES:
1. SUPERSCRIPT SOOT (1..7) CAREFUL INSPECTION (DO NOT MERGE INTO 3-DIGIT MM!):
   - Indian fabricators write inches + soot (1..7) as a 2-digit inch number N followed by a smaller OR vertically RAISED digit S (1..7) at the upper-right corner (e.g. 55⁷, 66³, 40¹, 30², 48⁴).
   - ALWAYS inspect the bottom baseline and vertical position of the final digit in any 3-digit-looking margin number! If the last digit (1..7) sits noticeably HIGHER than the bottom baseline of the first 2 digits, it is SOOT (S/8 inch), NEVER a 3-digit millimeter value like 557mm or 663mm!
   - Formula: mm = Math.round((N + S / 8) * 25.4).
   - Examples:
     55⁷ => (55 + 7/8) * 25.4 = 55.875 * 25.4 = 1419 mm
     66³ => (66 + 3/8) * 25.4 = 66.375 * 25.4 = 1686 mm
     40¹ => (40 + 1/8) * 25.4 = 40.125 * 25.4 = 1019 mm
     30² => (30 + 2/8) * 25.4 = 30.25 * 25.4 = 768 mm
     48⁴ => (48 + 4/8) * 25.4 = 48.5 * 25.4 = 1232 mm
2. SAME-SKETCH UNIT CONSISTENCY & RECTANGLE SHAPE CHECK:
   - On the same window sketch, if one dimension is inch/soot (e.g. 55⁷ = 1419mm), the perpendicular dimension (e.g. 66³) is also in inches/soot — NOT mixed mm!
   - Cross-check the drawn rectangle's proportions: if the drawn box is visibly taller than wide, heightMm must be >= widthMm (so 66³ = 1686mm > 1419mm makes sense, whereas 663mm < 1419mm would contradict the drawing!).
3. THRESHOLD RULE (mmThreshold = ${mmThreshold}):
   - A bare flat-baseline number WITHOUT units strictly GREATER than ${mmThreshold} (e.g. 1720, 1940, 1200, 900, 600, 1340) is in millimeters (mm) directly.
   - A bare number <= ${mmThreshold} (e.g. 32, 63, 46, 70, 48, 36) is in INCHES unless 'ft'/'feet' is written -> multiply by 25.4.
4. FEET + INCHES (e.g. 5' 4", 4'6"): (ft * 12 + inches + soot/8) * 25.4.
5. Shop adjustment after conversion: add ${clearanceDeduction}mm, round to nearest ${roundingStep}mm.
6. Custom shop math note: ${mathProfile.customMathExplanation || "Standard 1 soot = 1/8 inch"}

CRITICAL CAD DRAWING STRUCTURE RULES (MATCH WORKSHOP DATASET):
1. "3T" or "3-Track" or "3T+M" or "3T+J" written inside/near ONE undivided rectangular window box (NO vertical dividing lines drawn inside; handwritten "T" with a top bar can look like "37" — inside a single rectangle it is ALWAYS "3T", NEVER "37"):
   - ALWAYS use series: "sliding_88" (1 verticalMullionsMm at [Math.round(widthMm / 2)], horizontalTransomsMm: [], and 2 pockets:
     [{ row: 0, col: 0, sashType: "slider_arrow_right", openDirection: "out", hasMesh: false, customLabel: "S1" },
      { row: 0, col: 1, sashType: "slider_arrow_left", openDirection: "out", hasMesh: true, customLabel: "S2" }]).
   - ONLY use series: "sliding_3track" (3 pockets) if 2 vertical dividing lines (3 separate panels) are explicitly drawn inside the box or "3 shutter" / "3 panel" is written.
2. "2T" or "2-Track":
   - Single frame with series: "sliding_62", verticalMullionsMm: [Math.round(widthMm / 2)], and pockets:
     [{ row: 0, col: 0, sashType: "slider_arrow_right", customLabel: "S1" },
      { row: 0, col: 1, sashType: "slider_arrow_left", customLabel: "S2" }].
3. Grid windows with vertical mullions and/or horizontal transoms (e.g. Top-light fixed "F" row over casement X-swing rows):
   - Set series: "casement_60" (or "casement_70" / "door_premium" if door).
   - Provide exact verticalMullionsMm and horizontalTransomsMm matching the drawn proportions.
   - Every grid cell (row 0..rows-1, col 0..cols-1) MUST have an entry in pockets[].
   - Cells labeled "F" or "FIX" -> sashType: "fixed".
   - Cells with cross/diagonal X or "<" / ">" swing lines -> sashType: "casement_left" or "casement_right" (or "top_hung" if V points up/down on short vent).
   - Cells with circle / fan blades -> sashType: "exhaust_fan", hasFanCutout: true.
   - Cells with "AC" -> sashType: "ac_provision".
   - Cells with horizontal louver slats -> sashType: "louver".
4. Multi-frame assemblies joined side-by-side or stacked -> put multiple frames in frames[] and connect them in couplings[] with gapMm: 2, couplerType: "flat_2mm".
5. Valid series values ONLY: casement_60, casement_70, sliding_62, sliding_88, sliding_3track, door_premium.
6. Valid color values ONLY: white, anthracite, golden_oak, walnut, matt_black, mahogany.
7. Valid glassType values ONLY: clear_5mm, clear_6mm, clear_8mm, dgu_5_12_5, frosted, tint_bronze, tint_green, tint_blue, tint_grey, reflective_mirror, pinhead.

USER'S TAUGHT SYMBOL RULES:
${activeRulesText || "(None added yet)"}
${refSummaryText ? `\nPREVIOUSLY LEARNED SKETCHES IN MEMORY:\n${refSummaryText}` : ""}`;

  const promptText = `Inspect this hand-drawn uPVC window/door sketch carefully.
1. Read bottom/top Width and left/right Height. Check closely whether any trailing digit (1..7) is raised above the baseline as a soot superscript (e.g. 55⁷, 66³, 40¹, 30²).
2. Read all interior labels ("3T", "2T", "F", swing triangles, mullions, transoms, Fan, AC).
${localHintSummary ? `\nLOCAL PRE-SCAN HINTS (verify visually against the image — trust the image if OCR misread digits):\n${localHintSummary}` : ""}
${payload.userHint?.trim() ? `\nUSER EXTRA HINT: "${payload.userHint.trim()}"` : "\nNo extra text hint was provided — rely directly on the image."}
Return ONLY strictly valid raw JSON (no markdown fences, no commentary) with this exact structure:
{
  "projectTitle": "string",
  "confidence": 95,
  "summaryHindi": "string",
  "detectedDimensionsNote": "Width=..., Height=..., Inside=...",
  "mathBreakdownHindi": "string",
  "reasoningStepsHindi": ["step 1", "step 2", "step 3"],
  "frames": [{
    "id": "F1",
    "name": "F1",
    "widthMm": 1419,
    "heightMm": 1686,
    "series": "sliding_88",
    "color": "white",
    "glassType": "clear_6mm",
    "isThreeSidedFrame": false,
    "hasCenterLock": true,
    "verticalMullionsMm": [710],
    "horizontalTransomsMm": [],
    "pockets": [{ "row": 0, "col": 0, "sashType": "slider_arrow_right", "openDirection": "out", "hasMesh": false, "customLabel": "S1" }]
  }],
  "couplings": []
}`;

  const inputBlocks: Array<
    | { type: "image"; mime_type: string; data: string }
    | { type: "text"; text: string }
  > = [
    {
      type: "image",
      mime_type: mainImage.mimeType,
      data: mainImage.base64,
    },
    {
      type: "text",
      text: promptText,
    },
  ];

  const attemptPlan: Array<{
    model: string;
    displayName: string;
    thinkingLevel: "low";
    timeoutMs: number;
  }> = [
    {
      model: GEMINI_CAD_MODEL,
      displayName: GEMINI_CAD_DISPLAY_NAME,
      thinkingLevel: "low",
      timeoutMs: 12000,
    },
    {
      model: GEMINI_CAD_FALLBACK_MODEL,
      displayName: "Gemini 3.5 Flash Lite (Fast CAD Vision)",
      thinkingLevel: "low",
      timeoutMs: 16000,
    },
    {
      model: GEMINI_CAD_FALLBACK_MODEL,
      displayName: "Gemini 3.5 Flash Lite (Fast CAD Vision)",
      thinkingLevel: "low",
      timeoutMs: 18000,
    },
  ];

  let interaction: any = null;
  let usedDisplayName = GEMINI_CAD_DISPLAY_NAME;
  let lastErr: any = null;

  for (let i = 0; i < attemptPlan.length; i++) {
    const plan = attemptPlan[i];
    try {
      interaction = await runInteractionWithTimeout(
        ai.interactions.create({
          model: plan.model,
          input: inputBlocks,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: plan.thinkingLevel,
          },
          store: false,
        }),
        plan.timeoutMs,
        plan.model
      );
      usedDisplayName = plan.displayName;
      break;
    } catch (err: any) {
      lastErr = err;
      console.warn(
        `[GeminiCAD] Attempt ${i + 1} (${plan.model}) failed (${err?.status || err?.message || err})`
      );
      if (!isTransientGeminiError(err) && i === 0) {
        continue;
      }
      if (i < attemptPlan.length - 1) {
        await sleep(500 * (i + 1));
      }
    }
  }

  if (!interaction) {
    throw lastErr || new Error("Gemini Vision मॉडल से उत्तर नहीं मिल सका।");
  }

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    const err = new Error("Gemini Vision मॉडल से खाली उत्तर मिला। कृपया पुनः प्रयास करें।") as Error & { status?: number };
    err.status = 502;
    throw err;
  }

  const cleanedJson = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: any;
  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    const objMatch = cleanedJson.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        parsed = JSON.parse(objMatch[0]);
      } catch {
        const err = new Error("Gemini Vision मॉडल का JSON आउटपुट पढ़ा नहीं जा सका।") as Error & { status?: number };
        err.status = 502;
        throw err;
      }
    } else {
      const err = new Error("Gemini Vision मॉडल का JSON आउटपुट पढ़ा नहीं जा सका।") as Error & { status?: number };
      err.status = 502;
      throw err;
    }
  }

  // Deterministic backend verification of soot math if detectedDimensionsNote has explicit W & H tokens
  const framesList: any[] = Array.isArray(parsed?.frames) ? parsed.frames : [];
  if (framesList.length === 1 && typeof parsed?.detectedDimensionsNote === "string") {
    const note = parsed.detectedDimensionsNote;
    const tokRe = "([0-9]+(?:[.\\-'][0-9]+)?(?:\\s*[⁰¹²³⁴⁵⁶⁷]|\\s*\\^\\s*[0-7]|\\s*\\d+\\s*\\/\\s*8|\\s*\\d+\\s*s)?\\s*(?:mm|cm|\"|')?)";
    const wMatch = note.match(new RegExp(`width\\s*[:=]\\s*${tokRe}`, "i"));
    const hMatch = note.match(new RegExp(`height\\s*[:=]\\s*${tokRe}`, "i"));
    if (wMatch && hMatch) {
      const pw = parseBackendDimensionToken(wMatch[1].trim(), mathProfile);
      const ph = parseBackendDimensionToken(hMatch[1].trim(), mathProfile);
      if (pw && ph && pw.mm >= 250 && ph.mm >= 250) {
        const oldW = Number(framesList[0].widthMm) || pw.mm;
        const oldH = Number(framesList[0].heightMm) || ph.mm;
        if (Math.abs(oldW - pw.mm) > 0 || Math.abs(oldH - ph.mm) > 0) {
          const sx = pw.mm / Math.max(100, oldW);
          const sy = ph.mm / Math.max(100, oldH);
          framesList[0].widthMm = pw.mm;
          framesList[0].heightMm = ph.mm;
          if (Array.isArray(framesList[0].verticalMullionsMm)) {
            framesList[0].verticalMullionsMm = framesList[0].verticalMullionsMm.map((m: number) =>
              Math.round(m * sx)
            );
          }
          if (Array.isArray(framesList[0].horizontalTransomsMm)) {
            framesList[0].horizontalTransomsMm = framesList[0].horizontalTransomsMm.map((t: number) =>
              Math.round(t * sy)
            );
          }
          parsed.mathBreakdownHindi = `${pw.explanationHindi} | ${ph.explanationHindi}`;
        }
      }
    }
  }

  const inferenceMs = Date.now() - tStart;
  const totalDims = framesList.map((f) => `${f.widthMm}×${f.heightMm}mm`).join(" + ");

  return {
    model: usedDisplayName,
    inferenceMs,
    blueprint: parsed,
    subAiReports: [
      {
        id: "ocr_math" as const,
        agentName: "1. Vision Digit & Soot-Math AI",
        verdictHindi: parsed?.mathBreakdownHindi || parsed?.detectedDimensionsNote || totalDims,
        confidence: Number(parsed?.confidence) || 94,
      },
      {
        id: "geometry" as const,
        agentName: "2. Sketch Geometry & Grid AI",
        verdictHindi:
          (Array.isArray(parsed?.reasoningStepsHindi) && parsed.reasoningStepsHindi[0]) ||
          `${framesList.length} फ्रेम (${totalDims}) पहचाने गए`,
        confidence: Number(parsed?.confidence) || 94,
      },
      {
        id: "qwen_agent" as const,
        agentName: `3. ${usedDisplayName}`,
        verdictHindi: `${parsed?.summaryHindi || "Multimodal Vision से पूर्ण CAD ब्लूप्रिंट तैयार"} (${inferenceMs}ms)`,
        confidence: Number(parsed?.confidence) || 95,
      },
    ],
  };
}

/**
 * Interactive Hindi/Hinglish CAD Engineering & Soot-Math Q&A powered by Gemini 4 Hydrogen.
 */
export async function askCadAssistantWithGeminiLLM(question: string): Promise<{
  answerHindi: string;
  model: string;
  inferenceMs: number;
}> {
  const t0 = Date.now();
  const q = (question || "").trim();
  if (!q) {
    return {
      answerHindi: "कृपया कोई सवाल लिखें — जैसे '40¹ x 30² कितना mm होगा?' या '3-ट्रैक कटिंग साइज कैसे निकलता है?'",
      model: GEMINI_CAD_DISPLAY_NAME,
      inferenceMs: 0,
    };
  }

  // Deterministic instant check for pure soot-math queries (<2ms)
  const sizePair = extractBackendSizePair(q);
  const singleTok = !sizePair ? parseBackendDimensionToken(q) : null;
  if (sizePair) {
    return {
      answerHindi: `गणित उत्तर: ${sizePair.width.explanationHindi} × ${sizePair.height.explanationHindi}`,
      model: `${GEMINI_CAD_DISPLAY_NAME} + Soot Math`,
      inferenceMs: Date.now() - t0,
    };
  }
  if (singleTok && /[\d⁰¹²³⁴⁵⁶⁷"'^/]/.test(q) && q.length < 48) {
    return {
      answerHindi: `गणित उत्तर: ${singleTok.explanationHindi}`,
      model: `${GEMINI_CAD_DISPLAY_NAME} + Soot Math`,
      inferenceMs: Date.now() - t0,
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY not configured");
  }

  const knowledge = loadBackendKnowledge();
  const knowledgeBrief = [
    `Learned workshop examples (${knowledge.examples.length}): ${knowledge.examples
      .slice(0, 8)
      .map((e) => `${e.title} [${e.blueprint.frames.map((f) => `${f.widthMm}x${f.heightMm} ${f.series}`).join("+")}]`)
      .join("; ")}`,
    `Active symbol rules (${knowledge.rules.filter((r) => r.enabled).length}): ${knowledge.rules
      .filter((r) => r.enabled)
      .slice(0, 12)
      .map((r) => `${r.symbolOrPattern} => ${r.meaning}`)
      .join("; ")}`,
  ].join("\n");

  const systemInstruction = `You are an expert Indian uPVC & Aluminium Window/Door CAD & Fabrication Assistant.
Answer concisely in clear Hindi / Hinglish (2-5 lines) based on standard uPVC engineering rules:
- Soot math: 1 soot = 1/8 inch = 3.175 mm. e.g. 40¹ = (40 + 1/8) * 25.4 = 1019 mm. Bare numbers > 200 are mm, <= 200 are inches.
- Series: Casement 60 (CWH-60), Casement 70 (DURON-70), 2-Track Sliding 62mm, 3-Track/2-Shutter+Mesh Sliding 88mm, 3-Track 112mm, Premium Door.
- Multi-frame coupling: standard 2mm flat expansion coupler between adjacent frames.
- Fabrication allowances: Outer frame 45° miter = Size + 6mm (3mm+3mm welding allowance); Steel reinforcement = Profile length - 100mm; Glass bead clearance ≈ 6mm per side; Casement sash overlap = 8mm per side.

Workshop Memory Context:
${knowledgeBrief}`;

  const interaction = await ai.interactions.create({
    model: GEMINI_CAD_MODEL,
    input: q,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: "low",
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Empty response from Gemini CAD Assistant");
  }

  return {
    answerHindi: text,
    model: GEMINI_CAD_DISPLAY_NAME,
    inferenceMs: Date.now() - t0,
  };
}
