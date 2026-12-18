import {
  AIMathProfile,
  AISketchBlueprint,
  AISketchRule,
  AITaughtSketchExample,
} from '../types/aiSketch';
import {
  compressSketchImageForStorage,
  loadAISketchExamples,
  loadAISketchRules,
  normalizeAIBlueprint,
  saveAISketchExamples,
} from './aiSketchTraining';
import { saveDatasetSample } from './datasetStorage';
import {
  extractWorkshopSizePairFromMultilineText,
  loadAIMathProfile,
  parseWorkshopDimensionToken,
} from './inchSootMath';
import {
  extractVisualSketchFingerprintFromImage,
  thinkAndSolveSketchOffline,
} from './localSketchBrain';
import { performSpatialOcr } from './paperCadVisionEngine';

export interface SubAiReportItem {
  id: 'geometry' | 'ocr_math' | 'memory' | 'qwen_agent';
  agentName: string;
  verdictHindi: string;
  confidence: number;
}

export interface LocalQwenStatus {
  ready: boolean;
  modelPresent: boolean;
  loading: boolean;
  error: string | null;
  modelFile: string;
  modelName: string;
  tokenCost: number;
  knowledgeStats: {
    totalExamples: number;
    datasetSeedCount: number;
    activeRulesCount: number;
    updatedAt: string;
  };
}

export interface GeminiVisionStatus {
  configured: boolean;
  model: string;
  displayName: string;
  localFallbackModel?: string;
}

export interface LlmSketchAnalyzeResult {
  blueprint: AISketchBlueprint;
  model: string;
  trainedExample: AITaughtSketchExample | null;
  subAiReports?: SubAiReportItem[];
  inferenceMs?: number;
  usedLlmOrchestrator?: boolean;
}

/**
 * Checks whether the primary Multimodal Vision CAD LLM (`gemini-4-hydrogen`) is configured on the server.
 */
export async function getGeminiVisionStatus(): Promise<GeminiVisionStatus | null> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Fetches live readiness & learned knowledge count of the local CAD Multi-AI + Qwen2.5-1.5B-Instruct fallback.
 */
export async function getLocalQwenAgentStatus(): Promise<LocalQwenStatus | null> {
  try {
    const res = await fetch('/api/ai/local-status');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Syncs client-side taught rules, examples, and math rules to the backend knowledge store
 * so both Gemini Vision and the Local CAD Multi-AI fallback always have everything the user taught.
 */
export async function syncMemoryToBackendAgent(params?: {
  rules?: AISketchRule[];
  examples?: AITaughtSketchExample[];
  mathProfile?: AIMathProfile;
}): Promise<{ totalExamples: number; activeRulesCount: number } | null> {
  try {
    const rules = params?.rules || loadAISketchRules();
    const examples = (params?.examples || loadAISketchExamples()).map((ex, idx) =>
      idx < 12 ? ex : { ...ex, thumbnailDataUrl: '' }
    );
    const mathProfile = params?.mathProfile || loadAIMathProfile();

    const res = await fetch('/api/ai/local-memory/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules, examples, mathProfile }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Smart Hybrid Multimodal CAD AI Pipeline:
 * 1. Extracts crisp Geometry & Handwritten Margin/Box Digits locally in-browser as pre-scan hints.
 * 2. When Gemini Vision (`gemini-4-hydrogen`) is configured on the server and no sample override is forced,
 *    runs true Multimodal Vision CAD Analysis (`/api/ai/analyze-sketch`) so the LLM actually sees the
 *    hand-drawn sketch, soot superscripts, swing triangles, and taught reference drawings!
 * 3. Automatically falls back to Backend Multi-AI + `Qwen2.5-1.5B-Instruct` (`/api/ai/local-analyze-sketch`)
 *    or the in-browser Sub-AI brain if offline/unconfigured — zero-error guarantee.
 */
export async function analyzeSketchWithLocalQwenAgent(params: {
  imageSrc: string;
  userHint?: string;
  mathProfile?: AIMathProfile;
  taughtRules?: AISketchRule[];
  taughtExamples?: AITaughtSketchExample[];
  sampleOcrOverride?: string;
}): Promise<LlmSketchAnalyzeResult> {
  const tStart = performance.now();
  const mathProfile = params.mathProfile || loadAIMathProfile();
  const taughtRules = params.taughtRules || loadAISketchRules();
  const taughtExamples = params.taughtExamples || loadAISketchExamples();

  let geminiFallbackReason = '';

  // Step 1: Try Primary Multimodal Vision CAD LLM directly FIRST (avoids slow/noisy Tesseract WASM pre-OCR!)
  if (!params.sampleOcrOverride) {
    try {
      const status = await getGeminiVisionStatus();
      if (status?.configured) {
        const visionResult = await analyzeSketchWithVisionLLM({
          imageSrc: params.imageSrc,
          userHint: params.userHint,
          mathProfile,
          taughtRules,
          taughtExamples,
        });
        return {
          ...visionResult,
          usedLlmOrchestrator: true,
        };
      }
    } catch (visionErr: any) {
      geminiFallbackReason = visionErr?.message || 'Cloud Vision unavailable';
      console.warn(
        '[CadVisionClient] Gemini Vision fallback to Backend Multi-AI + Qwen2.5-1.5B:',
        visionErr
      );
    }
  }

  // Step 2: Only when Gemini is unavailable/skipped, extract visual fingerprint + spatial margin digits locally
  const { fingerprint, geom } = await extractVisualSketchFingerprintFromImage(params.imageSrc);
  const spatialOcr = params.sampleOcrOverride
    ? {
        fullText: params.sampleOcrOverride,
        insideBoxText: '',
        bottomTopWidthText: '',
        leftRightHeightText: '',
      }
    : await performSpatialOcr(
        geom.ocrCleanDataUrl || geom.preprocessedDataUrl || params.imageSrc,
        geom.frameBox,
        undefined,
        geom
      );

  // Step 3: Fallback to Backend Multi-AI + Qwen2.5-1.5B-Instruct Orchestrator
  // Strip massive thumbnails in transient request payload; keep fingerprints + blueprints intact
  const compactExamples = taughtExamples.slice(0, 20).map((ex) => ({
    ...ex,
    thumbnailDataUrl: '',
  }));

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 22000);
    let response: Response;
    try {
      response = await fetch('/api/ai/local-analyze-sketch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          userHint: params.userHint || '',
          ocrText: spatialOcr.fullText,
          spatialOcr,
          geom: {
            aspectRatio: geom.aspectRatio,
            detectedCols: geom.detectedCols,
            detectedRows: geom.detectedRows,
            hasTopLight: geom.hasTopLight,
            mullionPositionsRel: geom.mullionPositionsRel,
            transomPositionsRel: geom.transomPositionsRel,
            cellHints: geom.cellHints,
            hasCenterLabelOnly: geom.hasCenterLabelOnly,
          },
          fingerprint,
          mathProfile,
          taughtRules: taughtRules.filter((r) => r.enabled),
          taughtExamples: compactExamples,
        }),
      });
    } finally {
      window.clearTimeout(timer);
    }

    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload?.success && payload?.blueprint) {
      const baseReports: SubAiReportItem[] = Array.isArray(payload.subAiReports)
        ? payload.subAiReports
        : [];
      if (geminiFallbackReason) {
        baseReports.unshift({
          id: 'qwen_agent',
          agentName: 'Cloud Vision Fallback Notice',
          verdictHindi: `क्लाउड Vision व्यस्त था (${geminiFallbackReason.slice(0, 80)}), इसलिए लोकल Multi-AI चला।`,
          confidence: 80,
        });
      }
      return {
        blueprint: normalizeAIBlueprint(payload.blueprint),
        model: payload.model || 'Qwen2.5-1.5B-Instruct + Multi-AI',
        trainedExample: null,
        subAiReports: baseReports,
        inferenceMs: typeof payload.inferenceMs === 'number' ? payload.inferenceMs : undefined,
        usedLlmOrchestrator: Boolean(payload.usedLlmOrchestrator),
      };
    }

    console.warn(
      `[LocalCadClient] Backend returned HTTP ${response.status}; using seamless offline Sub-AI fallback.`
    );
  } catch (err) {
    console.warn('[LocalCadClient] Backend unavailable/timed out; using seamless offline Sub-AI fallback:', err);
  }

  // Step 4: Seamless zero-error automatic fallback using in-browser Sub-AI engine
  const offline = await thinkAndSolveSketchOffline({
    imageSrc: params.imageSrc,
    userHint: [params.sampleOcrOverride, params.userHint].filter(Boolean).join('\n'),
    mathProfile,
    taughtExamplesOverride: taughtExamples,
    skipOcrIfFaster: Boolean(params.sampleOcrOverride),
  });

  const elapsedMs = Math.round(performance.now() - tStart);
  const steps = offline.blueprint.reasoningStepsHindi || [];

  return {
    blueprint: normalizeAIBlueprint(offline.blueprint),
    model: 'Local Multi-AI Engine (Auto Fallback)',
    trainedExample: offline.bestExample,
    inferenceMs: elapsedMs,
    usedLlmOrchestrator: false,
    subAiReports: [
      {
        id: 'geometry',
        agentName: '1. Geometry & Grid AI',
        verdictHindi:
          steps[0] || `${geom.detectedCols} कॉलम × ${geom.detectedRows} रो पहचान`,
        confidence: 92,
      },
      {
        id: 'ocr_math',
        agentName: '2. OCR + (N + सूत÷8)×25.4 Math AI',
        verdictHindi:
          offline.blueprint.mathBreakdownHindi || offline.blueprint.detectedDimensionsNote,
        confidence: 94,
      },
      {
        id: 'memory',
        agentName: '3. Learned Dataset & Rules AI',
        verdictHindi: offline.bestExample
          ? `डेटासेट/सिखाई गई ड्राइंग: "${offline.bestExample.title}" (${offline.bestVisualMatchPercent}%)`
          : '10-सैंपल डेटासेट और शॉप नियम लागू',
        confidence: Math.max(82, offline.bestVisualMatchPercent || 85),
      },
      {
        id: 'qwen_agent',
        agentName: '4. Local CAD Agent (Auto Fallback)',
        verdictHindi: geminiFallbackReason
          ? `ऑफलाइन Multi-AI से डिज़ाइन तैयार (${elapsedMs}ms • कारण: ${geminiFallbackReason.slice(0, 60)})`
          : `ऑफलाइन Multi-AI से डिज़ाइन तैयार (${elapsedMs}ms)`,
        confidence: offline.blueprint.confidence,
      },
    ],
  };
}

/**
 * Interactive Q&A with our CAD Engineering & Soot-Math AI
 * (Uses Gemini 4 Hydrogen when configured, with Qwen2.5-1.5B + Soot-Math offline fallback).
 */
export async function askLocalQwenAgentHindi(question: string): Promise<{
  answerHindi: string;
  model: string;
  inferenceMs: number;
}> {
  const t0 = performance.now();
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    let response: Response;
    try {
      response = await fetch('/api/ai/local-ask-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ question }),
      });
    } finally {
      window.clearTimeout(timer);
    }
    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload?.success && payload?.answerHindi) {
      return {
        answerHindi: payload.answerHindi,
        model: payload.model || 'Gemini 4 Hydrogen CAD AI',
        inferenceMs: payload.inferenceMs || Math.round(performance.now() - t0),
      };
    }
  } catch {
    // Seamless offline math/memory answer below
  }

  const profile = loadAIMathProfile();
  const sizePair = extractWorkshopSizePairFromMultilineText(question, profile);
  const singleTok = !sizePair ? parseWorkshopDimensionToken(question, profile) : null;
  const exCount = loadAISketchExamples().length;
  const ruleCount = loadAISketchRules().filter((r) => r.enabled).length;

  const fallbackAnswer = sizePair
    ? `गणित AI उत्तर: ${sizePair.width.explanationHindi} × ${sizePair.height.explanationHindi}`
    : singleTok
      ? `गणित AI उत्तर: ${singleTok.explanationHindi}`
      : `लोकल मेमोरी में अभी ${exCount} ड्राइंग उदाहरण और ${ruleCount} नियम सेव हैं। आप कोई भी साइज जैसे "40¹ x 30²" पूछ सकते हैं।`;

  return {
    answerHindi: fallbackAnswer,
    model: 'Local Math & Memory Sub-AI',
    inferenceMs: Math.round(performance.now() - t0),
  };
}

/**
 * Primary Cloud Multimodal Vision LLM (`gemini-4-hydrogen` via `/api/ai/analyze-sketch`);
 * automatically trains local offline memory from every scanned sketch too.
 */
export async function analyzeSketchWithVisionLLM(params: {
  imageSrc: string;
  userHint?: string;
  mathProfile?: AIMathProfile;
  taughtRules?: AISketchRule[];
  taughtExamples?: AITaughtSketchExample[];
  autoTrainOfflineBrain?: boolean;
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
}): Promise<LlmSketchAnalyzeResult> {
  const mathProfile = params.mathProfile || loadAIMathProfile();
  const taughtRules = params.taughtRules || loadAISketchRules();
  const taughtExamples = params.taughtExamples || loadAISketchExamples();

  const uploadDataUrl = await compressSketchImageForStorage(params.imageSrc, 1280, 0.88).catch(
    () => params.imageSrc
  );

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 48000);
  let response: Response;
  try {
    response = await fetch('/api/ai/analyze-sketch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        imageDataUrl: uploadDataUrl,
        userHint: params.userHint || '',
        ocrText: params.ocrText,
        spatialOcr: params.spatialOcr,
        geom: params.geom,
        mathProfile,
        taughtRules: taughtRules.filter((r) => r.enabled),
        referenceExamples: taughtExamples.slice(0, 3).map((ex) => ({
          title: ex.title,
          userNote: ex.userNote,
          summary: ex.blueprint?.summaryHindi,
        })),
      }),
    });
  } finally {
    window.clearTimeout(timer);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.success || !payload?.blueprint) {
    throw new Error(
      payload?.error || `LLM सर्वर त्रुटि (${response.status}): कृपया लोकल Multi-AI एजेंट उपयोग करें।`
    );
  }

  let bp = normalizeAIBlueprint(payload.blueprint);

  const hintPair = params.userHint
    ? extractWorkshopSizePairFromMultilineText(params.userHint, mathProfile)
    : null;
  if (hintPair && bp.frames.length === 1) {
    const f0 = bp.frames[0];
    const origW = Math.max(100, f0.widthMm);
    const origH = Math.max(100, f0.heightMm);
    const scaleW = hintPair.width.mm / origW;
    const scaleH = hintPair.height.mm / origH;
    bp = normalizeAIBlueprint({
      ...bp,
      mathBreakdownHindi: `${hintPair.width.explanationHindi} | ${hintPair.height.explanationHindi}`,
      frames: [
        {
          ...f0,
          widthMm: hintPair.width.mm,
          heightMm: hintPair.height.mm,
          verticalMullionsMm: f0.verticalMullionsMm.map((m) => Math.round(m * scaleW)),
          horizontalTransomsMm: f0.horizontalTransomsMm.map((t) => Math.round(t * scaleH)),
        },
      ],
    });
  }

  let trainedExample: AITaughtSketchExample | null = null;
  if (params.autoTrainOfflineBrain !== false) {
    trainedExample = await autoTrainOfflineMemoryFromLlm(params.imageSrc, bp, params.userHint);
  }

  return {
    blueprint: bp,
    model: payload.model || 'Gemini 4 Hydrogen (Multimodal CAD Vision)',
    trainedExample,
    subAiReports: Array.isArray(payload.subAiReports) ? payload.subAiReports : undefined,
    inferenceMs: typeof payload.inferenceMs === 'number' ? payload.inferenceMs : undefined,
    usedLlmOrchestrator: true,
  };
}

/**
 * Feeds structured CAD interpretation back into local + backend learned memory!
 */
export async function autoTrainOfflineMemoryFromLlm(
  imageSrc: string,
  blueprint: AISketchBlueprint,
  userHint?: string
): Promise<AITaughtSketchExample | null> {
  try {
    const [thumb, { fingerprint }] = await Promise.all([
      compressSketchImageForStorage(imageSrc, 420, 0.76),
      extractVisualSketchFingerprintFromImage(imageSrc),
    ]);

    const existing = loadAISketchExamples();
    const f0 = blueprint.frames[0];
    const dup = existing.find(
      (ex) =>
        ex.title === blueprint.projectTitle &&
        ex.blueprint.frames[0]?.widthMm === f0?.widthMm &&
        ex.blueprint.frames[0]?.heightMm === f0?.heightMm &&
        ex.blueprint.frames.length === blueprint.frames.length
    );
    if (dup) return dup;

    const newExample: AITaughtSketchExample = {
      id: `llm-ex-${Date.now()}`,
      title: blueprint.projectTitle || 'LLM Learned Sketch',
      thumbnailDataUrl: thumb,
      userNote: userHint?.trim() || blueprint.summaryHindi,
      sourceDimensionText: blueprint.detectedDimensionsNote || userHint?.trim() || undefined,
      builtFromMouseDemo: false,
      ocrText: blueprint.detectedDimensionsNote || undefined,
      visualFingerprint: fingerprint,
      blueprint: normalizeAIBlueprint(blueprint),
      createdAt: new Date().toISOString(),
    };

    const nextList = [newExample, ...existing.slice(0, 19)];
    saveAISketchExamples(nextList);
    void saveDatasetSample(newExample);
    void syncMemoryToBackendAgent({ examples: nextList });
    return newExample;
  } catch (err) {
    console.warn('Auto-training offline memory from LLM result skipped:', err);
    return null;
  }
}
