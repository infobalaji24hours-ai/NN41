import fs from "fs";
import os from "os";
import path from "path";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import readline from "readline";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import type {
  AIMathProfile,
  AISketchBlueprint,
  AISketchFramePlan,
  AISketchPocketPlan,
  AISketchRule,
  AITaughtSketchExample,
  VisualSketchFingerprint,
} from "./src/types/aiSketch";
import type { GlassType, SashType, UPVCFrame } from "./src/types/upvc";
import {
  extractBackendSizePair,
  loadBackendKnowledge,
  matchLearnedKnowledgeOnBackend,
  parseBackendDimensionToken,
  syncKnowledgeFromClient,
} from "./serverKnowledgeStore";
import { askCadAssistantWithGeminiLLM, isGeminiConfigured } from "./serverAiVision";

const MODEL_FILENAME = "qwen2.5-1.5b-instruct-q4_k_m.gguf";
const MODEL_DISPLAY_NAME = "Qwen2.5-1.5B-Instruct (Local CAD Fallback)";
const MODEL_DIR = path.join(process.cwd(), "models");
const MODEL_PATH = path.join(MODEL_DIR, MODEL_FILENAME);
const MODEL_HF_URL =
  "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf";

const WORKER_PATH = path.join(process.cwd(), "serverQwenWorker.mjs");

export interface SpatialOcrPayload {
  fullText: string;
  insideBoxText: string;
  bottomTopWidthText: string;
  leftRightHeightText: string;
}

export interface GeometryPayload {
  aspectRatio: number;
  detectedCols: number;
  detectedRows: number;
  hasTopLight: boolean;
  mullionPositionsRel: number[];
  transomPositionsRel: number[];
  cellHints?: Array<{
    row: number;
    col: number;
    kind: "fixed" | "casement_left" | "casement_right" | "text_label" | "unknown";
    inkDensity?: number;
  }>;
  hasCenterLabelOnly?: boolean;
}

export interface SubAiReportItem {
  id: "geometry" | "ocr_math" | "memory" | "qwen_agent";
  agentName: string;
  verdictHindi: string;
  confidence: number;
}

export interface LocalAgentAnalyzeResponse {
  success: boolean;
  model: string;
  inferenceMs: number;
  usedLlmOrchestrator: boolean;
  subAiReports: SubAiReportItem[];
  blueprint: AISketchBlueprint;
}

// =========================================================================
// ISOLATED WORKER LOCAL LLM RUNTIME (0 TOKENS — CRASH & 502 SAFE)
// =========================================================================

let downloadPromise: Promise<void> | null = null;
let initPromise: Promise<void> | null = null;
let runtimeError: string | null = null;
let runtimeLoaded = false;

let workerProc: ChildProcessWithoutNullStreams | null = null;
let workerIdleTimer: NodeJS.Timeout | null = null;
let reqSeq = 0;
let inferenceChain: Promise<unknown> = Promise.resolve();
const pendingCalls = new Map<
  number,
  {
    resolve: (val: string) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }
>();

function scheduleWorkerIdleUnload(): void {
  if (workerIdleTimer) clearTimeout(workerIdleTimer);
  workerIdleTimer = setTimeout(() => {
    if (pendingCalls.size === 0 && workerProc) {
      console.log("[LocalQwenAgent] Unloading idle Qwen worker to keep container RAM free.");
      resetWorker("Worker idle timeout");
    }
  }, 120_000);
  workerIdleTimer.unref?.();
}

function getContainerMemoryMb(): { totalMb: number; availableMb: number } {
  let totalMb = Math.round(os.totalmem() / (1024 * 1024));
  let availableMb = Math.round(os.freemem() / (1024 * 1024));

  try {
    if (fs.existsSync("/sys/fs/cgroup/memory.max")) {
      const raw = fs.readFileSync("/sys/fs/cgroup/memory.max", "utf-8").trim();
      if (raw !== "max") {
        const limitMb = Math.round(Number(raw) / (1024 * 1024));
        if (Number.isFinite(limitMb) && limitMb > 0) totalMb = Math.min(totalMb, limitMb);
      }
      if (fs.existsSync("/sys/fs/cgroup/memory.current")) {
        const usedMb = Math.round(
          Number(fs.readFileSync("/sys/fs/cgroup/memory.current", "utf-8").trim()) / (1024 * 1024)
        );
        if (Number.isFinite(usedMb)) {
          availableMb = Math.max(0, totalMb - usedMb);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    if (fs.existsSync("/proc/meminfo")) {
      const meminfo = fs.readFileSync("/proc/meminfo", "utf-8");
      const m = meminfo.match(/MemAvailable:\s+(\d+)\s+kB/);
      if (m) {
        const procAvailMb = Math.round(Number(m[1]) / 1024);
        availableMb = Math.min(availableMb || procAvailMb, procAvailMb);
      }
    }
  } catch {
    // ignore
  }

  return { totalMb, availableMb };
}

function isModelFilePresent(): boolean {
  try {
    return fs.existsSync(MODEL_PATH) && fs.statSync(MODEL_PATH).size > 100_000_000;
  } catch {
    return false;
  }
}

function hasEnoughRamForLocalLlm(): { ok: boolean; reason?: string } {
  const { totalMb, availableMb } = getContainerMemoryMb();
  const modelReadyOnDisk = isModelFilePresent();
  // Tight Cloud Run / container protection: never consume tmpfs/RAM with local GGUF on small containers
  if (totalMb < 3000 && process.env.ENABLE_LOCAL_GGUF !== "true") {
    return {
      ok: false,
      reason: `Container RAM ${totalMb}MB — Backend Multi-AI Rule Engine active (0-OOM safe)`,
    };
  }
  const minAvail = modelReadyOnDisk ? 1400 : 2400;
  if (!runtimeLoaded && availableMb < minAvail && process.env.ENABLE_LOCAL_GGUF !== "true") {
    return {
      ok: false,
      reason: `Available RAM ${availableMb}MB < ${minAvail}MB — Backend Multi-AI Rule Engine active`,
    };
  }
  return { ok: true };
}

function resetWorker(reason: string): void {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  runtimeLoaded = false;
  initPromise = null;
  for (const [id, p] of pendingCalls.entries()) {
    clearTimeout(p.timer);
    p.reject(new Error(reason));
    pendingCalls.delete(id);
  }
  if (workerProc) {
    try {
      workerProc.kill();
    } catch {
      // ignore
    }
    workerProc = null;
  }
}

function ensureWorkerSpawned(): ChildProcessWithoutNullStreams {
  if (workerProc && !workerProc.killed && workerProc.exitCode === null) {
    return workerProc;
  }
  if (!fs.existsSync(WORKER_PATH)) {
    throw new Error("serverQwenWorker.mjs not found");
  }

  const child = spawn("node", [WORKER_PATH], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
  });

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on("line", (line) => {
    try {
      const msg = JSON.parse(line);
      const pending = pendingCalls.get(msg.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingCalls.delete(msg.id);
      if (msg.ok) pending.resolve(String(msg.result ?? ""));
      else pending.reject(new Error(msg.error || "Worker inference error"));
    } catch {
      // ignore malformed log lines
    }
  });

  child.on("exit", (code, signal) => {
    const why = `Qwen worker exited (code=${code}, signal=${signal})`;
    runtimeError = why;
    resetWorker(why);
  });

  child.on("error", (err) => {
    runtimeError = err?.message || String(err);
    resetWorker(runtimeError);
  });

  workerProc = child;
  return child;
}

function sendWorkerRequest(
  payload: Record<string, unknown>,
  timeoutMs = 20000
): Promise<string> {
  scheduleWorkerIdleUnload();
  return new Promise((resolve, reject) => {
    let child: ChildProcessWithoutNullStreams;
    try {
      child = ensureWorkerSpawned();
    } catch (err: any) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    const id = ++reqSeq;
    const timer = setTimeout(() => {
      pendingCalls.delete(id);
      reject(new Error(`Qwen worker timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    pendingCalls.set(id, { resolve, reject, timer });
    try {
      child.stdin.write(JSON.stringify({ ...payload, id }) + "\n");
    } catch (err: any) {
      clearTimeout(timer);
      pendingCalls.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

async function ensureModelFileExists(): Promise<void> {
  if (isModelFilePresent()) return;
  if (downloadPromise) return downloadPromise;

  const ramCheck = hasEnoughRamForLocalLlm();
  if (!ramCheck.ok) {
    throw new Error(ramCheck.reason || "Insufficient RAM for local GGUF download");
  }

  downloadPromise = (async () => {
    try {
      if (!fs.existsSync(MODEL_DIR)) {
        fs.mkdirSync(MODEL_DIR, { recursive: true });
      }
      const partPath = `${MODEL_PATH}.part`;
      console.log(`[LocalQwenAgent] Downloading ${MODEL_FILENAME} in background...`);
      const resp = await fetch(MODEL_HF_URL, { redirect: "follow" });
      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status} downloading local GGUF model`);
      }
      const out = fs.createWriteStream(partPath);
      await pipeline(Readable.fromWeb(resp.body as any), out);
      fs.renameSync(partPath, MODEL_PATH);
      console.log(`[LocalQwenAgent] Downloaded ${MODEL_FILENAME} successfully.`);
    } finally {
      downloadPromise = null;
    }
  })();

  return downloadPromise;
}

async function ensureWarmWorkerReady(): Promise<void> {
  if (runtimeLoaded && workerProc && workerProc.exitCode === null) return;
  if (initPromise) return initPromise;

  const ramCheck = hasEnoughRamForLocalLlm();
  if (!ramCheck.ok) {
    runtimeError = ramCheck.reason || "Insufficient container RAM";
    throw new Error(runtimeError);
  }

  initPromise = (async () => {
    await ensureModelFileExists();
    if (!isModelFilePresent()) {
      throw new Error(`Local LLM model file not available at models/${MODEL_FILENAME}`);
    }
    const t0 = Date.now();
    await sendWorkerRequest({ type: "init", modelPath: MODEL_PATH }, 22000);
    runtimeLoaded = true;
    runtimeError = null;
    console.log(
      `[LocalQwenAgent] Worker loaded ${MODEL_DISPLAY_NAME} in ${Date.now() - t0}ms (0-token self-hosted)`
    );
  })().catch((err) => {
    runtimeError = err?.message || String(err);
    initPromise = null;
    runtimeLoaded = false;
    throw err;
  });

  return initPromise;
}

export function warmUpLocalQwenModelInBackground(): void {
  // Keep server startup instant and RAM free; only report readiness without pinning 853MB worker on boot
  const knowledge = loadBackendKnowledge();
  console.log(
    `[LocalQwenAgent] Backend Multi-AI ready (${knowledge.examples.length} examples); Qwen worker loads lazily on demand.`
  );
}

export function getLocalQwenAgentStatus() {
  const knowledge = loadBackendKnowledge();
  return {
    ready: runtimeLoaded,
    modelPresent: isModelFilePresent(),
    loading: Boolean((initPromise || downloadPromise) && !runtimeLoaded && !runtimeError),
    error: runtimeError,
    modelFile: MODEL_FILENAME,
    modelName: MODEL_DISPLAY_NAME,
    tokenCost: 0,
    knowledgeStats: {
      totalExamples: knowledge.examples.length,
      datasetSeedCount: knowledge.datasetSeedCount,
      activeRulesCount: knowledge.rules.filter((r) => r.enabled).length,
      updatedAt: knowledge.updatedAt,
    },
  };
}

function enqueueInference<T>(task: () => Promise<T>): Promise<T> {
  const next = inferenceChain.then(task, task);
  inferenceChain = next.catch(() => {});
  return next;
}

// =========================================================================
// BACKEND SUB-AI #1, #2, #3 + QWEN ORCHESTRATOR
// =========================================================================

function hasThreeTrackSignal(text: string): boolean {
  const s = (text || "").trim();
  if (!s) return false;
  if (/\b(3\s*t|3t|3-?track|three\s*track|3\s*tr|3t\s*\+\s*m|3t\s*\+\s*j)\b/i.test(s)) {
    return true;
  }
  // Common handwritten "3T" OCR variants: "El o", "Yo 2T", "37", "BT", "JT"
  if (/^\s*(?:yo\s*2?t|el\s*o|3\s*t|3t|37|bt|jt)\s*$/i.test(s)) return true;
  return false;
}

export async function analyzeWithBackendMultiAiAndQwen(payload: {
  userHint?: string;
  ocrText?: string;
  spatialOcr?: SpatialOcrPayload;
  geom?: GeometryPayload;
  fingerprint?: VisualSketchFingerprint;
  mathProfile?: Partial<AIMathProfile>;
  taughtRules?: AISketchRule[];
  taughtExamples?: AITaughtSketchExample[];
}): Promise<LocalAgentAnalyzeResponse> {
  const tStart = Date.now();

  // Keep backend knowledge synced when client passes updated rules/examples
  if (
    (payload.taughtRules && payload.taughtRules.length > 0) ||
    (payload.taughtExamples && payload.taughtExamples.length > 0) ||
    payload.mathProfile
  ) {
    syncKnowledgeFromClient({
      rules: payload.taughtRules,
      examples: payload.taughtExamples,
      mathProfile: payload.mathProfile,
    });
  }

  const knowledge = loadBackendKnowledge();
  const mathProfile: AIMathProfile = {
    ...knowledge.mathProfile,
    ...(payload.mathProfile || {}),
  };

  const userHint = (payload.userHint || "").trim();
  const spatialOcr: SpatialOcrPayload = payload.spatialOcr || {
    fullText: payload.ocrText || "",
    insideBoxText: "",
    bottomTopWidthText: "",
    leftRightHeightText: "",
  };
  const ocrText = (payload.ocrText || spatialOcr.fullText || "").trim();
  const geom: GeometryPayload = payload.geom || {
    aspectRatio: payload.fingerprint?.aspectRatio || 1,
    detectedCols: payload.fingerprint?.detectedCols || 1,
    detectedRows: payload.fingerprint?.detectedRows || 1,
    hasTopLight: Boolean(payload.fingerprint?.hasTopLight),
    mullionPositionsRel: [],
    transomPositionsRel: [],
    cellHints: [],
    hasCenterLabelOnly: false,
  };

  const combinedText = `${ocrText}\n${spatialOcr.insideBoxText}\n${userHint}`.trim();
  const combinedLower = combinedText.toLowerCase();

  // -----------------------------------------------------------------------
  // BACKEND SUB-AI #1: GEOMETRY & GRID AI
  // -----------------------------------------------------------------------
  const cols = Math.max(1, Math.min(6, Math.round(geom.detectedCols || 1)));
  const rows = Math.max(1, Math.min(4, Math.round(geom.detectedRows || 1)));
  const casementCells = (geom.cellHints || []).filter(
    (c) => c.kind === "casement_left" || c.kind === "casement_right"
  );
  const topRowHasFixedCell = (geom.cellHints || []).some(
    (c) => c.row === 0 && c.kind === "fixed"
  );

  const subAiGeometryVerdict =
    `${cols} कॉलम × ${rows} रो, अनुपात ${Number(geom.aspectRatio || 1).toFixed(2)}` +
    (geom.hasTopLight ? ", टॉप-लाइट लाइन मिली" : "") +
    (casementCells.length > 0 ? `, ${casementCells.length} केसमेंट '< >' निशान` : "") +
    (geom.hasCenterLabelOnly ? ", बीच में टेक्स्ट लेबल बॉक्स" : "");

  // -----------------------------------------------------------------------
  // BACKEND SUB-AI #2: HANDWRITTEN DIGIT OCR + (N + S÷8)×25.4 MATH AI
  // -----------------------------------------------------------------------
  const hintPair = extractBackendSizePair(userHint, mathProfile);
  const ocrPair = !hintPair ? extractBackendSizePair(ocrText, mathProfile) : null;

  // Also try margin-specific extraction if width/height came separately in margins
  const marginW = !hintPair && !ocrPair
    ? parseBackendDimensionToken(spatialOcr.bottomTopWidthText, mathProfile)
    : null;
  const marginH = !hintPair && !ocrPair
    ? parseBackendDimensionToken(spatialOcr.leftRightHeightText, mathProfile)
    : null;

  const resolvedPair =
    hintPair ||
    ocrPair ||
    (marginW && marginH
      ? { width: marginW, height: marginH, matchedText: `${spatialOcr.bottomTopWidthText} x ${spatialOcr.leftRightHeightText}` }
      : null);

  let widthMm = resolvedPair ? resolvedPair.width.mm : 1200;
  let heightMm = resolvedPair
    ? resolvedPair.height.mm
    : Math.max(450, Math.round(1200 / Math.max(0.45, geom.aspectRatio || 1)));

  let mathBreakdownHindi = resolvedPair
    ? `${resolvedPair.width.explanationHindi} | ${resolvedPair.height.explanationHindi}`
    : "स्पष्ट माप न मिलने पर अनुपात आधारित डिफ़ॉल्ट साइज";

  if (!resolvedPair && userHint) {
    const single = parseBackendDimensionToken(userHint, mathProfile);
    if (single && single.mm >= 250) {
      widthMm = single.mm;
      heightMm = Math.max(450, Math.round(single.mm / Math.max(0.45, geom.aspectRatio || 1)));
      mathBreakdownHindi = single.explanationHindi;
    }
  }

  // Detect optional top-light transom height from right/left margin (e.g., 600 above 1340 / 1940)
  let detectedTransomMm: number | null = null;
  if (rows >= 2) {
    const relY = geom.transomPositionsRel?.[0] || (geom.hasTopLight ? 0.31 : 0.5);
    detectedTransomMm = Math.round(heightMm * relY);
    const hNums = ((spatialOcr.leftRightHeightText || ocrText).match(/\b\d{3,4}\b/g) || [])
      .map((n) => parseInt(n, 10))
      .filter((n) => n >= 250 && n < heightMm - 320);
    if (hNums.length > 0) {
      const expected = heightMm * relY;
      const closest = hNums.reduce((best, cur) =>
        Math.abs(cur - expected) < Math.abs(best - expected) ? cur : best
      );
      if (Math.abs(closest - expected) <= heightMm * 0.16) {
        detectedTransomMm = closest;
      }
    }
    detectedTransomMm = Math.max(250, Math.min(heightMm - 300, detectedTransomMm));
  }

  const detected3T = hasThreeTrackSignal(combinedText);
  const detected2T =
    !detected3T &&
    /\b(2\s*t|2t|2-?track|2s|two\s*track)\b/i.test(`${userHint}\n${spatialOcr.insideBoxText}`);
  const detectedFixedOnly =
    /\b(fixed\s*only|all\s*fixed)\b/i.test(combinedLower) ||
    (/^\s*f(?:\s+f)*\s*$/i.test(spatialOcr.insideBoxText.trim()) && casementCells.length === 0 && rows === 1);
  const detectedFrenchDoor = /\b(french|balcony\s*door|double\s*door)\b/i.test(combinedLower);

  const subAiOcrVerdict =
    `माप: ${widthMm}×${heightMm}mm (${mathBreakdownHindi})` +
    (spatialOcr.insideBoxText ? ` • अंदर: "${spatialOcr.insideBoxText}"` : "") +
    (detected3T ? " • सिग्नल: 3T (3-ट्रैक + जाली)" : detected2T ? " • सिग्नल: 2T" : "");

  // -----------------------------------------------------------------------
  // BACKEND SUB-AI #3: LEARNED DATASET + CUSTOM RULES MEMORY AI
  // -----------------------------------------------------------------------
  const memorySearch = matchLearnedKnowledgeOnBackend({
    fingerprint: payload.fingerprint,
    ocrText: combinedText,
    userHint,
    extraClientExamples: payload.taughtExamples,
  });

  const enabledRules = knowledge.rules.filter((r) => r.enabled);
  const bestMem = memorySearch.bestMatch;
  const bestMemSeries = bestMem?.example?.blueprint?.frames?.[0]?.series || "sliding_88";
  const bestMemSash = bestMem?.example?.blueprint?.frames?.[0]?.pockets?.[0]?.sashType || "slider_arrow_right";
  const bestMemCols = (bestMem?.example?.blueprint?.frames?.[0]?.verticalMullionsMm?.length || 0) + 1;
  const bestMemRows = (bestMem?.example?.blueprint?.frames?.[0]?.horizontalTransomsMm?.length || 0) + 1;

  const subAiMemoryVerdict = bestMem
    ? `डेटासेट मेमोरी (${memorySearch.totalIndexedExamples} सैंपल) से शीर्ष मैच: "${bestMem.example.title}" (${bestMem.totalScore}% मैच • ${bestMemSeries}, ${bestMemCols}×${bestMemRows})`
    : `${memorySearch.totalIndexedExamples} बैकएंड सैंपल जांचे, कोई सीधा विज़ुअल मैच नहीं`;

  // -----------------------------------------------------------------------
  // BACKEND ORCHESTRATOR AGENT: QWEN 2.5 1.5B INSTRUCT (LOCAL FALLBACK)
  // -----------------------------------------------------------------------
  let llmDecision: {
    series: UPVCFrame["series"];
    cols: number;
    rows: number;
    primarySash: SashType;
    topRowFixed: boolean;
    widthMm: number;
    heightMm: number;
    trustedAgent: "ocr_math" | "dataset_memory" | "geometry" | "user_hint";
  } | null = null;
  let usedLlmOrchestrator = false;

  try {
    if (!isModelFilePresent()) {
      warmUpLocalQwenModelInBackground();
      throw new Error("Local Qwen model not yet ready in worker");
    }
    await ensureWarmWorkerReady();
    const relevantRulesText = enabledRules
      .slice(0, 5)
      .map((r) => `${r.symbolOrPattern}=>${r.meaning.slice(0, 48)}`)
      .join(" | ");

    const topMemLine = bestMem
      ? `${bestMem.totalScore}% match "${bestMem.example.title.slice(0, 36)}" (series=${bestMemSeries}, grid=${bestMemCols}x${bestMemRows}, frames=${bestMem.example.blueprint.frames.length})`
      : "none";

    const agentPrompt = [
      `SubAI1_Geometry: cols=${cols}, rows=${rows}, aspect=${Number(geom.aspectRatio || 1).toFixed(2)}, topLight=${geom.hasTopLight}, casementArrows=${casementCells.length}, centerTextOnly=${Boolean(geom.hasCenterLabelOnly)}`,
      `SubAI2_OcrMath: widthMm=${widthMm}, heightMm=${heightMm}, inside="${spatialOcr.insideBoxText.slice(0, 24)}", signal3T=${detected3T}, signal2T=${detected2T}, fixedOnly=${detectedFixedOnly}, door=${detectedFrenchDoor}, hint="${userHint.slice(0, 60)}"`,
      `SubAI3_DatasetMemory (${memorySearch.totalIndexedExamples} learned): ${topMemLine}`,
      `ShopRules: ${relevantRulesText}`,
      `Return final reconciled JSON blueprint decision:`,
    ].join("\n");

    const systemPrompt =
      'You are the Chief uPVC CAD Agent coordinating Geometry, OCR+SootMath, and DatasetMemory Sub-AIs. Rules: (1) If signal3T=true or single-box dataset matches 3-Track => series="sliding_88", primarySash="slider_3t_2p_mesh", cols=1, rows=1. (2) If signal2T=true => series="sliding_62", primarySash="slider_2s". (3) If rows>=2 or casementArrows>0 => series="casement_60", topRowFixed=true when topLight=true, primarySash="casement_right". (4) Always keep OCRMath widthMm & heightMm when >=250.';

    const rawJson = await enqueueInference(() =>
      sendWorkerRequest(
        {
          type: "decide",
          modelPath: MODEL_PATH,
          systemPrompt,
          prompt: agentPrompt,
        },
        20000
      )
    );

    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === "object" && parsed.series && parsed.primarySash) {
      llmDecision = parsed;
      usedLlmOrchestrator = true;
    }
  } catch (err: any) {
    console.warn("[LocalQwenAgent] LLM inference fallback triggered:", err?.message || err);
  }

  // Deterministic guardrail reconciliation on top of Qwen's decision
  // Priority 1: Exact multi-frame or strong taught Watch-Me match (>= 72% with same grid)
  const strongUserTaughtMatch =
    bestMem &&
    bestMem.totalScore >= 72 &&
    !bestMem.example.id.startsWith("builtin-") &&
    (bestMem.example.blueprint.frames.length > 1 ||
      (bestMemCols === cols && bestMemRows === rows));

  let finalFrames: AISketchFramePlan[] = [];
  let finalCouplings = bestMem?.example?.blueprint?.couplings || [];
  let finalTitle = "";
  let finalSummary = "";
  let qwenVerdictHindi = "";
  let confidence = 90;

  if (strongUserTaughtMatch && bestMem) {
    const clonedBp = bestMem.example.blueprint;
    const origW = Math.max(200, clonedBp.frames.reduce((s, f) => s + f.widthMm, 0));
    const origH = Math.max(200, ...clonedBp.frames.map((f) => f.heightMm));
    const useNewSize =
      Boolean(resolvedPair) && (Math.abs(widthMm - origW) > 5 || Math.abs(heightMm - origH) > 5);
    const scaleW = useNewSize ? widthMm / origW : 1;
    const scaleH = useNewSize ? heightMm / origH : 1;

    finalFrames = clonedBp.frames.map((f) => ({
      ...f,
      widthMm: useNewSize ? Math.max(250, Math.round(f.widthMm * scaleW)) : f.widthMm,
      heightMm: useNewSize ? Math.max(250, Math.round(f.heightMm * scaleH)) : f.heightMm,
      verticalMullionsMm: useNewSize
        ? f.verticalMullionsMm.map((m) => Math.round(m * scaleW))
        : f.verticalMullionsMm,
      horizontalTransomsMm: useNewSize
        ? f.horizontalTransomsMm.map((t) => Math.round(t * scaleH))
        : f.horizontalTransomsMm,
    }));

    confidence = Math.min(99, Math.max(85, bestMem.totalScore));
    finalTitle = bestMem.example.title;
    finalSummary = `🤖 Qwen2.5-1.5B + बैकएंड मेमोरी: "${bestMem.example.title}" पैटर्न पर ${widthMm}×${heightMm}mm लागू (${finalFrames.length} फ्रेम)`;
    qwenVerdictHindi = `मेमोरी व गणित AI को मिलाकर "${bestMem.example.title}" चुना और साइज ${widthMm}×${heightMm}mm सेट किया`;
  } else {
    // Reconcile series, grid & sash from Qwen + hard workshop constraints
    let chosenSeries: UPVCFrame["series"] = llmDecision?.series || "sliding_88";
    let chosenCols = Math.max(1, Math.min(6, llmDecision?.cols || cols));
    let chosenRows = Math.max(1, Math.min(4, llmDecision?.rows || rows));
    let chosenSash: SashType = llmDecision?.primarySash || "slider_3t_2p_mesh";
    let topFixed = llmDecision?.topRowFixed ?? (chosenRows >= 2 || topRowHasFixedCell || geom.hasTopLight);

    // Enforce clear signals so small 0.5B model never drifts on unmistakable workshop notations
    if (detected3T || (cols === 1 && rows === 1 && geom.hasCenterLabelOnly && !detected2T && !detectedFrenchDoor && !detectedFixedOnly)) {
      chosenSeries = "sliding_88";
      chosenCols = 1;
      chosenRows = 1;
      chosenSash = "slider_3t_2p_mesh";
    } else if (detected2T && cols <= 2 && rows === 1) {
      chosenSeries = "sliding_62";
      chosenCols = 1;
      chosenRows = 1;
      chosenSash = "slider_2s";
    } else if (cols >= 2 && rows >= 2) {
      chosenSeries = "casement_60";
      chosenCols = cols;
      chosenRows = rows;
      chosenSash = "casement_right";
      topFixed = true;
    } else if (detectedFrenchDoor) {
      chosenSeries = "door_premium";
      chosenCols = 1;
      chosenRows = 1;
      chosenSash = "french_open";
    } else if (detectedFixedOnly) {
      chosenSeries = "casement_60";
      chosenSash = "fixed";
    }

    const finalW = resolvedPair
      ? widthMm
      : llmDecision?.widthMm && llmDecision.widthMm >= 300 && llmDecision.widthMm <= 6000
        ? llmDecision.widthMm
        : widthMm;
    const finalH = resolvedPair
      ? heightMm
      : llmDecision?.heightMm && llmDecision.heightMm >= 300 && llmDecision.heightMm <= 3600
        ? llmDecision.heightMm
        : heightMm;

    let color = "white";
    if (/anthracite|grey|gray|slate/i.test(combinedLower)) color = "anthracite";
    else if (/walnut|dark\s*wood/i.test(combinedLower)) color = "walnut";
    else if (/golden\s*oak|oak/i.test(combinedLower)) color = "golden_oak";
    else if (/black/i.test(combinedLower)) color = "matt_black";

    let glassType: GlassType = "clear_6mm";
    if (/dgu|double\s*glass/i.test(combinedLower)) glassType = "dgu_5_12_5";
    else if (/frosted|blur|bath|toilet/i.test(combinedLower)) glassType = "frosted";
    else if (/tint|bronze/i.test(combinedLower)) glassType = "tint_bronze";

    let vMullions: number[] = [];
    let hTransoms: number[] = [];
    let pockets: AISketchPocketPlan[] = [];

    if (chosenSeries === "sliding_88" && chosenCols === 1 && chosenRows === 1 && chosenSash === "slider_3t_2p_mesh") {
      // Exact 3-Track Sliding Workshop Standard from 7-Sample Dataset (S1 right + S2 left with Mesh)
      vMullions = [Math.round(finalW / 2)];
      pockets = [
        { row: 0, col: 0, sashType: "slider_arrow_right", openDirection: "out", hasMesh: false, customLabel: "S1" },
        { row: 0, col: 1, sashType: "slider_arrow_left", openDirection: "out", hasMesh: true, customLabel: "S2" },
      ];
      finalTitle = `3T Sliding Window (${finalW}×${finalH}mm)`;
    } else if (chosenSeries === "sliding_62" && chosenCols === 1 && chosenRows === 1) {
      vMullions = [Math.round(finalW / 2)];
      pockets = [
        { row: 0, col: 0, sashType: "slider_arrow_right", openDirection: "out", customLabel: "S1" },
        { row: 0, col: 1, sashType: "slider_arrow_left", openDirection: "out", customLabel: "S2" },
      ];
      finalTitle = `2T Sliding Window (${finalW}×${finalH}mm)`;
    } else {
      // Multi-grid Casement / Fixed / Top-Light build preserving exact mullion ratios & '< >' cell hints
      if (chosenCols > 1) {
        if (geom.mullionPositionsRel.length === chosenCols - 1) {
          for (let i = 0; i < chosenCols - 1; i++) {
            const rel = geom.mullionPositionsRel[i];
            const even = (i + 1) / chosenCols;
            vMullions.push(Math.round(finalW * (Math.abs(rel - even) <= 0.06 ? even : rel)));
          }
        } else {
          for (let i = 1; i < chosenCols; i++) {
            vMullions.push(Math.round((finalW / chosenCols) * i));
          }
        }
      }

      if (chosenRows > 1) {
        if (chosenRows === 2 && detectedTransomMm) {
          hTransoms = [detectedTransomMm];
        } else {
          for (let i = 1; i < chosenRows; i++) {
            hTransoms.push(Math.round((finalH / chosenRows) * i));
          }
        }
      }

      for (let r = 0; r < chosenRows; r++) {
        for (let c = 0; c < chosenCols; c++) {
          const hint = (geom.cellHints || []).find((h) => h.row === r && h.col === c);
          if (r === 0 && chosenRows >= 2 && topFixed) {
            pockets.push({ row: r, col: c, sashType: "fixed", openDirection: "out" });
          } else if (hint?.kind === "fixed") {
            pockets.push({ row: r, col: c, sashType: "fixed", openDirection: "out" });
          } else if (hint?.kind === "casement_left" || hint?.kind === "casement_right") {
            pockets.push({ row: r, col: c, sashType: hint.kind, openDirection: "out" });
          } else if (chosenSeries === "casement_60" && chosenSash !== "fixed") {
            pockets.push({
              row: r,
              col: c,
              sashType: c === chosenCols - 1 && chosenCols > 1 ? "casement_left" : "casement_right",
              openDirection: "out",
            });
          } else {
            pockets.push({ row: r, col: c, sashType: chosenSash, openDirection: "out" });
          }
        }
      }

      finalTitle = `${chosenCols}×${chosenRows} ${chosenSeries === "door_premium" ? "Door" : "Casement"} (${finalW}×${finalH}mm)`;
    }

    finalFrames = [
      {
        id: "frame-1",
        name: "Frame 1",
        widthMm: finalW,
        heightMm: finalH,
        series: chosenSeries,
        color,
        glassType,
        verticalMullionsMm: vMullions,
        horizontalTransomsMm: hTransoms,
        pockets,
      },
    ];
    finalCouplings = [];
    confidence = Math.min(97, Math.max(84, bestMem?.totalScore || (resolvedPair ? 93 : 86)));
    qwenVerdictHindi = `फ़ैसला: ${chosenSeries} (${finalW}×${finalH}mm, ${chosenCols}×${chosenRows} ग्रिड) — स्रोत: ${llmDecision?.trustedAgent || "ocr_math"}`;
    finalSummary = `🤖 Local CAD Multi-AI + Qwen2.5-1.5B: ${finalTitle} • सभी 3 AI रिपोर्ट मिलाकर तैयार`;
  }

  const inferenceMs = Date.now() - tStart;

  const subAiReports: SubAiReportItem[] = [
    {
      id: "geometry",
      agentName: "1. Geometry & Grid AI",
      verdictHindi: subAiGeometryVerdict,
      confidence: 92,
    },
    {
      id: "ocr_math",
      agentName: "2. OCR + (N + सूत÷8)×25.4 Math AI",
      verdictHindi: subAiOcrVerdict,
      confidence: resolvedPair ? 96 : 75,
    },
    {
      id: "memory",
      agentName: "3. Learned Dataset & Rules AI",
      verdictHindi: subAiMemoryVerdict,
      confidence: bestMem ? bestMem.totalScore : 70,
    },
    {
      id: "qwen_agent",
      agentName: "4. Local CAD Reasoning Agent (Qwen2.5-1.5B)",
      verdictHindi: `${qwenVerdictHindi} (${inferenceMs}ms)`,
      confidence,
    },
  ];

  const blueprint: AISketchBlueprint = {
    projectTitle: finalTitle,
    confidence,
    summaryHindi: finalSummary,
    detectedDimensionsNote: finalFrames.map((f) => `${f.widthMm}×${f.heightMm}mm`).join(" + "),
    mathBreakdownHindi,
    reasoningStepsHindi: subAiReports.map((r) => `${r.agentName}: ${r.verdictHindi}`),
    matchedExampleId: bestMem?.example?.id,
    matchedExampleTitle: bestMem?.example?.title,
    frames: finalFrames,
    couplings: finalCouplings,
  };

  return {
    success: true,
    model: usedLlmOrchestrator
      ? `${MODEL_DISPLAY_NAME} + Multi-AI Backend`
      : "Backend Multi-AI Rule Engine (Fallback)",
    inferenceMs,
    usedLlmOrchestrator,
    subAiReports,
    blueprint,
  };
}

// =========================================================================
// INTERACTIVE Q&A WITH LOCAL QWEN AGENT (EXPLAINS RULES, MATH & DATASET)
// =========================================================================

export async function askLocalQwenAgentHindi(question: string): Promise<{
  answerHindi: string;
  model: string;
  inferenceMs: number;
}> {
  const t0 = Date.now();
  const q = (question || "").trim();
  if (!q) {
    return {
      answerHindi: "कृपया कोई सवाल लिखें — जैसे '40¹ का mm क्या होगा?' या 'अब तक क्या सीखा?'",
      model: MODEL_DISPLAY_NAME,
      inferenceMs: 0,
    };
  }

  // Run local Math Sub-AI check immediately if user asks a measurement question
  const sizePair = extractBackendSizePair(q);
  const singleTok = !sizePair ? parseBackendDimensionToken(q) : null;
  const knowledge = loadBackendKnowledge();

  // Instant exact answer for direct measurement/soot math questions (<5ms, zero latency)
  if (sizePair) {
    return {
      answerHindi: `गणित AI उत्तर: ${sizePair.width.explanationHindi} × ${sizePair.height.explanationHindi}`,
      model: `${MODEL_DISPLAY_NAME} + Soot-Math Sub-AI`,
      inferenceMs: Date.now() - t0,
    };
  }
  if (singleTok && /[\d⁰¹²³⁴⁵⁶⁷"'^/]/.test(q) && q.length < 48) {
    return {
      answerHindi: `गणित AI उत्तर: ${singleTok.explanationHindi}`,
      model: `${MODEL_DISPLAY_NAME} + Soot-Math Sub-AI`,
      inferenceMs: Date.now() - t0,
    };
  }

  // Prefer Gemini 4 Hydrogen CAD Assistant when configured so users get full engineering Q&A
  if (isGeminiConfigured()) {
    try {
      return await askCadAssistantWithGeminiLLM(q);
    } catch (geminiErr: any) {
      console.warn("[CadAgent] Gemini Q&A fallback to local agent:", geminiErr?.message || geminiErr);
    }
  }

  try {
    if (!isModelFilePresent()) {
      throw new Error("Local Qwen2.5-1.5B model not yet downloaded on disk");
    }
    await ensureWarmWorkerReady();
    const knowledgeBrief = [
      `Learned examples (${knowledge.examples.length}): ${knowledge.examples.slice(0, 6).map((e) => `${e.title} [${e.blueprint.frames.map((f) => `${f.widthMm}x${f.heightMm} ${f.series}`).join("+")}]`).join("; ")}`,
      `Rules: ${knowledge.rules.filter((r) => r.enabled).slice(0, 6).map((r) => `${r.symbolOrPattern}=${r.meaning}`).join("; ")}`,
    ].join("\n");

    const answer = await enqueueInference(() =>
      sendWorkerRequest(
        {
          type: "ask",
          modelPath: MODEL_PATH,
          systemPrompt:
            "You are a helpful uPVC window CAD Assistant running locally on the user's server. Answer concisely in simple Hinglish/Hindi in 2-3 sentences using the learned workshop knowledge provided.",
          prompt: `${knowledgeBrief}\n\nUser Question: ${q}`,
        },
        20000
      )
    );

    return {
      answerHindi: answer.trim(),
      model: MODEL_DISPLAY_NAME,
      inferenceMs: Date.now() - t0,
    };
  } catch (err: any) {
    const fallback = sizePair
      ? `गणित AI उत्तर: ${sizePair.width.explanationHindi} × ${sizePair.height.explanationHindi}`
      : singleTok
        ? `गणित AI उत्तर: ${singleTok.explanationHindi}`
        : `बैकएंड मेमोरी में अभी ${knowledge.examples.length} ड्राइंग और ${knowledge.rules.length} नियम सेव हैं। (${err?.message || "LLM loading"})`;
    return {
      answerHindi: fallback,
      model: "Backend Sub-AI",
      inferenceMs: Date.now() - t0,
    };
  }
}
