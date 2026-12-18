import { UPVCFrame, UPVCProject } from '../types/upvc';
import {
  AIMathProfile,
  AISketchBlueprint,
  AISketchRule,
  AITaughtSketchExample,
  VisualSketchFingerprint,
} from '../types/aiSketch';
import {
  buildOfflineBlueprintWithTaughtMemory,
  buildProjectFromAIBlueprint,
  loadAISketchExamples,
  loadAISketchRules,
  normalizeAIBlueprint,
} from './aiSketchTraining';
import {
  extractWorkshopSizePairFromMultilineText,
  loadAIMathProfile,
  parseWorkshopDimensionToken,
  parseWorkshopSizePair,
} from './inchSootMath';
import {
  ImageGeometryAnalysis,
  SpatialOcrResult,
  analyzeImageGeometry,
  parsePaperDrawingContent,
  performSpatialOcr,
} from './paperCadVisionEngine';
import {
  findBestBuiltInDatasetPrototype,
  isLowConfidenceAbandonedAutoFix,
} from './preTrainedDatasetPatterns';

/**
 * Computes cosine similarity between two equal-length numeric vectors (0..1).
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

/**
 * Extracts a crop-invariant perceptual visual fingerprint (16x16 ink grid + 8x8 edge blocks +
 * 16-bin projections + aspect + cols/rows) directly on HTML5 Canvas inside the browser.
 * Focuses strictly on the isolated window `frameBox` so camera margins & outside text don't distort matching!
 */
export async function extractVisualSketchFingerprintFromImage(
  imageSrc: string
): Promise<{
  fingerprint: VisualSketchFingerprint;
  geom: ImageGeometryAnalysis;
}> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('इमेज लोड नहीं हो सकी।'));
    el.src = imageSrc;
  });

  const geom = await analyzeImageGeometry(img);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const size = 128;
  canvas.width = size;
  canvas.height = size;

  if (!ctx) {
    return {
      fingerprint: {
        grid16: new Array(256).fill(0),
        edge8: new Array(64).fill(0),
        hProj16: new Array(16).fill(0),
        vProj16: new Array(16).fill(0),
        aspectRatio: geom.aspectRatio,
        detectedCols: geom.detectedCols,
        detectedRows: geom.detectedRows,
        hasTopLight: geom.hasTopLight,
      },
      geom,
    };
  }

  const preImg = await new Promise<HTMLImageElement>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(img);
    el.src = geom.preprocessedDataUrl || imageSrc;
  });

  // Crop strictly around detected frameBox (with tiny 2% margin) so outside numbers & notebook borders are excluded
  if (geom.frameBox.foundCleanRect) {
    const fb = geom.frameBox;
    const rawW = preImg.naturalWidth || preImg.width || fb.canvasW;
    const rawH = preImg.naturalHeight || preImg.height || fb.canvasH;
    const scaleX = rawW / Math.max(1, fb.canvasW);
    const scaleY = rawH / Math.max(1, fb.canvasH);
    const sx = Math.max(0, Math.floor(fb.left * scaleX));
    const sy = Math.max(0, Math.floor(fb.top * scaleY));
    const sw = Math.max(16, Math.ceil((fb.right - fb.left + 1) * scaleX));
    const sh = Math.max(16, Math.ceil((fb.bottom - fb.top + 1) * scaleY));
    ctx.drawImage(preImg, sx, sy, sw, sh, 0, 0, size, size);
  } else {
    ctx.drawImage(preImg, 0, 0, size, size);
  }

  const { data } = ctx.getImageData(0, 0, size, size);

  const ink = new Float32Array(size * size);
  let minX = size;
  let maxX = 0;
  let minY = size;
  let maxY = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      const strength = lum < 170 ? (255 - lum) / 255 : 0;
      ink[y * size + x] = strength;
      if (strength > 0.25) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    maxX = size - 1;
    minY = 0;
    maxY = size - 1;
  }

  const boxW = Math.max(1, maxX - minX + 1);
  const boxH = Math.max(1, maxY - minY + 1);

  const grid16 = new Array<number>(256).fill(0);
  const count16 = new Array<number>(256).fill(0);
  const edge8 = new Array<number>(64).fill(0);
  const count8 = new Array<number>(64).fill(0);
  const hProj16 = new Array<number>(16).fill(0);
  const vProj16 = new Array<number>(16).fill(0);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const nx = Math.min(15, Math.floor(((x - minX) / boxW) * 16));
      const ny = Math.min(15, Math.floor(((y - minY) / boxH) * 16));
      const val = ink[y * size + x];
      const idx16 = ny * 16 + nx;
      grid16[idx16] += val;
      count16[idx16] += 1;
      vProj16[nx] += val;
      hProj16[ny] += val;

      const ex = Math.min(7, Math.floor(nx / 2));
      const ey = Math.min(7, Math.floor(ny / 2));
      const idx8 = ey * 8 + ex;
      edge8[idx8] += val;
      count8[idx8] += 1;
    }
  }

  for (let i = 0; i < 256; i++) {
    grid16[i] = count16[i] > 0 ? Number((grid16[i] / count16[i]).toFixed(3)) : 0;
  }
  for (let i = 0; i < 64; i++) {
    edge8[i] = count8[i] > 0 ? Number((edge8[i] / count8[i]).toFixed(3)) : 0;
  }
  const maxH = Math.max(0.001, ...hProj16);
  const maxV = Math.max(0.001, ...vProj16);
  for (let i = 0; i < 16; i++) {
    hProj16[i] = Number((hProj16[i] / maxH).toFixed(3));
    vProj16[i] = Number((vProj16[i] / maxV).toFixed(3));
  }

  return {
    fingerprint: {
      grid16,
      edge8,
      hProj16,
      vProj16,
      aspectRatio: geom.aspectRatio,
      detectedCols: geom.detectedCols,
      detectedRows: geom.detectedRows,
      hasTopLight: geom.hasTopLight,
    },
    geom,
  };
}

/**
 * Compares an input VisualSketchFingerprint + OCR/Hint text against a saved example.
 * Returns visualSimilarity (0..100) and combined score (0..120).
 */
export function scoreExampleMatch(params: {
  fingerprint: VisualSketchFingerprint;
  ocrText: string;
  userHint: string;
  example: AITaughtSketchExample;
}): {
  visualPercent: number;
  textPercent: number;
  totalScore: number;
} {
  const { fingerprint, ocrText, userHint, example } = params;

  if (isLowConfidenceAbandonedAutoFix(example)) {
    return { visualPercent: 0, textPercent: 0, totalScore: 0 };
  }

  const frames = example.blueprint.frames || [];
  const f0 = frames[0];
  const bpCols = f0 ? (f0.verticalMullionsMm?.length || 0) + 1 : 1;
  const bpRows = f0 ? (f0.horizontalTransomsMm?.length || 0) + 1 : 1;

  let visualScore = 0;
  if (example.visualFingerprint) {
    const vf = example.visualFingerprint;
    const sim16 = cosineSimilarity(fingerprint.grid16, vf.grid16);
    const sim8 = cosineSimilarity(fingerprint.edge8, vf.edge8);
    const simH = cosineSimilarity(fingerprint.hProj16, vf.hProj16);
    const simV = cosineSimilarity(fingerprint.vProj16, vf.vProj16);
    const aspectPenalty = Math.min(1, Math.abs(fingerprint.aspectRatio - vf.aspectRatio) / 1.5);
    const aspectSim = 1 - aspectPenalty;
    const gridSim =
      fingerprint.detectedCols === vf.detectedCols && fingerprint.detectedRows === vf.detectedRows
        ? 1
        : fingerprint.detectedCols === vf.detectedCols
          ? 0.65
          : 0.25;

    visualScore =
      (sim16 * 0.42 + sim8 * 0.2 + ((simH + simV) / 2) * 0.18 + aspectSim * 0.1 + gridSim * 0.1) *
      100;
  } else if (frames.length > 0) {
    const totalExW = frames.reduce((s, f) => s + f.widthMm, 0);
    const maxExH = Math.max(...frames.map((f) => f.heightMm));
    const exAspect = totalExW / Math.max(100, maxExH);
    const aspectDiff = Math.abs(exAspect - fingerprint.aspectRatio);
    const gridMatches =
      bpCols === fingerprint.detectedCols && bpRows === fingerprint.detectedRows;
    visualScore = gridMatches ? 68 : aspectDiff < 0.18 ? 48 : 22;
  }

  // Structural guard: prevent a 1x1 slider sketch from matching a 3x2 gridded casement example
  if (
    fingerprint.detectedRows >= 2 &&
    fingerprint.detectedCols >= 2 &&
    bpRows === 1 &&
    frames.length === 1
  ) {
    visualScore = Math.min(visualScore, 35);
  }
  if (
    fingerprint.detectedCols === 1 &&
    fingerprint.detectedRows === 1 &&
    bpRows >= 2 &&
    bpCols >= 2
  ) {
    visualScore = Math.min(visualScore, 38);
  }

  const queryCombined = `${ocrText || ''}\n${userHint || ''}`.trim().toLowerCase();
  const exampleText = `${example.title} ${example.userNote} ${example.sourceDimensionText || ''} ${example.ocrText || ''} ${example.blueprint.summaryHindi}`.toLowerCase();

  let textScore = 0;
  if (queryCombined.length > 0) {
    const words = queryCombined
      .replace(/[^\p{L}\p{N}.'"-]+/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    if (words.length > 0) {
      let hits = 0;
      for (const w of words) {
        if (exampleText.includes(w)) hits++;
      }
      textScore = (hits / Math.max(1, words.length)) * 100;
    }
    if (
      example.sourceDimensionText &&
      queryCombined.includes(example.sourceDimensionText.trim().toLowerCase())
    ) {
      textScore = Math.max(textScore, 95);
    }
  }

  const totalScore = example.visualFingerprint
    ? visualScore * 0.78 + textScore * 0.22
    : visualScore * 0.55 + textScore * 0.45;

  return {
    visualPercent: Math.round(visualScore),
    textPercent: Math.round(textScore),
    totalScore: Math.round(totalScore),
  };
}

/**
 * Observes exact differences between two CAD projects as the user drags/clicks with the mouse.
 */
export function describeMouseProjectStep(
  prev: UPVCProject | null,
  next: UPVCProject
): string[] {
  const logs: string[] = [];
  if (!prev) {
    if (next.frames.length > 0) {
      const f0 = next.frames[0];
      logs.push(`मुख्य फ्रेम: ${f0.width}×${f0.height}mm (${f0.series})`);
    }
    return logs;
  }

  if (next.frames.length > prev.frames.length) {
    const added = next.frames[next.frames.length - 1];
    logs.push(`नया फ्रेम ${added.name || `F${next.frames.length}`} जोड़ा (${added.width}×${added.height}mm)`);
  } else if (next.frames.length < prev.frames.length) {
    logs.push(`फ्रेम हटाया गया (अब ${next.frames.length} फ्रेम)`);
  }

  if ((next.couplings?.length || 0) > (prev.couplings?.length || 0)) {
    const c = next.couplings[next.couplings.length - 1];
    logs.push(`2mm कप्लिंग जोड़ी (${c.direction === 'vertical' ? 'ऊपर-नीचे' : 'बाएँ-दाएँ'}, ${c.gap}mm)`);
  }

  next.frames.forEach((nf, idx) => {
    const pf = prev.frames.find((x) => x.id === nf.id);
    if (!pf) return;

    if (nf.width !== pf.width || nf.height !== pf.height) {
      logs.push(`F${idx + 1} साइज़ बदला → ${nf.width}×${nf.height}mm`);
    }
    if (nf.series !== pf.series) {
      logs.push(`F${idx + 1} सीरीज़ → ${nf.series}`);
    }
    if ((nf.mullions?.length || 0) !== (pf.mullions?.length || 0)) {
      const vCount = (nf.mullions || []).filter((m) => m.orientation === 'vertical').length;
      const hCount = (nf.mullions || []).filter((m) => m.orientation === 'horizontal').length;
      logs.push(`F${idx + 1} विभाजन: ${vCount} खड़ी मुलियन, ${hCount} आड़ी ट्रांसॉम`);
    }
    if (Boolean(nf.ssSlideMesh?.enabled) !== Boolean(pf.ssSlideMesh?.enabled)) {
      logs.push(`F${idx + 1} SS Slide Mesh (${nf.ssSlideMesh?.side || 'left'})`);
    }
    nf.pockets.forEach((np, pIdx) => {
      const pp = pf.pockets[pIdx];
      if (pp && pp.sashType !== np.sashType) {
        logs.push(`F${idx + 1} पॉकेट #${pIdx + 1} → ${np.sashType}`);
      }
    });
  });

  return logs;
}

/**
 * Automatically extracts reusable offline rules from the user's mouse build + explanation notes!
 */
export function deriveAutoRulesFromMouseDemo(params: {
  blueprint: AISketchBlueprint;
  writtenSizes?: string;
  explanation?: string;
  ocrText?: string;
  existingRules: AISketchRule[];
}): AISketchRule[] {
  const newRules: AISketchRule[] = [];
  const text = `${params.explanation || ''} ${params.writtenSizes || ''} ${params.ocrText || ''}`.trim();
  const frames = params.blueprint.frames || [];
  if (frames.length === 0) return newRules;

  const hasSymbol = (sym: string) =>
    params.existingRules.some(
      (r) => r.symbolOrPattern.toLowerCase() === sym.toLowerCase()
    ) ||
    newRules.some((r) => r.symbolOrPattern.toLowerCase() === sym.toLowerCase());

  if (frames.length > 1 && params.blueprint.couplings.length > 0 && text.length >= 3) {
    const keyword = text.split(/[\n,;]+/)[0].trim().slice(0, 24);
    if (keyword && !hasSymbol(keyword)) {
      newRules.push({
        id: `local-rule-${Date.now()}-1`,
        symbolOrPattern: keyword,
        meaning: `${frames.length} फ्रेम कप्लिंग डिज़ाइन (${frames.map((f) => f.series).join(' + ')})`,
        category: 'frame',
        enabled: true,
      });
    }
  }

  frames.forEach((f: AISketchBlueprint['frames'][number], idx: number) => {
    if (f.verticalMullionsMm.length > 0 && f.widthMm > 0) {
      const ratios = f.verticalMullionsMm
        .map((m) => `${Math.round((m / f.widthMm) * 100)}%`)
        .join(', ');
      const label = `Split Ratio (${f.verticalMullionsMm.length}M)`;
      if (!hasSymbol(label) && idx === 0 && newRules.length < 2) {
        newRules.push({
          id: `local-rule-${Date.now()}-split`,
          symbolOrPattern: label,
          meaning: `${f.verticalMullionsMm.length} खड़ी मुलियन अनुपात ${ratios} पर (${f.pockets.map((p) => p.sashType).join(' + ')})`,
          category: 'frame',
          enabled: true,
        });
      }
    }
  });

  if (
    params.explanation &&
    /सूत|soot|0\.125|इंच|inch|mm|फुट/i.test(params.explanation) &&
    !hasSymbol('Shop Math Note')
  ) {
    newRules.push({
      id: `local-rule-${Date.now()}-math`,
      symbolOrPattern: 'Shop Math Note',
      meaning: params.explanation.trim().slice(0, 120),
      category: 'dimension',
      enabled: true,
    });
  }

  return newRules;
}

/**
 * Pure Offline Brain: Analyzes a copy photo using Local Adaptive Visual Fingerprinting,
 * Spatial OCR, User Taught Examples, Pre-Trained 10-Sample Workshop Prototypes,
 * Custom Rules, and 0.125 Inch-Soot / >200mm Math.
 * ZERO tokens, ZERO cloud API calls.
 */
export async function thinkAndSolveSketchOffline(params: {
  imageSrc: string;
  userHint?: string;
  mathProfile?: AIMathProfile;
  taughtExamplesOverride?: AITaughtSketchExample[];
  skipOcrIfFaster?: boolean;
}): Promise<{
  blueprint: AISketchBlueprint;
  fingerprint: VisualSketchFingerprint;
  ocrText: string;
  bestVisualMatchPercent: number;
  bestExample: AITaughtSketchExample | null;
}> {
  const mathProfile = params.mathProfile || loadAIMathProfile();
  const userHint = (params.userHint || '').trim();
  const examples = params.taughtExamplesOverride || loadAISketchExamples();
  const rules = loadAISketchRules().filter((r) => r.enabled);
  const reasoningSteps: string[] = [];

  // Step 1: Adaptive Visual Fingerprint + Frame Box Isolation
  const { fingerprint, geom } = await extractVisualSketchFingerprintFromImage(params.imageSrc);
  reasoningSteps.push(
    `👁️ इमेज स्कैन: ${fingerprint.detectedCols} कॉलम × ${fingerprint.detectedRows} रो (बॉक्स अनुपात ${fingerprint.aspectRatio})`
  );

  // Step 2: Spatial Browser OCR + Handwritten Margin Digit Reader
  const spatialOcr: SpatialOcrResult = params.skipOcrIfFaster
    ? { fullText: '', insideBoxText: '', bottomTopWidthText: '', leftRightHeightText: '' }
    : await performSpatialOcr(
        geom.ocrCleanDataUrl || geom.preprocessedDataUrl || params.imageSrc,
        geom.frameBox,
        undefined,
        geom
      );
  const ocrText = spatialOcr.fullText;

  if (spatialOcr.bottomTopWidthText || spatialOcr.leftRightHeightText) {
    reasoningSteps.push(
      `📏 कॉपी माप पढ़ा गया: चौड़ाई [${spatialOcr.bottomTopWidthText || '?'}] × ऊँचाई [${spatialOcr.leftRightHeightText || '?'}]`
    );
  }
  if (spatialOcr.insideBoxText) {
    reasoningSteps.push(`🏷️ बॉक्स के अंदर लिखावट: "${spatialOcr.insideBoxText}"`);
  }

  const combinedText = [ocrText, userHint].filter(Boolean).join('\n');
  const legacy = parsePaperDrawingContent(combinedText, geom, spatialOcr);

  // Step 3: Inch / 0.125 Soot / >200mm Auto Math Resolution (Hint always takes top priority, then Spatial Digit Reader!)
  const hintPair =
    parseWorkshopSizePair(userHint, mathProfile) ||
    extractWorkshopSizePairFromMultilineText(userHint, mathProfile);
  const ocrPair = !hintPair
    ? extractWorkshopSizePairFromMultilineText(ocrText, mathProfile)
    : null;
  const resolvedPair = hintPair || ocrPair;

  let widthMm = resolvedPair ? resolvedPair.width.mm : legacy.width;
  let heightMm = resolvedPair ? resolvedPair.height.mm : legacy.height;
  let hasNumericSize = Boolean(resolvedPair || legacy.confidence >= 84);

  if (!resolvedPair && userHint) {
    const single = parseWorkshopDimensionToken(userHint, mathProfile);
    if (single && single.mm >= 200) {
      widthMm = single.mm;
      heightMm = Math.round(single.mm / Math.max(0.4, geom.aspectRatio));
      hasNumericSize = true;
    }
  }

  const mathBreakdownHindi = resolvedPair
    ? `${resolvedPair.width.explanationHindi} | ${resolvedPair.height.explanationHindi}`
    : legacy.notesHindi.join(' • ');

  if (resolvedPair || legacy.confidence >= 84) {
    reasoningSteps.push(`🧮 0.125 सूत / 200mm गणित: ${widthMm} × ${heightMm} mm (${mathBreakdownHindi})`);
  } else {
    reasoningSteps.push(`📐 अनुमानित / OCR साइज: ${widthMm} × ${heightMm} mm`);
  }

  // Step 4A: Score User's Taught Watch-Me Examples using Clean Visual Fingerprint + Text
  let bestExample: AITaughtSketchExample | null = null;
  let bestTotalScore = 0;
  let bestVisualPercent = 0;

  for (const ex of examples) {
    const scored = scoreExampleMatch({
      fingerprint,
      ocrText,
      userHint,
      example: ex,
    });
    if (scored.totalScore > bestTotalScore) {
      bestTotalScore = scored.totalScore;
      bestVisualPercent = scored.visualPercent;
      bestExample = ex;
    }
  }

  if (bestExample && (bestTotalScore >= 58 || bestVisualPercent >= 72)) {
    const cloned = normalizeAIBlueprint(bestExample.blueprint);
    const origProject = buildProjectFromAIBlueprint(cloned);
    const minX = Math.min(...origProject.frames.map((f: UPVCFrame) => f.x));
    const maxX = Math.max(...origProject.frames.map((f: UPVCFrame) => f.x + f.width));
    const minY = Math.min(...origProject.frames.map((f: UPVCFrame) => f.y));
    const maxY = Math.max(...origProject.frames.map((f: UPVCFrame) => f.y + f.height));
    const origOuterW = Math.max(200, maxX - minX);
    const origOuterH = Math.max(200, maxY - minY);

    const useScaledNewSize =
      hasNumericSize &&
      (Math.abs(widthMm - origOuterW) > 5 || Math.abs(heightMm - origOuterH) > 5);

    const scaleW = useScaledNewSize ? widthMm / origOuterW : 1;
    const scaleH = useScaledNewSize ? heightMm / origOuterH : 1;

    const finalFrames = cloned.frames.map((f) => {
      if (!useScaledNewSize) return f;
      return {
        ...f,
        widthMm: Math.max(250, Math.round(f.widthMm * scaleW)),
        heightMm: Math.max(250, Math.round(f.heightMm * scaleH)),
        verticalMullionsMm: f.verticalMullionsMm.map((m) => Math.round(m * scaleW)),
        horizontalTransomsMm: f.horizontalTransomsMm.map((t) => Math.round(t * scaleH)),
      };
    });

    reasoningSteps.push(
      `🧠 सिखाई गई ड्राइंग पहचानी: "${bestExample.title}" (${Math.max(bestVisualPercent, bestTotalScore)}% मैच • ${finalFrames.length} फ्रेम, ${cloned.couplings.length} कप्लिंग)`
    );
    if (useScaledNewSize) {
      reasoningSteps.push(
        `📏 पुराना माप ${origOuterW}×${origOuterH}mm से बदलकर नया माप ${widthMm}×${heightMm}mm लागू किया (डिज़ाइन पैटर्न वही रखा)`
      );
    }

    const blueprint = normalizeAIBlueprint({
      ...cloned,
      projectTitle: `${bestExample.title}`,
      confidence: Math.min(99, Math.max(bestVisualPercent, bestTotalScore)),
      summaryHindi: `🧠 ऑफलाइन दिमाग मैच (${Math.max(bestVisualPercent, bestTotalScore)}%): "${bestExample.title}" — ${finalFrames.length} फ्रेम, ${cloned.couplings.length} कप्लिंग लागू`,
      detectedDimensionsNote: finalFrames.map((f) => `${f.widthMm}×${f.heightMm}mm`).join(' + '),
      mathBreakdownHindi: useScaledNewSize
        ? mathBreakdownHindi
        : bestExample.blueprint.mathBreakdownHindi || mathBreakdownHindi,
      reasoningStepsHindi: reasoningSteps,
      matchedExampleId: bestExample.id,
      matchedExampleTitle: bestExample.title,
      frames: finalFrames,
    });

    return {
      blueprint,
      fingerprint,
      ocrText,
      bestVisualMatchPercent: Math.max(bestVisualPercent, bestTotalScore),
      bestExample,
    };
  }

  // Step 4B: Check Pre-Trained 10-Sample Dataset Prototypes (works out of the box with ZERO manual teaching!)
  const builtInMatch = findBestBuiltInDatasetPrototype({
    geom,
    ocrText,
    spatialOcr,
    userHint,
    widthMm,
    heightMm,
  });

  if (builtInMatch) {
    const partialBp = builtInMatch.prototype.buildBlueprint({
      geom,
      widthMm,
      heightMm,
      mathBreakdownHindi,
      ocrText,
      spatialOcr,
    });
    reasoningSteps.push(
      `🎓 डेटासेट प्री-ट्रेन्ड पैटर्न (${builtInMatch.score}%): "${builtInMatch.prototype.title}"`
    );
    const blueprint = normalizeAIBlueprint({
      ...partialBp,
      confidence: Math.max(builtInMatch.score, partialBp.confidence || 90),
      reasoningStepsHindi: reasoningSteps,
    });

    return {
      blueprint,
      fingerprint,
      ocrText,
      bestVisualMatchPercent: builtInMatch.score,
      bestExample: null,
    };
  }

  // Step 5: Fallback Offline Rule Engine + Taught Custom Rules
  if (rules.length > 0) {
    reasoningSteps.push(`📚 ${rules.length} सिखाए गए नियम जाँचे गए`);
  }

  const ruleBuilt = buildOfflineBlueprintWithTaughtMemory({
    ocrText,
    userHint,
    geom,
    widthMm,
    heightMm,
    hasParsedNumericSize: hasNumericSize,
    mathBreakdownHindi,
    fallback: {
      title: legacy.typologyLabel,
      confidence: legacy.confidence,
      summaryHindi: legacy.notesHindi.join(' • ') || legacy.typologyLabelHindi,
      series: legacy.series,
      color: legacy.color,
      glassType: legacy.glassType,
      mullionCount: legacy.mullionCount,
      transomCount: legacy.transomCount,
      sashAssignments: legacy.sashAssignments,
      pocketHasMesh: legacy.pocketHasMesh,
      transomRatio: legacy.transomRatio,
    },
  });

  reasoningSteps.push(
    `✅ ऑफलाइन नियम व ज्योमेट्री से नया डिज़ाइन तैयार (${ruleBuilt.frames[0]?.pockets.length || 1} पॉकेट)`
  );

  return {
    blueprint: normalizeAIBlueprint({
      ...ruleBuilt,
      reasoningStepsHindi: reasoningSteps,
    }),
    fingerprint,
    ocrText,
    bestVisualMatchPercent: bestVisualPercent,
    bestExample,
  };
}

export interface LearnedVerificationReport {
  passed: boolean;
  overallMatchPercent: number;
  matchedSavedTitle: string;
  visualPercent: number;
  checks: {
    label: string;
    ok: boolean;
    detail: string;
  }[];
  reconstructedBlueprint: AISketchBlueprint;
}

/**
 * Compares what the Offline Brain reconstructed from an image against what the user just taught,
 * powering the instant "तुरंत जांचें: AI ने यह इमेज सीखी या नहीं?" test button!
 */
export function verifyLearnedExampleMatch(
  expected: AITaughtSketchExample,
  reconstructed: AISketchBlueprint,
  visualPercent: number
): LearnedVerificationReport {
  const exp = normalizeAIBlueprint(expected.blueprint);
  const rec = normalizeAIBlueprint(reconstructed);

  const checks: LearnedVerificationReport['checks'] = [];
  let earned = 0;
  let total = 0;

  total += 25;
  const visualOk = visualPercent >= 70 || rec.matchedExampleId === expected.id;
  if (visualOk) earned += 25;
  checks.push({
    label: 'इमेज पहचान (Visual Brain)',
    ok: visualOk,
    detail: `${visualPercent}% विज़ुअल मैच (${rec.matchedExampleTitle || rec.projectTitle})`,
  });

  total += 25;
  const frameCountOk = exp.frames.length === rec.frames.length;
  const couplingOk = exp.couplings.length === rec.couplings.length;
  if (frameCountOk && couplingOk) earned += 25;
  else if (frameCountOk) earned += 15;
  checks.push({
    label: 'फ्रेम व 2mm कप्लिंग',
    ok: frameCountOk && couplingOk,
    detail: `फ्रेम ${rec.frames.length}/${exp.frames.length}, कप्लिंग ${rec.couplings.length}/${exp.couplings.length}`,
  });

  total += 25;
  const expW = exp.frames.reduce((s, f) => s + f.widthMm, 0);
  const recW = rec.frames.reduce((s, f) => s + f.widthMm, 0);
  const expH = exp.frames[0]?.heightMm || 0;
  const recH = rec.frames[0]?.heightMm || 0;
  const dimOk = Math.abs(expW - recW) <= 5 && Math.abs(expH - recH) <= 5;
  if (dimOk) earned += 25;
  checks.push({
    label: 'माप (Width × Height)',
    ok: dimOk,
    detail: `${recW}×${recH}mm (सिखाया: ${expW}×${expH}mm)`,
  });

  total += 25;
  const expSashes = exp.frames.flatMap((f) => f.pockets.map((p) => p.sashType));
  const recSashes = rec.frames.flatMap((f) => f.pockets.map((p) => p.sashType));
  const expMullions = exp.frames.reduce(
    (s, f) => s + f.verticalMullionsMm.length + f.horizontalTransomsMm.length,
    0
  );
  const recMullions = rec.frames.reduce(
    (s, f) => s + f.verticalMullionsMm.length + f.horizontalTransomsMm.length,
    0
  );
  const matchedSashes = expSashes.filter((s, i) => recSashes[i] === s).length;
  const sashOk =
    expMullions === recMullions &&
    expSashes.length === recSashes.length &&
    matchedSashes === expSashes.length;
  if (sashOk) earned += 25;
  else if (expMullions === recMullions) earned += 12;
  checks.push({
    label: 'मुलियन व पल्ले (Sashes)',
    ok: sashOk,
    detail: `मुलियन ${recMullions}/${expMullions}, पल्ले ${matchedSashes}/${expSashes.length}`,
  });

  const overallMatchPercent = Math.round((earned / total) * 100);
  return {
    passed: overallMatchPercent >= 85 && frameCountOk && sashOk,
    overallMatchPercent,
    matchedSavedTitle: expected.title,
    visualPercent,
    checks,
    reconstructedBlueprint: rec,
  };
}
