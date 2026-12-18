import { DetectedFrameBox } from './paperCadVisionEngine';
import { AIMathProfile } from '../types/aiSketch';
import { parseWorkshopDimensionToken, resolveMmAutoThreshold } from './inchSootMath';

export interface GlyphBox {
  gbin: Uint8Array;
  gw: number;
  gh: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  area: number;
}

export interface OfflineZoneReadResult {
  widthTokens: string[];
  heightTokens: string[];
  bestWidthToken: string;
  bestHeightToken: string;
  insideLabelText: string;
  debugLog: string[];
}

/**
 * Fits the OUTER edge of a slanted vertical wall (`right` = outer right edge, `left` = outer left edge)
 * using narrow stroke runs so touching digits never pull the wall line away.
 */
function fitVerticalWallOuterEdge(
  binary: Uint8Array,
  w: number,
  h: number,
  seedX: number,
  y0: number,
  y1: number,
  searchRad: number,
  side: 'left' | 'right'
): Int16Array {
  const pts: { y: number; edgeX: number }[] = [];
  for (let y = Math.max(0, y0 + 8); y <= Math.min(h - 1, y1 - 8); y += 2) {
    let x = Math.max(0, seedX - searchRad);
    const xMax = Math.min(w - 1, seedX + searchRad);
    const runs: { rs: number; re: number }[] = [];
    while (x <= xMax) {
      if (binary[y * w + x] === 1) {
        const rs = x;
        while (x <= xMax && binary[y * w + x] === 1) x++;
        const re = x - 1;
        if (re - rs + 1 <= 12) runs.push({ rs, re });
      } else {
        x++;
      }
    }
    if (runs.length === 1) {
      pts.push({ y, edgeX: side === 'right' ? runs[0].re : runs[0].rs });
    }
  }
  const out = new Int16Array(h).fill(seedX);
  if (pts.length >= 6) {
    const half = Math.floor(pts.length / 2);
    const topPts = pts.slice(0, half).sort((a, b) => a.edgeX - b.edgeX);
    const botPts = pts.slice(half).sort((a, b) => a.edgeX - b.edgeX);
    const p1x = topPts[Math.floor(topPts.length * (side === 'right' ? 0.65 : 0.35))].edgeX;
    const p2x = botPts[Math.floor(botPts.length * (side === 'right' ? 0.65 : 0.35))].edgeX;
    const y1m = pts[Math.floor(half / 2)].y;
    const y2m = pts[half + Math.floor((pts.length - half) / 2)].y;
    const slope = Math.max(-0.22, Math.min(0.22, (p2x - p1x) / Math.max(1, y2m - y1m)));
    for (let y = 0; y < h; y++) {
      out[y] = Math.round(p1x + slope * (y - y1m));
    }
  }
  return out;
}

/**
 * Fits the OUTER edge of a slanted horizontal wall (`top` or `bottom`).
 */
function fitHorizontalWallOuterEdge(
  binary: Uint8Array,
  w: number,
  h: number,
  seedY: number,
  x0: number,
  x1: number,
  searchRad: number,
  side: 'top' | 'bottom'
): Int16Array {
  const pts: { x: number; edgeY: number }[] = [];
  for (let x = Math.max(0, x0 + 8); x <= Math.min(w - 1, x1 - 8); x += 2) {
    let y = Math.max(0, seedY - searchRad);
    const yMax = Math.min(h - 1, seedY + searchRad);
    const runs: { rs: number; re: number }[] = [];
    while (y <= yMax) {
      if (binary[y * w + x] === 1) {
        const rs = y;
        while (y <= yMax && binary[y * w + x] === 1) y++;
        const re = y - 1;
        if (re - rs + 1 <= 12) runs.push({ rs, re });
      } else {
        y++;
      }
    }
    if (runs.length === 1) {
      pts.push({ x, edgeY: side === 'bottom' ? runs[0].re : runs[0].rs });
    }
  }
  const out = new Int16Array(w).fill(seedY);
  if (pts.length >= 6) {
    const half = Math.floor(pts.length / 2);
    const lPts = pts.slice(0, half).sort((a, b) => a.edgeY - b.edgeY);
    const rPts = pts.slice(half).sort((a, b) => a.edgeY - b.edgeY);
    const p1y = lPts[Math.floor(lPts.length * (side === 'bottom' ? 0.65 : 0.35))].edgeY;
    const p2y = rPts[Math.floor(rPts.length * (side === 'bottom' ? 0.65 : 0.35))].edgeY;
    const x1m = pts[Math.floor(half / 2)].x;
    const x2m = pts[half + Math.floor((pts.length - half) / 2)].x;
    const slope = Math.max(-0.22, Math.min(0.22, (p2y - p1y) / Math.max(1, x2m - x1m)));
    for (let x = 0; x < w; x++) {
      out[x] = Math.round(p1y + slope * (x - x1m));
    }
  }
  return out;
}

export function extractBinaryConnectedComponents(
  bin: Uint8Array,
  w: number,
  h: number
): GlyphBox[] {
  const visited = new Uint8Array(w * h);
  const res: GlyphBox[] = [];
  const q = new Int32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (bin[start] !== 1 || visited[start]) continue;
      let head = 0;
      let tail = 0;
      q[tail++] = start;
      visited[start] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      const pts: number[] = [];
      while (head < tail) {
        const cur = q[head++];
        pts.push(cur);
        const cy = Math.floor(cur / w);
        const cx = cur - cy * w;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = ny * w + nx;
            if (bin[nIdx] === 1 && !visited[nIdx]) {
              visited[nIdx] = 1;
              q[tail++] = nIdx;
            }
          }
        }
      }
      const gw = maxX - minX + 1;
      const gh = maxY - minY + 1;
      const gbin = new Uint8Array(gw * gh);
      for (const p of pts) {
        const py = Math.floor(p / w);
        const px = p - py * w;
        gbin[(py - minY) * gw + (px - minX)] = 1;
      }
      res.push({ gbin, gw, gh, minX, minY, maxX, maxY, area: pts.length });
    }
  }
  return res;
}

/**
 * Splits touching adjacent handwritten digits (e.g. `20`, `40`) at narrow vertical column-projection valleys,
 * scoring candidate splits with `classifyHandwrittenDigit` so digits aren't chopped mid-cup.
 */
export function splitWideMergedGlyph(g: GlyphBox, expectedSingleW?: number): GlyphBox[] {
  const aspect = g.gw / Math.max(1, g.gh);
  const wideTrigger =
    aspect > 1.18 || (Boolean(expectedSingleW) && g.gw > expectedSingleW! * 1.55 && g.gw > 18);
  if (!wideTrigger || g.gw < 18 || g.gh < 16) return [g];

  const colSum = new Int32Array(g.gw);
  for (let x = 0; x < g.gw; x++) {
    let s = 0;
    for (let y = 0; y < g.gh; y++) s += g.gbin[y * g.gw + x];
    colSum[x] = s;
  }

  const xStart = Math.max(5, Math.floor(g.gw * 0.30));
  const xEnd = Math.min(g.gw - 6, Math.ceil(g.gw * 0.70));
  let minCol = 1e9;
  for (let x = xStart; x <= xEnd; x++) {
    if (colSum[x] < minCol) minCol = colSum[x];
  }
  if (minCol > Math.max(3, Math.round(g.gh * 0.16))) return [g];

  const subSlice = (sx0: number, sx1: number): GlyphBox | null => {
    let rMinX = sx1;
    let rMaxX = sx0;
    let rMinY = g.gh;
    let rMaxY = 0;
    let area = 0;
    for (let y = 0; y < g.gh; y++) {
      for (let x = sx0; x <= sx1; x++) {
        if (g.gbin[y * g.gw + x]) {
          area++;
          if (x < rMinX) rMinX = x;
          if (x > rMaxX) rMaxX = x;
          if (y < rMinY) rMinY = y;
          if (y > rMaxY) rMaxY = y;
        }
      }
    }
    if (area < 20) return null;
    const nw = rMaxX - rMinX + 1;
    const nh = rMaxY - rMinY + 1;
    const nbin = new Uint8Array(nw * nh);
    for (let y = rMinY; y <= rMaxY; y++) {
      for (let x = rMinX; x <= rMaxX; x++) {
        nbin[(y - rMinY) * nw + (x - rMinX)] = g.gbin[y * g.gw + x];
      }
    }
    return {
      gbin: nbin,
      gw: nw,
      gh: nh,
      minX: g.minX + rMinX,
      maxX: g.minX + rMaxX,
      minY: g.minY + rMinY,
      maxY: g.minY + rMaxY,
      area,
    };
  };

  const candXs = new Set<number>();
  for (let x = xStart; x <= xEnd; x++) {
    if (colSum[x] <= minCol) {
      const isRunStart = x === xStart || colSum[x - 1] > minCol;
      const isRunEnd = x === xEnd || colSum[x + 1] > minCol;
      if (isRunStart || isRunEnd) candXs.add(x);
    }
  }

  let bestPair: [GlyphBox, GlyphBox] | null = null;
  let bestPairScore = -1;
  for (const cx of candXs) {
    const leftG = subSlice(0, cx - 1);
    const rightG = subSlice(cx + 1, g.gw - 1);
    if (!leftG || !rightG) continue;
    if (
      leftG.gh < g.gh * 0.48 ||
      rightG.gh < g.gh * 0.48 ||
      leftG.gw < 6 ||
      rightG.gw < 6 ||
      leftG.area < g.area * 0.20 ||
      rightG.area < g.area * 0.20
    ) {
      continue;
    }
    const pL = classifyHandwrittenDigit(leftG, '');
    const pR = classifyHandwrittenDigit(rightG, '');
    const aspectPenalty =
      (leftG.gw / leftG.gh > 1.25 ? 18 : 0) + (rightG.gw / rightG.gh > 1.22 ? 22 : 0);
    const total = pL.score + pR.score - aspectPenalty;
    if (total > bestPairScore) {
      bestPairScore = total;
      bestPair = [leftG, rightG];
    }
  }

  return bestPair ? bestPair : [g];
}

/**
 * Pure Offline Topological + Geometric + Tesseract-Hybrid Handwritten Digit Classifier (`0..9`).
 */
export function classifyHandwrittenDigit(
  g: GlyphBox,
  tessChar: string
): { digit: string; score: number } {
  const { gbin, gw, gh, area } = g;
  const aspect = gw / Math.max(1, gh);

  const findHoles = (dilatePx: number) => {
    let src = new Uint8Array(gbin);
    for (let step = 0; step < dilatePx; step++) {
      const nxt = new Uint8Array(src);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          if (src[y * gw + x]) {
            if (x + 1 < gw) nxt[y * gw + x + 1] = 1;
            if (x > 0) nxt[y * gw + x - 1] = 1;
            if (y + 1 < gh) nxt[(y + 1) * gw + x] = 1;
            if (y > 0) nxt[(y - 1) * gw + x] = 1;
          }
        }
      }
      src = nxt;
    }
    const pw = gw + 2;
    const ph = gh + 2;
    const pbin = new Uint8Array(pw * ph);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        pbin[(y + 1) * pw + (x + 1)] = src[y * gw + x];
      }
    }
    const vis = new Uint8Array(pw * ph);
    const q: number[] = [];
    const flood = (sx: number, sy: number) => {
      let a = 0;
      let sySum = 0;
      q.length = 0;
      q.push(sy * pw + sx);
      vis[sy * pw + sx] = 1;
      let head = 0;
      while (head < q.length) {
        const c = q[head++];
        a++;
        const cy = Math.floor(c / pw);
        const cx = c - cy * pw;
        sySum += cy;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= pw || ny < 0 || ny >= ph) continue;
          const ni = ny * pw + nx;
          if (pbin[ni] === 0 && !vis[ni]) {
            vis[ni] = 1;
            q.push(ni);
          }
        }
      }
      return {
        areaRatio: a / Math.max(1, gw * gh),
        avgYRel: (sySum / Math.max(1, a) - 1) / Math.max(1, gh),
      };
    };
    flood(0, 0);
    const holes: { areaRatio: number; avgYRel: number }[] = [];
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const i = y * pw + x;
        if (pbin[i] === 0 && !vis[i]) {
          const r = flood(x, y);
          if (r.areaRatio >= 0.015) holes.push(r);
        }
      }
    }
    return holes;
  };

  const rawHoles = findHoles(0);
  const holes = rawHoles.length > 0 ? rawHoles : findHoles(1);

  let leftInk = 0;
  let rightInk = 0;
  let botLeftInk = 0;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (!gbin[y * gw + x]) continue;
      if (x < gw * 0.35) leftInk++;
      if (x > gw * 0.65) rightInk++;
      if (x < gw * 0.4 && y > gh * 0.65) botLeftInk++;
    }
  }
  const leftRatio = leftInk / Math.max(1, area);
  const rightRatio = rightInk / Math.max(1, area);

  const covSpan = (yStartFrac: number, yEndFrac: number) => {
    let hit = 0;
    const ys = Math.max(0, Math.floor(gh * yStartFrac));
    const ye = Math.min(gh - 1, Math.ceil(gh * yEndFrac));
    for (let x = 0; x < gw; x++) {
      for (let y = ys; y <= ye; y++) {
        if (gbin[y * gw + x]) {
          hit++;
          break;
        }
      }
    }
    return hit / Math.max(1, gw);
  };
  const topCov = covSpan(0, 0.22);
  const topRoofCov = covSpan(0, 0.16);
  const botCov = covSpan(0.78, 1.0);

  let topCenterInk = 0;
  let topCenterTotal = 0;
  for (let y = 0; y <= Math.min(gh - 1, Math.floor(gh * 0.25)); y++) {
    for (let x = Math.floor(gw * 0.35); x <= Math.ceil(gw * 0.65); x++) {
      topCenterTotal++;
      if (gbin[y * gw + x]) topCenterInk++;
    }
  }
  const topCenterOpen = topCenterInk / Math.max(1, topCenterTotal) < 0.08;

  const rowStats = [0.16, 0.32, 0.5, 0.68, 0.84].map((ry) => {
    const y = Math.min(gh - 1, Math.max(0, Math.round(ry * (gh - 1))));
    let runs = 0;
    let inInk = false;
    let firstX = -1;
    let lastX = -1;
    for (let x = 0; x < gw; x++) {
      const v = gbin[y * gw + x] === 1;
      if (v && !inInk) {
        runs++;
        inInk = true;
        if (firstX < 0) firstX = x;
      } else if (!v && inInk) {
        inInk = false;
      }
      if (v) lastX = x;
    }
    return {
      runs,
      firstRel: firstX < 0 ? 0.5 : firstX / Math.max(1, gw),
      lastRel: lastX < 0 ? 0.5 : lastX / Math.max(1, gw),
      midRel: firstX < 0 ? 0.5 : ((firstX + lastX) / 2) / Math.max(1, gw),
    };
  });

  const upperHas2Prongs = rowStats[0].runs >= 2 || rowStats[1].runs >= 2;
  const lowerHas2Prongs = rowStats[3].runs >= 2 || rowStats[4].runs >= 2;
  const lowerSingleRightStem =
    rowStats[3].runs === 1 &&
    rowStats[4].runs === 1 &&
    rowStats[4].firstRel >= 0.20 &&
    botCov < 0.66;

  // Interior center ink ratio (helps distinguish broken-corner '0' from solid diagonal '2')
  let centerBoxInk = 0;
  let centerBoxTotal = 0;
  for (let y = Math.floor(gh * 0.34); y <= Math.min(gh - 1, Math.ceil(gh * 0.68)); y++) {
    for (let x = Math.floor(gw * 0.32); x <= Math.min(gw - 1, Math.ceil(gw * 0.68)); x++) {
      centerBoxTotal++;
      if (gbin[y * gw + x]) centerBoxInk++;
    }
  }
  const centerBoxRatio = centerBoxInk / Math.max(1, centerBoxTotal);

  // Leftmost horizontal extent in the middle band (0.36..0.64h) — a real '3' has a middle bar reaching left
  let midFirstMin = 1.0;
  for (let ry = 0.36; ry <= 0.64; ry += 0.07) {
    const yy = Math.min(gh - 1, Math.max(0, Math.round(ry * (gh - 1))));
    for (let x = 0; x < gw; x++) {
      if (gbin[yy * gw + x]) {
        midFirstMin = Math.min(midFirstMin, x / Math.max(1, gw));
        break;
      }
    }
  }

  const scores: Record<string, number> = {
    '0': 0,
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
    '6': 0,
    '7': 0,
    '8': 0,
    '9': 0,
  };

  if (/^[0-9]$/.test(tessChar)) scores[tessChar] += 26;

  if (aspect <= 0.44 && holes.length === 0 && rowStats.every((r) => r.runs <= 1)) {
    scores['1'] += 68;
  }

  // Topmost arch closure check (0..0.14h, center 0.35..0.65w): real '4' is always open at the top rim!
  let topArchInk = 0;
  let topArchTotal = 0;
  for (let y = 0; y <= Math.min(gh - 1, Math.floor(gh * 0.14)); y++) {
    for (let x = Math.floor(gw * 0.35); x <= Math.ceil(gw * 0.65); x++) {
      topArchTotal++;
      if (gbin[y * gw + x]) topArchInk++;
    }
  }
  const topArchClosed = topArchInk / Math.max(1, topArchTotal) >= 0.30;

  if (holes.length === 1) {
    const h0 = holes[0];
    if (h0.avgYRel >= 0.34 && h0.avgYRel <= 0.66 && h0.areaRatio >= 0.06) {
      scores['0'] += 72;
    } else if (h0.avgYRel < 0.38) {
      scores['9'] += 70;
    } else if (h0.avgYRel > 0.56) {
      scores['6'] += 70;
    } else {
      scores['0'] += 45;
      scores['6'] += 25;
      scores['9'] += 25;
    }
  } else if (holes.length >= 2) {
    scores['8'] += 74;
  } else {
    // Open-cup 4 (must NOT have a solid closed arch dome at y=0..0.14)
    if (
      upperHas2Prongs &&
      !topArchClosed &&
      (topCenterOpen || topRoofCov < 0.62 || (rowStats[0].runs >= 2 && rightRatio >= 0.4)) &&
      lowerSingleRightStem
    ) {
      scores['4'] += 82;
    } else if (upperHas2Prongs && topCenterOpen && !topArchClosed && botCov <= 0.52) {
      scores['4'] += 76;
    }

    // 7: solid roof spanning top, narrow bottom
    if (
      (topCov >= 0.68 && !topCenterOpen && botCov <= 0.48 && rowStats[0].runs <= 1) ||
      (topRoofCov >= 0.80 && !topCenterOpen && botCov <= 0.36)
    ) {
      scores['7'] += 72;
      if (rowStats[0].lastRel >= 0.75) scores['7'] += 10;
    }

    // Broken 0 (gap in upper-left or top/bottom rim, yet encloses a hollow interior with 2 side walls)
    const isHollowRing =
      topCov >= 0.56 &&
      botCov >= 0.56 &&
      leftRatio >= 0.17 &&
      rightRatio >= 0.24 &&
      (rowStats[2].runs >= 2 || rowStats[3].runs >= 2) &&
      centerBoxRatio <= 0.08;
    if (
      isHollowRing ||
      (leftRatio >= 0.28 && rightRatio >= 0.28 && topCov >= 0.62 && botCov >= 0.62)
    ) {
      scores['0'] += 86;
    }

    // 3: open on left, middle prong/pinch reaches left (<=0.66), right curves stacked
    const has3LowerBellyShift =
      rowStats[3].firstRel >= rowStats[2].firstRel + 0.07 &&
      rowStats[3].midRel >= rowStats[2].midRel + 0.05;
    if (
      leftRatio <= 0.22 &&
      rightRatio >= 0.25 &&
      botCov >= 0.45 &&
      rowStats[2].midRel >= 0.48 &&
      midFirstMin <= 0.66
    ) {
      scores['3'] += 68;
      if (rightRatio >= 0.35 && rowStats[3].midRel >= 0.55) scores['3'] += 16;
      if (has3LowerBellyShift) scores['3'] += 12;
    }

    // 2: diagonal top-right -> bottom-left sweep + base, NOT open-cup 4 and NOT a hollow-center 0
    if (
      !(upperHas2Prongs && topCenterOpen) &&
      !isHollowRing &&
      !has3LowerBellyShift &&
      (botCov >= 0.52 || botLeftInk > area * 0.14) &&
      rowStats[1].midRel > rowStats[3].midRel + 0.04 &&
      leftRatio >= 0.20
    ) {
      scores['2'] += 68;
      if (aspect >= 0.65) scores['2'] += 14;
      if (leftRatio >= 0.26 && botLeftInk > area * 0.15) scores['2'] += 14;
    } else if (
      !(upperHas2Prongs && topCenterOpen) &&
      !isHollowRing &&
      !has3LowerBellyShift &&
      topCov >= 0.50 &&
      topArchClosed &&
      rowStats[0].runs >= 2 &&
      rowStats[1].runs === 1 &&
      rowStats[1].firstRel >= 0.45 &&
      rowStats[4].firstRel <= rowStats[1].firstRel - 0.14 &&
      rowStats[1].midRel > rowStats[4].midRel + 0.05 &&
      botCov >= 0.36
    ) {
      // Cursive / angled '2' (closed top dome + downward-left diagonal sweep, even with upward-right tick)
      scores['2'] += 84;
    }

    // 6 (with slightly open bottom loop)
    if (
      lowerHas2Prongs &&
      !upperHas2Prongs &&
      leftRatio >= 0.24 &&
      rowStats[0].firstRel >= 0.20 &&
      !(rightRatio >= 0.30 && topCov >= 0.65 && botCov >= 0.68)
    ) {
      scores['6'] += 76;
      if (leftRatio > rightRatio * 1.6) scores['6'] += 12;
    }

    // 5: flat top + upper-left stem + bottom curve
    if (
      topCov >= 0.55 &&
      rowStats[1].firstRel <= 0.25 &&
      rowStats[1].lastRel <= 0.58 &&
      botCov >= 0.52
    ) {
      scores['5'] += 58;
    }
  }

  let bestD = tessChar && /^[0-9]$/.test(tessChar) ? tessChar : '0';
  let bestS = -1;
  for (const [d, s] of Object.entries(scores)) {
    if (s > bestS) {
      bestS = s;
      bestD = d;
    }
  }
  return { digit: bestD, score: bestS };
}

function groupDigitsAndSuperscripts(glyphs: GlyphBox[], zoneW: number) {
  const cands = glyphs.filter((g) => g.area >= 12 && g.gh <= 115 && g.gw <= 115);
  const mainCands = cands.filter((g) => g.gh >= 16 && g.area >= 20);
  if (mainCands.length === 0) return { groups: [] as GlyphBox[][], allCands: cands };

  mainCands.sort((a, b) => a.minX - b.minX);
  const groups: GlyphBox[][] = [];
  const used = new Set<GlyphBox>();
  for (const seed of mainCands) {
    if (used.has(seed)) continue;
    const grp = [seed];
    used.add(seed);
    let changed = true;
    while (changed) {
      changed = false;
      const midY = grp.reduce((s, g) => s + (g.minY + g.maxY) / 2, 0) / grp.length;
      const avgH = grp.reduce((s, g) => s + g.gh, 0) / grp.length;
      const gMinX = Math.min(...grp.map((g) => g.minX));
      const gMaxX = Math.max(...grp.map((g) => g.maxX));
      for (const cand of mainCands) {
        if (used.has(cand)) continue;
        const cMidY = (cand.minY + cand.maxY) / 2;
        const hGap = Math.max(0, cand.minX - gMaxX, gMinX - cand.maxX);
        const hRatio = cand.gh / Math.max(1, avgH);
        if (
          hRatio >= 0.45 &&
          hRatio <= 2.1 &&
          Math.abs(cMidY - midY) <= Math.max(14, avgH * 0.55) &&
          hGap <= Math.max(26, avgH * 1.45)
        ) {
          grp.push(cand);
          used.add(cand);
          changed = true;
        }
      }
    }
    groups.push(grp);
  }

  groups.sort((a, b) => {
    const sc = (grp: GlyphBox[]) => {
      const spanW = Math.max(...grp.map((g) => g.maxX)) - Math.min(...grp.map((g) => g.minX));
      const cx = (Math.max(...grp.map((g) => g.maxX)) + Math.min(...grp.map((g) => g.minX))) / 2;
      const centerBonus = 25 * (1 - Math.abs(cx - zoneW / 2) / Math.max(1, zoneW / 2));
      return grp.length * 45 + centerBonus - (spanW > 200 ? 60 : 0);
    };
    return sc(b) - sc(a);
  });

  return { groups, allCands: cands };
}

export type RecognizeGlyphCharFn = (g: GlyphBox) => Promise<string>;
export type RecognizeRegionWordFn = (
  bin: Uint8Array,
  w: number,
  h: number,
  whitelist: string
) => Promise<string>;

/**
 * Full Offline Spatial Margin + Interior Dimension/Label Reader.
 * Separates slanted frame walls, strips arrow ticks & ruled dots, splits merged digits (`20`, `40`),
 * reads handwritten digits (`0..9`) + superscript soot (`40¹`, `30²`), and validates against workshop math!
 */
export async function readWorkshopDimensionsFromBinary(params: {
  binary: Uint8Array;
  gray: Uint8Array;
  w: number;
  h: number;
  frameBox: DetectedFrameBox;
  borderCoreGray: number;
  mathProfile: AIMathProfile;
  recognizeCharFn?: RecognizeGlyphCharFn;
  recognizeWordFn?: RecognizeRegionWordFn;
}): Promise<OfflineZoneReadResult> {
  const {
    binary,
    gray,
    w,
    h,
    frameBox: fb,
    borderCoreGray,
    mathProfile,
    recognizeCharFn,
    recognizeWordFn,
  } = params;

  const boxW = Math.max(40, fb.right - fb.left + 1);
  const boxH = Math.max(40, fb.bottom - fb.top + 1);

  const rightOut = fitVerticalWallOuterEdge(
    binary,
    w,
    h,
    fb.right,
    fb.top,
    fb.bottom,
    Math.round(boxW * 0.1),
    'right'
  );
  const leftOut = fitVerticalWallOuterEdge(
    binary,
    w,
    h,
    fb.left,
    fb.top,
    fb.bottom,
    Math.round(boxW * 0.1),
    'left'
  );
  const botOut = fitHorizontalWallOuterEdge(
    binary,
    w,
    h,
    fb.bottom,
    fb.left,
    fb.right,
    Math.round(boxH * 0.1),
    'bottom'
  );
  const topOut = fitHorizontalWallOuterEdge(
    binary,
    w,
    h,
    fb.top,
    fb.left,
    fb.right,
    Math.round(boxH * 0.1),
    'top'
  );

  const cropZone = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    eraseFn: (gx: number, gy: number) => boolean
  ) => {
    const cx0 = Math.max(0, x0);
    const cy0 = Math.max(0, y0);
    const cx1 = Math.min(w - 1, x1);
    const cy1 = Math.min(h - 1, y1);
    const cw = Math.max(1, cx1 - cx0 + 1);
    const ch = Math.max(1, cy1 - cy0 + 1);
    const out = new Uint8Array(cw * ch);
    for (let y = cy0; y <= cy1; y++) {
      for (let x = cx0; x <= cx1; x++) {
        if (!eraseFn(x, y)) out[(y - cy0) * cw + (x - cx0)] = binary[y * w + x];
      }
    }
    return { bin: out, w: cw, h: ch };
  };

  const botZone = cropZone(0, fb.bottom - 24, w - 1, h - 1, (gx, gy) => {
    const wy = botOut[Math.min(w - 1, Math.max(fb.left, Math.min(fb.right, gx)))];
    return gx >= fb.left - 12 && gx <= fb.right + 12 ? gy <= wy + 1 : gy <= fb.bottom - 20;
  });

  const topZone = cropZone(0, 0, w - 1, fb.top + 24, (gx, gy) => {
    const wy = topOut[Math.min(w - 1, Math.max(fb.left, Math.min(fb.right, gx)))];
    return gx >= fb.left - 12 && gx <= fb.right + 12 ? gy >= wy - 1 : gy >= fb.top + 20;
  });

  const rightZone = cropZone(
    fb.right - 25,
    fb.top - 15,
    w - 1,
    fb.bottom + 15,
    (gx, gy) => {
      const wx = rightOut[Math.min(h - 1, Math.max(fb.top, Math.min(fb.bottom, gy)))];
      return gx <= wx;
    }
  );

  const leftZone = cropZone(
    0,
    fb.top - 15,
    fb.left + 25,
    fb.bottom + 15,
    (gx, gy) => {
      const wx = leftOut[Math.min(h - 1, Math.max(fb.top, Math.min(fb.bottom, gy)))];
      return gx >= wx;
    }
  );

  const debugLog: string[] = [];

  const readDigitZone = async (
    z: { bin: Uint8Array; w: number; h: number },
    zoneName: string
  ): Promise<string[]> => {
    const rawCCs = extractBinaryConnectedComponents(z.bin, z.w, z.h).filter(
      (c) =>
        !(c.gw > Math.max(40, z.w * 0.35) && c.gw / c.gh > 2.8) &&
        !(c.gh > Math.max(48, z.h * 0.32) && c.gh / c.gw > 3.0)
    );
    const grouped = groupDigitsAndSuperscripts(rawCCs, z.w);
    if (!grouped.groups.length) return [];

    const tokens: string[] = [];
    for (const grp of grouped.groups.slice(0, 2)) {
      const medW = grp.map((g) => g.gw).sort((a, b) => a - b)[Math.floor(grp.length / 2)];
      const expanded = grp.flatMap((g) => splitWideMergedGlyph(g, medW));
      expanded.sort((a, b) => a.minX - b.minX);

      let token = '';
      for (const dg of expanded) {
        // Call optional Tesseract single-char recognizer ONLY if structural score isn't already super high OR to confirm 0..9
        const basePred = classifyHandwrittenDigit(dg, '');
        let tc = '';
        if (recognizeCharFn && basePred.score < 84 && dg.gw >= 4 && dg.gh >= 8) {
          tc = await recognizeCharFn(dg);
        }
        const finalPred = tc ? classifyHandwrittenDigit(dg, tc) : basePred;
        token += finalPred.digit;
      }

      const mmThreshold = resolveMmAutoThreshold(mathProfile);

      // Superscript soot (1..7): sits either upper-right (e.g. 40¹, 55⁷, 66³) OR directly above the end of the number
      const last = expanded[expanded.length - 1];
      const firstG = expanded[0];
      const avgH = expanded.reduce((s, g) => s + g.gh, 0) / expanded.length;
      const avgMinY = expanded.reduce((s, g) => s + g.minY, 0) / expanded.length;
      const avgMidY =
        expanded.reduce((s, g) => s + (g.minY + g.maxY) / 2, 0) / expanded.length;
      const tail = rawCCs.find((c) => {
        if (grp.includes(c) || c.area < 8 || c.gh < 6 || c.gw > avgH * 1.1) {
          return false;
        }
        const cMidY = (c.minY + c.maxY) / 2;
        const clearlyElevated =
          c.minY <= avgMinY - Math.max(2, avgH * 0.12) &&
          cMidY <= avgMidY - Math.max(3, avgH * 0.16);
        if (c.gh > avgH * (clearlyElevated ? 1.02 : 0.85)) {
          return false;
        }
        const isUpperRight =
          c.minX >= last.maxX - 5 &&
          c.minX <= last.maxX + Math.max(24, avgH * 0.85) &&
          c.minY <= avgMinY + avgH * 0.30 &&
          c.maxY <= last.maxY - Math.max(2, avgH * 0.08);
        const isDirectlyAbove =
          c.minX >= firstG.minX - 4 &&
          c.maxX <= last.maxX + Math.max(12, avgH * 0.45) &&
          c.maxY <= Math.min(last.minY, avgMinY) + Math.max(4, avgH * 0.22) &&
          c.minY >= Math.min(last.minY, avgMinY) - Math.max(28, avgH * 1.1);
        return isUpperRight || isDirectlyAbove;
      });
      if (tail && token.length >= 1 && token.length <= 3 && Number(token) <= mmThreshold) {
        if (tail.gw <= Math.max(8, tail.gh * 0.55) && tail.gh >= 8) {
          token += '.1';
        } else {
          const baseTail = classifyHandwrittenDigit(tail, '');
          let tcTail = '';
          if (recognizeCharFn && baseTail.score < 84 && tail.gw >= 4 && tail.gh >= 8) {
            tcTail = await recognizeCharFn(tail);
          }
          const predTail = tcTail ? classifyHandwrittenDigit(tail, tcTail) : baseTail;
          if (['1', '2', '3', '4', '5', '6', '7'].includes(predTail.digit)) {
            token += `.${predTail.digit}`;
          }
        }
      }

      // If superscript was included inside the glyph cluster (e.g. 30², 8¹, 55⁷, 66³), convert last elevated digit -> `.soot`
      if (expanded.length >= 2 && expanded.length <= 4 && !token.includes('.')) {
        const baseGlyphs = expanded.slice(0, -1);
        const gLast = expanded[expanded.length - 1];
        const prevG = baseGlyphs[baseGlyphs.length - 1];
        const baseMinY = Math.min(...baseGlyphs.map((g) => g.minY));
        const baseAvgH = baseGlyphs.reduce((s, g) => s + g.gh, 0) / baseGlyphs.length;
        const baseAvgMidY =
          baseGlyphs.reduce((s, g) => s + (g.minY + g.maxY) / 2, 0) / baseGlyphs.length;
        const gLastMidY = (gLast.minY + gLast.maxY) / 2;
        const smallRaised =
          gLast.minY <= baseMinY - 2 &&
          gLast.maxY <= prevG.maxY + 2 &&
          gLast.gh <= baseAvgH * 0.85 &&
          (expanded.length >= 3 || gLast.maxY <= prevG.minY + prevG.gh * 0.78);
        const tallElevated =
          gLast.minY <= baseMinY - Math.max(3, baseAvgH * 0.12) &&
          gLast.maxY <= prevG.maxY - Math.max(4, baseAvgH * 0.14) &&
          gLastMidY <= baseAvgMidY - Math.max(4, baseAvgH * 0.18) &&
          gLast.gh <= baseAvgH * 1.02;
        if (smallRaised || tallElevated) {
          const basePart = token.slice(0, -1);
          const soot1 = token.slice(-1);
          if (
            Number(basePart) >= 6 &&
            Number(basePart) <= mmThreshold &&
            Number(soot1) >= 1 &&
            Number(soot1) <= 7
          ) {
            token = `${basePart}.${soot1}`;
          }
        }
      }

      const parsed = parseWorkshopDimensionToken(token, mathProfile);
      if (parsed && parsed.mm >= 250 && parsed.mm <= 5500) {
        tokens.push(token);
        debugLog.push(`${zoneName}: "${token}" -> ${parsed.mm}mm`);
      }
    }
    return tokens;
  };

  const botTokens = await readDigitZone(botZone, 'Bottom');
  const topTokens = botTokens.length === 0 ? await readDigitZone(topZone, 'Top') : [];
  const rightTokens = await readDigitZone(rightZone, 'Right');
  const leftTokens = await readDigitZone(leftZone, 'Left');

  const widthTokens = [...botTokens, ...topTokens];
  const heightTokens = [...rightTokens, ...leftTokens];

  // Pick strongest valid candidate for width & height
  const pickBestToken = (toks: string[]) => {
    if (toks.length === 0) return '';
    // For multi-number margins (e.g. sub-transom `600` + total `1940`), prefer the largest valid outer frame mm!
    const scored = toks
      .map((t) => ({ t, parsed: parseWorkshopDimensionToken(t, mathProfile) }))
      .filter((x): x is { t: string; parsed: NonNullable<typeof x.parsed> } =>
        Boolean(x.parsed && x.parsed.mm >= 250)
      )
      .sort((a, b) => b.parsed.mm - a.parsed.mm);
    return scored[0]?.t || toks[0];
  };

  // Interior center label extraction (dark core ink only, strips page bleed-through)
  let insideLabelText = '';
  if (recognizeWordFn) {
    const ix0 = Math.round(fb.left + boxW * 0.12);
    const ix1 = Math.round(fb.right - boxW * 0.12);
    const iy0 = Math.round(fb.top + boxH * 0.12);
    const iy1 = Math.round(fb.bottom - boxH * 0.12);
    const iw = Math.max(8, ix1 - ix0 + 1);
    const ih = Math.max(8, iy1 - iy0 + 1);
    const ibin = new Uint8Array(iw * ih);
    for (let y = iy0; y <= iy1; y++) {
      for (let x = ix0; x <= ix1; x++) {
        if (binary[y * w + x] === 1 && gray[y * w + x] <= borderCoreGray + 36) {
          ibin[(y - iy0) * iw + (x - ix0)] = 1;
        }
      }
    }
    const iccs = extractBinaryConnectedComponents(ibin, iw, ih).filter(
      (c) =>
        c.area >= 18 &&
        c.gh >= 12 &&
        !(c.gw > iw * 0.65 && c.gw / c.gh > 3) &&
        !(c.gh > ih * 0.65 && c.gh / c.gw > 3)
    );
    if (iccs.length > 0 && iccs.length <= 12) {
      const cMinX = Math.min(...iccs.map((c) => c.minX));
      const cMaxX = Math.max(...iccs.map((c) => c.maxX));
      const cMinY = Math.min(...iccs.map((c) => c.minY));
      const cMaxY = Math.max(...iccs.map((c) => c.maxY));
      const cw = cMaxX - cMinX + 1;
      const ch = cMaxY - cMinY + 1;
      const pad = 16;
      const cropBin = new Uint8Array((cw + pad * 2) * (ch + pad * 2));
      for (const c of iccs) {
        for (let y = 0; y < c.gh; y++) {
          for (let x = 0; x < c.gw; x++) {
            if (c.gbin[y * c.gw + x]) {
              cropBin[(c.minY + y - cMinY + pad) * (cw + pad * 2) + (c.minX + x - cMinX + pad)] = 1;
            }
          }
        }
      }
      if (cw >= 6 && ch >= 8) {
        insideLabelText = await recognizeWordFn(
          cropBin,
          cw + pad * 2,
          ch + pad * 2,
          '0123456789TFtf'
        );
        if (insideLabelText) debugLog.push(`Inside: "${insideLabelText}"`);
      }
    }
  }

  return {
    widthTokens,
    heightTokens,
    bestWidthToken: pickBestToken(widthTokens),
    bestHeightToken: pickBestToken(heightTokens),
    insideLabelText,
    debugLog,
  };
}
