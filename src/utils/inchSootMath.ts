import { AIMathProfile } from '../types/aiSketch';

export const STORAGE_KEY_AI_MATH_PROFILE = 'upvc_ai_math_profile_v1';

export const SOOT_0125_TABLE = [
  { soot: 1, inchDecimal: 0.125, mm: 3.175 },
  { soot: 2, inchDecimal: 0.25, mm: 6.35 },
  { soot: 3, inchDecimal: 0.375, mm: 9.525 },
  { soot: 4, inchDecimal: 0.5, mm: 12.7 },
  { soot: 5, inchDecimal: 0.625, mm: 15.875 },
  { soot: 6, inchDecimal: 0.75, mm: 19.05 },
  { soot: 7, inchDecimal: 0.875, mm: 22.225 },
] as const;

export const DEFAULT_AI_MATH_PROFILE: AIMathProfile = {
  sootNotationMode: 'dot_1_to_7',
  dotMeansSoot: true,
  bareNumberDefaultUnit: 'inch',
  mmAutoThreshold: 200,
  clearanceDeductionMm: 0,
  roundingStepMm: 1,
  customMathExplanation:
    'इमेज में संख्या के ऊपर छोटा अंक (1..7 सूत) हो तो उसे 8 से भाग (÷8) कर मुख्य संख्या में जोड़ें और फिर 25.4 से गुणा करें: जैसे 40¹ = (40 + 1÷8) × 25.4 = 1019 mm। बिना यूनिट >200 तो mm और ≤200 तो इंच।',
};

export function resolveSootNotationMode(profile?: Partial<AIMathProfile>): 'decimal_0125' | 'dot_1_to_7' {
  if (profile?.sootNotationMode === 'decimal_0125' || profile?.sootNotationMode === 'dot_1_to_7') {
    return profile.sootNotationMode;
  }
  return profile?.dotMeansSoot ? 'dot_1_to_7' : 'decimal_0125';
}

export function resolveMmAutoThreshold(profile?: Partial<AIMathProfile>): number {
  const t = Number(profile?.mmAutoThreshold);
  return Number.isFinite(t) && t >= 50 && t <= 1000 ? Math.round(t) : 200;
}

export function loadAIMathProfile(): AIMathProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AI_MATH_PROFILE);
    if (!raw) return DEFAULT_AI_MATH_PROFILE;
    const parsed = JSON.parse(raw);
    const mode = resolveSootNotationMode(parsed);
    return {
      ...DEFAULT_AI_MATH_PROFILE,
      ...parsed,
      sootNotationMode: mode,
      dotMeansSoot: mode === 'dot_1_to_7',
      mmAutoThreshold: resolveMmAutoThreshold(parsed),
      clearanceDeductionMm: Number(parsed?.clearanceDeductionMm) || 0,
      roundingStepMm: parsed?.roundingStepMm === 5 ? 5 : 1,
    };
  } catch {
    return DEFAULT_AI_MATH_PROFILE;
  }
}

export function saveAIMathProfile(profile: AIMathProfile): void {
  try {
    const mode = resolveSootNotationMode(profile);
    const normalized: AIMathProfile = {
      ...profile,
      sootNotationMode: mode,
      dotMeansSoot: mode === 'dot_1_to_7',
      mmAutoThreshold: resolveMmAutoThreshold(profile),
    };
    localStorage.setItem(STORAGE_KEY_AI_MATH_PROFILE, JSON.stringify(normalized));
  } catch (err) {
    console.warn('Failed to save AI math profile:', err);
  }
}

export interface ParsedDimensionResult {
  mm: number;
  rawMmBeforeAdjust: number;
  unitDetected: 'inch_soot' | 'feet_inch_soot' | 'feet' | 'inch' | 'cm' | 'mm';
  explanationHindi: string;
}

function applyShopAdjustment(rawMm: number, profile: AIMathProfile): number {
  const afterDeduction = rawMm + (profile.clearanceDeductionMm || 0);
  const step = profile.roundingStepMm === 5 ? 5 : 1;
  return Math.max(100, Math.round(afterDeduction / step) * step);
}

/**
 * Checks if a decimal fraction like .125, .25, .375, .5, .625, .75, .875 corresponds
 * cleanly to an eighth-of-an-inch (soot = 0.125 inch).
 */
function detectEighthInchSoot(fracValue: number): number | null {
  if (fracValue <= 0 || fracValue >= 1) return null;
  const eighths = fracValue * 8;
  const rounded = Math.round(eighths);
  if (rounded >= 1 && rounded <= 7 && Math.abs(eighths - rounded) < 0.005) {
    return rounded;
  }
  return null;
}

/**
 * Parses a single Indian workshop measurement token such as:
 * - "48.125", "48.25", "48.375", "48.5", "48.625", "48.75", "48.875" (1 soot = 0.125")
 * - "48.4" (48" 4 soot in dot_1_to_7 mode, or 48.4" in decimal_0125 mode)
 * - "30²", "40¹" (handwritten superscript soot 1..7)
 * - "48-4" / "48 4s" / "48\" 4 सूत" / "48½"
 * - "4' 3\" 4s" / "5' 6\"" / "5 ft"
 * - "1200", "250", "1500 mm" (> 200 bare number = always mm; <= 200 = inch)
 */
export function parseWorkshopDimensionToken(
  tokenRaw: string,
  profile: AIMathProfile = DEFAULT_AI_MATH_PROFILE
): ParsedDimensionResult | null {
  const sootMode = resolveSootNotationMode(profile);
  const mmThreshold = resolveMmAutoThreshold(profile);

  const cleaned = (tokenRaw || '')
    .trim()
    .replace(/\^\s*([0-7])\b/g, ' $1s')
    .replace(/⁰/g, ' 0s')
    .replace(/¹/g, ' 1s')
    .replace(/²/g, ' 2s')
    .replace(/³/g, ' 3s')
    .replace(/⁴/g, ' 4s')
    .replace(/⁵/g, ' 5s')
    .replace(/⁶/g, ' 6s')
    .replace(/⁷/g, ' 7s')
    .replace(/′|’/g, "'")
    .replace(/″|”|“/g, '"')
    .replace(/½/g, ' 4s')
    .replace(/¼/g, ' 2s')
    .replace(/¾/g, ' 6s')
    .replace(/इंच|inch|inches|in\b/gi, '"')
    .replace(/सूत|soot|sut|s\b/gi, 's')
    .replace(/फुट|फ़ुट|feet|foot|ft\b/gi, "'");

  if (!cleaned) return null;

  // 1. Explicit mm
  const mmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (mmMatch) {
    const rawMm = parseFloat(mmMatch[1]);
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: 'mm',
      explanationHindi: `${rawMm} mm${profile.clearanceDeductionMm ? ` → ${finalMm} mm` : ''}`,
    };
  }

  // 2. Explicit cm
  const cmMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*cm$/i);
  if (cmMatch) {
    const cmVal = parseFloat(cmMatch[1]);
    const rawMm = cmVal * 10;
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: 'cm',
      explanationHindi: `${cmVal} cm × 10 = ${finalMm} mm`,
    };
  }

  // 3. Feet + Inches + optional Soot: e.g. 4' 3" 4s | 4' 3.5 | 4' 3.125 | 5' 6" | 5'
  const ftInSootMatch = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*(?:"|-|\s)?\s*(?:(\d+(?:\.\d+)?)\s*s)?)?$/i
  );
  if (ftInSootMatch) {
    const ft = parseFloat(ftInSootMatch[1] || '0');
    let inches = parseFloat(ftInSootMatch[2] || '0');
    let soot = parseFloat(ftInSootMatch[3] || '0');

    // Guard against OCR turning "40¹" or "40\"" into "40'" or "40'1" (window frames are never >24ft from bare apostrophe)
    if (ft > 24 && !/ft|feet|foot|फुट|फ़ुट/i.test(tokenRaw || '')) {
      if (inches >= 1 && inches <= 7 && soot === 0 && ft <= mmThreshold) {
        const totalInches = ft + inches / 8;
        const rawMm = totalInches * 25.4;
        const finalMm = applyShopAdjustment(rawMm, profile);
        return {
          mm: finalMm,
          rawMmBeforeAdjust: rawMm,
          unitDetected: 'inch_soot',
          explanationHindi: `(${ft} + ${inches}÷8) = ${totalInches.toFixed(3).replace(/\.?0+$/, '')}" × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
        };
      }
      if (inches === 0 && soot === 0) {
        const rawMm = ft <= mmThreshold ? ft * 25.4 : ft;
        const finalMm = applyShopAdjustment(rawMm, profile);
        return {
          mm: finalMm,
          rawMmBeforeAdjust: rawMm,
          unitDetected: ft <= mmThreshold ? 'inch' : 'mm',
          explanationHindi:
            ft <= mmThreshold
              ? `${ft} इंच × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`
              : `${finalMm} mm`,
        };
      }
    }

    // Handle 4' 3.4 in dot_1_to_7 mode or 4' 3.125 in decimal_0125 mode
    if (ftInSootMatch[2]?.includes('.') && soot === 0) {
      const [intPart, fracPart] = ftInSootMatch[2].split('.');
      const eighthSoot = detectEighthInchSoot(parseFloat(`0.${fracPart}`));
      if (sootMode === 'dot_1_to_7' && fracPart.length === 1) {
        const sootCandidate = parseInt(fracPart, 10);
        if (sootCandidate >= 1 && sootCandidate <= 7) {
          inches = parseInt(intPart, 10);
          soot = sootCandidate;
        }
      } else if (eighthSoot !== null) {
        inches = parseInt(intPart, 10);
        soot = eighthSoot;
      }
    }

    const totalInches = ft * 12 + inches + soot * 0.125;
    const rawMm = totalInches * 25.4;
    const finalMm = applyShopAdjustment(rawMm, profile);
    const parts = [`${ft}'`];
    if (inches) parts.push(`${inches}"`);
    if (soot) parts.push(`${soot} सूत (${(soot * 0.125).toFixed(3).replace(/\.?0+$/, '')}")`);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: soot > 0 || inches > 0 ? 'feet_inch_soot' : 'feet',
      explanationHindi: `${parts.join(' ')} = (${totalInches.toFixed(3).replace(/\.?0+$/, '')} इंच × 25.4) = ${Math.round(rawMm)}mm${
        profile.clearanceDeductionMm ? ` (${profile.clearanceDeductionMm}mm = ${finalMm}mm)` : ''
      }`,
    };
  }

  // 3b. Explicit eighth fraction: e.g. "40 1/8", "40+2/8", "30 3/8"
  const fracEighthMatch = cleaned.match(/^(\d+)\s*(?:\+|\s|-)?\s*([1-7])\s*\/\s*8\s*"?$/);
  if (fracEighthMatch) {
    const inches = parseInt(fracEighthMatch[1], 10);
    const soot = parseInt(fracEighthMatch[2], 10);
    const totalInches = inches + soot / 8;
    const rawMm = totalInches * 25.4;
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: 'inch_soot',
      explanationHindi: `(${inches} + ${soot}÷8) = ${totalInches.toFixed(3).replace(/\.?0+$/, '')}" × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
    };
  }

  // 4. Inch + Soot with dash, space, or explicit 's': e.g. "48-4", "48 4s", "48\" 4s", "40¹"
  const inSootDashMatch = cleaned.match(/^(\d+)\s*(?:"|-|\s)\s*(\d+(?:\.\d+)?)\s*s?$/i);
  if (inSootDashMatch) {
    const inches = parseInt(inSootDashMatch[1], 10);
    const soot = parseFloat(inSootDashMatch[2]);
    const totalInches = inches + soot / 8;
    const rawMm = totalInches * 25.4;
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: 'inch_soot',
      explanationHindi: `(${inches} + ${soot}÷8) = ${totalInches.toFixed(3).replace(/\.?0+$/, '')}" × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
    };
  }

  // 5. Dot notation: e.g. "48.125", "48.5", "48.4", "1250.5"
  const dotMatch = cleaned.match(/^(\d+)\.(\d+)\s*"?$/);
  if (dotMatch) {
    const whole = parseInt(dotMatch[1], 10);
    const fracStr = dotMatch[2];
    const decimalVal = parseFloat(`${whole}.${fracStr}`);
    const hasExplicitInchQuote = cleaned.includes('"');

    // Auto-detect > 200mm as direct mm (unless user explicitly wrote ")
    if (!hasExplicitInchQuote && decimalVal > mmThreshold) {
      const finalMm = applyShopAdjustment(decimalVal, profile);
      return {
        mm: finalMm,
        rawMmBeforeAdjust: decimalVal,
        unitDetected: 'mm',
        explanationHindi: `${decimalVal} > ${mmThreshold} ⇒ सीधा ${finalMm} mm`,
      };
    }

    // Check explicit 0.125-based soot fractions (.125, .25, .375, .5 [in decimal_0125], .625, .75, .875)
    const fracNum = parseFloat(`0.${fracStr}`);
    const eighthSoot = detectEighthInchSoot(fracNum);

    // If dot_1_to_7 mode and single digit 1..7 (e.g. 48.4 = 48 + 4/8 inch)
    if (sootMode === 'dot_1_to_7' && fracStr.length === 1) {
      const sootDigit = parseInt(fracStr, 10);
      if (sootDigit >= 1 && sootDigit <= 7 && whole <= mmThreshold) {
        const totalInches = whole + sootDigit / 8;
        const rawMm = totalInches * 25.4;
        const finalMm = applyShopAdjustment(rawMm, profile);
        return {
          mm: finalMm,
          rawMmBeforeAdjust: rawMm,
          unitDetected: 'inch_soot',
          explanationHindi: `${whole}.${sootDigit} ⇒ (${whole} + ${sootDigit}÷8 = ${totalInches.toFixed(3).replace(/\.?0+$/, '')}") × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
        };
      }
    }

    // If exact 0.125 soot fraction (1/8..7/8 inch), highlight soot/8 breakdown!
    if (eighthSoot !== null && (hasExplicitInchQuote || profile.bareNumberDefaultUnit === 'inch')) {
      const totalInches = whole + eighthSoot / 8;
      const rawMm = totalInches * 25.4;
      const finalMm = applyShopAdjustment(rawMm, profile);
      return {
        mm: finalMm,
        rawMmBeforeAdjust: rawMm,
        unitDetected: 'inch_soot',
        explanationHindi: `${decimalVal}" ⇒ (${whole} + ${eighthSoot}÷8 = ${totalInches.toFixed(3).replace(/\.?0+$/, '')}") × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
      };
    }

    const unit = hasExplicitInchQuote ? 'inch' : profile.bareNumberDefaultUnit;
    const rawMm =
      unit === 'feet' ? decimalVal * 304.8 : unit === 'mm' ? decimalVal : decimalVal * 25.4;
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: unit,
      explanationHindi:
        unit === 'feet'
          ? `${decimalVal} फुट × 304.8 = ${finalMm} mm`
          : unit === 'mm'
            ? `${finalMm} mm`
            : `${decimalVal} इंच × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
    };
  }

  // 6. Plain integer or quoted inch (e.g. 48", 48, 180, 250, 1200)
  const plainMatch = cleaned.match(/^(\d+)\s*"?$/);
  if (plainMatch) {
    const val = parseInt(plainMatch[1], 10);
    const hasExplicitInchQuote = cleaned.includes('"');

    // User's core shop rule: > 200 without inch symbol is ALWAYS mm; <= 200 is inch!
    if (!hasExplicitInchQuote && val > mmThreshold) {
      const finalMm = applyShopAdjustment(val, profile);
      return {
        mm: finalMm,
        rawMmBeforeAdjust: val,
        unitDetected: 'mm',
        explanationHindi: `${val} > ${mmThreshold} ⇒ सीधा ${finalMm} mm`,
      };
    }

    const unit = hasExplicitInchQuote ? 'inch' : profile.bareNumberDefaultUnit;
    const rawMm = unit === 'feet' ? val * 304.8 : unit === 'mm' ? val : val * 25.4;
    const finalMm = applyShopAdjustment(rawMm, profile);
    return {
      mm: finalMm,
      rawMmBeforeAdjust: rawMm,
      unitDetected: unit,
      explanationHindi:
        unit === 'feet'
          ? `${val} फुट × 304.8 = ${finalMm} mm`
          : unit === 'mm'
            ? `${finalMm} mm`
            : `${val} इंच (≤${mmThreshold}) × 25.4 = ${rawMm.toFixed(1)} → ${finalMm} mm`,
    };
  }

  return null;
}

/**
 * Parses a "Width x Height" pair like "48.125 x 36.5", "4'2\"4s * 3'6\"", "1200 x 900".
 */
export function parseWorkshopSizePair(
  rawText: string,
  profile: AIMathProfile = DEFAULT_AI_MATH_PROFILE
): { width: ParsedDimensionResult; height: ParsedDimensionResult } | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const parts = rawText.split(/\s*(?:×|x|X|\*|by)\s*/);
  if (parts.length < 2) return null;
  const w = parseWorkshopDimensionToken(parts[0], profile);
  const h = parseWorkshopDimensionToken(parts[1], profile);
  if (!w || !h) return null;
  return { width: w, height: h };
}

/**
 * Extracts a W x H workshop size pair from multi-line / noisy OCR text
 * (e.g. "Kitchen\n48.125 x 36.5\n3T+Mesh") without failing on surrounding words.
 */
export function extractWorkshopSizePairFromMultilineText(
  multilineText: string,
  profile: AIMathProfile = DEFAULT_AI_MATH_PROFILE
): { width: ParsedDimensionResult; height: ParsedDimensionResult; matchedText: string } | null {
  if (!multilineText || typeof multilineText !== 'string') return null;

  // Try direct pair regex anywhere in the text first
  const pairPattern =
    /(\d+(?:\.\d+|-\d+)?(?:\s*'\s*\d+(?:\.\d+)?(?:"|\s*\d+\s*(?:s|सू[तट]))?|\s*\d+\s*(?:s|सू[तट])|\s*(?:mm|cm|ft|feet|inch|in|"|'|½|¼|¾))?)\s*(?:×|x|X|\*|by)\s*(\d+(?:\.\d+|-\d+)?(?:\s*'\s*\d+(?:\.\d+)?(?:"|\s*\d+\s*(?:s|सू[तट]))?|\s*\d+\s*(?:s|सू[तट])|\s*(?:mm|cm|ft|feet|inch|in|"|'|½|¼|¾))?)/gi;

  let m: RegExpExecArray | null;
  while ((m = pairPattern.exec(multilineText)) !== null) {
    const w = parseWorkshopDimensionToken(m[1], profile);
    const h = parseWorkshopDimensionToken(m[2], profile);
    if (w && h && w.mm >= 200 && h.mm >= 200 && w.mm <= 8000 && h.mm <= 5000) {
      return { width: w, height: h, matchedText: m[0] };
    }
  }

  // Fallback: check line-by-line
  for (const line of multilineText.split(/[\r\n,;]+/)) {
    const pair = parseWorkshopSizePair(line, profile);
    if (pair && pair.width.mm >= 200 && pair.height.mm >= 200) {
      return { ...pair, matchedText: line.trim() };
    }
  }

  return null;
}
