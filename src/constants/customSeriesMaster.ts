export interface SeriesFrameProfile {
  id: string;
  code: string;
  height: number; // Non-Bead Side H (n) in mm (e.g. CWH60-02: 58, CWH60-01: 46, SWH60-01: 62, SWH60-02: 112)
  beadingSideHeight?: number; // Bead Side H (b) in mm (e.g. CWH60-02: 40, CWH60-01: 28, SWH60-01/02: 52)
  reinforcementDeduction?: number; // RI Cut − deduction (e.g. CWH60-01: 52, CWH60-02: 76, SWH60: 100)
  name?: string;
  weightKgPerM?: number;
  riWeightKgPerM?: number;
  reinforcementCode?: string; // Reinforcement RI Code No
}

export interface SeriesSashProfile {
  id: string;
  code: string;
  name: string;
  sashType: 'window' | 'door';
  realHeight: number; // Non-Bead Side H (n) in mm (e.g. 78, 71, 104, 57, 66, 75, 88)
  beadingSideHeight: number; // Bead Side H (b) in mm (e.g. 60, 53, 85, 86, 41, 50, 59, 72)
  reinforcementDeduction?: number; // RI Cut − deduction = 2*n - 4 (e.g. 152, 138, 204, 110, 128, 146, 172)
  weightKgPerM?: number;
  riWeightKgPerM?: number;
  reinforcementCode?: string; // Reinforcement RI Code No
}

export interface SeriesMullionProfile {
  id: string;
  code: string;
  name: string;
  height: number; // Non-Bead Side H (n) in mm (e.g. 72)
  beadingSideHeight?: number; // Bead Side H (b) in mm (e.g. 18)
  reinforcementDeduction?: number; // RI Cut − deduction (e.g. CWH60-05: 10, CWH60-11 Z Mullion: 68)
  weightKgPerM?: number;
  riWeightKgPerM?: number;
  reinforcementCode?: string; // Reinforcement RI Code No
}

export interface SeriesCouplingProfile {
  id: string;
  code: string;
  name: string;
  widthMm: number; // Coupler Gap / Width in mm (e.g. 2mm, 10mm, 60mm)
  reinforcementCode?: string; // Reinforcement RI Code No
}

export interface SeriesBeadingProfile {
  id: string;
  code: string; // Beading Code
  name: string; // Beading Name
  maxGlass?: number; // e.g. 6, 8, 12, 24, 32
  weightKgPerM?: number;
}

export interface SeriesInterlock {
  id: string;
  code: string;
  name: string;
  heightOffset: number; // 0
  targetSash?: string;
}

/**
 * Auto RI Deduction formula from DURON 60MM Calculator:
 * - bead: 0
 * - cframe: 2*n - 40
 * - csash / ssash: 2*n - 4
 * - sframe: 100
 * - mullion: 68 for Z-mullion (code contains 11 or Z), else 10
 */
export function calcAutoRiDeduction(
  profileKind: 'cframe' | 'csash' | 'mullion' | 'sframe' | 'ssash' | 'bead',
  nonBeadHeight: number,
  code?: string
): number {
  const n = Number(nonBeadHeight) || 0;
  if (profileKind === 'bead') return 0;
  if (profileKind === 'cframe') return Math.max(0, 2 * n - 40);
  if (profileKind === 'csash' || profileKind === 'ssash') return Math.max(0, 2 * n - 4);
  if (profileKind === 'sframe') return 100;
  if (profileKind === 'mullion') return /11|Z/i.test(code || '') ? 68 : 10;
  return 0;
}

export interface CustomSeries {
  id: string;
  name: string;
  brand: string;
  type: 'casement' | 'sliding';
  seriesHeight: number;
  isActiveInPopup?: boolean; // Controls whether this series appears in window/door design popups
  frames: SeriesFrameProfile[];
  sashes: SeriesSashProfile[];
  mullions: string[];
  mullionProfiles?: SeriesMullionProfile[];
  couplings?: SeriesCouplingProfile[];
  beading: SeriesBeadingProfile[];
  meshBeading?: SeriesBeadingProfile[];
  glassOffset1: number; // Beading gap = 6mm
  glassOffset2: number; // Glass gap = 4mm (Glass = Beading - 4)
  interlocks?: SeriesInterlock[];
}

export const STORAGE_KEY_CUSTOM_SERIES_V1 = 'upvc_custom_series_master_v1';
export const STORAGE_KEY_FABRICATION_RULES_V1 = 'upvc_fabrication_niyam_rules_v1';
export const STORAGE_KEY_CUSTOM_SERIES = 'upvc_custom_series_master_v2';
export const STORAGE_KEY_FABRICATION_RULES = 'upvc_fabrication_niyam_rules_v2';
export const STORAGE_KEY_PRICING_PIPELINE = 'upvc_pricing_pipeline_config_v1';

export const INITIAL_CUSTOM_SERIES: CustomSeries[] = [
  {
    id: 'casement-60',
    name: 'DURON 60MM Casement Series',
    brand: 'DURON 60MM',
    type: 'casement',
    seriesHeight: 60,
    isActiveInPopup: true,
    frames: [
      { id: 'f1', code: 'CWH60-02', height: 58, beadingSideHeight: 40, reinforcementDeduction: 76, weightKgPerM: 0, riWeightKgPerM: 0, name: 'Casement Frame', reinforcementCode: 'RI-CWH60-02' },
      { id: 'f2', code: 'CWH60-01', height: 46, beadingSideHeight: 28, reinforcementDeduction: 52, weightKgPerM: 0, riWeightKgPerM: 0, name: 'Casement Frame 28mm', reinforcementCode: 'RI-CWH60-01' }
    ],
    sashes: [
      { id: 's1', code: 'CWH60-03', name: 'Outward Window Sash', sashType: 'window', realHeight: 78, beadingSideHeight: 60, reinforcementDeduction: 152, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-03' },
      { id: 's2', code: 'CWH60-04', name: 'Inward Window Sash', sashType: 'window', realHeight: 71, beadingSideHeight: 53, reinforcementDeduction: 138, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-04' },
      { id: 's3', code: 'CWH60-06', name: 'Outward Door Sash', sashType: 'door', realHeight: 104, beadingSideHeight: 85, reinforcementDeduction: 204, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-06' },
      { id: 's4', code: 'CWH60-07', name: 'Inward Door Sash', sashType: 'door', realHeight: 104, beadingSideHeight: 86, reinforcementDeduction: 204, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-07' }
    ],
    mullions: ['CWH60-05', 'CWH60-11'],
    mullionProfiles: [
      { id: 'm1', code: 'CWH60-05', name: 'Casement Mullion', height: 72, beadingSideHeight: 18, reinforcementDeduction: 10, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-05' },
      { id: 'm2', code: 'CWH60-11', name: 'Z Mullion', height: 72, beadingSideHeight: 18, reinforcementDeduction: 68, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-CWH60-11' }
    ],
    couplings: [
      { id: 'cp1', code: 'COUP-2MM', name: '2mm Expansion Flat Coupler', widthMm: 2, reinforcementCode: 'None' },
      { id: 'cp2', code: 'COUP-60-BOX', name: 'Heavy Box Coupler 60x60mm', widthMm: 60, reinforcementCode: 'RI-BOX-60' },
      { id: 'cp3', code: 'COUP-90C', name: '90° Corner Post Coupler', widthMm: 60, reinforcementCode: 'RI-90-CORNER' }
    ],
    beading: [
      { id: 'b1', code: 'CWH60-08', maxGlass: 8, weightKgPerM: 0, name: 'Sash Beading 35.5mm (Casement)' },
      { id: 'b2', code: 'CWH60-09', maxGlass: 12, weightKgPerM: 0, name: 'DGU Bead 28mm (10-12mm)' },
      { id: 'b3', code: 'CWH60-10', maxGlass: 24, weightKgPerM: 0, name: 'Heavy DGU Bead 16mm (24mm)' }
    ],
    glassOffset1: 6,
    glassOffset2: 4
  },
  {
    id: 'sliding-60',
    name: 'DURON 60MM Sliding Series',
    brand: 'DURON 60MM',
    type: 'sliding',
    seriesHeight: 60,
    isActiveInPopup: true,
    frames: [
      { id: 'sf1', code: 'SWH60-01', height: 62, beadingSideHeight: 52, reinforcementDeduction: 100, weightKgPerM: 0, riWeightKgPerM: 0, name: 'Two Track Frame', reinforcementCode: 'RI-SWH60-01' },
      { id: 'sf2', code: 'SWH60-02', height: 112, beadingSideHeight: 52, reinforcementDeduction: 100, weightKgPerM: 0, riWeightKgPerM: 0, name: 'Three Track Frame', reinforcementCode: 'RI-SWH60-02' }
    ],
    sashes: [
      { id: 'ss1', code: 'SWH60-03', name: 'Sliding Sash 57mm', sashType: 'window', realHeight: 57, beadingSideHeight: 41, reinforcementDeduction: 110, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SWH60-03' },
      { id: 'ss2', code: 'SWH60-04', name: 'Sliding Super Sash 66mm', sashType: 'window', realHeight: 66, beadingSideHeight: 50, reinforcementDeduction: 128, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SWH60-04' },
      { id: 'ss3', code: 'SWH60-05', name: 'Sliding Door Sash 75mm', sashType: 'door', realHeight: 75, beadingSideHeight: 59, reinforcementDeduction: 146, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SWH60-05' },
      { id: 'ss4', code: 'SWH60-06', name: 'Sliding Mega Sash 88mm', sashType: 'door', realHeight: 88, beadingSideHeight: 72, reinforcementDeduction: 172, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SWH60-06' }
    ],
    mullions: ['FLY-MULLION', 'SWH60-17'],
    mullionProfiles: [
      { id: 'sm1', code: 'FLY-MULLION', name: 'Sliding Fly Mullion Interlock', height: 60, beadingSideHeight: 18, reinforcementDeduction: 10, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SM60' },
      { id: 'sm2', code: 'SWH60-17', name: 'Sliding Coupling Mullion 68mm', height: 68, beadingSideHeight: 18, reinforcementDeduction: 10, weightKgPerM: 0, riWeightKgPerM: 0, reinforcementCode: 'RI-SM68' }
    ],
    couplings: [
      { id: 'scp1', code: 'SCOUP-2MM', name: 'Sliding Flat Coupler 2mm', widthMm: 2, reinforcementCode: 'None' },
      { id: 'scp2', code: 'SCOUP-BOX', name: 'Heavy Box Coupler 60x60mm', widthMm: 60, reinforcementCode: 'RI-SBOX' }
    ],
    beading: [
      { id: 'sb1', code: 'SWH60-12', maxGlass: 6, weightKgPerM: 0, name: 'Sash Beading 25.2mm (Sliding)' },
      { id: 'sb2', code: 'SWH60-18', maxGlass: 8, weightKgPerM: 0, name: 'Glazing Bead (8mm Single)' },
      { id: 'sb3', code: 'SWH60-14', maxGlass: 12, weightKgPerM: 0, name: 'Glazing Bead (10-12mm DGU)' },
      { id: 'sb4', code: 'SWH60-13', maxGlass: 32, weightKgPerM: 0, name: 'Glazing Bead (24-32mm Heavy DGU)' }
    ],
    meshBeading: [
      { id: 'smb1', code: 'SWH60-12-MESH', maxGlass: 2, name: 'SS 304 Mesh Clamp Bead' },
      { id: 'smb2', code: 'SWH60-MBEAD', maxGlass: 2, name: 'Fiberglass Spline Bead' }
    ],
    glassOffset1: 6,
    glassOffset2: 4,
    interlocks: [
      { id: 'int1', code: 'SWH 60-08', name: 'Interlock Profile (Standard 45x31.5mm)', heightOffset: 0, targetSash: 'SWH60-03' },
      { id: 'int2', code: 'SWH 60-09', name: 'Interlock Profile (Heavy 45x47.5mm)', heightOffset: 0, targetSash: 'SWH60-04' },
      { id: 'int3', code: 'SWH 60-10', name: 'Interlock Profile (Extra Heavy)', heightOffset: 0, targetSash: 'SWH60-05' },
      { id: 'int4', code: 'SWH 60-11', name: 'Interlock Profile (Premium Architectural)', heightOffset: 0, targetSash: 'SWH60-06' }
    ]
  },
  {
    id: 'prominance-casement-60',
    name: 'Prominance Optima Casement 60',
    brand: 'Prominance',
    type: 'casement',
    seriesHeight: 60,
    isActiveInPopup: true,
    frames: [
      { id: 'pf1', code: 'P-CWH60-02', height: 60, beadingSideHeight: 42, reinforcementDeduction: 80, name: 'Prominance Casement Frame Heavy', reinforcementCode: 'RI-P6002' },
      { id: 'pf2', code: 'P-CWH60-01', height: 48, beadingSideHeight: 30, reinforcementDeduction: 56, name: 'Prominance Casement Frame Slim', reinforcementCode: 'RI-P6001' }
    ],
    sashes: [
      { id: 'ps1', code: 'P-CWH60-03', name: 'Prominance Window Sash', sashType: 'window', realHeight: 80, beadingSideHeight: 62, reinforcementDeduction: 156, reinforcementCode: 'RI-P6003' },
      { id: 'ps2', code: 'P-CWH60-04', name: 'Prominance Door Sash', sashType: 'door', realHeight: 73, beadingSideHeight: 55, reinforcementDeduction: 142, reinforcementCode: 'RI-P6004' }
    ],
    mullions: ['P-CWH60-05'],
    mullionProfiles: [
      { id: 'pm1', code: 'P-CWH60-05', name: 'Prominance T-Mullion 60mm', height: 72, beadingSideHeight: 18, reinforcementDeduction: 10, reinforcementCode: 'RI-PM60' }
    ],
    couplings: [
      { id: 'pcp1', code: 'P-COUP-2MM', name: 'Prominance 2mm Coupler', widthMm: 2, reinforcementCode: 'None' }
    ],
    beading: [
      { id: 'pb1', code: 'P-CWH60-08', maxGlass: 8, name: 'Prominance Single Bead' },
      { id: 'pb2', code: 'P-CWH60-09', maxGlass: 24, name: 'Prominance DGU Bead' }
    ],
    glassOffset1: 6,
    glassOffset2: 4
  },
  {
    id: 'prominance-sliding-60',
    name: 'Prominance Optima Sliding 60',
    brand: 'Prominance',
    type: 'sliding',
    seriesHeight: 60,
    isActiveInPopup: false,
    frames: [
      { id: 'psf1', code: 'P-SWH60-01', height: 62, beadingSideHeight: 52, reinforcementDeduction: 100, name: 'Prominance 2-Track Slider Frame', reinforcementCode: 'RI-PS6001' },
      { id: 'psf2', code: 'P-SWH60-02', height: 112, beadingSideHeight: 52, reinforcementDeduction: 100, name: 'Prominance 3-Track Slider Frame', reinforcementCode: 'RI-PS6002' }
    ],
    sashes: [
      { id: 'pss1', code: 'P-SWH60-03', name: 'Prominance Sliding Window Sash', sashType: 'window', realHeight: 57, beadingSideHeight: 41, reinforcementDeduction: 110, reinforcementCode: 'RI-PS6003' },
      { id: 'pss2', code: 'P-SWH60-04', name: 'Prominance Sliding Door Sash', sashType: 'door', realHeight: 66, beadingSideHeight: 50, reinforcementDeduction: 128, reinforcementCode: 'RI-PS6004' }
    ],
    mullions: ['P-FLY-MULLION'],
    mullionProfiles: [
      { id: 'psm1', code: 'P-FLY-MULLION', name: 'Prominance Fly Mullion', height: 60, beadingSideHeight: 18, reinforcementDeduction: 10, reinforcementCode: 'RI-PSM60' }
    ],
    couplings: [
      { id: 'pscp1', code: 'P-SCOUP-2MM', name: 'Prominance Flat Coupler 2mm', widthMm: 2, reinforcementCode: 'None' }
    ],
    beading: [
      { id: 'psb1', code: 'P-SWH60-12', maxGlass: 6, name: 'Prominance Single Glass Bead' },
      { id: 'psb2', code: 'P-SWH60-13', maxGlass: 12, name: 'Prominance DGU Glass Bead' }
    ],
    meshBeading: [
      { id: 'psmb1', code: 'P-SWH60-12-FLY', maxGlass: 2, name: 'Prominance Mesh Clamp' },
      { id: 'psmb2', code: 'P-MBEAD-01', maxGlass: 2, name: 'Prominance Spline Bead' }
    ],
    glassOffset1: 6,
    glassOffset2: 4,
    interlocks: [
      { id: 'pint1', code: 'P-SWH 60-08', name: 'Prominance Interlock Profile', heightOffset: 0 }
    ]
  }
];

export interface ManufacturingNiyamRules {
  // 1. Unified Frame, Casement, Beading & Glass Constants (Exact Duron Formula Register)
  casementWeldAllowance: number; // frameAdd = 6mm (Frame cutting = Opening + 6)
  casementSashConstant: number; // cOverlap = 16mm (Casement sash overlap +16)
  beadGap: number; // beadGap = 6mm (Beading = Sash/Frame - 2*BeadSide - 6)
  casementBeadingAllowance: number; // glassGap = 4mm (Glass = Beading - 4)
  casementGlassConstant: number; // beadGap + glassGap = 10mm (Glass = Sash - 2*BeadSide - 10)

  // 2. Sliding Formulas
  slidingSashOverlap: number; // sOverlap = 16mm (Sliding sash overlap +16)
  slidingSashHeightAdd: number; // sHAdd = 18mm (Sliding sash height = FrameH - 2*fr.b + 18)
  slidingSashWidthExtra: number; // sWAdd = 4mm (Sliding sash width extra +4)
  slidingHeightDeduction: number; // Legacy reference (2*52 - 18 = 86mm)
  slidingOverlapWidth: number; // Legacy reference (66/2 + 4 = 37mm)
  slidingGlassClearance: number; // 6mm beadGap

  // 3. Mullion & French Fly Mullion Constants
  mullionBeadSideHeight: number; // mu.b = 18mm (Casement/Z Mullion beading side)
  zMullionOffset: number; // zOff = 36mm (Z mullion = FrameCut - 2*(fr.n - 36))
  frenchFlyMullionDed: number; // flyDed = 70mm (French Fly Mullion = FrameCutH - 70)
  frenchFlyMullionDedUp: number; // flyDedUp = 48mm (French + Upper Fix Fly Mullion = LowerFrameCutH - 48)
  frenchFlyMullionRiDed: number; // flyRd = 110mm (Fly Mullion RI = FlyCut - 110)

  // 4. GI Steel Reinforcement Deductions (RI Cut −)
  giSteelSlidingOuterDeduction: number; // 100mm (SWH60-01/02)
  giSteelSlidingSash57Deduction: number; // 110mm (SWH60-03: 2*57 - 4)
  giSteelSlidingSash66Deduction: number; // 128mm (SWH60-04: 2*66 - 4)
  giSteelSlidingSash75Deduction: number; // 146mm (SWH60-05: 2*75 - 4)
  giSteelSlidingSash88Deduction: number; // 172mm (SWH60-06: 2*88 - 4)
  giSteelCasementOuterDeduction: number; // 76mm default (CWH60-02: 2*58 - 40)
  giSteelCasementSashDeduction: number; // 152mm default (CWH60-03: 2*78 - 4)
  giSteelCasementMullionDeduction: number; // 10mm (CWH60-05)
  giSteelZMullionDeduction: number; // 68mm (CWH60-11 Z Mullion)

  // Duron Casement Series Specific Profile Reinforcement Deductions
  giSteelCWH60_01Deduction: number; // 52mm (CWH60-01: 2*46 - 40)
  giSteelCWH60_02Deduction: number; // 76mm (CWH60-02: 2*58 - 40)
  giSteelCWH60_03Deduction: number; // 152mm (CWH60-03: 2*78 - 4)
  giSteelCWH60_04Deduction: number; // 138mm (CWH60-04: 2*71 - 4)
  giSteelCWH60_06Deduction: number; // 204mm (CWH60-06: 2*104 - 4)
  giSteelCWH60_07Deduction: number; // 204mm (CWH60-07: 2*104 - 4)

  giSteelRatePerMeter: number; // ₹81/Mtr

  // 5. Multi-Frame Coupler Rules
  couplerGap2mm: number; // 2mm
}

export const INITIAL_MANUFACTURING_NIYAM: ManufacturingNiyamRules = {
  casementWeldAllowance: 6,
  casementSashConstant: 16,
  beadGap: 6,
  casementBeadingAllowance: 4,
  casementGlassConstant: 10,

  slidingSashOverlap: 16,
  slidingSashHeightAdd: 18,
  slidingSashWidthExtra: 4,
  slidingHeightDeduction: 86,
  slidingOverlapWidth: 37,
  slidingGlassClearance: 6,

  mullionBeadSideHeight: 18,
  zMullionOffset: 36,
  frenchFlyMullionDed: 70,
  frenchFlyMullionDedUp: 48,
  frenchFlyMullionRiDed: 110,

  giSteelSlidingOuterDeduction: 100,
  giSteelSlidingSash57Deduction: 110,
  giSteelSlidingSash66Deduction: 128,
  giSteelSlidingSash75Deduction: 146,
  giSteelSlidingSash88Deduction: 172,
  giSteelCasementOuterDeduction: 76,
  giSteelCasementSashDeduction: 152,
  giSteelCasementMullionDeduction: 10,
  giSteelZMullionDeduction: 68,

  // Duron Casement Profile Deductions (Exact Register: cframe = 2*n - 40, sash = 2*n - 4):
  giSteelCWH60_01Deduction: 52,
  giSteelCWH60_02Deduction: 76,
  giSteelCWH60_03Deduction: 152,
  giSteelCWH60_04Deduction: 138,
  giSteelCWH60_06Deduction: 204,
  giSteelCWH60_07Deduction: 204,

  giSteelRatePerMeter: 81.0,

  couplerGap2mm: 2,
};

/**
 * Loads custom series list with automatic one-time migration from v1 to v2:
 * updates built-in Duron / Prominance defaults to verified register specs while preserving any user-added series.
 */
export function loadCustomSeriesWithMigration(): CustomSeries[] {
  try {
    if (typeof localStorage === 'undefined') return INITIAL_CUSTOM_SERIES;
    const savedV2 = localStorage.getItem(STORAGE_KEY_CUSTOM_SERIES);
    if (savedV2) {
      const parsed = JSON.parse(savedV2);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((series: CustomSeries) => {
          const defaultMatch = INITIAL_CUSTOM_SERIES.find((d) => d.id === series.id);
          const isSliding = series.type === 'sliding';
          const frames = (series.frames || []).map((f) => {
            const defF = defaultMatch?.frames.find((df) => df.code === f.code || df.id === f.id);
            return {
              ...f,
              beadingSideHeight:
                f.beadingSideHeight !== undefined
                  ? f.beadingSideHeight
                  : defF?.beadingSideHeight ?? (isSliding ? 52 : Math.max(0, (f.height || 58) - 18)),
              reinforcementDeduction:
                f.reinforcementDeduction !== undefined
                  ? f.reinforcementDeduction
                  : defF?.reinforcementDeduction ?? calcAutoRiDeduction(isSliding ? 'sframe' : 'cframe', f.height, f.code),
            };
          });
          const sashes = (series.sashes || []).map((s) => {
            const defS = defaultMatch?.sashes.find((ds) => ds.code === s.code || ds.id === s.id);
            return {
              ...s,
              reinforcementDeduction:
                s.reinforcementDeduction !== undefined
                  ? s.reinforcementDeduction
                  : defS?.reinforcementDeduction ?? calcAutoRiDeduction(isSliding ? 'ssash' : 'csash', s.realHeight, s.code),
            };
          });
          const mullionProfiles =
            series.mullionProfiles && series.mullionProfiles.length > 0
              ? series.mullionProfiles.map((m) => {
                  const defM = defaultMatch?.mullionProfiles?.find((dm) => dm.code === m.code || dm.id === m.id);
                  return {
                    ...m,
                    beadingSideHeight:
                      m.beadingSideHeight !== undefined ? m.beadingSideHeight : defM?.beadingSideHeight ?? 18,
                    reinforcementDeduction:
                      m.reinforcementDeduction !== undefined
                        ? m.reinforcementDeduction
                        : defM?.reinforcementDeduction ?? calcAutoRiDeduction('mullion', m.height, m.code),
                  };
                })
              : defaultMatch?.mullionProfiles;
          return {
            ...series,
            frames,
            sashes,
            ...(mullionProfiles ? { mullionProfiles, mullions: mullionProfiles.map((m) => m.code) } : {}),
          };
        });
      }
    }
    const savedV1 = localStorage.getItem(STORAGE_KEY_CUSTOM_SERIES_V1);
    if (savedV1) {
      const parsedV1 = JSON.parse(savedV1);
      if (Array.isArray(parsedV1) && parsedV1.length > 0) {
        const defaultIds = new Set(INITIAL_CUSTOM_SERIES.map((s) => s.id));
        const customUserSeries = parsedV1.filter((s: CustomSeries) => !defaultIds.has(s.id));
        const migrated = [...INITIAL_CUSTOM_SERIES, ...customUserSeries];
        localStorage.setItem(STORAGE_KEY_CUSTOM_SERIES, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // fallback
  }
  return INITIAL_CUSTOM_SERIES;
}

/**
 * Loads fabrication formula rules (v2 verified register defaults).
 */
export function loadFabricationRulesWithMigration(): ManufacturingNiyamRules {
  try {
    if (typeof localStorage === 'undefined') return INITIAL_MANUFACTURING_NIYAM;
    const savedV2 = localStorage.getItem(STORAGE_KEY_FABRICATION_RULES);
    if (savedV2) {
      const parsed = JSON.parse(savedV2);
      if (parsed && typeof parsed === 'object') {
        return { ...INITIAL_MANUFACTURING_NIYAM, ...parsed };
      }
    }
    // Initialize v2 with verified register constants (preserving custom giSteelRatePerMeter if user edited it in v1)
    const savedV1 = localStorage.getItem(STORAGE_KEY_FABRICATION_RULES_V1);
    if (savedV1) {
      const parsedV1 = JSON.parse(savedV1);
      const migrated: ManufacturingNiyamRules = {
        ...INITIAL_MANUFACTURING_NIYAM,
        ...(parsedV1?.giSteelRatePerMeter ? { giSteelRatePerMeter: parsedV1.giSteelRatePerMeter } : {}),
      };
      localStorage.setItem(STORAGE_KEY_FABRICATION_RULES, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // fallback
  }
  return INITIAL_MANUFACTURING_NIYAM;
}

export interface PricingPipelineConfig {
  profileWastagePercent: number; // 10%
  giSteelWastagePercent: number; // 5%
  glassWastagePercent: number; // 5%
  fabricationLabourPerSqFt: number; // ₹70/sqft
  installationLabourPerSqFt: number; // ₹50/sqft
  profitMarginPercent: number; // 60%
  defaultDiscountPercent: number; // 0%
  transportationLumpSum: number; // ₹1500
  loadingUnloadingLumpSum: number; // ₹800
  gstPercent: number; // 18%
}

export const INITIAL_PRICING_PIPELINE: PricingPipelineConfig = {
  profileWastagePercent: 10,
  giSteelWastagePercent: 5,
  glassWastagePercent: 5,
  fabricationLabourPerSqFt: 70,
  installationLabourPerSqFt: 50,
  profitMarginPercent: 60,
  defaultDiscountPercent: 0,
  transportationLumpSum: 1500,
  loadingUnloadingLumpSum: 800,
  gstPercent: 18,
};
