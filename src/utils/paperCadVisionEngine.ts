import { UPVCFrame, UPVCProject, Mullion, SashType, GlassType } from '../types/upvc';
import { recalculateFramePockets, DEFAULT_PRICING_CONFIG } from './upvcCalculations';
import {
  loadAIMathProfile,
  parseWorkshopDimensionToken,
  extractWorkshopSizePairFromMultilineText,
  resolveMmAutoThreshold,
} from './inchSootMath';
import { createWorker, PSM } from 'tesseract.js';
import { GlyphBox, readWorkshopDimensionsFromBinary } from './offlineDigitReader';

export interface DetectedFrameBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  canvasW: number;
  canvasH: number;
  foundCleanRect: boolean;
}

export interface DetectedCellHint {
  row: number;
  col: number;
  kind: 'fixed' | 'casement_left' | 'casement_right' | 'text_label' | 'unknown';
  inkDensity: number;
}

export interface ImageGeometryAnalysis {
  aspectRatio: number;
  detectedCols: number;
  detectedRows: number;
  hasTopLight: boolean;
  preprocessedDataUrl: string;
  ocrCleanDataUrl: string;
  frameBox: DetectedFrameBox;
  mullionPositionsRel: number[];
  transomPositionsRel: number[];
  cellHints: DetectedCellHint[];
  hasCenterLabelOnly: boolean;
  grayPixels?: Uint8Array;
  binaryPixels?: Uint8Array;
  pixelW?: number;
  pixelH?: number;
  borderCoreGray?: number;
}

export interface PaperScanResult {
  rawText: string;
  width: number;
  height: number;
  detectedAspect: number; // width / height from canvas geometry
  typology:
    | 'slider_3t'
    | 'slider_2t'
    | 'casement'
    | 'french_door'
    | 'top_hung'
    | 'fixed'
    | 'door_with_toplight'
    | 'window_with_toplight';
  typologyLabel: string;
  typologyLabelHindi: string;
  series: 'casement_60' | 'casement_70' | 'sliding_62' | 'sliding_88' | 'sliding_3track' | 'door_premium';
  color: string;
  glassType: GlassType;
  mullionCount: number; // vertical mullions count
  transomCount: number; // horizontal transoms count
  sashAssignments: SashType[];
  pocketHasMesh?: boolean[];
  transomRatio?: number;
  confidence: number; // 0 to 100
  notes: string[];
  notesHindi: string[];
  detectedGrid: {
    columns: number;
    rows: number;
    hasTopLight: boolean;
  };
}

/**
 * Local adaptive binarization using an integral image + ruled notebook line suppression.
 * Removes ruled horizontal paper lines, uneven phone shadows, and light page bleed-through,
 * keeping crisp dark pen/pencil/stylus strokes clean.
 */
function buildCleanInkBinary(
  gray: Uint8Array,
  w: number,
  h: number
): Uint8Array {
  // 1. Integral image for O(W*H) local neighborhood mean
  const integral = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const iRowOff = (y + 1) * (w + 1);
    const iPrevOff = y * (w + 1);
    for (let x = 0; x < w; x++) {
      rowSum += gray[rowOff + x];
      integral[iRowOff + x + 1] = integral[iPrevOff + x + 1] + rowSum;
    }
  }

  const rad = Math.max(8, Math.min(20, Math.round(Math.min(w, h) * 0.03)));
  const binary = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(h - 1, y + rad);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(w - 1, x + rad);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
        integral[y0 * (w + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      const localMean = sum / Math.max(1, count);
      const g = gray[y * w + x];

      const isStrongDarkInk = g < 115 && g < localMean - 12;
      const isMediumPenInk = g < localMean - 22 && g < 195;
      binary[y * w + x] = isStrongDarkInk || isMediumPenInk ? 1 : 0;
    }
  }

  // 2. Suppress 1px thin faint horizontal notebook ruled lines
  for (let y = 1; y < h - 1; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (
        binary[idx] === 1 &&
        gray[idx] > 125 &&
        binary[(y - 1) * w + x] === 0 &&
        binary[(y + 1) * w + x] === 0
      ) {
        binary[idx] = 0;
      }
    }
  }

  // 3. Remove isolated 1-pixel speckles
  const cleaned = new Uint8Array(binary);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (binary[idx] === 1) {
        const neighbors =
          binary[idx - 1] +
          binary[idx + 1] +
          binary[idx - w] +
          binary[idx + w] +
          binary[idx - w - 1] +
          binary[idx - w + 1] +
          binary[idx + w - 1] +
          binary[idx + w + 1];
        if (neighbors <= 1) {
          cleaned[idx] = 0;
        }
      }
    }
  }

  return cleaned;
}

/**
 * Finds the dominant drawn window rectangle (left, top, right, bottom) cleanly separated from
 * surrounding handwritten dimensions (which sit outside the box!).
 */
function findDominantFrameBox(
  binary: Uint8Array,
  w: number,
  h: number
): DetectedFrameBox {
  const marginX = Math.round(w * 0.03);
  const marginY = Math.round(h * 0.03);

  let rawMinX = w;
  let rawMaxX = 0;
  let rawMinY = h;
  let rawMaxY = 0;
  for (let y = marginY; y < h - marginY; y++) {
    for (let x = marginX; x < w - marginX; x++) {
      if (binary[y * w + x] === 1) {
        if (x < rawMinX) rawMinX = x;
        if (x > rawMaxX) rawMaxX = x;
        if (y < rawMinY) rawMinY = y;
        if (y > rawMaxY) rawMaxY = y;
      }
    }
  }

  if (rawMaxX <= rawMinX + 20 || rawMaxY <= rawMinY + 20) {
    return {
      left: 0,
      top: 0,
      right: w - 1,
      bottom: h - 1,
      canvasW: w,
      canvasH: h,
      foundCleanRect: false,
    };
  }

  const rawW = rawMaxX - rawMinX + 1;
  const rawH = rawMaxY - rawMinY + 1;
  const bandTol = Math.max(5, Math.round(Math.min(w, h) * 0.025));

  // Column & row slant-tolerant coverage scores
  const colCoverage = new Float32Array(w);
  for (let x = rawMinX; x <= rawMaxX; x++) {
    let hitY = 0;
    const x0 = Math.max(0, x - bandTol);
    const x1 = Math.min(w - 1, x + bandTol);
    for (let y = rawMinY; y <= rawMaxY; y++) {
      let has = false;
      for (let xx = x0; xx <= x1; xx++) {
        if (binary[y * w + xx] === 1) {
          has = true;
          break;
        }
      }
      if (has) hitY++;
    }
    colCoverage[x] = hitY / Math.max(1, rawH);
  }

  const rowCoverage = new Float32Array(h);
  for (let y = rawMinY; y <= rawMaxY; y++) {
    let hitX = 0;
    const y0 = Math.max(0, y - bandTol);
    const y1 = Math.min(h - 1, y + bandTol);
    for (let x = rawMinX; x <= rawMaxX; x++) {
      let has = false;
      for (let yy = y0; yy <= y1; yy++) {
        if (binary[yy * w + x] === 1) {
          has = true;
          break;
        }
      }
      if (has) hitX++;
    }
    rowCoverage[y] = hitX / Math.max(1, rawW);
  }

  const midX = rawMinX + Math.floor(rawW / 2);
  const midY = rawMinY + Math.floor(rawH / 2);

  let bestLeftX = rawMinX;
  let bestLeftScore = 0;
  for (let x = rawMinX; x < midX - Math.round(rawW * 0.08); x++) {
    if (colCoverage[x] > bestLeftScore) {
      bestLeftScore = colCoverage[x];
      bestLeftX = x;
    }
  }

  let bestRightX = rawMaxX;
  let bestRightScore = 0;
  for (let x = rawMaxX; x > midX + Math.round(rawW * 0.08); x--) {
    if (colCoverage[x] > bestRightScore) {
      bestRightScore = colCoverage[x];
      bestRightX = x;
    }
  }

  let bestTopY = rawMinY;
  let bestTopScore = 0;
  for (let y = rawMinY; y < midY - Math.round(rawH * 0.08); y++) {
    if (rowCoverage[y] > bestTopScore) {
      bestTopScore = rowCoverage[y];
      bestTopY = y;
    }
  }

  let bestBottomY = rawMaxY;
  let bestBottomScore = 0;
  for (let y = rawMaxY; y > midY + Math.round(rawH * 0.08); y--) {
    if (rowCoverage[y] > bestBottomScore) {
      bestBottomScore = rowCoverage[y];
      bestBottomY = y;
    }
  }

  const foundCleanRect =
    bestLeftScore >= 0.34 &&
    bestRightScore >= 0.34 &&
    bestTopScore >= 0.34 &&
    bestBottomScore >= 0.34 &&
    bestRightX - bestLeftX >= rawW * 0.3 &&
    bestBottomY - bestTopY >= rawH * 0.3;

  return {
    left: foundCleanRect ? bestLeftX : rawMinX,
    top: foundCleanRect ? bestTopY : rawMinY,
    right: foundCleanRect ? bestRightX : rawMaxX,
    bottom: foundCleanRect ? bestBottomY : rawMaxY,
    canvasW: w,
    canvasH: h,
    foundCleanRect,
  };
}

/**
 * Classifies an individual pocket cell's drawn symbols (`>` / `<` casement triangle vs `F` / empty).
 */
function classifyCellInterior(
  binary: Uint8Array,
  canvasW: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  isSingleBox: boolean
): DetectedCellHint['kind'] {
  const cw = Math.max(8, x1 - x0);
  const ch = Math.max(8, y1 - y0);
  const ix0 = Math.round(x0 + cw * 0.12);
  const ix1 = Math.round(x1 - cw * 0.12);
  const iy0 = Math.round(y0 + ch * 0.12);
  const iy1 = Math.round(y1 - ch * 0.12);

  let count = 0;
  let leftSpreadSum = 0;
  let leftCount = 0;
  let rightSpreadSum = 0;
  let rightCount = 0;
  let topHalfCount = 0;
  let bottomHalfCount = 0;
  let bottomRightCount = 0;

  const icw = Math.max(1, ix1 - ix0);
  const ich = Math.max(1, iy1 - iy0);

  for (let y = iy0; y <= iy1; y++) {
    const ny = (y - iy0) / ich;
    const distFromMid = Math.abs(ny - 0.5);
    for (let x = ix0; x <= ix1; x++) {
      if (binary[y * canvasW + x] !== 1) continue;
      count++;
      const nx = (x - ix0) / icw;
      if (ny < 0.5) topHalfCount++;
      else bottomHalfCount++;
      if (nx > 0.55 && ny > 0.6) bottomRightCount++;

      if (nx >= 0.05 && nx <= 0.35) {
        leftSpreadSum += distFromMid;
        leftCount++;
      } else if (nx >= 0.65 && nx <= 0.95) {
        rightSpreadSum += distFromMid;
        rightCount++;
      }
    }
  }

  const area = Math.max(1, icw * ich);
  const density = count / area;
  if (density < 0.008) return 'fixed';

  if (isSingleBox) {
    return 'text_label';
  }

  const leftSpread = leftCount > 3 ? leftSpreadSum / leftCount : 0;
  const rightSpread = rightCount > 3 ? rightSpreadSum / rightCount : 0;
  const balancedVertical =
    topHalfCount > count * 0.25 && bottomHalfCount > count * 0.25;

  if (balancedVertical && leftSpread - rightSpread > 0.065) {
    return 'casement_right';
  }
  if (balancedVertical && rightSpread - leftSpread > 0.065) {
    return 'casement_left';
  }

  if (topHalfCount > count * 0.52 && bottomRightCount < count * 0.14) {
    return 'fixed';
  }

  return 'unknown';
}

/**
 * Preprocess image on HTML5 Canvas and perform robust frame isolation, mullion/transom
 * line detection, and per-cell visual analysis.
 */
export async function analyzeImageGeometry(
  imageElement: HTMLImageElement
): Promise<ImageGeometryAnalysis> {
  const defaultRes: ImageGeometryAnalysis = {
    aspectRatio: 1.0,
    detectedCols: 1,
    detectedRows: 1,
    hasTopLight: false,
    preprocessedDataUrl: imageElement.src,
    ocrCleanDataUrl: imageElement.src,
    frameBox: {
      left: 0,
      top: 0,
      right: 600,
      bottom: 600,
      canvasW: 600,
      canvasH: 600,
      foundCleanRect: false,
    },
    mullionPositionsRel: [],
    transomPositionsRel: [],
    cellHints: [],
    hasCenterLabelOnly: false,
  };

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return defaultRes;

  const maxDim = 800;
  let w = imageElement.naturalWidth || imageElement.width || 600;
  let h = imageElement.naturalHeight || imageElement.height || 600;
  if (w > maxDim || h > maxDim) {
    if (w > h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(imageElement, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const gray = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i += 4) {
    gray[i / 4] = Math.round(
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    );
  }

  const binary = buildCleanInkBinary(gray, w, h);
  const frameBox = findDominantFrameBox(binary, w, h);

  const boxW = Math.max(40, frameBox.right - frameBox.left + 1);
  const boxH = Math.max(40, frameBox.bottom - frameBox.top + 1);
  const aspectRatio = Number((boxW / boxH).toFixed(2));

  // Border 25th-percentile core ink darkness (distinguishes pen borders from page bleed-through)
  const borderGrays: number[] = [];
  for (let y = frameBox.top; y <= frameBox.bottom; y++) {
    for (const bx of [frameBox.left, frameBox.right]) {
      for (let xx = Math.max(0, bx - 3); xx <= Math.min(w - 1, bx + 3); xx++) {
        if (binary[y * w + xx] === 1) borderGrays.push(gray[y * w + xx]);
      }
    }
  }
  borderGrays.sort((a, b) => a - b);
  const borderCoreGray = borderGrays.length
    ? borderGrays[Math.floor(borderGrays.length * 0.25)]
    : 75;

  // Vertical mullions strictly inside frameBox (must cover all 3 vertical thirds)
  const thirdRanges: [number, number][] = [
    [0.08, 0.36],
    [0.36, 0.64],
    [0.64, 0.92],
  ];
  const segTolX = Math.max(4, Math.round(boxW * 0.02));
  const vCand: { x: number; score: number }[] = [];
  for (
    let x = Math.round(frameBox.left + boxW * 0.14);
    x <= Math.round(frameBox.right - boxW * 0.14);
    x++
  ) {
    const segs = thirdRanges.map(([a, b]) => {
      let best = 0;
      const driftMax = Math.round(boxW * 0.025);
      for (let d = -driftMax; d <= driftMax; d += 2) {
        const cx = x + d;
        let hit = 0;
        let tot = 0;
        for (
          let y = Math.round(frameBox.top + boxH * a);
          y <= Math.round(frameBox.top + boxH * b);
          y++
        ) {
          tot++;
          for (
            let xx = Math.max(frameBox.left, cx - segTolX);
            xx <= Math.min(frameBox.right, cx + segTolX);
            xx++
          ) {
            if (binary[y * w + xx] === 1) {
              hit++;
              break;
            }
          }
        }
        best = Math.max(best, hit / Math.max(1, tot));
      }
      return best;
    });
    if (segs.every((s) => s >= 0.58)) {
      vCand.push({ x, score: (segs[0] + segs[1] + segs[2]) / 3 });
    }
  }
  vCand.sort((a, b) => b.score - a.score);
  const pickedVX: number[] = [];
  for (const cand of vCand) {
    if (pickedVX.every((px) => Math.abs(px - cand.x) > boxW * 0.14)) {
      pickedVX.push(cand.x);
    }
  }
  const mullionPositionsRel = pickedVX
    .sort((a, b) => a - b)
    .map((px) => Number(((px - frameBox.left) / boxW).toFixed(3)));

  // Horizontal transoms strictly inside frameBox (must span 4 horizontal quarters & match pen ink darkness!)
  const quarters: [number, number][] = [
    [0.06, 0.28],
    [0.28, 0.5],
    [0.5, 0.72],
    [0.72, 0.94],
  ];
  const segTolY = Math.max(4, Math.round(boxH * 0.02));
  const hCand: { y: number; avgY: number; score: number }[] = [];
  for (
    let y = Math.round(frameBox.top + boxH * 0.14);
    y <= Math.round(frameBox.bottom - boxH * 0.14);
    y++
  ) {
    const qRes = quarters.map(([a, b]) => {
      let best = 0;
      let bestY = y;
      const driftMax = Math.round(boxH * 0.035);
      for (let d = -driftMax; d <= driftMax; d += 2) {
        const cy = y + d;
        let hit = 0;
        let tot = 0;
        for (
          let x = Math.round(frameBox.left + boxW * a);
          x <= Math.round(frameBox.left + boxW * b);
          x++
        ) {
          tot++;
          for (
            let yy = Math.max(frameBox.top, cy - segTolY);
            yy <= Math.min(frameBox.bottom, cy + segTolY);
            yy++
          ) {
            if (binary[yy * w + x] === 1) {
              hit++;
              break;
            }
          }
        }
        const sc = hit / Math.max(1, tot);
        if (sc > best) {
          best = sc;
          bestY = cy;
        }
      }
      return { best, bestY };
    });

    if (qRes.every((q) => q.best >= 0.6)) {
      const avgY = Math.round(
        (qRes[0].bestY + qRes[1].bestY + qRes[2].bestY + qRes[3].bestY) / 4
      );
      let darkCols = 0;
      let checkCols = 0;
      for (const [a, b] of [quarters[0], quarters[3]]) {
        for (
          let x = Math.round(frameBox.left + boxW * a);
          x <= Math.round(frameBox.left + boxW * b);
          x++
        ) {
          checkCols++;
          let hasDark = false;
          for (
            let yy = Math.max(frameBox.top, avgY - 12);
            yy <= Math.min(frameBox.bottom, avgY + 12);
            yy++
          ) {
            if (
              binary[yy * w + x] === 1 &&
              gray[yy * w + x] <= borderCoreGray + 34
            ) {
              hasDark = true;
              break;
            }
          }
          if (hasDark) darkCols++;
        }
      }
      if (darkCols / Math.max(1, checkCols) >= 0.55) {
        hCand.push({
          y,
          avgY,
          score: qRes.reduce((s, q) => s + q.best, 0) / 4,
        });
      }
    }
  }
  hCand.sort((a, b) => b.score - a.score);
  const pickedHY: number[] = [];
  for (const cand of hCand) {
    if (pickedHY.every((py) => Math.abs(py - cand.avgY) > boxH * 0.14)) {
      pickedHY.push(cand.avgY);
    }
  }
  const transomPositionsRel = pickedHY
    .sort((a, b) => a - b)
    .map((py) => Number(((py - frameBox.top) / boxH).toFixed(3)));
  const hasTopLight = transomPositionsRel.some((rel) => rel <= 0.42);

  const detectedCols = Math.min(5, Math.max(1, mullionPositionsRel.length + 1));
  const detectedRows = Math.min(4, Math.max(1, transomPositionsRel.length + 1));

  // Build cell boundaries and classify pocket interior marks
  const xSplits = [
    frameBox.left,
    ...mullionPositionsRel.map((r) => Math.round(frameBox.left + r * boxW)),
    frameBox.right,
  ];
  const ySplits = [
    frameBox.top,
    ...transomPositionsRel.map((r) => Math.round(frameBox.top + r * boxH)),
    frameBox.bottom,
  ];

  const isSingleBox = detectedCols === 1 && detectedRows === 1;
  const cellHints: DetectedCellHint[] = [];
  for (let r = 0; r < detectedRows; r++) {
    for (let c = 0; c < detectedCols; c++) {
      const cx0 = xSplits[c];
      const cx1 = xSplits[c + 1];
      const cy0 = ySplits[r];
      const cy1 = ySplits[r + 1];
      const kind = classifyCellInterior(binary, w, cx0, cy0, cx1, cy1, isSingleBox);

      let inkPx = 0;
      for (let yy = cy0; yy <= cy1; yy++) {
        for (let xx = cx0; xx <= cx1; xx++) {
          if (binary[yy * w + xx] === 1) inkPx++;
        }
      }
      cellHints.push({
        row: r,
        col: c,
        kind,
        inkDensity: Number((inkPx / Math.max(1, (cx1 - cx0) * (cy1 - cy0))).toFixed(3)),
      });
    }
  }

  // Check if single box has a compact centered label (e.g. "3T", "2T", "F") inside frameBox
  let centerInkPx = 0;
  let totalInnerPx = 0;
  for (
    let yy = Math.round(frameBox.top + boxH * 0.2);
    yy <= Math.round(frameBox.bottom - boxH * 0.2);
    yy++
  ) {
    for (
      let xx = Math.round(frameBox.left + boxW * 0.2);
      xx <= Math.round(frameBox.right - boxW * 0.2);
      xx++
    ) {
      totalInnerPx++;
      if (binary[yy * w + xx] === 1) centerInkPx++;
    }
  }
  const hasCenterLabelOnly =
    isSingleBox &&
    centerInkPx / Math.max(1, totalInnerPx) > 0.015 &&
    centerInkPx / Math.max(1, totalInnerPx) < 0.22;

  // Render clean pure-black-on-white adaptive binary canvas for both visual fingerprint & OCR
  for (let i = 0; i < gray.length; i++) {
    const val = binary[i] === 1 ? 15 : 255;
    const pxIdx = i * 4;
    data[pxIdx] = val;
    data[pxIdx + 1] = val;
    data[pxIdx + 2] = val;
    data[pxIdx + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const preprocessedDataUrl = canvas.toDataURL('image/png');

  return {
    aspectRatio,
    detectedCols,
    detectedRows,
    hasTopLight,
    preprocessedDataUrl,
    ocrCleanDataUrl: preprocessedDataUrl,
    frameBox,
    mullionPositionsRel,
    transomPositionsRel,
    cellHints,
    hasCenterLabelOnly,
    grayPixels: gray,
    binaryPixels: binary,
    pixelW: w,
    pixelH: h,
    borderCoreGray,
  };
}

export interface SpatialOcrResult {
  fullText: string;
  insideBoxText: string;
  bottomTopWidthText: string;
  leftRightHeightText: string;
}

function renderBinaryCropToCanvasDataUrl(
  bin: Uint8Array,
  bw: number,
  bh: number,
  scale: number,
  pad: number
): string {
  const cw = bw * scale + pad * 2;
  const ch = bh * scale + pad * 2;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = '#0a0a0a';
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (bin[y * bw + x] === 1) {
        ctx.fillRect(x * scale + pad, y * scale + pad, scale, scale);
      }
    }
  }
  return c.toDataURL('image/png');
}

/**
 * Spatial In-Browser OCR using Wall-Tracked Handwritten Digit Reader + Tesseract.js WASM Worker
 * (Zero External API Tokens). Isolates outside margins away from slanted frame borders and
 * converts handwritten digits (`40¹`, `30²`, `32`, `63`, `46`, `70`, `1720`, `1940`) cleanly!
 */
export async function performSpatialOcr(
  imageSource: string | HTMLImageElement | File,
  frameBox?: DetectedFrameBox,
  onProgress?: (percent: number, status: string) => void,
  geom?: ImageGeometryAnalysis
): Promise<SpatialOcrResult> {
  try {
    onProgress?.(15, 'Initializing local WebAssembly OCR engine...');
    const mathProfile = loadAIMathProfile();

    // Fast high-accuracy zone + handwritten digit recognition path when geometry binary pixels are ready
    if (
      geom?.binaryPixels &&
      geom?.grayPixels &&
      geom.pixelW &&
      geom.pixelH &&
      (frameBox?.foundCleanRect || geom.frameBox?.foundCleanRect)
    ) {
      const fb = frameBox?.foundCleanRect ? frameBox : geom.frameBox;
      let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
      try {
        worker = await createWorker('eng', 1);
      } catch {
        worker = null;
      }

      onProgress?.(45, 'Reading handwritten margin digits & inner label...');
      const zoneRes = await readWorkshopDimensionsFromBinary({
        binary: geom.binaryPixels,
        gray: geom.grayPixels,
        w: geom.pixelW,
        h: geom.pixelH,
        frameBox: fb,
        borderCoreGray: geom.borderCoreGray ?? 75,
        mathProfile,
        recognizeCharFn: worker
          ? async (g: GlyphBox) => {
              try {
                const scale = g.gh < 32 ? 3 : 2;
                const dataUrl = renderBinaryCropToCanvasDataUrl(g.gbin, g.gw, g.gh, scale, 20);
                if (!dataUrl) return '';
                await worker!.setParameters({
                  tessedit_pageseg_mode: PSM.SINGLE_CHAR,
                  tessedit_char_whitelist: '0123456789',
                });
                const r = await worker!.recognize(dataUrl);
                return (r.data.text || '').trim().replace(/[^0-9]/g, '').slice(0, 1);
              } catch {
                return '';
              }
            }
          : undefined,
        recognizeWordFn: worker
          ? async (bin: Uint8Array, bw: number, bh: number, whitelist: string) => {
              try {
                const scale = bh < 36 ? 3 : 2;
                const dataUrl = renderBinaryCropToCanvasDataUrl(bin, bw, bh, scale, 18);
                if (!dataUrl) return '';
                await worker!.setParameters({
                  tessedit_pageseg_mode: PSM.SINGLE_WORD,
                  tessedit_char_whitelist: whitelist,
                });
                const r = await worker!.recognize(dataUrl);
                return (r.data.text || '').trim();
              } catch {
                return '';
              }
            }
          : undefined,
      });

      if (worker) {
        await worker.terminate();
      }

      const wStr = zoneRes.bestWidthToken || zoneRes.widthTokens[0] || '';
      const hStr = zoneRes.bestHeightToken || zoneRes.heightTokens[0] || '';
      const parts = [
        zoneRes.insideLabelText,
        wStr && hStr ? `${wStr} x ${hStr}` : wStr || hStr,
        ...zoneRes.heightTokens.filter((t) => t !== hStr),
      ].filter(Boolean);

      onProgress?.(90, 'Parsing technical drawings & layout...');
      if (wStr || hStr || zoneRes.insideLabelText) {
        return {
          fullText: parts.join('\n'),
          insideBoxText: zoneRes.insideLabelText,
          bottomTopWidthText: zoneRes.widthTokens.join(' '),
          leftRightHeightText: zoneRes.heightTokens.join(' '),
        };
      }
    }

    // Fallback: whole-image Tesseract scan if clean frame rect wasn't detected
    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && m.progress) {
          onProgress?.(
            Math.round(20 + m.progress * 65),
            `Reading handwriting & numbers (${Math.round(m.progress * 100)}%)...`
          );
        }
      },
    });

    onProgress?.(40, 'Scanning paper text & dimensions...');
    const ret = await worker.recognize(imageSource);
    await worker.terminate();

    const fullText = ret.data.text || '';
    const insideWords: string[] = [];
    const widthWords: string[] = [];
    const heightWords: string[] = [];

    if (frameBox?.foundCleanRect && Array.isArray((ret.data as any).words)) {
      const words = (ret.data as any).words as Array<{
        text: string;
        bbox?: { x0: number; y0: number; x1: number; y1: number };
      }>;
      const bw = Math.max(10, frameBox.right - frameBox.left);
      const bh = Math.max(10, frameBox.bottom - frameBox.top);

      for (const word of words) {
        const txt = (word.text || '').trim();
        if (!txt || !word.bbox) continue;
        const cx = (word.bbox.x0 + word.bbox.x1) / 2;
        const cy = (word.bbox.y0 + word.bbox.y1) / 2;

        if (
          cx > frameBox.left + bw * 0.05 &&
          cx < frameBox.right - bw * 0.05 &&
          cy > frameBox.top + bh * 0.05 &&
          cy < frameBox.bottom - bh * 0.05
        ) {
          insideWords.push(txt);
        } else if (cy > frameBox.bottom - bh * 0.05 || cy < frameBox.top + bh * 0.05) {
          if (cx >= frameBox.left - bw * 0.2 && cx <= frameBox.right + bw * 0.2) {
            widthWords.push(txt);
          } else {
            heightWords.push(txt);
          }
        } else {
          heightWords.push(txt);
        }
      }
    }

    onProgress?.(90, 'Parsing technical drawings & layout...');
    return {
      fullText,
      insideBoxText: insideWords.join(' '),
      bottomTopWidthText: widthWords.join(' '),
      leftRightHeightText: heightWords.join(' '),
    };
  } catch (err) {
    console.warn('Tesseract OCR fallback triggered:', err);
    return {
      fullText: '',
      insideBoxText: '',
      bottomTopWidthText: '',
      leftRightHeightText: '',
    };
  }
}

/**
 * 100% In-Browser OCR using Tesseract.js WebAssembly Worker + Offline Digit Reader (Zero External API Tokens)
 */
export async function performTokenFreeOcr(
  imageSource: string | HTMLImageElement | File,
  onProgress?: (percent: number, status: string) => void,
  geom?: ImageGeometryAnalysis
): Promise<string> {
  const res = await performSpatialOcr(imageSource, geom?.frameBox, onProgress, geom);
  return res.fullText;
}

/**
 * Detects whether text/OCR likely contains "3T" / "3 Track" (including common OCR confusions).
 */
export function hasThreeTrackTextSignal(text: string): boolean {
  const t = (text || '').toLowerCase();
  return /\b(3\s*t|3t|3-?track|three\s*track|3\s*shutter)\b/i.test(t) || /3t\+j|3t\+m/i.test(t);
}

/**
 * Rule-Based uPVC Drawing Parser & Synthesizer
 * Takes extracted OCR text + Spatial zones + Canvas geometric contour analysis
 */
export function parsePaperDrawingContent(
  rawText: string,
  geom: {
    aspectRatio: number;
    detectedCols: number;
    detectedRows: number;
    hasTopLight: boolean;
    mullionPositionsRel?: number[];
    transomPositionsRel?: number[];
    cellHints?: DetectedCellHint[];
    hasCenterLabelOnly?: boolean;
  },
  spatialOcr?: SpatialOcrResult
): PaperScanResult {
  const text = (rawText || '').toLowerCase();
  const insideText = (spatialOcr?.insideBoxText || '').toLowerCase();
  const notes: string[] = [];
  const notesHindi: string[] = [];

  let detectedWidth = 0;
  let detectedHeight = 0;
  let confidence = 74;

  const mathProfile = loadAIMathProfile();
  const mmThreshold = resolveMmAutoThreshold(mathProfile);

  // Pattern 0: Spatial Zone Width (bottom/top margin) + Height (left/right margin)
  if (spatialOcr?.bottomTopWidthText && spatialOcr?.leftRightHeightText) {
    const wTokens = (spatialOcr.bottomTopWidthText.match(/\d+(?:[.\-']\d+)?[⁰¹²³⁴⁵⁶⁷]?/g) || [])
      .map((t) => parseWorkshopDimensionToken(t, mathProfile))
      .filter((r): r is NonNullable<typeof r> => Boolean(r && r.mm >= 250 && r.mm <= 5500));
    const hTokens = (spatialOcr.leftRightHeightText.match(/\d+(?:[.\-']\d+)?[⁰¹²³⁴⁵⁶⁷]?/g) || [])
      .map((t) => parseWorkshopDimensionToken(t, mathProfile))
      .filter((r): r is NonNullable<typeof r> => Boolean(r && r.mm >= 250 && r.mm <= 4500));

    if (wTokens.length >= 1 && hTokens.length >= 1) {
      // If left/right has both sub-heights (600, 1340) + total height (1940), pick the largest valid total height!
      const bestH = hTokens.reduce((a, b) => (b.mm > a.mm ? b : a), hTokens[0]);
      const bestW = wTokens.reduce((a, b) => (b.mm > a.mm ? b : a), wTokens[0]);
      detectedWidth = bestW.mm;
      detectedHeight = bestH.mm;
      confidence += 18;
      notes.push(`Spatial OCR matched Width:${detectedWidth}mm, Height:${detectedHeight}mm`);
      notesHindi.push(`W: ${bestW.explanationHindi} | H: ${bestH.explanationHindi}`);
    }
  }

  // Pattern A: W <size> H <size>
  if (!detectedWidth || !detectedHeight) {
    const wMatch = text.match(/(?:w|width|wd|choudai|wth|w-)\s*[:=]?\s*([0-9]+(?:[.\-'][0-9]+)?(?:\s*\d+\s*s)?\s*(?:mm|cm|"|')?)/i);
    const hMatch = text.match(/(?:h|height|ht|unchai|hgt|h-)\s*[:=]?\s*([0-9]+(?:[.\-'][0-9]+)?(?:\s*\d+\s*s)?\s*(?:mm|cm|"|')?)/i);

    if (wMatch && hMatch) {
      const parsedW = parseWorkshopDimensionToken(wMatch[1], mathProfile);
      const parsedH = parseWorkshopDimensionToken(hMatch[1], mathProfile);
      if (parsedW && parsedH && parsedW.mm >= 200 && parsedH.mm >= 200) {
        detectedWidth = parsedW.mm;
        detectedHeight = parsedH.mm;
        confidence += 15;
        notes.push(`Found explicit W:${detectedWidth}mm, H:${detectedHeight}mm`);
        notesHindi.push(`W: ${parsedW.explanationHindi} | H: ${parsedH.explanationHindi}`);
      }
    }
  }

  // Pattern B: Pair like "46*70", "48.4 x 36.5", "1720 x 1940"
  if (!detectedWidth || !detectedHeight) {
    const multiPair = extractWorkshopSizePairFromMultilineText(text, mathProfile);
    if (multiPair) {
      detectedWidth = multiPair.width.mm;
      detectedHeight = multiPair.height.mm;
      confidence += 15;
      notes.push(`Detected size notation (${multiPair.matchedText}): ${detectedWidth} × ${detectedHeight} mm`);
      notesHindi.push(`${multiPair.width.explanationHindi} | ${multiPair.height.explanationHindi}`);
    }
  }

  // Pattern C: Standalone numbers (>200 => mm, <=200 => inch/0.125 soot)
  if (!detectedWidth || !detectedHeight) {
    const rawTokens: string[] = text.match(/\b\d+(?:\.\d+|-\d+)?\b/g) ?? [];
    const parsedList = rawTokens
      .filter((tok: string) => {
        const base = parseFloat(tok);
        return base >= 12 || tok.includes('.') || tok.includes('-');
      })
      .map((tok) => parseWorkshopDimensionToken(tok, mathProfile))
      .filter((r): r is NonNullable<typeof r> => Boolean(r && r.mm >= 240 && r.mm <= 5000));

    if (parsedList.length >= 2) {
      detectedWidth = parsedList[0].mm;
      detectedHeight = parsedList[1].mm;
      confidence += 12;
      notes.push(`Converted workshop numbers (>${mmThreshold}=mm, ≤${mmThreshold}=inch): ${detectedWidth} × ${detectedHeight} mm`);
      notesHindi.push(`${parsedList[0].explanationHindi} | ${parsedList[1].explanationHindi}`);
    } else if (parsedList.length === 1) {
      const single = parsedList[0].mm;
      confidence += 10;
      if (geom.aspectRatio >= 1) {
        detectedWidth = single;
        detectedHeight = Math.round(single / geom.aspectRatio / 5) * 5;
      } else {
        detectedHeight = single;
        detectedWidth = Math.round((single * geom.aspectRatio) / 5) * 5;
      }
      notes.push(`Inferred second dimension from sketch aspect ratio: ${detectedWidth} × ${detectedHeight} mm`);
      notesHindi.push(`${parsedList[0].explanationHindi} (दूसरा साइज अनुपात से: ${detectedWidth}×${detectedHeight}mm)`);
    }
  }

  // Fallback geometry sizing
  if (!detectedWidth || !detectedHeight) {
    if (geom.aspectRatio < 0.65) {
      detectedWidth = 813;
      detectedHeight = 1600;
    } else if (geom.aspectRatio < 0.92) {
      detectedWidth = 813;
      detectedHeight = 1600;
    } else if (geom.aspectRatio > 1.4) {
      detectedWidth = 1800;
      detectedHeight = 1200;
    } else {
      detectedWidth = 1200;
      detectedHeight = 1200;
    }
    notes.push(`Applied geometry fallback ${detectedWidth} × ${detectedHeight} mm`);
    notesHindi.push(`स्केच अनुपात से साइज ${detectedWidth} × ${detectedHeight} mm अनुमानित`);
  }

  // ----------------------------------------------------
  // 2. TYPOLOGY & SASH EXTRACTION (Workshop Real Patterns!)
  // ----------------------------------------------------
  let typology: PaperScanResult['typology'] = 'slider_3t';
  let typologyLabel = '3-Track 2-Panel Sliding Window + Fly Mesh';
  let typologyLabelHindi = '3-ट्रैक 2-पल्ला स्लाइडिंग विंडो + मच्छर जाली (SWH-88)';
  let series: PaperScanResult['series'] = 'sliding_88';
  let mullionCount = 1;
  let transomCount = 0;
  let sashAssignments: SashType[] = ['slider_arrow_right', 'slider_arrow_left'];
  let pocketHasMesh: boolean[] | undefined = [false, true];
  let transomRatio: number | undefined;

  const hasCellCasements = (geom.cellHints || []).some(
    (c) => c.kind === 'casement_left' || c.kind === 'casement_right'
  );
  const is3Track =
    hasThreeTrackTextSignal(text) ||
    hasThreeTrackTextSignal(insideText) ||
    (geom.detectedCols === 1 && geom.detectedRows === 1 && geom.hasCenterLabelOnly && !/\bf\b|fix|open|casement/i.test(text));
  const is2Track = /\b(2\s*t|2t|2-?track|2s|two\s*track)\b/i.test(text);
  const isCasement =
    hasCellCasements ||
    geom.detectedCols >= 2 ||
    geom.detectedRows >= 2 ||
    /casement|openable|hinge|palla|palley|french window/i.test(text);
  const isDoor =
    /door|gate|darwaza/i.test(text) ||
    (detectedHeight >= 2000 && detectedWidth <= 1200 && !is3Track && !is2Track);
  const isFrenchDoor = /french door/i.test(text) || (/door/i.test(text) && detectedWidth >= 1400);
  const isTopHung = /top hung|ventilator|vent|roshandhan/i.test(text);
  const isFixedOnly =
    geom.detectedCols === 1 &&
    geom.detectedRows === 1 &&
    /\b(fixed|fix|glass only)\b/i.test(text);
  const hasTopLight =
    /top light|toplight|transom|upper glass/i.test(text) ||
    geom.hasTopLight ||
    geom.detectedRows >= 2;

  if (hasTopLight && isDoor && !hasCellCasements) {
    typology = 'door_with_toplight';
    typologyLabel = 'Main Door with Top Light Transom';
    typologyLabelHindi = 'टॉप लाइट ट्रांसॉम के साथ मुख्य दरवाज़ा';
    series = 'casement_60';
    transomCount = 1;
    mullionCount = 0;
    sashAssignments = ['fixed', 'french_open'];
    pocketHasMesh = undefined;
  } else if (hasTopLight && isCasement) {
    // Learned from Sample #10: Top fixed row ("F F F") + bottom openable casement row ("> > <")!
    typology = 'window_with_toplight';
    const cols = Math.max(1, geom.detectedCols);
    mullionCount = cols - 1;
    transomCount = Math.max(1, geom.detectedRows - 1);
    transomRatio = geom.transomPositionsRel?.[0] || 0.31;
    typologyLabel = `${cols}-Panel Casement Window with Top Fixed Light`;
    typologyLabelHindi = `टॉप फिक्स्ड + नीचे ${cols}-पैनल केसमेंट खिड़की`;
    series = 'casement_60';
    pocketHasMesh = undefined;

    const assigned: SashType[] = [];
    for (let r = 0; r < transomCount + 1; r++) {
      for (let c = 0; c < cols; c++) {
        const hint = geom.cellHints?.find((h) => h.row === r && h.col === c);
        if (r === 0) {
          assigned.push(
            hint?.kind === 'casement_left' || hint?.kind === 'casement_right'
              ? hint.kind
              : 'fixed'
          );
        } else if (hint?.kind === 'casement_left' || hint?.kind === 'casement_right') {
          assigned.push(hint.kind);
        } else if (hint?.kind === 'fixed') {
          assigned.push('fixed');
        } else if (cols === 3) {
          // Workshop Sample #10 signature: [casement_right, casement_right, casement_left]
          assigned.push(c === cols - 1 ? 'casement_left' : 'casement_right');
        } else {
          assigned.push(c === cols - 1 && cols > 1 ? 'casement_left' : 'casement_right');
        }
      }
    }
    sashAssignments = assigned;
    notes.push(`Detected ${cols}×${transomCount + 1} Casement grid (Top Fixed + Bottom Openable)`);
    notesHindi.push(`ऊपर ${cols} फिक्स + नीचे ${cols} ओपन केसमेंट पल्ले पहचाने गए`);
  } else if (isFrenchDoor) {
    typology = 'french_door';
    typologyLabel = 'Double French Door (2 Palla)';
    typologyLabelHindi = 'डबल फ्रेंच दरवाज़ा (2 पल्ला)';
    series = 'casement_60';
    mullionCount = 0;
    sashAssignments = ['french_open'];
    pocketHasMesh = undefined;
  } else if (isDoor) {
    typology = 'french_door';
    typologyLabel = 'Single Openable Door';
    typologyLabelHindi = 'सिंगल ओपन होने वाला दरवाज़ा';
    series = 'casement_60';
    mullionCount = 0;
    sashAssignments = ['casement_left'];
    pocketHasMesh = undefined;
  } else if (is2Track && !is3Track) {
    typology = 'slider_2t';
    typologyLabel = '2-Track 2-Panel Sliding Window';
    typologyLabelHindi = '2-ट्रैक 2-पैनल स्लाइडिंग खिड़की';
    series = 'sliding_62';
    mullionCount = 1;
    transomCount = 0;
    sashAssignments = ['slider_arrow_right', 'slider_arrow_left'];
    pocketHasMesh = [false, false];
  } else if (is3Track) {
    // Learned from Samples #1..#4, #7..#9 ("3T" sketches): sliding_88 + 1 center mullion + S1(->) + S2(<- + Mesh)
    typology = 'slider_3t';
    typologyLabel = '3-Track 2-Panel Sliding Window + Fly Mesh (88mm)';
    typologyLabelHindi = '3-ट्रैक स्लाइडिंग विंडो + जाली पैनल (SWH-88)';
    series = 'sliding_88';
    mullionCount = 1;
    transomCount = 0;
    sashAssignments = ['slider_arrow_right', 'slider_arrow_left'];
    pocketHasMesh = [false, true];
    notes.push('Detected 3T workshop pattern -> Sliding 88mm (S1 → Glass + S2 ← Glass+Mesh)');
    notesHindi.push('3T पैटर्न पहचाना → Sliding 88 (2 पल्ले + दाएँ शटर पर मच्छर जाली)');
  } else if (isTopHung) {
    typology = 'top_hung';
    typologyLabel = 'Top Hung Ventilator / Exhaust';
    typologyLabelHindi = 'टॉप हंग वेंटिलेटर / रौशनदान';
    series = 'casement_60';
    mullionCount = 0;
    sashAssignments = ['top_hung'];
    pocketHasMesh = undefined;
  } else if (isFixedOnly) {
    typology = 'fixed';
    typologyLabel = 'Full Fixed Architectural Glass Window';
    typologyLabelHindi = 'फुल फिक्स्ड ग्लास खिड़की';
    series = 'casement_60';
    mullionCount = Math.max(0, geom.detectedCols - 1);
    sashAssignments = ['fixed'];
    pocketHasMesh = undefined;
  } else if (isCasement) {
    typology = 'casement';
    const cols = Math.max(1, geom.detectedCols);
    mullionCount = cols - 1;
    typologyLabel = `${cols}-Panel Casement Window`;
    typologyLabelHindi = `${cols}-पैनल केसमेंट खिड़की`;
    series = 'casement_60';
    sashAssignments = Array.from({ length: cols }, (_, c) =>
      c === 0 && cols === 2 ? 'fixed' : c === cols - 1 && cols > 1 ? 'casement_left' : 'casement_right'
    );
    pocketHasMesh = undefined;
  } else {
    typology = 'slider_2t';
    typologyLabel = '2-Track 2-Panel Sliding Window';
    typologyLabelHindi = '2-ट्रैक 2-पैनल स्लाइडिंग खिड़की';
    series = 'sliding_62';
    mullionCount = 1;
    sashAssignments = ['slider_arrow_right', 'slider_arrow_left'];
    pocketHasMesh = [false, false];
  }

  // 3. COLOR & GLASS EXTRACTION
  let color = 'white';
  if (/anthracite|grey|gray|slate/i.test(text)) color = 'anthracite';
  else if (/walnut|dark wood/i.test(text)) color = 'walnut';
  else if (/oak|wood|golden/i.test(text)) color = 'golden_oak';
  else if (/black/i.test(text)) color = 'matt_black';

  let glassType: GlassType = 'clear_6mm';
  if (/dgu|double glass/i.test(text)) glassType = 'dgu_5_12_5';
  else if (/frosted|blur|toilet|bath/i.test(text)) glassType = 'frosted';
  else if (/tint|bronze/i.test(text)) glassType = 'tint_bronze';
  else if (/5mm/i.test(text)) glassType = 'clear_5mm';
  else if (/8mm/i.test(text)) glassType = 'clear_8mm';

  return {
    rawText,
    width: detectedWidth,
    height: detectedHeight,
    detectedAspect: geom.aspectRatio,
    typology,
    typologyLabel,
    typologyLabelHindi,
    series,
    color,
    glassType,
    mullionCount,
    transomCount,
    sashAssignments,
    pocketHasMesh,
    transomRatio,
    confidence: Math.min(98, confidence),
    notes,
    notesHindi,
    detectedGrid: {
      columns: geom.detectedCols,
      rows: geom.detectedRows,
      hasTopLight: geom.hasTopLight,
    },
  };
}

/**
 * Builds an authentic, industrial-ready UPVCProject based on parsed paper parameters.
 */
export function buildProjectFromPaperScan(result: PaperScanResult, projectName?: string): UPVCProject {
  const frameId = `frame-paper-${Date.now()}`;
  const width = Math.max(400, Math.min(6000, result.width || 1500));
  const height = Math.max(400, Math.min(3600, result.height || 1500));

  const isSlider = result.series.startsWith('sliding_');
  const fpw = result.series === 'sliding_88' ? 88 : result.series === 'sliding_3track' ? 112 : isSlider ? 62 : 60;
  const mpw = isSlider ? 16 : 74;

  const mullions: Mullion[] = [];

  if (result.transomCount > 0) {
    const ratio = result.transomRatio || 0.31;
    const transomY = Math.round(Math.min(height - 300, Math.max(250, height * ratio)));
    mullions.push({
      id: `mul-transom-${Date.now()}`,
      orientation: 'horizontal',
      position: transomY,
      width: mpw,
    });
  }

  if (result.mullionCount > 0) {
    for (let i = 1; i <= result.mullionCount; i++) {
      mullions.push({
        id: `mul-v-${i}-${Date.now()}`,
        orientation: 'vertical',
        position: Math.round((width / (result.mullionCount + 1)) * i),
        width: mpw,
      });
    }
  }

  const frame: UPVCFrame = {
    id: frameId,
    name: 'F1',
    width,
    height,
    x: 0,
    y: 0,
    series: result.series,
    frameProfileWidth: fpw,
    mullionProfileWidth: mpw,
    sashProfileWidth: 60,
    color: result.color,
    reinforcement: 'steel_1.2mm',
    drainageCaps: true,
    mullions,
    pockets: [],
  };

  frame.pockets = recalculateFramePockets(frame);

  frame.pockets.forEach((p, idx) => {
    const assignedSash = result.sashAssignments[idx] || result.sashAssignments[0] || 'fixed';
    p.sashType = assignedSash;
    p.glassType = result.glassType;
    if (result.pocketHasMesh?.[idx]) {
      p.hasMesh = true;
    }
    if (isSlider) {
      p.customLabel = `S${idx + 1}`;
    }
  });

  const projName = projectName || `Scanned CAD ${width}x${height} mm (${result.typologyLabel})`;

  return {
    id: `proj-paper-${Date.now()}`,
    name: projName,
    clientName: 'Site Sketch Order',
    referenceNo: `SCAN-${Date.now().toString().slice(-4)}`,
    date: new Date().toISOString().split('T')[0],
    frames: [frame],
    couplings: [],
    pricingConfig: { ...DEFAULT_PRICING_CONFIG },
  };
}

/**
 * Pre-defined sample paper sketch orders for instant 1-click testing
 */
export interface SamplePaperOrder {
  id: string;
  title: string;
  titleHindi: string;
  description: string;
  sampleImageUrl: string;
  mockOcrText: string;
}

export const SAMPLE_PAPER_ORDERS: SamplePaperOrder[] = [
  {
    id: 'sample_slider_3t',
    title: '3-Track Sliding Window (1800 x 2100 mm)',
    titleHindi: '3-ट्रैक स्लाइडिंग खिड़की (1800 x 2100 mm)',
    description: 'Order paper slip: "W 1800 H 2100 - 3 Track Slider with Mosquito Mesh, White"',
    sampleImageUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500" viewBox="0 0 600 500"><rect width="600" height="500" fill="%23fdfbf7"/><rect x="140" y="90" width="320" height="310" fill="none" stroke="%231e293b" stroke-width="5"/><text x="300" y="255" text-anchor="middle" font-size="64" font-weight="bold" fill="%231e293b">3T</text><text x="300" y="445" text-anchor="middle" font-size="26" font-weight="bold" fill="%232563eb">46</text><text x="485" y="250" font-size="26" font-weight="bold" fill="%232563eb">70</text></svg>',
    mockOcrText: '3T\n46 * 70',
  },
  {
    id: 'sample_casement_toplight',
    title: 'Casement 3-Panel + Top Fixed Light (1720 x 1940 mm)',
    titleHindi: '3-पैनल केसमेंट + टॉप फिक्स्ड लाइट (1720 x 1940 mm)',
    description: 'Hand-sketch: "1720 W x 1940 H - Top 3 Fixed (600mm), Bottom 3 Casement Open"',
    sampleImageUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500" viewBox="0 0 600 500"><rect width="600" height="500" fill="%23fffefc"/><rect x="120" y="70" width="360" height="340" fill="none" stroke="%23dc2626" stroke-width="4"/><line x1="120" y1="175" x2="480" y2="175" stroke="%23dc2626" stroke-width="4"/><line x1="240" y1="70" x2="240" y2="410" stroke="%23dc2626" stroke-width="3"/><line x1="360" y1="70" x2="360" y2="410" stroke="%23dc2626" stroke-width="3"/><text x="180" y="135" text-anchor="middle" font-size="32" fill="%23dc2626">F</text><text x="300" y="135" text-anchor="middle" font-size="32" fill="%23dc2626">F</text><text x="420" y="135" text-anchor="middle" font-size="32" fill="%23dc2626">F</text><polyline points="125,180 235,292 125,405" fill="none" stroke="%23dc2626" stroke-width="3"/><polyline points="245,180 355,292 245,405" fill="none" stroke="%23dc2626" stroke-width="3"/><polyline points="475,180 365,292 475,405" fill="none" stroke="%23dc2626" stroke-width="3"/><text x="300" y="455" text-anchor="middle" font-size="24" font-weight="bold" fill="%23dc2626">1720</text><text x="500" y="250" font-size="24" font-weight="bold" fill="%23dc2626">1940</text></svg>',
    mockOcrText: '1720 x 1940\n600 1340\nF F F',
  },
  {
    id: 'sample_french_door',
    title: 'French Balcony Door (1600 x 2100 mm)',
    titleHindi: 'फ्रेंच बालकनी दरवाज़ा (1600 x 2100 mm)',
    description: 'Contractor diary: "Door W=1600 H=2100 mm, Double Shutter French Open, Anthracite Grey"',
    sampleImageUrl:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500" viewBox="0 0 600 500"><rect width="600" height="500" fill="%23fafafa"/><rect x="180" y="90" width="240" height="340" fill="%23e2e8f0" stroke="%231e293b" stroke-width="5"/><line x1="300" y1="90" x2="300" y2="430" stroke="%231e293b" stroke-width="4"/><text x="230" y="80" font-size="18" font-weight="bold" fill="%232563eb">W: 1600</text><text x="435" y="270" font-size="18" font-weight="bold" fill="%232563eb">H: 2100</text><text x="50" y="465" font-size="14" fill="%23475569">Double French Door / Anthracite Grey</text></svg>',
    mockOcrText: 'BALCONY ENTRANCE DOOR\nW: 1600 H: 2100\nDouble French Door / Anthracite Grey',
  },
];
