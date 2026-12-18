import { AISketchBlueprint, AITaughtSketchExample } from '../types/aiSketch';
import {
  ImageGeometryAnalysis,
  SpatialOcrResult,
  hasThreeTrackTextSignal,
} from './paperCadVisionEngine';

export interface BuiltInWorkshopPrototype {
  id: string;
  title: string;
  descriptionHindi: string;
  learnedFromSamplesCount: number;
  matches: (params: {
    geom: ImageGeometryAnalysis;
    ocrText: string;
    spatialOcr?: SpatialOcrResult;
    userHint: string;
    widthMm: number;
    heightMm: number;
  }) => number; // 0..100 confidence
  buildBlueprint: (params: {
    geom: ImageGeometryAnalysis;
    widthMm: number;
    heightMm: number;
    mathBreakdownHindi?: string;
    ocrText: string;
    spatialOcr?: SpatialOcrResult;
  }) => Partial<AISketchBlueprint>;
}

/**
 * Built-in Offline Prototypes distilled from the user's 10 real CAD workshop dataset samples
 * (upvc_ai_dataset_10_samples.json):
 * - 7 samples (#1, #2, #3, #4, #7, #8, #9): Hand-drawn single rectangle with "3T" inside -> Sliding 88 (2P + S2 Mesh)
 * - 1 sample (#10): 3x2 Casement grid with top "F F F" fixed light + bottom "> > <" casement triangles -> Casement 60
 */
export const BUILTIN_DATASET_PROTOTYPES: BuiltInWorkshopPrototype[] = [
  {
    id: 'builtin-ds-3t-slider88',
    title: '3-Track Sliding Window + Fly Mesh (Sliding 88)',
    descriptionHindi:
      'डेटासेट के 7 स्केच ("3T" बॉक्स) से सीखा गया पैटर्न: Sliding 88 सीरीज़, 1 बीच मुलियन, S1 दायाँ + S2 बायाँ (मच्छर जाली सहित)',
    learnedFromSamplesCount: 7,
    matches: ({ geom, ocrText, spatialOcr, userHint }) => {
      const hintLower = (userHint || '').toLowerCase();
      const combined = `${ocrText}\n${spatialOcr?.insideBoxText || ''}\n${userHint}`.toLowerCase();
      const explicit2T =
        /\b(2\s*t|2t|2-?track|2s|two\s*track)\b/i.test(hintLower) ||
        /\b(2-?track|two\s*track)\b/i.test(ocrText.toLowerCase());
      const explicitCasement = /\b(casement|fixed\s*only|top\s*hung|door|french)\b/i.test(combined);
      if (explicit2T || explicitCasement) return 0;

      const has3TText =
        hasThreeTrackTextSignal(ocrText) ||
        hasThreeTrackTextSignal(spatialOcr?.insideBoxText || '') ||
        hasThreeTrackTextSignal(userHint);

      const isSingleBoxCenterText =
        geom.detectedCols === 1 &&
        geom.detectedRows === 1 &&
        geom.hasCenterLabelOnly &&
        geom.aspectRatio >= 0.45 &&
        geom.aspectRatio <= 1.65;

      // OCR often turns handwritten "3T" into "Yo 2T", "2T", "3 T", "El o", or "37" inside a clean 1x1 box
      const singleBoxOcrTrack =
        geom.detectedCols === 1 &&
        geom.detectedRows === 1 &&
        /\b(3t|2t|el\s*o|3\s*track)\b/i.test(combined);

      if (has3TText && geom.detectedCols === 1 && geom.detectedRows === 1) return 96;
      if (has3TText) return 88;
      if (singleBoxOcrTrack) return 90;
      if (isSingleBoxCenterText) return 84;
      return 0;
    },
    buildBlueprint: ({ widthMm, heightMm, mathBreakdownHindi }) => {
      const centerMullion = Math.round(widthMm / 2);
      return {
        projectTitle: `3T Sliding Window (${widthMm}×${heightMm}mm)`,
        confidence: 94,
        summaryHindi:
          '🧠 प्री-ट्रेन्ड वर्कशॉप पैटर्न ("3T" • 7 सैंपल से सीखा): Sliding 88 (2 पल्ले + S2 जाली पैनल)',
        detectedDimensionsNote: `${widthMm} × ${heightMm} mm`,
        mathBreakdownHindi,
        matchedExampleId: 'builtin-ds-3t-slider88',
        matchedExampleTitle: '3-Track Sliding Window (Sliding 88 + Mesh)',
        frames: [
          {
            id: 'frame-1',
            name: 'Frame 1',
            widthMm,
            heightMm,
            series: 'sliding_88',
            color: 'white',
            glassType: 'clear_6mm',
            verticalMullionsMm: [centerMullion],
            horizontalTransomsMm: [],
            pockets: [
              {
                row: 0,
                col: 0,
                sashType: 'slider_arrow_right',
                openDirection: 'out',
                hasMesh: false,
                customLabel: 'S1',
              },
              {
                row: 0,
                col: 1,
                sashType: 'slider_arrow_left',
                openDirection: 'out',
                hasMesh: true,
                customLabel: 'S2',
              },
            ],
          },
        ],
        couplings: [],
      };
    },
  },
  {
    id: 'builtin-ds-casement-topfixed-grid',
    title: 'Top Fixed + Bottom Openable Casement Grid (Casement 60)',
    descriptionHindi:
      'डेटासेट सैंपल #10 से सीखा गया पैटर्न: ऊपर "F" फिक्स्ड रो (टॉप लाइट) + नीचे "< >" केसमेंट ओपन पल्ले',
    learnedFromSamplesCount: 1,
    matches: ({ geom, ocrText, userHint }) => {
      const combined = `${ocrText}\n${userHint}`.toLowerCase();
      if (/\b(slider|sliding|2t|3t|track)\b/i.test(combined)) return 0;

      const hasMultiGrid = geom.detectedCols >= 2 && geom.detectedRows >= 2;
      const casementCells = (geom.cellHints || []).filter(
        (c) => c.kind === 'casement_left' || c.kind === 'casement_right'
      );
      const topRowFixed = (geom.cellHints || []).some(
        (c) => c.row === 0 && c.kind === 'fixed'
      );

      if (hasMultiGrid && casementCells.length >= 1 && topRowFixed) return 95;
      if (geom.detectedCols === 3 && geom.detectedRows === 2) return 90;
      if (hasMultiGrid && geom.hasTopLight) return 85;
      return 0;
    },
    buildBlueprint: ({ geom, widthMm, heightMm, mathBreakdownHindi, spatialOcr }) => {
      const cols = Math.max(2, geom.detectedCols);
      const transomRel = geom.transomPositionsRel?.[0] || 600 / 1940;

      // Check if an explicit smaller row height (like 600mm on 1940mm window) was captured on left/right margin
      let transomMm = Math.round(heightMm * transomRel);
      const hNums = ((spatialOcr?.leftRightHeightText || '').match(/\b\d{3,4}\b/g) || [])
        .map((n) => parseInt(n, 10))
        .filter((n) => n >= 250 && n < heightMm - 350);
      if (hNums.length > 0) {
        const expected = heightMm * transomRel;
        const closest = hNums.reduce((best, cur) =>
          Math.abs(cur - expected) < Math.abs(best - expected) ? cur : best
        );
        if (Math.abs(closest - expected) <= heightMm * 0.14) {
          transomMm = closest;
        }
      }
      transomMm = Math.max(250, Math.min(heightMm - 300, transomMm));

      const vMullions: number[] = [];
      if (geom.mullionPositionsRel.length === cols - 1) {
        // Snap near equal splits if within 4% of exact 1/N divisions (hand-drawn tolerance!)
        for (let i = 0; i < cols - 1; i++) {
          const detectedRel = geom.mullionPositionsRel[i];
          const evenRel = (i + 1) / cols;
          const finalRel = Math.abs(detectedRel - evenRel) <= 0.06 ? evenRel : detectedRel;
          vMullions.push(Math.round(widthMm * finalRel));
        }
      } else {
        for (let i = 1; i < cols; i++) {
          vMullions.push(Math.round((widthMm / cols) * i));
        }
      }

      const pockets = [];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          const hint = geom.cellHints.find((h) => h.row === r && h.col === c);
          if (r === 0) {
            pockets.push({
              row: r,
              col: c,
              sashType: 'fixed' as const,
              openDirection: 'out' as const,
            });
          } else {
            let sash: 'casement_left' | 'casement_right' | 'fixed' =
              c === cols - 1 ? 'casement_left' : 'casement_right';
            if (hint?.kind === 'casement_left' || hint?.kind === 'casement_right') {
              sash = hint.kind;
            }
            pockets.push({
              row: r,
              col: c,
              sashType: sash,
              openDirection: 'out' as const,
            });
          }
        }
      }

      return {
        projectTitle: `${cols}-Panel Casement + Top Fixed (${widthMm}×${heightMm}mm)`,
        confidence: 94,
        summaryHindi: `🧠 प्री-ट्रेन्ड वर्कशॉप पैटर्न (सैंपल #10 से सीखा): Casement 60 (${cols}×2 ग्रिड • ऊपर ${cols} Fixed + नीचे ${cols} ओपन पल्ले)`,
        detectedDimensionsNote: `${widthMm} × ${heightMm} mm (Top ${transomMm}mm)`,
        mathBreakdownHindi,
        matchedExampleId: 'builtin-ds-casement-topfixed-grid',
        matchedExampleTitle: 'Top Fixed + Bottom Casement Grid (Casement 60)',
        frames: [
          {
            id: 'frame-1',
            name: 'Frame 1',
            widthMm,
            heightMm,
            series: 'casement_60',
            color: 'white',
            glassType: 'clear_6mm',
            verticalMullionsMm: vMullions,
            horizontalTransomsMm: [transomMm],
            pockets,
          },
        ],
        couplings: [],
      };
    },
  },
];

export function findBestBuiltInDatasetPrototype(params: {
  geom: ImageGeometryAnalysis;
  ocrText: string;
  spatialOcr?: SpatialOcrResult;
  userHint: string;
  widthMm: number;
  heightMm: number;
}): {
  prototype: BuiltInWorkshopPrototype;
  score: number;
} | null {
  let best: BuiltInWorkshopPrototype | null = null;
  let bestScore = 0;

  for (const proto of BUILTIN_DATASET_PROTOTYPES) {
    const sc = proto.matches(params);
    if (sc > bestScore) {
      bestScore = sc;
      best = proto;
    }
  }

  if (best && bestScore >= 75) {
    return { prototype: best, score: bestScore };
  }
  return null;
}

/**
 * Helper used when inspecting user's previously saved Watch-Me examples so buggy old
 * 2-Track 0-mullion auto-fix entries don't override clean taught patterns.
 */
export function isLowConfidenceAbandonedAutoFix(ex: AITaughtSketchExample): boolean {
  const isFix = ex.id.startsWith('fix-ex-');
  const f0 = ex.blueprint?.frames?.[0];
  return (
    isFix &&
    !ex.visualFingerprint &&
    Boolean(f0) &&
    f0.series === 'sliding_62' &&
    (f0.verticalMullionsMm?.length || 0) === 0 &&
    (f0.pockets?.length || 0) === 1
  );
}
