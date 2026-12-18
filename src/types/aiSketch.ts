import { GlassType, SashType, UPVCFrame } from './upvc';

export type AISketchRuleCategory = 'sash' | 'dimension' | 'frame' | 'hardware' | 'general';

export interface AISketchRule {
  id: string;
  symbolOrPattern: string;
  meaning: string;
  category: AISketchRuleCategory;
  enabled: boolean;
  isStarter?: boolean;
}

export interface AIMathProfile {
  /** 'decimal_0125': 1 soot = 0.125" (48.125 = 1s, 48.5 = 4s). 'dot_1_to_7': 48.4 = 48" 4 soot. */
  sootNotationMode?: 'decimal_0125' | 'dot_1_to_7';
  /** Legacy flag kept synced with sootNotationMode === 'dot_1_to_7' */
  dotMeansSoot: boolean;
  /** Bare numbers <= mmAutoThreshold are treated as this unit (default 'inch'); > mmAutoThreshold are always mm */
  bareNumberDefaultUnit: 'inch' | 'feet' | 'mm';
  /** Numbers strictly greater than this (default 200) without unit symbols are always mm; <= this are inch */
  mmAutoThreshold?: number;
  /** Clearance deduction applied in mm after converting notebook size (e.g. 0, -5, -6) */
  clearanceDeductionMm: number;
  /** Round final mm to nearest 1mm or 5mm */
  roundingStepMm: 1 | 5;
  /** User's own explanation of how they calculate dimensions from copy drawings */
  customMathExplanation: string;
}

export interface VisualSketchFingerprint {
  /** 16x16 normalized ink intensity vector inside tight sketch bounding box */
  grid16: number[];
  /** 8x8 local edge/stroke density grid */
  edge8: number[];
  /** 16-bin horizontal & vertical ink projection profiles */
  hProj16: number[];
  vProj16: number[];
  aspectRatio: number;
  detectedCols: number;
  detectedRows: number;
  hasTopLight: boolean;
}

export interface AISketchPocketPlan {
  row: number;
  col: number;
  sashType: SashType;
  glassType?: GlassType;
  openDirection?: 'out' | 'in';
  hasMesh?: boolean;
  hasFanCutout?: boolean;
  fanCutoutDiameter?: number;
  customLabel?: string;
}

export interface AISketchFramePlan {
  id: string;
  name?: string;
  widthMm: number;
  heightMm: number;
  series: UPVCFrame['series'];
  color: string;
  glassType: GlassType;
  isThreeSidedFrame?: boolean;
  hasCenterLock?: boolean;
  verticalMullionsMm: number[];
  horizontalTransomsMm: number[];
  pockets: AISketchPocketPlan[];
  ssSlideMesh?: {
    enabled: boolean;
    side: 'left' | 'right' | 'double';
  };
}

export interface AISketchCouplingPlan {
  sourceFrameIndex: number;
  targetFrameIndex: number;
  direction: 'horizontal' | 'vertical';
  gapMm: number;
  couplerType: 'flat_2mm' | 'box_profile' | 'corner_90' | 'corner_135';
  angle?: number;
}

export interface AISketchBlueprint {
  projectTitle: string;
  confidence: number;
  summaryHindi: string;
  detectedDimensionsNote: string;
  mathBreakdownHindi?: string;
  reasoningStepsHindi?: string[];
  matchedExampleId?: string;
  matchedExampleTitle?: string;
  frames: AISketchFramePlan[];
  couplings: AISketchCouplingPlan[];
}

export interface AITaughtSketchExample {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  userNote: string;
  sourceDimensionText?: string;
  builtFromMouseDemo?: boolean;
  ocrText?: string;
  mouseStepsSummary?: string[];
  visualFingerprint?: VisualSketchFingerprint;
  blueprint: AISketchBlueprint;
  createdAt: string;
}
