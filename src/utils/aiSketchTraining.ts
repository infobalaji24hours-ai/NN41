import {
  AISketchBlueprint,
  AISketchCouplingPlan,
  AISketchFramePlan,
  AISketchPocketPlan,
  AISketchRule,
  AITaughtSketchExample,
} from '../types/aiSketch';
import {
  CouplingConnection,
  GlassType,
  Mullion,
  SashType,
  UPVCFrame,
  UPVCProject,
} from '../types/upvc';
import {
  DEFAULT_PRICING_CONFIG,
  recalculateFramePockets,
} from './upvcCalculations';

export const STORAGE_KEY_AI_SKETCH_RULES = 'upvc_ai_sketch_rules_v1';
export const STORAGE_KEY_AI_SKETCH_EXAMPLES = 'upvc_ai_sketch_examples_v1';

export const DEFAULT_STARTER_AI_RULES: AISketchRule[] = [
  {
    id: 'rule-fixed-x',
    symbolOrPattern: 'F / FIX / X / क्रॉस',
    meaning: 'Fixed Glass (फिक्स कांच - कोई पल्ला नहीं खुलेगा)',
    category: 'sash',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-casement-triangle',
    symbolOrPattern: 'O / Open / < or > / V-Triangle',
    meaning: 'Casement Openable Sash (कब्जे वाला खुलने वाला पल्ला; < Left, > Right, ^ Top Hung)',
    category: 'sash',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-2t-slider',
    symbolOrPattern: '2T / 2S / <-> / OO',
    meaning: '2-Track Sliding (2-ट्रैक स्लाइडिंग विंडो)',
    category: 'sash',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-3t-mesh',
    symbolOrPattern: '3T / 3 TRACK / 3T+J / 3T+M / जाली',
    meaning: 'Sliding 88 (2 पल्ले + बीच मुलियन + S1 दायाँ स्लाइड + S2 बायाँ स्लाइड व जाली)',
    category: 'sash',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-coupling-2mm',
    symbolOrPattern: '|| / Double Line / Joint / अलग बॉक्स',
    meaning: '2mm Coupled Multi-Frame Assembly (दो फ्रेम को 2mm कप्लिंग से जोड़ना)',
    category: 'frame',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-exhaust-fan',
    symbolOrPattern: 'EF / Fan / Circle O / पंखा',
    meaning: 'Exhaust Fan Cutout (बाथरूम/किचन एग्जॉस्ट फैन होल)',
    category: 'hardware',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-ac-box',
    symbolOrPattern: 'AC / एसी / Louver',
    meaning: 'Window AC Cutout / Louver Section',
    category: 'hardware',
    enabled: true,
    isStarter: true,
  },
  {
    id: 'rule-units-ft-in',
    symbolOrPattern: `48.125x36.5 / 1200x900 / 5'x4' / 60"x48"`,
    meaning: '1 Soot = 0.125" (3.175mm). Any number > 200 is mm (no multiply); <= 200 is Inch (x 25.4). Feet x 304.8 mm.',
    category: 'dimension',
    enabled: true,
    isStarter: true,
  },
];

export function loadAISketchRules(): AISketchRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AI_SKETCH_RULES);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY_AI_SKETCH_RULES, JSON.stringify(DEFAULT_STARTER_AI_RULES));
      return DEFAULT_STARTER_AI_RULES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_STARTER_AI_RULES;
    }
    return parsed;
  } catch {
    return DEFAULT_STARTER_AI_RULES;
  }
}

export function saveAISketchRules(rules: AISketchRule[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_AI_SKETCH_RULES, JSON.stringify(rules));
  } catch (err) {
    console.warn('Could not persist AI sketch rules:', err);
  }
}

export function loadAISketchExamples(): AITaughtSketchExample[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AI_SKETCH_EXAMPLES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAISketchExamples(examples: AITaughtSketchExample[]): void {
  try {
    // Keep up to 12 most recent examples to respect browser localStorage quota cleanly
    const trimmed = examples.slice(0, 12);
    localStorage.setItem(STORAGE_KEY_AI_SKETCH_EXAMPLES, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('Could not persist AI sketch examples (quota):', err);
  }
}

/**
 * Compress a notebook sketch image into a lightweight JPEG thumbnail (max 420px)
 * so it fits comfortably inside localStorage and works as a fast multimodal few-shot example.
 */
export async function compressSketchImageForStorage(
  sourceDataUrl: string,
  maxDim = 420,
  quality = 0.74
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width || maxDim;
        let h = img.naturalHeight || img.height || maxDim;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.max(60, Math.round((h * maxDim) / w));
            w = maxDim;
          } else {
            w = Math.max(60, Math.round((w * maxDim) / h));
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

/**
 * Compress high-resolution phone photos slightly before sending to backend API
 * (max 1280px JPEG) for rapid mobile/desktop upload and clear handwriting fidelity.
 */
export async function prepareSketchImageForAI(
  sourceDataUrl: string,
  maxDim = 1280,
  quality = 0.85
): Promise<string> {
  return compressSketchImageForStorage(sourceDataUrl, maxDim, quality);
}

const SERIES_DEFAULTS: Record<
  UPVCFrame['series'],
  { frameW: number; mullionW: number; sashW: number; code: string; frameCode: string; mullionCode: string; sashCode: string }
> = {
  casement_60: {
    frameW: 60,
    mullionW: 74,
    sashW: 60,
    code: 'DURON-60',
    frameCode: 'CWH 60-01',
    mullionCode: 'CWH 60-05',
    sashCode: 'CWH 60-03',
  },
  casement_70: {
    frameW: 70,
    mullionW: 78,
    sashW: 64,
    code: 'DURON-70',
    frameCode: 'CWH 70-01',
    mullionCode: 'CWH 70-05',
    sashCode: 'CWH 70-03',
  },
  sliding_62: {
    frameW: 62,
    mullionW: 74,
    sashW: 54,
    code: 'SWH-60',
    frameCode: 'SWH 60-01',
    mullionCode: 'CWH 60-05',
    sashCode: 'SWH 60-03',
  },
  sliding_88: {
    frameW: 88,
    mullionW: 74,
    sashW: 58,
    code: 'SWH-88',
    frameCode: 'SWH 88-01',
    mullionCode: 'CWH 60-05',
    sashCode: 'SWH 88-03',
  },
  sliding_3track: {
    frameW: 112,
    mullionW: 74,
    sashW: 58,
    code: 'SWH-112',
    frameCode: 'SWH 60-02',
    mullionCode: 'CWH 60-05',
    sashCode: 'SWH 60-04',
  },
  door_premium: {
    frameW: 60,
    mullionW: 74,
    sashW: 105,
    code: 'DOOR-60',
    frameCode: 'CWH 60-01',
    mullionCode: 'CWH 60-05',
    sashCode: 'CWH 60-06',
  },
};

const VALID_GLASS_TYPES = new Set<string>([
  'clear_5mm',
  'clear_6mm',
  'clear_8mm',
  'clear_10mm',
  'clear_12mm',
  'dgu_5_12_5',
  'dgu_6_16_6',
  'dgu_5_10_5',
  'dgu_30mm',
  'laminated_11_52',
  'laminated_13_52',
  'frosted',
  'tint_bronze',
  'tint_green',
  'tint_blue',
  'tint_grey',
  'low_e',
  'reflective_mirror',
  'pinhead',
]);

const VALID_SASH_TYPES = new Set<string>([
  'fixed',
  'casement',
  'casement_left',
  'casement_right',
  'casement_door_4side',
  'casement_door_3side',
  'top_hung',
  'bottom_hung',
  'french_open',
  'tilt_turn',
  'slider_arrow_right',
  'slider_arrow_left',
  'slider_arrow_both',
  'slider_fixed_center',
  'slider_2s',
  'slider_2s_xo',
  'slider_2s_ox',
  'slider_2s_xx',
  'slider_3t_2p_mesh',
  'slider_2s_with_mesh',
  'slider_3s_mesh',
  'slider_3s',
  'slider_3s_xoo',
  'slider_3s_oxo',
  'slider_3s_xxx',
  'slider_4s',
  'slider_4s_oxxo',
  'slider_4s_xxxx',
  'slider_5s_fixed_center',
  'slider_5s_multi',
  'slider_6s_meeting',
  'slider_6s_multi',
  'slider_3t_6p_2mesh',
  'louver',
  'upvc_panel',
  'mesh_sash',
  'mesh_slider_right',
  'mesh_slider_left',
  'open_vent',
  'ac_provision',
  'fan_provision',
  'window_ac',
  'exhaust_fan',
  'fan_vent',
  'bottom_ac_transom',
  'ac_unit',
]);

export function sanitizeGlassType(val: string | undefined): GlassType {
  if (val && VALID_GLASS_TYPES.has(val)) return val as GlassType;
  return 'clear_6mm';
}

export function sanitizeSashType(val: string | undefined): SashType {
  if (val && VALID_SASH_TYPES.has(val)) return val as SashType;
  return 'fixed';
}

export function sanitizeSeries(val: string | undefined): UPVCFrame['series'] {
  if (
    val === 'casement_60' ||
    val === 'casement_70' ||
    val === 'sliding_62' ||
    val === 'sliding_88' ||
    val === 'sliding_3track' ||
    val === 'door_premium'
  ) {
    return val;
  }
  return 'casement_60';
}

/**
 * Ensures an arbitrary AI blueprint has clean clamped frame dimensions, valid series/sashes,
 * sorted mullions/transoms, and populated pocket grid definitions.
 */
export function normalizeAIBlueprint(raw: Partial<AISketchBlueprint> | null | undefined): AISketchBlueprint {
  const rawFrames = Array.isArray(raw?.frames) && raw!.frames.length > 0 ? raw!.frames : [];
  const framesInput: Partial<AISketchFramePlan>[] =
    rawFrames.length > 0
      ? rawFrames
      : [
          {
            id: 'frame-1',
            name: 'Frame 1 (W1)',
            widthMm: 1500,
            heightMm: 1200,
            series: 'sliding_62',
            color: 'white',
            glassType: 'clear_6mm',
            verticalMullionsMm: [],
            horizontalTransomsMm: [],
            pockets: [{ row: 0, col: 0, sashType: 'slider_2s' }],
          },
        ];

  const normalizedFrames: AISketchFramePlan[] = framesInput.map((f, idx) => {
    const widthMm = Math.max(350, Math.min(6000, Math.round(Number(f.widthMm) || 1200)));
    const heightMm = Math.max(350, Math.min(3600, Math.round(Number(f.heightMm) || 1200)));
    const series = sanitizeSeries(f.series);
    const glassType = sanitizeGlassType(f.glassType);
    const color = typeof f.color === 'string' && f.color.trim() ? f.color.trim() : 'white';

    const verticalMullionsMm = Array.isArray(f.verticalMullionsMm)
      ? f.verticalMullionsMm
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 120 && n <= widthMm - 120)
          .sort((a, b) => a - b)
      : [];

    const horizontalTransomsMm = Array.isArray(f.horizontalTransomsMm)
      ? f.horizontalTransomsMm
          .map((n) => Math.round(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 120 && n <= heightMm - 120)
          .sort((a, b) => a - b)
      : [];

    const rows = horizontalTransomsMm.length + 1;
    const cols = verticalMullionsMm.length + 1;

    const rawPockets = Array.isArray(f.pockets) ? f.pockets : [];
    const pockets: AISketchPocketPlan[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const matched =
          rawPockets.find((p) => Number(p.row) === r && Number(p.col) === c) ||
          rawPockets[r * cols + c];
        const sashType = sanitizeSashType(matched?.sashType);
        const isFan =
          Boolean(matched?.hasFanCutout) ||
          sashType === 'exhaust_fan' ||
          sashType === 'fan_provision' ||
          sashType === 'fan_vent';
        const isMesh =
          Boolean(matched?.hasMesh) ||
          sashType.includes('mesh');

        pockets.push({
          row: r,
          col: c,
          sashType,
          glassType: matched?.glassType ? sanitizeGlassType(matched.glassType) : glassType,
          openDirection: matched?.openDirection === 'in' ? 'in' : 'out',
          hasMesh: isMesh,
          hasFanCutout: isFan,
          fanCutoutDiameter: isFan ? Number(matched?.fanCutoutDiameter) || 200 : undefined,
          customLabel: matched?.customLabel,
        });
      }
    }

    return {
      id: f.id || `frame-${idx + 1}`,
      name: f.name || `Frame ${idx + 1}`,
      widthMm,
      heightMm,
      series,
      color,
      glassType,
      isThreeSidedFrame: Boolean(f.isThreeSidedFrame),
      hasCenterLock: Boolean(f.hasCenterLock),
      verticalMullionsMm,
      horizontalTransomsMm,
      pockets,
      ssSlideMesh: f.ssSlideMesh?.enabled
        ? {
            enabled: true,
            side:
              f.ssSlideMesh.side === 'left' || f.ssSlideMesh.side === 'double'
                ? f.ssSlideMesh.side
                : 'right',
          }
        : undefined,
    };
  });

  const normalizedCouplings: AISketchCouplingPlan[] = Array.isArray(raw?.couplings)
    ? raw!.couplings
        .filter(
          (c) =>
            Number.isInteger(c.sourceFrameIndex) &&
            Number.isInteger(c.targetFrameIndex) &&
            c.sourceFrameIndex >= 0 &&
            c.targetFrameIndex >= 0 &&
            c.sourceFrameIndex < normalizedFrames.length &&
            c.targetFrameIndex < normalizedFrames.length &&
            c.sourceFrameIndex !== c.targetFrameIndex
        )
        .map((c) => ({
          sourceFrameIndex: c.sourceFrameIndex,
          targetFrameIndex: c.targetFrameIndex,
          direction: (c.direction === 'vertical' ? 'vertical' : 'horizontal') as 'horizontal' | 'vertical',
          gapMm: Math.max(2, Math.min(80, Math.round(Number(c.gapMm) || 2))),
          couplerType: (
            c.couplerType === 'box_profile' ||
            c.couplerType === 'corner_90' ||
            c.couplerType === 'corner_135'
              ? c.couplerType
              : 'flat_2mm'
          ) as 'flat_2mm' | 'box_profile' | 'corner_90' | 'corner_135',
          angle: c.angle,
        }))
    : [];

  // Auto-generate 2mm horizontal coupling links if multiple frames returned without explicit links
  if (normalizedFrames.length > 1 && normalizedCouplings.length === 0) {
    for (let i = 0; i < normalizedFrames.length - 1; i++) {
      normalizedCouplings.push({
        sourceFrameIndex: i,
        targetFrameIndex: i + 1,
        direction: 'horizontal',
        gapMm: 2,
        couplerType: 'flat_2mm',
      });
    }
  }

  return {
    projectTitle: raw?.projectTitle || 'AI Copy Sketch Design',
    confidence: Math.max(10, Math.min(100, Math.round(Number(raw?.confidence) || 88))),
    summaryHindi: raw?.summaryHindi || 'हाथ के स्केच से uPVC डिज़ाइन तैयार किया गया।',
    detectedDimensionsNote:
      raw?.detectedDimensionsNote ||
      normalizedFrames.map((f, i) => `F${i + 1}: ${f.widthMm}×${f.heightMm}mm`).join(' + '),
    frames: normalizedFrames,
    couplings: normalizedCouplings,
  };
}

/**
 * Converts an AISketchBlueprint (single or multi-frame 2mm coupled assembly) into a complete,
 * fabrication-ready UPVCProject for CadCanvas, CuttingList, 3D View, and Quotation.
 */
export function buildProjectFromAIBlueprint(blueprintInput: AISketchBlueprint): UPVCProject {
  const blueprint = normalizeAIBlueprint(blueprintInput);
  const stamp = Date.now();

  // Compute coordinates honoring coupling graph (starting Frame 0 at x=120, y=120)
  const coords: { x: number; y: number }[] = blueprint.frames.map(() => ({ x: 120, y: 120 }));
  const placed = new Set<number>([0]);

  let changed = true;
  let guard = 0;
  while (changed && guard < blueprint.frames.length * 3) {
    changed = false;
    guard++;
    for (const c of blueprint.couplings) {
      const src = blueprint.frames[c.sourceFrameIndex];
      const tgt = blueprint.frames[c.targetFrameIndex];
      if (!src || !tgt) continue;

      if (placed.has(c.sourceFrameIndex) && !placed.has(c.targetFrameIndex)) {
        const sc = coords[c.sourceFrameIndex];
        const gap = Math.max(2, c.gapMm || 2);
        if (c.direction === 'horizontal') {
          coords[c.targetFrameIndex] = {
            x: sc.x + src.widthMm + gap,
            y: sc.y,
          };
        } else {
          coords[c.targetFrameIndex] = {
            x: sc.x,
            y: sc.y + src.heightMm + gap,
          };
        }
        placed.add(c.targetFrameIndex);
        changed = true;
      }
    }
  }

  // Place any remaining uncoupled frames neatly beside previous frames
  for (let i = 1; i < blueprint.frames.length; i++) {
    if (!placed.has(i)) {
      const prev = blueprint.frames[i - 1];
      const prevCoord = coords[i - 1];
      coords[i] = { x: prevCoord.x + prev.widthMm + 2, y: prevCoord.y };
      placed.add(i);
    }
  }

  const upvcFrames: UPVCFrame[] = blueprint.frames.map((fp, idx) => {
    const frameId = `ai-frame-${stamp}-${idx + 1}`;
    const seriesMeta = SERIES_DEFAULTS[fp.series] || SERIES_DEFAULTS.casement_60;
    const isSlidingInterlock =
      fp.series.startsWith('sliding_') &&
      (fp.pockets || []).some((p) => String(p.sashType).startsWith('slider_'));
    const effectiveMullionW = isSlidingInterlock ? 16 : seriesMeta.mullionW;

    const mullions: Mullion[] = [
      ...fp.verticalMullionsMm.map((pos, mIdx) => ({
        id: `${frameId}-vm-${mIdx + 1}`,
        orientation: 'vertical' as const,
        position: pos,
        width: effectiveMullionW,
      })),
      ...fp.horizontalTransomsMm.map((pos, tIdx) => ({
        id: `${frameId}-ht-${tIdx + 1}`,
        orientation: 'horizontal' as const,
        position: pos,
        width: effectiveMullionW,
      })),
    ];

    const baseFrame: UPVCFrame = {
      id: frameId,
      name: fp.name || `Frame ${idx + 1}`,
      width: fp.widthMm,
      height: fp.heightMm,
      x: coords[idx].x,
      y: coords[idx].y,
      series: fp.series,
      seriesCode: seriesMeta.code,
      frameProfileCode: seriesMeta.frameCode,
      frameProfileWidth: seriesMeta.frameW,
      mullionProfileWidth: effectiveMullionW,
      mullionProfileCode: seriesMeta.mullionCode,
      sashProfileWidth: seriesMeta.sashW,
      sashProfileCode: seriesMeta.sashCode,
      color: fp.color || 'white',
      glassType: fp.glassType,
      mullions,
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
      hasCenterLock: Boolean(fp.hasCenterLock),
      isThreeSidedFrame: Boolean(fp.isThreeSidedFrame),
      frameSides: fp.isThreeSidedFrame ? '3_side' : '4_side',
      ssSlideMesh: fp.ssSlideMesh?.enabled
        ? {
            enabled: true,
            side: fp.ssSlideMesh.side,
            offsetMm: 30,
            color: 'charcoal',
            openPercent: 60,
            startXRef: 'frame_left',
            endXRef: 'frame_right',
            startYRef: 'frame_top',
            endYRef: 'frame_bottom',
          }
        : undefined,
    };

    const computedPockets = recalculateFramePockets(baseFrame);
    const cols = fp.verticalMullionsMm.length + 1;

    baseFrame.pockets = computedPockets.map((p, pIdx) => {
      const row = Math.floor(pIdx / cols);
      const col = pIdx % cols;
      const plan =
        fp.pockets.find((pk) => pk.row === row && pk.col === col) || fp.pockets[pIdx];
      if (!plan) {
        return {
          ...p,
          glassType: fp.glassType,
        };
      }
      const sashType = sanitizeSashType(plan.sashType);
      const isMesh = Boolean(plan.hasMesh) || sashType.includes('mesh');
      const isFan =
        Boolean(plan.hasFanCutout) ||
        sashType === 'exhaust_fan' ||
        sashType === 'fan_provision' ||
        sashType === 'fan_vent';

      return {
        ...p,
        sashType,
        glassType: plan.glassType ? sanitizeGlassType(plan.glassType) : fp.glassType,
        openDirection: plan.openDirection || 'out',
        hasMesh: isMesh,
        hasFanCutout: isFan,
        fanCutoutDiameter: isFan ? plan.fanCutoutDiameter || 200 : undefined,
        fanPanelType: isFan ? 'glass_hole' : undefined,
        fanHorizontalAlign: isFan ? 'center' : undefined,
        hasCenterLock: Boolean(fp.hasCenterLock),
        isThreeSidedFrame: Boolean(fp.isThreeSidedFrame),
        frameSides: fp.isThreeSidedFrame ? '3_side' : '4_side',
        customLabel: plan.customLabel,
      };
    });

    return baseFrame;
  });

  const couplings: CouplingConnection[] = blueprint.couplings
    .map((c, idx) => {
      const sourceFrame = upvcFrames[c.sourceFrameIndex];
      const targetFrame = upvcFrames[c.targetFrameIndex];
      if (!sourceFrame || !targetFrame) return null;
      return {
        id: `ai-coup-${stamp}-${idx + 1}`,
        sourceFrameId: sourceFrame.id,
        targetFrameId: targetFrame.id,
        direction: c.direction,
        gap: c.gapMm || 2,
        couplerType: c.couplerType || 'flat_2mm',
        couplerWidth: c.gapMm || 2,
        alignment: 'top' as const,
        angle: c.angle,
      };
    })
    .filter(Boolean) as CouplingConnection[];

  return {
    id: `ai-sketch-proj-${stamp}`,
    name: blueprint.projectTitle || 'AI Copy Sketch Design',
    referenceNo: `AI-${String(stamp).slice(-4)}`,
    date: new Date().toISOString().split('T')[0],
    frames: upvcFrames,
    couplings,
    pricingConfig: DEFAULT_PRICING_CONFIG,
    notes: `${blueprint.summaryHindi} (${blueprint.detectedDimensionsNote})`,
  };
}

/**
 * Captures the user's live mouse-built CAD Project into a structured AISketchBlueprint
 * so Watch-Me Training remembers exact dimensions, mullions, transoms, sashes, and 2mm couplings.
 */
export function extractBlueprintFromProject(
  project: UPVCProject,
  meta?: {
    projectTitle?: string;
    summaryHindi?: string;
    detectedDimensionsNote?: string;
    mathBreakdownHindi?: string;
  }
): AISketchBlueprint {
  const frameIndexMap = new Map<string, number>();
  const frames: AISketchFramePlan[] = (project.frames || []).map((f, idx) => {
    frameIndexMap.set(f.id, idx);

    const vMullions = (f.mullions || [])
      .filter((m) => m.orientation === 'vertical' && !m.parentPocketId && m.spanStart === undefined)
      .map((m) => Math.round(m.position))
      .sort((a, b) => a - b);

    const hTransoms = (f.mullions || [])
      .filter((m) => m.orientation === 'horizontal' && !m.parentPocketId && m.spanStart === undefined)
      .map((m) => Math.round(m.position))
      .sort((a, b) => a - b);

    const cols = vMullions.length + 1;
    const pockets: AISketchPocketPlan[] = (f.pockets || []).map((p, pIdx) => ({
      row: Math.floor(pIdx / cols),
      col: pIdx % cols,
      sashType: sanitizeSashType(p.sashType),
      glassType: sanitizeGlassType(p.glassType),
      openDirection: p.openDirection === 'in' ? 'in' : 'out',
      hasMesh: Boolean(p.hasMesh || p.sashType?.includes('mesh')),
      hasFanCutout: Boolean(p.hasFanCutout || p.sashType === 'exhaust_fan'),
      fanCutoutDiameter: p.fanCutoutDiameter,
      customLabel: p.customLabel,
    }));

    return {
      id: f.id || `frame-${idx + 1}`,
      name: f.name || `Frame ${idx + 1}`,
      widthMm: Math.round(f.width || 1200),
      heightMm: Math.round(f.height || 1200),
      series: sanitizeSeries(f.series),
      color: f.color || 'white',
      glassType: sanitizeGlassType(f.glassType || f.pockets?.[0]?.glassType),
      isThreeSidedFrame: Boolean(f.isThreeSidedFrame || f.frameSides === '3_side'),
      hasCenterLock: Boolean(f.hasCenterLock || f.pockets?.some((p) => p.hasCenterLock)),
      verticalMullionsMm: vMullions,
      horizontalTransomsMm: hTransoms,
      pockets,
      ssSlideMesh: f.ssSlideMesh?.enabled
        ? { enabled: true, side: f.ssSlideMesh.side }
        : undefined,
    };
  });

  const couplings: AISketchCouplingPlan[] = (project.couplings || [])
    .map((c) => {
      const srcIdx = frameIndexMap.get(c.sourceFrameId);
      const tgtIdx = frameIndexMap.get(c.targetFrameId);
      if (srcIdx === undefined || tgtIdx === undefined) return null;
      return {
        sourceFrameIndex: srcIdx,
        targetFrameIndex: tgtIdx,
        direction: c.direction === 'vertical' ? 'vertical' : 'horizontal',
        gapMm: Math.round(c.gap || 2),
        couplerType:
          c.couplerType === 'box_profile' ||
          c.couplerType === 'corner_90' ||
          c.couplerType === 'corner_135'
            ? c.couplerType
            : 'flat_2mm',
        angle: c.angle,
      };
    })
    .filter(Boolean) as AISketchCouplingPlan[];

  return normalizeAIBlueprint({
    projectTitle: meta?.projectTitle || project.name || 'Taught Mouse Build',
    confidence: 100,
    summaryHindi:
      meta?.summaryHindi ||
      `यूज़र द्वारा माउस से बनाया गया ${frames.length} फ्रेम का डिज़ाइन`,
    detectedDimensionsNote:
      meta?.detectedDimensionsNote ||
      frames.map((f, i) => `F${i + 1}: ${f.widthMm}×${f.heightMm}mm`).join(' + '),
    mathBreakdownHindi: meta?.mathBreakdownHindi,
    frames,
    couplings,
  });
}

/**
 * Generates incremental build steps (Outer Frame -> Coupled Frames -> Mullions/Transoms -> Final Sashes)
 * so the Side AI Copilot can visibly construct the window step-by-step on the live CAD canvas!
 */
export function buildIncrementalStepProjectsFromBlueprint(blueprintInput: AISketchBlueprint): Array<{
  labelHindi: string;
  project: UPVCProject;
}> {
  const bp = normalizeAIBlueprint(blueprintInput);
  const steps: Array<{ labelHindi: string; project: UPVCProject }> = [];

  // Step 1: First outer frame only
  const step1Bp: AISketchBlueprint = {
    ...bp,
    frames: [
      {
        ...bp.frames[0],
        verticalMullionsMm: [],
        horizontalTransomsMm: [],
        pockets: [{ row: 0, col: 0, sashType: 'fixed', openDirection: 'out' }],
      },
    ],
    couplings: [],
  };
  steps.push({
    labelHindi: `1. मुख्य फ्रेम बनाया (${bp.frames[0].widthMm} × ${bp.frames[0].heightMm} mm)`,
    project: buildProjectFromAIBlueprint(step1Bp),
  });

  // Step 2: Coupled frames (if multi-frame)
  if (bp.frames.length > 1) {
    const step2Bp: AISketchBlueprint = {
      ...bp,
      frames: bp.frames.map((f) => ({
        ...f,
        verticalMullionsMm: [],
        horizontalTransomsMm: [],
        pockets: [{ row: 0, col: 0, sashType: 'fixed', openDirection: 'out' }],
      })),
    };
    steps.push({
      labelHindi: `2. ${bp.frames.length} फ्रेम 2mm कप्लिंग से जोड़े`,
      project: buildProjectFromAIBlueprint(step2Bp),
    });
  }

  // Step 3: Mullions & Transoms (if any frame has dividers)
  const hasDividers = bp.frames.some(
    (f) => f.verticalMullionsMm.length > 0 || f.horizontalTransomsMm.length > 0
  );
  if (hasDividers) {
    const step3Bp: AISketchBlueprint = {
      ...bp,
      frames: bp.frames.map((f) => ({
        ...f,
        pockets: f.pockets.map((p) => ({ ...p, sashType: 'fixed' })),
      })),
    };
    steps.push({
      labelHindi: `3. मुलियन और ट्रांसॉम लगाए`,
      project: buildProjectFromAIBlueprint(step3Bp),
    });
  }

  // Step 4: Final complete design with sashes, mesh, fans & locks
  steps.push({
    labelHindi: `✅ पूरा डिज़ाइन तैयार (${bp.frames.length} फ्रेम, सभी पल्ले व ग्लास सेट)`,
    project: buildProjectFromAIBlueprint(bp),
  });

  return steps;
}

function inferSashOverrideFromRuleMeaning(meaningRaw: string): SashType | null {
  const m = meaningRaw.toLowerCase();
  if (/exhaust|fan|पंख/.test(m)) return 'exhaust_fan';
  if (/ss slide.*right|mesh_slider_right/.test(m)) return 'mesh_slider_right';
  if (/ss slide|mesh_slider_left/.test(m)) return 'mesh_slider_left';
  if (/3-?track.*mesh|3t.*mesh|जाली/.test(m)) return 'slider_3t_2p_mesh';
  if (/mesh|jaali|jali|मच्छर/.test(m)) return 'mesh_sash';
  if (/3-?side|door|दरवाज/.test(m)) return 'casement_door_3side';
  if (/french|double door/.test(m)) return 'french_open';
  if (/top\s*hung|vent/.test(m)) return 'top_hung';
  if (/casement.*left/.test(m)) return 'casement_left';
  if (/casement.*right|casement|openable|पल्ला/.test(m)) return 'casement_right';
  if (/2-?track|slider|स्लाइड/.test(m)) return 'slider_2s';
  if (/louver|लूवर/.test(m)) return 'louver';
  if (/ac\b|विंडो ac/.test(m)) return 'ac_provision';
  if (/fix|फिक्स/.test(m)) return 'fixed';
  return null;
}

/**
 * Offline 0-Token Blueprint Synthesizer that ALSO checks the user's saved
 * Watch-Me Examples (`taughtExamples`) and Custom Rules (`taughtRules`) locally
 * so anything taught in local memory improves Offline scans too!
 */
export function buildOfflineBlueprintWithTaughtMemory(params: {
  ocrText: string;
  userHint: string;
  geom: {
    aspectRatio: number;
    detectedCols: number;
    detectedRows: number;
    hasTopLight: boolean;
    mullionPositionsRel?: number[];
    transomPositionsRel?: number[];
  };
  widthMm: number;
  heightMm: number;
  hasParsedNumericSize: boolean;
  mathBreakdownHindi?: string;
  fallback: {
    title: string;
    confidence: number;
    summaryHindi: string;
    series: UPVCFrame['series'];
    color: string;
    glassType: GlassType;
    mullionCount: number;
    transomCount: number;
    sashAssignments: SashType[];
    pocketHasMesh?: boolean[];
    transomRatio?: number;
  };
}): AISketchBlueprint {
  const combinedText = `${params.ocrText || ''}\n${params.userHint || ''}`.toLowerCase();
  const rules = loadAISketchRules().filter((r) => r.enabled);
  const examples = loadAISketchExamples();

  // 1. Check custom user-taught rules matching text/hint
  const matchedRules: AISketchRule[] = [];
  for (const rule of rules) {
    const tokens = rule.symbolOrPattern
      .split(/[\/,|]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2);
    if (tokens.some((tok) => combinedText.includes(tok))) {
      matchedRules.push(rule);
    }
  }

  // 2. Check saved Watch-Me / Taught Examples for close layout or keyword match
  let bestExample: AITaughtSketchExample | null = null;
  let bestScore = 0;

  const hintWords = combinedText
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  for (const ex of examples) {
    const exText = `${ex.title} ${ex.userNote} ${ex.sourceDimensionText || ''} ${ex.blueprint.summaryHindi}`.toLowerCase();
    let score = 0;

    for (const w of hintWords) {
      if (exText.includes(w)) score += 18;
    }

    const frames = ex.blueprint.frames || [];
    if (frames.length > 0) {
      const f0 = frames[0];
      const totalExW = frames.reduce((s, f) => s + f.widthMm, 0);
      const maxExH = Math.max(...frames.map((f) => f.heightMm));
      const exAspect = totalExW / Math.max(100, maxExH);
      const aspectDiff = Math.abs(exAspect - params.geom.aspectRatio);
      if (aspectDiff < 0.15) score += 26;
      else if (aspectDiff < 0.3) score += 14;

      const exCols = (f0.verticalMullionsMm?.length || 0) + 1;
      const exRows = (f0.horizontalTransomsMm?.length || 0) + 1;
      if (exCols === params.geom.detectedCols && exRows === params.geom.detectedRows) {
        score += 22;
      }

      if (
        ex.sourceDimensionText &&
        params.userHint &&
        ex.sourceDimensionText.trim().toLowerCase() === params.userHint.trim().toLowerCase()
      ) {
        score += 50;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestExample = ex;
    }
  }

  if (bestExample && bestScore >= 46) {
    const cloned = normalizeAIBlueprint(bestExample.blueprint);
    const totalOrigW = cloned.frames.reduce((s, f) => s + f.widthMm, 0) || params.widthMm;
    const maxOrigH = Math.max(...cloned.frames.map((f) => f.heightMm), params.heightMm);

    const scaledFrames = cloned.frames.map((f) => {
      if (!params.hasParsedNumericSize) return f;
      const scaleW = params.widthMm / totalOrigW;
      const scaleH = params.heightMm / maxOrigH;
      const newW = Math.max(250, Math.round(f.widthMm * scaleW));
      const newH = Math.max(250, Math.round(f.heightMm * scaleH));
      return {
        ...f,
        widthMm: newW,
        heightMm: newH,
        verticalMullionsMm: f.verticalMullionsMm.map((m) => Math.round(m * scaleW)),
        horizontalTransomsMm: f.horizontalTransomsMm.map((t) => Math.round(t * scaleH)),
      };
    });

    const ruleNote =
      matchedRules.length > 0
        ? ` • नियम लागू: ${matchedRules.map((r) => r.symbolOrPattern).join(', ')}`
        : '';

    return normalizeAIBlueprint({
      ...cloned,
      projectTitle: `${bestExample.title} (Offline Memory)`,
      confidence: Math.min(95, Math.max(params.fallback.confidence, Math.round(bestScore))),
      summaryHindi: `✅ ऑफलाइन मेमोरी मैच: "${bestExample.title}" (आपकी सिखाई हुई ड्राइंग लागू)${ruleNote}`,
      detectedDimensionsNote: `${scaledFrames.map((f) => `${f.widthMm}×${f.heightMm}mm`).join(' + ')} (Offline)`,
      mathBreakdownHindi: params.mathBreakdownHindi || cloned.mathBreakdownHindi,
      frames: scaledFrames,
    });
  }

  // Otherwise build from upgraded offline parser + apply matched custom-taught rules!
  const vMullions: number[] = [];
  if (
    params.geom.mullionPositionsRel &&
    params.geom.mullionPositionsRel.length === params.fallback.mullionCount &&
    params.fallback.mullionCount > 0 &&
    !params.fallback.series.startsWith('sliding_')
  ) {
    params.geom.mullionPositionsRel.forEach((rel) => {
      vMullions.push(Math.round(params.widthMm * rel));
    });
  } else {
    for (let i = 1; i <= params.fallback.mullionCount; i++) {
      vMullions.push(Math.round((params.widthMm / (params.fallback.mullionCount + 1)) * i));
    }
  }

  const hTransoms: number[] = [];
  if (params.fallback.transomCount > 0) {
    const ratio = params.fallback.transomRatio || params.geom.transomPositionsRel?.[0] || 0.31;
    hTransoms.push(Math.round(params.heightMm * ratio));
  }

  const cols = vMullions.length + 1;
  const rows = hTransoms.length + 1;

  const prioritizedRule =
    matchedRules.find((r) => !r.isStarter) || matchedRules[0] || null;
  const customRuleSash = prioritizedRule
    ? inferSashOverrideFromRuleMeaning(prioritizedRule.meaning)
    : null;

  const isSlider = params.fallback.series.startsWith('sliding_');
  const pockets: AISketchPocketPlan[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const baseSash =
        params.fallback.sashAssignments[idx] ||
        (hTransoms.length > 0 && r === 0 ? 'fixed' : params.fallback.sashAssignments[0]) ||
        'fixed';
      const applyCustomRule =
        customRuleSash && !isSlider && c === cols - 1 && r === rows - 1;
      const finalSash = applyCustomRule ? customRuleSash : baseSash;
      const hasMesh = Boolean(params.fallback.pocketHasMesh?.[idx]) || finalSash.includes('mesh');

      pockets.push({
        row: r,
        col: c,
        sashType: finalSash,
        glassType: params.fallback.glassType,
        openDirection: 'out',
        hasMesh,
        customLabel: isSlider ? `S${idx + 1}` : undefined,
      });
    }
  }

  const ruleNotes =
    matchedRules.length > 0
      ? ` • सिखाए गए नियम लागू: ${matchedRules.map((r) => r.symbolOrPattern).join(', ')}`
      : '';

  return normalizeAIBlueprint({
    projectTitle: `${params.fallback.title} (Offline)`,
    confidence: params.fallback.confidence,
    summaryHindi: `${params.fallback.summaryHindi}${ruleNotes}`,
    detectedDimensionsNote: `${params.widthMm} × ${params.heightMm} mm (Offline Scan)`,
    mathBreakdownHindi: params.mathBreakdownHindi || 'ऑफलाइन OCR + इंच-सूत गणित लागू',
    frames: [
      {
        id: 'frame-1',
        name: 'Frame 1',
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        series: params.fallback.series,
        color: params.fallback.color,
        glassType: params.fallback.glassType,
        verticalMullionsMm: vMullions,
        horizontalTransomsMm: hTransoms,
        pockets,
      },
    ],
    couplings: [],
  });
}

