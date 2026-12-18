import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  Scissors,
  Layers,
  FileText,
  Printer,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  Info,
  Maximize2,
  X,
  Plus,
  Trash2,
  Settings,
  Edit3,
  Save,
  CheckCircle2,
  Sliders,
  DoorOpen,
  LayoutGrid,
} from 'lucide-react';
import { UPVCProject, UPVCFrame } from '../types/upvc';

export interface GlassCuttingCalculatorProps {
  project?: UPVCProject;
  activeFrame?: UPVCFrame;
  onClose: () => void;
  lang?: 'en' | 'hi';
}

export type CalcMode = 'sliding' | 'casement' | 'custom_mullion';

export type SlidingSystemType = 'slider_2t' | 'slider_3t' | 'slider_4panel_center' | 'slider_4t';
export type CasementSystemType = 'casement_single' | 'casement_french' | 'casement_tophung' | 'fixed';

export interface ProfileDeductionConfig {
  id: string;
  name: string;
  category: 'sliding' | 'casement';
  frameHeight: number;           // Fh in mm (e.g. 42mm, 60mm)
  frameWeldingAllowance: number; // default +6mm (3mm per miter corner)
  sashFaceWidth?: number;        // e.g. 60mm, 66mm
  sashOverlap: number;           // Overlap in mm (e.g. 16mm, 20mm)
  interlockGap?: number;         // Interlock gap in mm (e.g. 6mm for sliding)
  beadingHeight: number;         // Bh in mm (e.g. 20mm)
  beadingMeltingDeduction: number; // Melting deduction in mm (e.g. 6mm)
  glassClearance: number;        // Glass clearance deduction in mm (e.g. 4mm)
  isDefault?: boolean;
}

export const DEFAULT_PROFILES: ProfileDeductionConfig[] = [
  // SLIDING DEFAULT PROFILES
  {
    id: 'slide_std_42',
    name: 'Standard uPVC 42mm Slider (लोकल 42mm)',
    category: 'sliding',
    frameHeight: 42,
    frameWeldingAllowance: 6,
    sashFaceWidth: 60,
    sashOverlap: 16,
    interlockGap: 6,
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
    isDefault: true,
  },
  {
    id: 'slide_alupure_60',
    name: 'Alupure / Prominence 60mm (हैवी 60mm)',
    category: 'sliding',
    frameHeight: 60,
    frameWeldingAllowance: 6,
    sashFaceWidth: 66,
    sashOverlap: 20,
    interlockGap: 6,
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'slide_euro_88',
    name: 'Euro 2.5T / 3T 88mm Series (यूरो 88mm)',
    category: 'sliding',
    frameHeight: 52,
    frameWeldingAllowance: 6,
    sashFaceWidth: 70,
    sashOverlap: 18,
    interlockGap: 6,
    beadingHeight: 22,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'slide_dtech_50',
    name: 'D-Tech / Kommerling 50mm (डी-टेक 50mm)',
    category: 'sliding',
    frameHeight: 50,
    frameWeldingAllowance: 6,
    sashFaceWidth: 62,
    sashOverlap: 16,
    interlockGap: 6,
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },

  // CASEMENT DEFAULT PROFILES
  {
    id: 'case_std_60',
    name: 'Standard 60mm Casement Series (स्टैंडर्ड 60mm)',
    category: 'casement',
    frameHeight: 60,
    frameWeldingAllowance: 6,
    sashFaceWidth: 75,
    sashOverlap: 16,
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
    isDefault: true,
  },
  {
    id: 'case_heavy_70',
    name: '70mm Heavy Duty Casement Door (डोर 70mm)',
    category: 'casement',
    frameHeight: 70,
    frameWeldingAllowance: 6,
    sashFaceWidth: 82,
    sashOverlap: 20,
    beadingHeight: 24,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'case_alupure_65',
    name: 'Alupure / Prominence 65mm Casement',
    category: 'casement',
    frameHeight: 65,
    frameWeldingAllowance: 6,
    sashFaceWidth: 78,
    sashOverlap: 16,
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'case_slim_50',
    name: 'Slimline 50mm Casement / Top Hung',
    category: 'casement',
    frameHeight: 50,
    frameWeldingAllowance: 6,
    sashFaceWidth: 68,
    sashOverlap: 14,
    beadingHeight: 18,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
];

export interface BeadingProfileConfig {
  id: string;
  name: string;
  beadingHeight: number;           // Bh in mm (e.g. 20mm, 18mm, 24mm, 14mm, 16mm)
  beadingMeltingDeduction?: number; // default 6mm
  glassClearance?: number;         // default 4mm
  isDefault?: boolean;
}

export const DEFAULT_BEADING_PROFILES: BeadingProfileConfig[] = [
  {
    id: 'bead_std_20',
    name: '20mm स्टैंडर्ड सिंगल ग्लास बीडिंग (Standard Single 20mm)',
    beadingHeight: 20,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
    isDefault: true,
  },
  {
    id: 'bead_sq_18',
    name: '18mm स्क्वायर बीडिंग (18mm Square Bead)',
    beadingHeight: 18,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'bead_dgu_14',
    name: '14mm DGU डबल ग्लास बीडिंग (14mm DGU Double Glass)',
    beadingHeight: 14,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'bead_dgu_16',
    name: '16mm DGU डबल ग्लास बीडिंग (16mm DGU Double Glass)',
    beadingHeight: 16,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'bead_heavy_24',
    name: '24mm हैवी सिंगल ग्लास बीडिंग (24mm Heavy Single)',
    beadingHeight: 24,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
  {
    id: 'bead_euro_22',
    name: '22mm यूरो सीरीज़ बीडिंग (22mm Euro Bead)',
    beadingHeight: 22,
    beadingMeltingDeduction: 6,
    glassClearance: 4,
  },
];

export const GlassCuttingCalculator: React.FC<GlassCuttingCalculatorProps> = ({
  project,
  activeFrame,
  onClose,
  lang = 'hi',
}) => {
  // 3 Modes as requested: 1. Sliding, 2. Casement, 3. Custom Mullion
  const [mode, setMode] = useState<CalcMode>(() => {
    if (activeFrame?.series?.startsWith('sliding')) return 'sliding';
    if (activeFrame?.series?.startsWith('casement')) return 'casement';
    return 'sliding';
  });

  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  // Settings Modal State (sliding_frame, casement_frame, or separate beading)
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsCategory, setSettingsCategory] = useState<'sliding' | 'casement' | 'beading'>('sliding');

  // Profiles State loaded from localStorage
  const [profiles, setProfiles] = useState<ProfileDeductionConfig[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_PROFILES;
    try {
      const saved = localStorage.getItem('upvc_glass_calc_profiles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_PROFILES;
  });

  // Save profiles to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('upvc_glass_calc_profiles', JSON.stringify(profiles));
    } catch (e) {}
  }, [profiles]);

  // Selected Profile for Sliding & Casement
  const [selectedSlidingProfileId, setSelectedSlidingProfileId] = useState<string>(() => {
    const defaultSlide = profiles.find((p) => p.category === 'sliding' && p.isDefault);
    return defaultSlide?.id || profiles.find((p) => p.category === 'sliding')?.id || 'slide_std_42';
  });

  const [selectedCasementProfileId, setSelectedCasementProfileId] = useState<string>(() => {
    const defaultCase = profiles.find((p) => p.category === 'casement' && p.isDefault);
    return defaultCase?.id || profiles.find((p) => p.category === 'casement')?.id || 'case_std_60';
  });

  // Active Profile Objects
  const activeSlidingProfile = useMemo(() => {
    return (
      profiles.find((p) => p.id === selectedSlidingProfileId && p.category === 'sliding') ||
      profiles.find((p) => p.category === 'sliding') ||
      DEFAULT_PROFILES[0]
    );
  }, [profiles, selectedSlidingProfileId]);

  const activeCasementProfile = useMemo(() => {
    return (
      profiles.find((p) => p.id === selectedCasementProfileId && p.category === 'casement') ||
      profiles.find((p) => p.category === 'casement') ||
      DEFAULT_PROFILES[4]
    );
  }, [profiles, selectedCasementProfileId]);

  // -------------------------------------------------------------
  // SEPARATE BEADING PROFILES (बीडिंग अलग से सेव व चॉइस करें)
  // -------------------------------------------------------------
  const [beadingProfiles, setBeadingProfiles] = useState<BeadingProfileConfig[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_BEADING_PROFILES;
    try {
      const saved = localStorage.getItem('upvc_glass_calc_beading_profiles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_BEADING_PROFILES;
  });

  // Save beading profiles to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('upvc_glass_calc_beading_profiles', JSON.stringify(beadingProfiles));
    } catch (e) {}
  }, [beadingProfiles]);

  // Separate Beading Selection for Sliding & Casement
  const [selectedSlidingBeadingId, setSelectedSlidingBeadingId] = useState<string>(() => {
    return beadingProfiles.find((b) => b.isDefault)?.id || beadingProfiles[0]?.id || 'bead_std_20';
  });

  const [selectedCasementBeadingId, setSelectedCasementBeadingId] = useState<string>(() => {
    return beadingProfiles.find((b) => b.isDefault)?.id || beadingProfiles[0]?.id || 'bead_std_20';
  });

  const activeSlidingBeading = useMemo(() => {
    return (
      beadingProfiles.find((b) => b.id === selectedSlidingBeadingId) ||
      beadingProfiles[0] ||
      DEFAULT_BEADING_PROFILES[0]
    );
  }, [beadingProfiles, selectedSlidingBeadingId]);

  const activeCasementBeading = useMemo(() => {
    return (
      beadingProfiles.find((b) => b.id === selectedCasementBeadingId) ||
      beadingProfiles[0] ||
      DEFAULT_BEADING_PROFILES[0]
    );
  }, [beadingProfiles, selectedCasementBeadingId]);

  // -------------------------------------------------------------
  // 1. SLIDING MODE INPUTS
  // -------------------------------------------------------------
  const [slidingExactW, setSlidingExactW] = useState<number>(activeFrame?.width || 1200);
  const [slidingExactH, setSlidingExactH] = useState<number>(activeFrame?.height || 1200);
  const [slidingSystemType, setSlidingSystemType] = useState<SlidingSystemType>('slider_2t');
  const [slidingQty, setSlidingQty] = useState<number>(1);
  const [slidingGlassType, setSlidingGlassType] = useState<string>('5mm Clear Toughened');

  // Override / Live Parameters for Sliding
  const [slidingFrameHeight, setSlidingFrameHeight] = useState<number>(activeSlidingProfile.frameHeight);
  const [slidingSashOverlap, setSlidingSashOverlap] = useState<number>(activeSlidingProfile.sashOverlap);
  const [slidingInterlockGap, setSlidingInterlockGap] = useState<number>(activeSlidingProfile.interlockGap ?? 6);
  const [slidingBeadingH, setSlidingBeadingH] = useState<number>(activeSlidingBeading.beadingHeight);
  const [slidingBeadingMelting, setSlidingBeadingMelting] = useState<number>(activeSlidingBeading.beadingMeltingDeduction ?? 6);
  const [slidingGlassClearance, setSlidingGlassClearance] = useState<number>(activeSlidingBeading.glassClearance ?? 4);

  // Sync Sliding Frame Inputs when Frame Profile changes
  useEffect(() => {
    if (activeSlidingProfile) {
      setSlidingFrameHeight(activeSlidingProfile.frameHeight);
      setSlidingSashOverlap(activeSlidingProfile.sashOverlap);
      setSlidingInterlockGap(activeSlidingProfile.interlockGap ?? 6);
    }
  }, [activeSlidingProfile]);

  // Sync Sliding Beading when Beading Profile changes
  useEffect(() => {
    if (activeSlidingBeading) {
      setSlidingBeadingH(activeSlidingBeading.beadingHeight);
      setSlidingBeadingMelting(activeSlidingBeading.beadingMeltingDeduction ?? 6);
      setSlidingGlassClearance(activeSlidingBeading.glassClearance ?? 4);
    }
  }, [activeSlidingBeading]);

  // -------------------------------------------------------------
  // 2. CASEMENT MODE INPUTS
  // -------------------------------------------------------------
  const [casementExactW, setCasementExactW] = useState<number>(activeFrame?.width || 900);
  const [casementExactH, setCasementExactH] = useState<number>(activeFrame?.height || 1200);
  const [casementSystemType, setCasementSystemType] = useState<CasementSystemType>('casement_single');
  const [casementQty, setCasementQty] = useState<number>(1);
  const [casementGlassType, setCasementGlassType] = useState<string>('5mm Clear Toughened');

  // Override / Live Parameters for Casement
  const [casementFrameHeight, setCasementFrameHeight] = useState<number>(activeCasementProfile.frameHeight);
  const [casementSashOverlap, setCasementSashOverlap] = useState<number>(activeCasementProfile.sashOverlap);
  const [casementBeadingH, setCasementBeadingH] = useState<number>(activeCasementBeading.beadingHeight);
  const [casementBeadingMelting, setCasementBeadingMelting] = useState<number>(activeCasementProfile.beadingMeltingDeduction);
  const [casementGlassClearance, setCasementGlassClearance] = useState<number>(activeCasementProfile.glassClearance);

  // Sync Casement Frame Inputs when Frame Profile changes
  useEffect(() => {
    if (activeCasementProfile) {
      setCasementFrameHeight(activeCasementProfile.frameHeight);
      setCasementSashOverlap(activeCasementProfile.sashOverlap);
    }
  }, [activeCasementProfile]);

  // Sync Casement Beading when Beading Profile changes
  useEffect(() => {
    if (activeCasementBeading) {
      setCasementBeadingH(activeCasementBeading.beadingHeight);
      setCasementBeadingMelting(activeCasementBeading.beadingMeltingDeduction ?? 6);
      setCasementGlassClearance(activeCasementBeading.glassClearance ?? 4);
    }
  }, [activeCasementBeading]);

  // -------------------------------------------------------------
  // 3. CUSTOM MULLION MODE INPUTS
  // -------------------------------------------------------------
  const [mullionExactW, setMullionExactW] = useState<number>(activeFrame?.width || 1500);
  const [mullionExactH, setMullionExactH] = useState<number>(activeFrame?.height || 2100);
  const [mullionWidthProfile, setMullionWidthProfile] = useState<number>(60);
  const [mullionFrameHeight, setMullionFrameHeight] = useState<number>(60);
  const [mullionBeadingH, setMullionBeadingH] = useState<number>(20);
  const [mullionGlassType, setMullionGlassType] = useState<string>('5mm Clear Toughened');

  const [customTemplate, setCustomTemplate] = useState<
    'top_transom_slider' | 'top_transom_casement' | 'bay_3_panel' | 'grid_4_panel' | 'custom'
  >('top_transom_slider');

  const [sections, setSections] = useState<
    {
      id: string;
      name: string;
      width: number;
      height: number;
      type: 'fixed' | 'slider_2t' | 'casement_single' | 'casement_french';
      sashQty: number;
    }[]
  >([
    {
      id: 'sec-1',
      name: 'ऊपर फिक्स वेन्टिलेटर / टॉप लाइट (Top Transom)',
      width: 1500,
      height: 500,
      type: 'fixed',
      sashQty: 0,
    },
    {
      id: 'sec-2',
      name: 'नीचे 2-ट्रैक स्लाइडिंग खिड़की (Bottom 2T Slider)',
      width: 1500,
      height: 1540,
      type: 'slider_2t',
      sashQty: 2,
    },
  ]);

  // Handle template selection in custom mullion mode
  const handleSelectTemplate = (
    tpl: 'top_transom_slider' | 'top_transom_casement' | 'bay_3_panel' | 'grid_4_panel' | 'custom'
  ) => {
    setCustomTemplate(tpl);
    const w = mullionExactW;
    const h = mullionExactH;
    const mw = mullionWidthProfile;

    if (tpl === 'top_transom_slider') {
      const transomH = 500;
      const bottomH = Math.max(200, h - transomH - mw);
      setSections([
        {
          id: 'sec-1',
          name: 'ऊपर फिक्स वेन्टिलेटर (Top Transom Fixed)',
          width: w,
          height: transomH,
          type: 'fixed',
          sashQty: 0,
        },
        {
          id: 'sec-2',
          name: 'नीचे 2-ट्रैक स्लाइडिंग (Bottom 2T Slider)',
          width: w,
          height: bottomH,
          type: 'slider_2t',
          sashQty: 2,
        },
      ]);
    } else if (tpl === 'top_transom_casement') {
      const transomH = 500;
      const bottomH = Math.max(200, h - transomH - mw);
      setSections([
        {
          id: 'sec-1',
          name: 'ऊपर फिक्स वेन्टिलेटर (Top Transom Fixed)',
          width: w,
          height: transomH,
          type: 'fixed',
          sashQty: 0,
        },
        {
          id: 'sec-2',
          name: 'नीचे 2-पल्ला फ्रेंच कासमेंट (Bottom French Casement)',
          width: w,
          height: bottomH,
          type: 'casement_french',
          sashQty: 2,
        },
      ]);
    } else if (tpl === 'bay_3_panel') {
      const bayW = Math.round((w - 2 * mw) / 3);
      setSections([
        {
          id: 'sec-1',
          name: 'बायाँ फिक्स (Left Fixed Light)',
          width: bayW,
          height: h,
          type: 'fixed',
          sashQty: 0,
        },
        {
          id: 'sec-2',
          name: 'बीच में कासमेंट / ओपन (Center Opening Sash)',
          width: bayW,
          height: h,
          type: 'casement_single',
          sashQty: 1,
        },
        {
          id: 'sec-3',
          name: 'दायाँ फिक्स (Right Fixed Light)',
          width: w - 2 * bayW - 2 * mw,
          height: h,
          type: 'fixed',
          sashQty: 0,
        },
      ]);
    } else if (tpl === 'grid_4_panel') {
      const halfW = Math.round((w - mw) / 2);
      const halfH = Math.round((h - mw) / 2);
      setSections([
        { id: 'sec-1', name: 'ऊपर बायाँ फिक्स (Top Left)', width: halfW, height: halfH, type: 'fixed', sashQty: 0 },
        { id: 'sec-2', name: 'ऊपर दायाँ फिक्स (Top Right)', width: w - halfW - mw, height: halfH, type: 'fixed', sashQty: 0 },
        { id: 'sec-3', name: 'नीचे बायाँ कासमेंट (Bottom Left)', width: halfW, height: h - halfH - mw, type: 'casement_single', sashQty: 1 },
        { id: 'sec-4', name: 'नीचे दायाँ कासमेंट (Bottom Right)', width: w - halfW - mw, height: h - halfH - mw, type: 'casement_single', sashQty: 1 },
      ]);
    }
  };

  // Import active CAD canvas frame dimensions
  const handleImportCAD = () => {
    if (activeFrame) {
      const fW = Math.round(activeFrame.width);
      const fH = Math.round(activeFrame.height);
      if (activeFrame.series?.startsWith('sliding')) {
        setMode('sliding');
        setSlidingExactW(fW);
        setSlidingExactH(fH);
      } else {
        setMode('casement');
        setCasementExactW(fW);
        setCasementExactH(fH);
      }
      setMullionExactW(fW);
      setMullionExactH(fH);
      setCopiedToast('CAD Canvas से वर्तमान विंडो साइज लोड हो गया!');
      setTimeout(() => setCopiedToast(null), 3000);
    }
  };

  // -------------------------------------------------------------
  // SLIDING CALCULATIONS (Formulas & live deduction steps)
  // -------------------------------------------------------------
  const slidingCalculations = useMemo(() => {
    const frameCutW = slidingExactW + (activeSlidingProfile.frameWeldingAllowance || 6);
    const frameCutH = slidingExactH + (activeSlidingProfile.frameWeldingAllowance || 6);

    const clearW = frameCutW - 2 * slidingFrameHeight;
    const clearH = frameCutH - 2 * slidingFrameHeight;

    let sashCutW = 0;
    let sashCutH = 0;
    let sashQtyPerWindow = 0;
    let sashFormulaDescW = '';
    let sashFormulaDescH = '';

    if (slidingSystemType === 'slider_2t') {
      sashQtyPerWindow = 2;
      sashCutW = Math.round((clearW + slidingSashOverlap + slidingInterlockGap) / 2);
      sashCutH = Math.round(clearH + slidingSashOverlap);
      sashFormulaDescW = `(${frameCutW} - (2 × ${slidingFrameHeight}) + ${slidingSashOverlap} [ओवरलैप] + ${slidingInterlockGap} [गैप]) ÷ 2 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${slidingFrameHeight}) + ${slidingSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else if (slidingSystemType === 'slider_3t') {
      sashQtyPerWindow = 3;
      sashCutW = Math.round((clearW + 2 * slidingSashOverlap + 2 * slidingInterlockGap) / 3);
      sashCutH = Math.round(clearH + slidingSashOverlap);
      sashFormulaDescW = `(${frameCutW} - (2 × ${slidingFrameHeight}) + ${2 * slidingSashOverlap} [2 ओवरलैप] + ${2 * slidingInterlockGap} [2 गैप]) ÷ 3 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${slidingFrameHeight}) + ${slidingSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else if (slidingSystemType === 'slider_4panel_center') {
      sashQtyPerWindow = 4;
      sashCutW = Math.round((clearW + 2 * slidingSashOverlap + slidingInterlockGap) / 4);
      sashCutH = Math.round(clearH + slidingSashOverlap);
      sashFormulaDescW = `(${frameCutW} - (2 × ${slidingFrameHeight}) + ${2 * slidingSashOverlap} [ओवरलैप] + ${slidingInterlockGap} [सेंटर लॉक गैप]) ÷ 4 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${slidingFrameHeight}) + ${slidingSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else {
      // 4-Track (4 separate tracks)
      sashQtyPerWindow = 4;
      sashCutW = Math.round((clearW + 3 * slidingSashOverlap + 3 * slidingInterlockGap) / 4);
      sashCutH = Math.round(clearH + slidingSashOverlap);
      sashFormulaDescW = `(${frameCutW} - (2 × ${slidingFrameHeight}) + ${3 * slidingSashOverlap} [3 ओवरलैप] + ${3 * slidingInterlockGap} [3 गैप]) ÷ 4 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${slidingFrameHeight}) + ${slidingSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    }

    const beadingCutW = Math.round(sashCutW - 2 * slidingBeadingH - slidingBeadingMelting);
    const beadingCutH = Math.round(sashCutH - 2 * slidingBeadingH - slidingBeadingMelting);
    const beadingFormulaDescW = `${sashCutW} [सैश] - (2 × ${slidingBeadingH}) - ${slidingBeadingMelting} [मेल्टिंग] = ${beadingCutW} mm`;
    const beadingFormulaDescH = `${sashCutH} [सैश] - (2 × ${slidingBeadingH}) - ${slidingBeadingMelting} [मेल्टिंग] = ${beadingCutH} mm`;

    const glassCutW = Math.max(10, beadingCutW - slidingGlassClearance);
    const glassCutH = Math.max(10, beadingCutH - slidingGlassClearance);
    const glassFormulaDescW = `${beadingCutW} [बीडिंग] - ${slidingGlassClearance} mm [क्लीयरेंस] = ${glassCutW} mm`;
    const glassFormulaDescH = `${beadingCutH} [बीडिंग] - ${slidingGlassClearance} mm [क्लीयरेंस] = ${glassCutH} mm`;

    const singleGlassSqFt = Number(((glassCutW * glassCutH) / 92903.04).toFixed(2));
    const totalGlassPanes = sashQtyPerWindow * slidingQty;
    const totalGlassSqFt = Number((singleGlassSqFt * totalGlassPanes).toFixed(2));

    return {
      frameCutW,
      frameCutH,
      clearW,
      clearH,
      sashCutW,
      sashCutH,
      sashQtyPerWindow,
      sashFormulaDescW,
      sashFormulaDescH,
      beadingCutW,
      beadingCutH,
      beadingFormulaDescW,
      beadingFormulaDescH,
      glassCutW,
      glassCutH,
      glassFormulaDescW,
      glassFormulaDescH,
      singleGlassSqFt,
      totalGlassPanes,
      totalGlassSqFt,
    };
  }, [
    slidingExactW,
    slidingExactH,
    slidingSystemType,
    slidingQty,
    slidingFrameHeight,
    slidingSashOverlap,
    slidingInterlockGap,
    slidingBeadingH,
    slidingBeadingMelting,
    slidingGlassClearance,
    activeSlidingProfile.frameWeldingAllowance,
  ]);

  // -------------------------------------------------------------
  // CASEMENT CALCULATIONS (Formulas & live deduction steps)
  // -------------------------------------------------------------
  const casementCalculations = useMemo(() => {
    const frameCutW = casementExactW + (activeCasementProfile.frameWeldingAllowance || 6);
    const frameCutH = casementExactH + (activeCasementProfile.frameWeldingAllowance || 6);

    const clearW = frameCutW - 2 * casementFrameHeight;
    const clearH = frameCutH - 2 * casementFrameHeight;

    let sashCutW = 0;
    let sashCutH = 0;
    let sashQtyPerWindow = 0;
    let sashFormulaDescW = '';
    let sashFormulaDescH = '';

    if (casementSystemType === 'casement_single') {
      sashQtyPerWindow = 1;
      sashCutW = Math.round(clearW + casementSashOverlap);
      sashCutH = Math.round(clearH + casementSashOverlap);
      sashFormulaDescW = `${frameCutW} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप] = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else if (casementSystemType === 'casement_french') {
      sashQtyPerWindow = 2;
      sashCutW = Math.round((clearW + casementSashOverlap) / 2);
      sashCutH = Math.round(clearH + casementSashOverlap);
      sashFormulaDescW = `(${frameCutW} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप]) ÷ 2 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else if (casementSystemType === 'casement_tophung') {
      sashQtyPerWindow = 1;
      sashCutW = Math.round(clearW + casementSashOverlap);
      sashCutH = Math.round(clearH + casementSashOverlap);
      sashFormulaDescW = `${frameCutW} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप] = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${casementFrameHeight}) + ${casementSashOverlap} [ओवरलैप] = ${sashCutH} mm`;
    } else {
      // Fixed light (No sash)
      sashQtyPerWindow = 0;
      sashCutW = 0;
      sashCutH = 0;
      sashFormulaDescW = 'कोई सैश नहीं (सीधा फ्रेम में ग्लास)';
      sashFormulaDescH = 'कोई सैश नहीं';
    }

    let beadingCutW = 0;
    let beadingCutH = 0;
    let beadingFormulaDescW = '';
    let beadingFormulaDescH = '';

    if (casementSystemType === 'fixed') {
      beadingCutW = Math.round(clearW - 2 * casementBeadingH - casementBeadingMelting);
      beadingCutH = Math.round(clearH - 2 * casementBeadingH - casementBeadingMelting);
      beadingFormulaDescW = `${clearW} (क्लीयर ओपनिंग) - (2 × ${casementBeadingH}) - ${casementBeadingMelting} [मेल्टिंग] = ${beadingCutW} mm`;
      beadingFormulaDescH = `${clearH} (क्लीयर ओपनिंग) - (2 × ${casementBeadingH}) - ${casementBeadingMelting} [मेल्टिंग] = ${beadingCutH} mm`;
    } else {
      beadingCutW = Math.round(sashCutW - 2 * casementBeadingH - casementBeadingMelting);
      beadingCutH = Math.round(sashCutH - 2 * casementBeadingH - casementBeadingMelting);
      beadingFormulaDescW = `${sashCutW} [सैश] - (2 × ${casementBeadingH}) - ${casementBeadingMelting} [मेल्टिंग] = ${beadingCutW} mm`;
      beadingFormulaDescH = `${sashCutH} [सैश] - (2 × ${casementBeadingH}) - ${casementBeadingMelting} [मेल्टिंग] = ${beadingCutH} mm`;
    }

    const glassCutW = Math.max(10, beadingCutW - casementGlassClearance);
    const glassCutH = Math.max(10, beadingCutH - casementGlassClearance);
    const glassFormulaDescW = `${beadingCutW} [बीडिंग] - ${casementGlassClearance} mm [क्लीयरेंस] = ${glassCutW} mm`;
    const glassFormulaDescH = `${beadingCutH} [बीडिंग] - ${casementGlassClearance} mm [क्लीयरेंस] = ${glassCutH} mm`;

    const singleGlassSqFt = Number(((glassCutW * glassCutH) / 92903.04).toFixed(2));
    const totalGlassPanes = (sashQtyPerWindow || 1) * casementQty;
    const totalGlassSqFt = Number((singleGlassSqFt * totalGlassPanes).toFixed(2));

    return {
      frameCutW,
      frameCutH,
      clearW,
      clearH,
      sashCutW,
      sashCutH,
      sashQtyPerWindow,
      sashFormulaDescW,
      sashFormulaDescH,
      beadingCutW,
      beadingCutH,
      beadingFormulaDescW,
      beadingFormulaDescH,
      glassCutW,
      glassCutH,
      glassFormulaDescW,
      glassFormulaDescH,
      singleGlassSqFt,
      totalGlassPanes,
      totalGlassSqFt,
    };
  }, [
    casementExactW,
    casementExactH,
    casementSystemType,
    casementQty,
    casementFrameHeight,
    casementSashOverlap,
    casementBeadingH,
    casementBeadingMelting,
    casementGlassClearance,
    activeCasementProfile.frameWeldingAllowance,
  ]);

  // -------------------------------------------------------------
  // CUSTOM MULLION CALCULATIONS
  // -------------------------------------------------------------
  const customMullionCalculations = useMemo(() => {
    const frameCutW = mullionExactW + 6;
    const frameCutH = mullionExactH + 6;

    const computedSections = sections.map((sec) => {
      const pocketW = sec.width;
      const pocketH = sec.height;

      let secSashW = 0;
      let secSashH = 0;
      let secSashQty = 0;
      let secBeadingW = 0;
      let secBeadingH = 0;
      let secGlassW = 0;
      let secGlassH = 0;

      if (sec.type === 'slider_2t') {
        secSashQty = 2;
        secSashW = Math.round((pocketW + 16 + 6) / 2);
        secSashH = Math.round(pocketH + 16);
        secBeadingW = Math.round(secSashW - 2 * mullionBeadingH - 6);
        secBeadingH = Math.round(secSashH - 2 * mullionBeadingH - 6);
        secGlassW = Math.max(10, secBeadingW - 4);
        secGlassH = Math.max(10, secBeadingH - 4);
      } else if (sec.type === 'casement_single') {
        secSashQty = 1;
        secSashW = Math.round(pocketW + 16);
        secSashH = Math.round(pocketH + 16);
        secBeadingW = Math.round(secSashW - 2 * mullionBeadingH - 6);
        secBeadingH = Math.round(secSashH - 2 * mullionBeadingH - 6);
        secGlassW = Math.max(10, secBeadingW - 4);
        secGlassH = Math.max(10, secBeadingH - 4);
      } else if (sec.type === 'casement_french') {
        secSashQty = 2;
        secSashW = Math.round((pocketW + 16) / 2);
        secSashH = Math.round(pocketH + 16);
        secBeadingW = Math.round(secSashW - 2 * mullionBeadingH - 6);
        secBeadingH = Math.round(secSashH - 2 * mullionBeadingH - 6);
        secGlassW = Math.max(10, secBeadingW - 4);
        secGlassH = Math.max(10, secBeadingH - 4);
      } else {
        // Fixed glass in pocket
        secSashQty = 0;
        secSashW = 0;
        secSashH = 0;
        secBeadingW = Math.round(pocketW - 2 * mullionBeadingH - 6);
        secBeadingH = Math.round(pocketH - 2 * mullionBeadingH - 6);
        secGlassW = Math.max(10, secBeadingW - 4);
        secGlassH = Math.max(10, secBeadingH - 4);
      }

      const glassSqFt = Number(((secGlassW * secGlassH) / 92903.04).toFixed(2));
      const totalPanesInSec = secSashQty || 1;
      const totalSecSqFt = Number((glassSqFt * totalPanesInSec).toFixed(2));

      return {
        ...sec,
        secSashW,
        secSashH,
        secSashQty,
        secBeadingW,
        secBeadingH,
        secGlassW,
        secGlassH,
        glassSqFt,
        totalPanesInSec,
        totalSecSqFt,
      };
    });

    const totalAssemblyGlassSqFt = computedSections.reduce((sum, s) => sum + s.totalSecSqFt, 0);
    const totalPanesCount = computedSections.reduce((sum, s) => sum + s.totalPanesInSec, 0);

    return {
      frameCutW,
      frameCutH,
      computedSections,
      totalAssemblyGlassSqFt: Number(totalAssemblyGlassSqFt.toFixed(2)),
      totalPanesCount,
    };
  }, [mullionExactW, mullionExactH, mullionWidthProfile, mullionBeadingH, sections]);

  // Copy WhatsApp Glass Order Slip text
  const handleCopyWhatsAppSlip = () => {
    let text = `*--- uPVC GLASS & CUTTING WORKSHOP SLIP ---*\n`;
    text += `कंपनी: ${project?.clientName || 'uPVC Fabrication Workshop'}\n`;
    text += `तारीख: ${new Date().toLocaleDateString('en-IN')}\n\n`;

    if (mode === 'sliding') {
      text += `*1. स्लाइडिंग विंडो विवरण:*\n`;
      text += `• फ़्रेम सीरीज़: ${activeSlidingProfile.name} (Fh: ${slidingFrameHeight}mm, सैश साइड: ${activeSlidingProfile.sashFaceWidth || 60}mm)\n`;
      text += `• बीडिंग प्रोफाइल: ${activeSlidingBeading?.name || 'कस्टम बीडिंग'} (Bh: ${slidingBeadingH}mm)\n`;
      text += `• एग्जैक्ट साइज़: ${slidingExactW} × ${slidingExactH} mm\n`;
      text += `• प्रकार: ${
        slidingSystemType === 'slider_2t'
          ? '2-Track (2 पल्ले)'
          : slidingSystemType === 'slider_3t'
          ? '3-Track (3 पल्ले)'
          : slidingSystemType === 'slider_4panel_center'
          ? '4-Panel FSSF Center Lock'
          : '4-Track (4 पल्ले)'
      }\n`;
      text += `• मात्रा: ${slidingQty} नग\n\n`;

      text += `*2. फैक्ट्री प्रोफाइल कटिंग साइज़:*\n`;
      text += `• आउटर फ्रेम कटिंग (+6mm): ${slidingCalculations.frameCutW} × ${slidingCalculations.frameCutH} mm (45° माइटर)\n`;
      text += `• सैश कटिंग: ${slidingCalculations.sashCutW} × ${slidingCalculations.sashCutH} mm (${
        slidingCalculations.sashQtyPerWindow * slidingQty
      } पल्ले)\n`;
      text += `• बीडिंग कटिंग (-6mm): ${slidingCalculations.beadingCutW} × ${slidingCalculations.beadingCutH} mm (Bh: ${slidingBeadingH}mm)\n\n`;

      text += `*3. ग्लास प्लांट आर्डर (कांच साइज़ -4mm):*\n`;
      text += `• ग्लास टाइप: ${slidingGlassType}\n`;
      text += `• ग्लास साइज़: *${slidingCalculations.glassCutW} × ${slidingCalculations.glassCutH} mm*\n`;
      text += `• कुल ग्लास पीस: *${slidingCalculations.totalGlassPanes} नग*\n`;
      text += `• कुल एरिया: *${slidingCalculations.totalGlassSqFt} Sq.Ft*\n`;
    } else if (mode === 'casement') {
      text += `*1. कासमेंट विंडो / डोर विवरण:*\n`;
      text += `• फ़्रेम सीरीज़: ${activeCasementProfile.name} (Fh: ${casementFrameHeight}mm, सैश साइड: ${activeCasementProfile.sashFaceWidth || 75}mm)\n`;
      text += `• बीडिंग प्रोफाइल: ${activeCasementBeading?.name || 'कस्टम बीडिंग'} (Bh: ${casementBeadingH}mm)\n`;
      text += `• एग्जैक्ट साइज़: ${casementExactW} × ${casementExactH} mm\n`;
      text += `• प्रकार: ${
        casementSystemType === 'casement_single'
          ? 'सिंगल ओपनिंग कासमेंट (1 Leaf)'
          : casementSystemType === 'casement_french'
          ? 'डबल पल्ला फ्रेंच (2 Leaf)'
          : casementSystemType === 'casement_tophung'
          ? 'टॉप हंग वेंटिलेटर'
          : 'फिक्स ग्लास फ्रेम'
      }\n`;
      text += `• मात्रा: ${casementQty} नग\n\n`;

      text += `*2. फैक्ट्री प्रोफाइल कटिंग साइज़:*\n`;
      text += `• आउटर फ्रेम कटिंग (+6mm): ${casementCalculations.frameCutW} × ${casementCalculations.frameCutH} mm\n`;
      if (casementCalculations.sashQtyPerWindow > 0) {
        text += `• सैश कटिंग: ${casementCalculations.sashCutW} × ${casementCalculations.sashCutH} mm (${
          casementCalculations.sashQtyPerWindow * casementQty
        } पल्ले)\n`;
      }
      text += `• बीडिंग कटिंग (-6mm): ${casementCalculations.beadingCutW} × ${casementCalculations.beadingCutH} mm (Bh: ${casementBeadingH}mm)\n\n`;

      text += `*3. ग्लास प्लांट आर्डर (कांच साइज़ -4mm):*\n`;
      text += `• ग्लास टाइप: ${casementGlassType}\n`;
      text += `• ग्लास साइज़: *${casementCalculations.glassCutW} × ${casementCalculations.glassCutH} mm*\n`;
      text += `• कुल ग्लास पीस: *${casementCalculations.totalGlassPanes} नग*\n`;
      text += `• कुल एरिया: *${casementCalculations.totalGlassSqFt} Sq.Ft*\n`;
    } else {
      text += `*1. मुलियन / कंपोजिट डिज़ाइन विवरण:*\n`;
      text += `• कुल साइज़: ${mullionExactW} × ${mullionExactH} mm\n`;
      text += `• फ्रेम कटिंग (+6mm): ${customMullionCalculations.frameCutW} × ${customMullionCalculations.frameCutH} mm\n`;
      text += `• मुलियन प्रोफाइल: ${mullionWidthProfile} mm\n\n`;

      text += `*2. सेक्शन-वाइज ग्लास आर्डर पर्ची (-4mm):*\n`;
      customMullionCalculations.computedSections.forEach((sec, i) => {
        text += `\n[सेक्शन ${i + 1}] ${sec.name}:\n`;
        text += `• ग्लास साइज़: *${sec.secGlassW} × ${sec.secGlassH} mm*\n`;
        text += `• ग्लास पीस: ${sec.totalPanesInSec} नग | एरिया: ${sec.totalSecSqFt} Sq.Ft\n`;
      });
      text += `\n-----------------------------------\n`;
      text += `• कुल ग्लास पीस: *${customMullionCalculations.totalPanesCount} नग*\n`;
      text += `• कुल ग्लास एरिया: *${customMullionCalculations.totalAssemblyGlassSqFt} Sq.Ft*\n`;
    }

    text += `\n(फार्मूला: फ्रेम +6mm → सैश -2×Fh +ओवरलैप → बीडिंग -2×Bh -6mm → ग्लास -4mm)`;

    navigator.clipboard.writeText(text);
    setCopiedToast('व्हाट्सएप ग्लास आर्डर पर्ची कॉपी हो गई!');
    setTimeout(() => setCopiedToast(null), 3000);
  };

  // -------------------------------------------------------------
  // SETTINGS FORM STATE (Add/Edit profile)
  // -------------------------------------------------------------
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [isAddingNewProfile, setIsAddingNewProfile] = useState<boolean>(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [formProfileName, setFormProfileName] = useState<string>('');
  const [formFrameHeight, setFormFrameHeight] = useState<number>(42);
  const [formFrameWelding, setFormFrameWelding] = useState<number>(6);
  const [formSashFaceWidth, setFormSashFaceWidth] = useState<number>(60);
  const [formSashOverlap, setFormSashOverlap] = useState<number>(16);
  const [formInterlockGap, setFormInterlockGap] = useState<number>(6);
  const [formBeadingHeight, setFormBeadingHeight] = useState<number>(20);
  const [formBeadingMelting, setFormBeadingMelting] = useState<number>(6);
  const [formGlassClearance, setFormGlassClearance] = useState<number>(4);

  const handleStartAddProfile = (cat: 'sliding' | 'casement') => {
    setIsAddingNewProfile(true);
    setEditingProfileId(null);
    setSettingsCategory(cat);
    setShowAdvancedSettings(false);
    if (cat === 'sliding') {
      setFormProfileName('Custom Sliding 42mm');
      setFormFrameHeight(42);
      setFormSashFaceWidth(60);
      setFormBeadingHeight(20);
      setFormFrameWelding(6);
      setFormSashOverlap(16);
      setFormInterlockGap(6);
      setFormBeadingMelting(6);
      setFormGlassClearance(4);
    } else {
      setFormProfileName('Custom Casement 60mm');
      setFormFrameHeight(60);
      setFormSashFaceWidth(75);
      setFormBeadingHeight(20);
      setFormFrameWelding(6);
      setFormSashOverlap(16);
      setFormInterlockGap(0);
      setFormBeadingMelting(6);
      setFormGlassClearance(4);
    }
  };

  const handleStartEditProfile = (p: ProfileDeductionConfig) => {
    setEditingProfileId(p.id);
    setIsAddingNewProfile(false);
    setSettingsCategory(p.category);
    setShowAdvancedSettings(false);
    setFormProfileName(p.name);
    setFormFrameHeight(p.frameHeight);
    setFormSashFaceWidth(p.sashFaceWidth || (p.category === 'sliding' ? 60 : 75));
    setFormBeadingHeight(p.beadingHeight);
    setFormFrameWelding(p.frameWeldingAllowance || 6);
    setFormSashOverlap(p.sashOverlap || 16);
    setFormInterlockGap(p.interlockGap ?? (p.category === 'sliding' ? 6 : 0));
    setFormBeadingMelting(p.beadingMeltingDeduction || 6);
    setFormGlassClearance(p.glassClearance || 4);
  };

  const handleSaveProfile = () => {
    if (!formProfileName.trim()) {
      alert('कृपया प्रोफ़ाइल का नाम दर्ज करें!');
      return;
    }

    if (isAddingNewProfile) {
      const newP: ProfileDeductionConfig = {
        id: `profile_${Date.now()}`,
        name: formProfileName.trim(),
        category: settingsCategory,
        frameHeight: Math.max(10, formFrameHeight),
        frameWeldingAllowance: Math.max(0, formFrameWelding || 6),
        sashFaceWidth: Math.max(10, formSashFaceWidth || (settingsCategory === 'sliding' ? 60 : 75)),
        sashOverlap: Math.max(0, formSashOverlap || 16),
        interlockGap: settingsCategory === 'sliding' ? Math.max(0, formInterlockGap || 6) : 0,
        beadingHeight: Math.max(5, formBeadingHeight || 20),
        beadingMeltingDeduction: Math.max(0, formBeadingMelting || 6),
        glassClearance: Math.max(0, formGlassClearance || 4),
      };
      setProfiles((prev) => [...prev, newP]);
      if (settingsCategory === 'sliding') {
        setSelectedSlidingProfileId(newP.id);
      } else {
        setSelectedCasementProfileId(newP.id);
      }
      setIsAddingNewProfile(false);
      setCopiedToast(`नया प्रोफ़ाइल "${newP.name}" सेव हो गया!`);
      setTimeout(() => setCopiedToast(null), 3000);
    } else if (editingProfileId) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === editingProfileId
            ? {
                ...p,
                name: formProfileName.trim(),
                frameHeight: Math.max(10, formFrameHeight),
                frameWeldingAllowance: Math.max(0, formFrameWelding || 6),
                sashFaceWidth: Math.max(10, formSashFaceWidth || (p.category === 'sliding' ? 60 : 75)),
                sashOverlap: Math.max(0, formSashOverlap || 16),
                interlockGap: p.category === 'sliding' ? Math.max(0, formInterlockGap || 6) : 0,
                beadingHeight: Math.max(5, formBeadingHeight || 20),
                beadingMeltingDeduction: Math.max(0, formBeadingMelting || 6),
                glassClearance: Math.max(0, formGlassClearance || 4),
              }
            : p
        )
      );
      setEditingProfileId(null);
      setCopiedToast(`प्रोफ़ाइल विवरण अपडेट हो गया!`);
      setTimeout(() => setCopiedToast(null), 3000);
    }
  };

  const handleDeleteProfile = (id: string) => {
    if (confirm('क्या आप इस प्रोफ़ाइल को हटाना चाहते हैं?')) {
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      if (editingProfileId === id) setEditingProfileId(null);
    }
  };

  // -------------------------------------------------------------
  // BEADING SETTINGS FORM STATE (Add/Edit beading separately)
  // -------------------------------------------------------------
  const [editingBeadingId, setEditingBeadingId] = useState<string | null>(null);
  const [isAddingNewBeading, setIsAddingNewBeading] = useState<boolean>(false);
  const [formBeadingName, setFormBeadingName] = useState<string>('');
  const [formBeadingHeightInput, setFormBeadingHeightInput] = useState<number>(20);

  const handleStartAddBeading = () => {
    setIsAddingNewBeading(true);
    setEditingBeadingId(null);
    setFormBeadingName('20mm स्टैंडर्ड सिंगल ग्लास बीडिंग');
    setFormBeadingHeightInput(20);
  };

  const handleStartEditBeading = (b: BeadingProfileConfig) => {
    setEditingBeadingId(b.id);
    setIsAddingNewBeading(false);
    setFormBeadingName(b.name);
    setFormBeadingHeightInput(b.beadingHeight);
  };

  const handleSaveBeading = () => {
    if (!formBeadingName.trim()) {
      alert('कृपया बीडिंग का नाम दर्ज करें!');
      return;
    }
    const bh = Math.max(4, formBeadingHeightInput || 20);

    if (isAddingNewBeading) {
      const newB: BeadingProfileConfig = {
        id: `bead_${Date.now()}`,
        name: formBeadingName.trim(),
        beadingHeight: bh,
        beadingMeltingDeduction: 6,
        glassClearance: 4,
      };
      setBeadingProfiles((prev) => [...prev, newB]);
      if (mode === 'sliding') {
        setSelectedSlidingBeadingId(newB.id);
        setSlidingBeadingH(newB.beadingHeight);
      } else {
        setSelectedCasementBeadingId(newB.id);
        setCasementBeadingH(newB.beadingHeight);
      }
      setIsAddingNewBeading(false);
      setCopiedToast(`नया बीडिंग प्रोफाइल "${newB.name}" सेव हो गया!`);
      setTimeout(() => setCopiedToast(null), 3000);
    } else if (editingBeadingId) {
      setBeadingProfiles((prev) =>
        prev.map((b) =>
          b.id === editingBeadingId
            ? { ...b, name: formBeadingName.trim(), beadingHeight: bh }
            : b
        )
      );
      if (selectedSlidingBeadingId === editingBeadingId) {
        setSlidingBeadingH(bh);
      }
      if (selectedCasementBeadingId === editingBeadingId) {
        setCasementBeadingH(bh);
      }
      setEditingBeadingId(null);
      setCopiedToast(`बीडिंग प्रोफाइल अपडेट हो गया!`);
      setTimeout(() => setCopiedToast(null), 3000);
    }
  };

  const handleDeleteBeading = (id: string) => {
    if (confirm('क्या आप इस बीडिंग प्रोफाइल को हटाना चाहते हैं?')) {
      setBeadingProfiles((prev) => prev.filter((b) => b.id !== id));
      if (editingBeadingId === id) setEditingBeadingId(null);
    }
  };

  const handleResetDefaultBeading = () => {
    if (confirm('क्या आप सभी बीडिंग प्रोफाइल को फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करना चाहते हैं?')) {
      setBeadingProfiles(DEFAULT_BEADING_PROFILES);
      setSelectedSlidingBeadingId('bead_std_20');
      setSelectedCasementBeadingId('bead_std_20');
      setEditingBeadingId(null);
      setIsAddingNewBeading(false);
    }
  };

  const handleResetDefaultProfiles = () => {
    if (confirm('क्या आप सभी प्रोफ़ाइल सेटिंग्स को फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करना चाहते हैं?')) {
      setProfiles(DEFAULT_PROFILES);
      setSelectedSlidingProfileId('slide_std_42');
      setSelectedCasementProfileId('case_std_60');
      setEditingProfileId(null);
      setIsAddingNewProfile(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-6xl h-full sm:h-auto sm:max-h-[96vh] rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border border-slate-200 flex flex-col overflow-hidden">
        {/* ------------------------------------------------------------- */}
        {/* HEADER BAR */}
        {/* ------------------------------------------------------------- */}
        <div className="px-3 sm:px-5 py-3 sm:py-3.5 bg-linear-to-r from-blue-700 via-indigo-700 to-slate-800 text-white flex items-center justify-between shadow-md shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 flex items-center justify-center text-amber-300 shadow-inner shrink-0">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-base font-black tracking-wide truncate">
                  ग्लास और कटिंग साइज़ कैलकुलेटर
                </h2>
                <span className="hidden xs:inline px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shrink-0">
                  4-Step Live Engine
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-blue-100 truncate">
                फ्रेम (+6mm) → सैश ओवरलैप (+16mm/+6mm) → बीडिंग मेल्टिंग (-6mm) → ग्लास (-4mm)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* SETTINGS BUTTON (sting butun) */}
            <button
              onClick={() => {
                setSettingsCategory(mode === 'casement' ? 'casement' : 'sliding');
                setShowSettingsModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black transition shadow-xs cursor-pointer active:scale-95"
              title="प्रोफ़ाइल, फ्रेम, सैश और बीडिंग की सेटिंग्स (Profile & Deduction Settings)"
            >
              <Settings className="w-3.5 h-3.5 text-slate-900" />
              <span>सेटिंग्स (Settings)</span>
            </button>

            {activeFrame && (
              <button
                onClick={handleImportCAD}
                className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                title="वर्तमान CAD कैनवास से साइज लोड करें"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Import CAD</span>
              </button>
            )}

            <button
              onClick={handleCopyWhatsAppSlip}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer border border-white/20"
              title="कांच आर्डर पर्ची कॉपी करें"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Copy Slip</span>
            </button>

            <button
              onClick={() => window.print()}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer border border-white/20"
              title="वर्कशॉप पर्ची प्रिंट करें"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* TOAST ALERT */}
        {/* ------------------------------------------------------------- */}
        {copiedToast && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-between shadow-inner shrink-0">
            <span className="flex items-center gap-2">
              <Check className="w-4 h-4" />
              {copiedToast}
            </span>
            <button onClick={() => setCopiedToast(null)} className="text-white/80 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 3 DISTINCT OPTIONS / TABS: SLIDING, CASEMENT, CUSTOM MULLION  */}
        {/* ------------------------------------------------------------- */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-2 sm:px-5 pt-2 sm:pt-2.5 overflow-x-auto shrink-0 gap-1.5 sm:gap-2">
          {/* TAB 1: SLIDING */}
          <button
            onClick={() => setMode('sliding')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
              mode === 'sliding'
                ? 'bg-white border-blue-600 text-blue-700 shadow-xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Sliders className="w-4 h-4 text-blue-600" />
            <span>1. स्लाइडिंग सिस्टम (Sliding Windows & Doors)</span>
          </button>

          {/* TAB 2: CASEMENT */}
          <button
            onClick={() => setMode('casement')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
              mode === 'casement'
                ? 'bg-white border-indigo-600 text-indigo-700 shadow-xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <DoorOpen className="w-4 h-4 text-indigo-600" />
            <span>2. कासमेंट सिस्टम (Casement Windows & Doors)</span>
          </button>

          {/* TAB 3: CUSTOM MULLION */}
          <button
            onClick={() => setMode('custom_mullion')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
              mode === 'custom_mullion'
                ? 'bg-white border-teal-600 text-teal-700 shadow-xs'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <LayoutGrid className="w-4 h-4 text-teal-600" />
            <span>3. कस्टम मुलियन (Custom Mullion & Multi-Bay)</span>
          </button>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* BODY CONTENT: TAB 1 (SLIDING), TAB 2 (CASEMENT), TAB 3 (MULLION) */}
        {/* ------------------------------------------------------------- */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-slate-50/50">
          {mode === 'sliding' ? (
            /* =========================================================
               TAB 1: SLIDING WINDOW & DOOR CALCULATOR
               ========================================================= */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Form & Inputs */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                  {/* 1. Profile Series Selector from Settings */}
                  <div className="mb-3.5 pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-blue-600" />
                        <span>1. स्लाइडिंग फ़्रेम सीरीज़ (Frame Series)</span>
                      </label>
                      <button
                        onClick={() => {
                          setSettingsCategory('sliding');
                          setShowSettingsModal(true);
                        }}
                        className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                        title="फ़्रेम प्रोफ़ाइल सेटिंग्स"
                      >
                        <Settings className="w-3 h-3" />
                        <span>⚙️ फ़्रेम सेटिंग्स</span>
                      </button>
                    </div>

                    <select
                      value={selectedSlidingProfileId}
                      onChange={(e) => setSelectedSlidingProfileId(e.target.value)}
                      className="w-full px-3 py-2 border-2 border-blue-200 bg-blue-50/40 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 cursor-pointer"
                    >
                      {profiles
                        .filter((p) => p.category === 'sliding')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — [फ़्रेम: {p.frameHeight}mm | सैश: {p.sashFaceWidth || 60}mm]
                          </option>
                        ))}
                    </select>

                    <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100 flex-wrap">
                      <span><strong>फ़्रेम की हाइट:</strong> {slidingFrameHeight}mm</span>
                      <span>•</span>
                      <span><strong>सैश साइड हाइट:</strong> {activeSlidingProfile.sashFaceWidth || 60}mm</span>
                    </div>
                  </div>

                  {/* 2. Separate Beading Selector (बीडिंग अलग से चॉइस करें) */}
                  <div className="mb-4 pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-emerald-600" />
                        <span>2. बीडिंग प्रोफाइल (Beading Profile - अलग से चुनें)</span>
                      </label>
                      <button
                        onClick={() => {
                          setSettingsCategory('beading');
                          setShowSettingsModal(true);
                        }}
                        className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                        title="बीडिंग प्रोफ़ाइल सेटिंग्स"
                      >
                        <Settings className="w-3 h-3" />
                        <span>⚙️ बीडिंग सेटिंग्स</span>
                      </button>
                    </div>

                    <select
                      value={selectedSlidingBeadingId}
                      onChange={(e) => {
                        setSelectedSlidingBeadingId(e.target.value);
                        const b = beadingProfiles.find((item) => item.id === e.target.value);
                        if (b) setSlidingBeadingH(b.beadingHeight);
                      }}
                      className="w-full px-3 py-2 border-2 border-emerald-200 bg-emerald-50/40 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 cursor-pointer"
                    >
                      {beadingProfiles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} — [बीडिंग साइड हाइट: {b.beadingHeight}mm]
                        </option>
                      ))}
                    </select>

                    <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold text-slate-400">क्विक बीडिंग:</span>
                        {[14, 18, 20, 22, 24].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setSlidingBeadingH(val);
                              const matching = beadingProfiles.find((b) => b.beadingHeight === val);
                              if (matching) setSelectedSlidingBeadingId(matching.id);
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                              slidingBeadingH === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {val === 14 ? '14mm (DGU)' : `${val}mm`}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Bh: {slidingBeadingH} mm
                      </span>
                    </div>
                  </div>

                  {/* Window Dimensions (Width x Height) */}
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    विंडो एग्जैक्ट साइज़ (Exact Outer mm)
                  </h3>

                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        चौड़ाई (Exact Width mm)
                      </label>
                      <input
                        type="number"
                        value={slidingExactW}
                        onChange={(e) => setSlidingExactW(Math.max(100, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        ऊंचाई (Exact Height mm)
                      </label>
                      <input
                        type="number"
                        value={slidingExactH}
                        onChange={(e) => setSlidingExactH(Math.max(100, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Quick Preset Buttons for Dimensions */}
                  <div className="flex items-center gap-1.5 mb-4 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400">क्विक साइज:</span>
                    {[
                      { label: '4×4 Ft (1200×1200)', w: 1200, h: 1200 },
                      { label: '5×5 Ft (1500×1500)', w: 1500, h: 1500 },
                      { label: '6×7 Ft (1800×2100)', w: 1800, h: 2100 },
                      { label: '8×7 Ft (2400×2100)', w: 2400, h: 2100 },
                    ].map((sz) => (
                      <button
                        key={sz.label}
                        onClick={() => {
                          setSlidingExactW(sz.w);
                          setSlidingExactH(sz.h);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-100 hover:text-blue-700 text-slate-600 text-[10px] font-bold transition cursor-pointer"
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>

                  {/* Sliding System Configuration Buttons */}
                  <div className="mb-4">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1.5">
                      स्लाइडिंग ट्रैक व पल्ले का प्रकार (Sliding System)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setSlidingSystemType('slider_2t')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          slidingSystemType === 'slider_2t'
                            ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">2-Track Sliding (2T)</span>
                        <span className="text-[10px] text-slate-500 font-normal">2 पल्ले (S1 + S2)</span>
                      </button>

                      <button
                        onClick={() => setSlidingSystemType('slider_3t')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          slidingSystemType === 'slider_3t'
                            ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">3-Track Sliding (3T)</span>
                        <span className="text-[10px] text-slate-500 font-normal">3 पल्ले (S1 + S2 + S3 / मेष)</span>
                      </button>

                      <button
                        onClick={() => setSlidingSystemType('slider_4panel_center')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          slidingSystemType === 'slider_4panel_center'
                            ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">4-Panel Center Lock</span>
                        <span className="text-[10px] text-slate-500 font-normal">4 पल्ले [FIX | S1→ 🔒 ←S2 | FIX]</span>
                      </button>

                      <button
                        onClick={() => setSlidingSystemType('slider_4t')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          slidingSystemType === 'slider_4t'
                            ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">4-Track Sliding (4T)</span>
                        <span className="text-[10px] text-slate-500 font-normal">4 पल्ले अलग-अलग ट्रैक पर</span>
                      </button>
                    </div>
                  </div>

                  {/* Profile Deductions Fine-tune Controls */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold text-slate-700">
                          फ्रेम प्रोफाइल हाइट (Frame Height - Fh)
                        </label>
                        <span className="text-xs font-mono font-bold text-blue-700">{slidingFrameHeight} mm</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[40, 42, 50, 60, 65].map((val) => (
                          <button
                            key={val}
                            onClick={() => setSlidingFrameHeight(val)}
                            className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                              slidingFrameHeight === val
                                ? 'bg-blue-600 text-white'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {val}mm
                          </button>
                        ))}
                        <input
                          type="number"
                          value={slidingFrameHeight}
                          onChange={(e) => setSlidingFrameHeight(Number(e.target.value) || 0)}
                          className="w-16 px-2 py-0.5 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                          placeholder="Custom"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200">
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold text-slate-700">
                          बीडिंग प्रोफाइल हाइट (Beading Height - Bh)
                        </label>
                        <span className="text-xs font-mono font-bold text-emerald-700">{slidingBeadingH} mm</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[18, 20, 22, 24].map((val) => (
                          <button
                            key={val}
                            onClick={() => setSlidingBeadingH(val)}
                            className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                              slidingBeadingH === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {val}mm
                          </button>
                        ))}
                        <input
                          type="number"
                          value={slidingBeadingH}
                          onChange={(e) => setSlidingBeadingH(Number(e.target.value) || 0)}
                          className="w-16 px-2 py-0.5 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                          placeholder="Custom"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Glass Type & Windows Qty */}
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">ग्लास टाइप (Glass Spec)</label>
                      <select
                        value={slidingGlassType}
                        onChange={(e) => setSlidingGlassType(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 bg-white"
                      >
                        <option value="5mm Clear Toughened">5mm Clear Toughened</option>
                        <option value="6mm Clear Toughened">6mm Clear Toughened</option>
                        <option value="5mm Frosted Toughened">5mm Frosted / Pinhead</option>
                        <option value="5mm Tinted Grey">5mm Tinted Grey / Black</option>
                        <option value="12mm DGU (5+6A+5)">12mm DGU Double Glazed</option>
                        <option value="24mm DGU (6+12A+6)">24mm DGU Double Glazed</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">विंडो कुल संख्या (Qty)</label>
                      <input
                        type="number"
                        min="1"
                        value={slidingQty}
                        onChange={(e) => setSlidingQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Educational Formula Summary Box */}
                <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200 text-blue-950 text-xs">
                  <div className="font-bold flex items-center gap-1.5 text-blue-900 mb-1.5">
                    <Info className="w-4 h-4 text-blue-700" />
                    <span>कारखाने का स्लाइडिंग फार्मूला (Sliding Deduction Steps)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-blue-900/90 leading-relaxed">
                    <li><strong>फ्रेम कटिंग:</strong> एग्जैक्ट चौड़ाई/ऊंचाई + 6 mm (+3mm वेल्डिंग प्रति साइड)।</li>
                    <li><strong>सैश कटिंग:</strong> (फ्रेम कटिंग - 2×Fh + {slidingSashOverlap}mm ओवरलैप + {slidingInterlockGap}mm गैप) ÷ पल्ले।</li>
                    <li><strong>बीडिंग कटिंग:</strong> सैश कटिंग - (2×Bh) - {slidingBeadingMelting} mm मेल्टिंग।</li>
                    <li><strong>ग्लास कटिंग:</strong> बीडिंग कटिंग साइज़ - {slidingGlassClearance} mm क्लीयरेंस।</li>
                  </ol>
                </div>
              </div>

              {/* Right Column: 4-Step Exact Calculation Cards & Workshop Slips */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Step 1: Frame Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 1: FRAME
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      फ्रेम कटिंग साइज़ (+6mm)
                    </span>
                    <div className="text-xl font-black text-slate-900 mt-1 font-mono">
                      {slidingCalculations.frameCutW} × {slidingCalculations.frameCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {slidingExactW} + 6 = {slidingCalculations.frameCutW} mm<br />
                      H: {slidingExactH} + 6 = {slidingCalculations.frameCutH} mm
                    </div>
                  </div>

                  {/* Step 2: Sash Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-indigo-100 text-indigo-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 2: SASH
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      सैश कटिंग साइज़ ({slidingCalculations.sashQtyPerWindow} पल्ले)
                    </span>
                    <div className="text-xl font-black text-indigo-900 mt-1 font-mono">
                      {slidingCalculations.sashCutW} × {slidingCalculations.sashCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {slidingCalculations.sashFormulaDescW}<br />
                      H: {slidingCalculations.sashFormulaDescH}
                    </div>
                  </div>

                  {/* Step 3: Beading Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 3: BEADING
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      बीडिंग कटिंग साइज़ (-{slidingBeadingMelting}mm)
                    </span>
                    <div className="text-xl font-black text-emerald-900 mt-1 font-mono">
                      {slidingCalculations.beadingCutW} × {slidingCalculations.beadingCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {slidingCalculations.beadingFormulaDescW}<br />
                      H: {slidingCalculations.beadingFormulaDescH}
                    </div>
                  </div>

                  {/* Step 4: Glass Cutting */}
                  <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-3.5 rounded-xl text-white shadow-md relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      FINAL: GLASS
                    </div>
                    <span className="text-[10px] font-bold uppercase text-blue-200 tracking-wider">
                      ग्लास कटिंग साइज़ (-{slidingGlassClearance}mm)
                    </span>
                    <div className="text-2xl font-black text-amber-300 mt-1 font-mono">
                      {slidingCalculations.glassCutW} × {slidingCalculations.glassCutH} <span className="text-sm font-normal text-white">mm</span>
                    </div>
                    <div className="text-[10px] text-blue-100 mt-1.5 bg-white/10 p-1.5 rounded border border-white/15 font-mono">
                      W: {slidingCalculations.glassFormulaDescW}<br />
                      H: {slidingCalculations.glassFormulaDescH}
                    </div>
                  </div>
                </div>

                {/* Printable Workshop & Glass Order Slip */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 mb-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
                        कांच प्लांट आर्डर पर्ची (Sliding Glass Factory Order)
                      </h4>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-600">
                      कुल एरिया: <span className="text-blue-700 font-black">{slidingCalculations.totalGlassSqFt}</span> Sq.Ft
                    </span>
                  </div>

                  <table className="w-full text-xs text-left border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold">
                        <th className="border border-slate-200 px-2.5 py-1.5">विवरण (Description)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">ग्लास साइज़ (W × H mm)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">मात्रा (Panes)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">एरिया (Sq.Ft)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">कांच प्रकार (Glass Spec)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200 hover:bg-slate-50">
                        <td className="border border-slate-200 px-2.5 py-2 font-bold text-slate-800">
                          {activeSlidingProfile.name} (
                          {slidingSystemType === 'slider_2t'
                            ? '2-Track'
                            : slidingSystemType === 'slider_3t'
                            ? '3-Track'
                            : slidingSystemType === 'slider_4panel_center'
                            ? '4-Panel FSSF'
                            : '4-Track'}
                          )
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-mono font-black text-blue-700 text-sm">
                          {slidingCalculations.glassCutW} × {slidingCalculations.glassCutH} mm
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-bold text-slate-800">
                          {slidingCalculations.totalGlassPanes} नग
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-mono font-bold text-slate-700">
                          {slidingCalculations.totalGlassSqFt}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-bold text-slate-600">
                          {slidingGlassType}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Workshop Profile Cutting Summary */}
                  <div className="mt-4 pt-3 border-t border-slate-200">
                    <h5 className="text-[11px] font-black uppercase text-slate-700 mb-2 flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-emerald-600" />
                      वर्कशॉप कटिंग मास्टर पर्ची (Sliding Cutting Schedule)
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">आउटर फ्रेम (45° माइटर):</span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          T/B: {slidingCalculations.frameCutW} mm ({2 * slidingQty} pcs)<br />
                          L/R: {slidingCalculations.frameCutH} mm ({2 * slidingQty} pcs)
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">सैश प्रोफाइल ({slidingCalculations.sashQtyPerWindow} पल्ले):</span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          W: {slidingCalculations.sashCutW} mm ({slidingCalculations.sashQtyPerWindow * 2 * slidingQty} pcs)<br />
                          H: {slidingCalculations.sashCutH} mm ({slidingCalculations.sashQtyPerWindow * 2 * slidingQty} pcs)
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">बीडिंग प्रोफाइल (-{slidingBeadingMelting}mm):</span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          W: {slidingCalculations.beadingCutW} mm ({slidingCalculations.sashQtyPerWindow * 2 * slidingQty} pcs)<br />
                          H: {slidingCalculations.beadingCutH} mm ({slidingCalculations.sashQtyPerWindow * 2 * slidingQty} pcs)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : mode === 'casement' ? (
            /* =========================================================
               TAB 2: CASEMENT WINDOW & DOOR CALCULATOR
               ========================================================= */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Form & Inputs */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                  {/* 1. Profile Series Selector from Settings */}
                  <div className="mb-3.5 pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <DoorOpen className="w-3.5 h-3.5 text-indigo-600" />
                        <span>1. कासमेंट फ़्रेम सीरीज़ (Frame Series)</span>
                      </label>
                      <button
                        onClick={() => {
                          setSettingsCategory('casement');
                          setShowSettingsModal(true);
                        }}
                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                        title="फ़्रेम प्रोफ़ाइल सेटिंग्स"
                      >
                        <Settings className="w-3 h-3" />
                        <span>⚙️ फ़्रेम सेटिंग्स</span>
                      </button>
                    </div>

                    <select
                      value={selectedCasementProfileId}
                      onChange={(e) => setSelectedCasementProfileId(e.target.value)}
                      className="w-full px-3 py-2 border-2 border-indigo-200 bg-indigo-50/40 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 cursor-pointer"
                    >
                      {profiles
                        .filter((p) => p.category === 'casement')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — [फ़्रेम: {p.frameHeight}mm | सैश: {p.sashFaceWidth || 75}mm]
                          </option>
                        ))}
                    </select>

                    <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100 flex-wrap">
                      <span><strong>फ़्रेम की हाइट:</strong> {casementFrameHeight}mm</span>
                      <span>•</span>
                      <span><strong>सैश साइड हाइट:</strong> {activeCasementProfile.sashFaceWidth || 75}mm</span>
                    </div>
                  </div>

                  {/* 2. Separate Beading Selector (बीडिंग अलग से चॉइस करें) */}
                  <div className="mb-4 pb-3 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-emerald-600" />
                        <span>2. बीडिंग प्रोफाइल (Beading Profile - अलग से चुनें)</span>
                      </label>
                      <button
                        onClick={() => {
                          setSettingsCategory('beading');
                          setShowSettingsModal(true);
                        }}
                        className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                        title="बीडिंग प्रोफ़ाइल सेटिंग्स"
                      >
                        <Settings className="w-3 h-3" />
                        <span>⚙️ बीडिंग सेटिंग्स</span>
                      </button>
                    </div>

                    <select
                      value={selectedCasementBeadingId}
                      onChange={(e) => {
                        setSelectedCasementBeadingId(e.target.value);
                        const b = beadingProfiles.find((item) => item.id === e.target.value);
                        if (b) setCasementBeadingH(b.beadingHeight);
                      }}
                      className="w-full px-3 py-2 border-2 border-emerald-200 bg-emerald-50/40 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 cursor-pointer"
                    >
                      {beadingProfiles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} — [बीडिंग साइड हाइट: {b.beadingHeight}mm]
                        </option>
                      ))}
                    </select>

                    <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold text-slate-400">क्विक बीडिंग:</span>
                        {[14, 18, 20, 22, 24].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setCasementBeadingH(val);
                              const matching = beadingProfiles.find((b) => b.beadingHeight === val);
                              if (matching) setSelectedCasementBeadingId(matching.id);
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                              casementBeadingH === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {val === 14 ? '14mm (DGU)' : `${val}mm`}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Bh: {casementBeadingH} mm
                      </span>
                    </div>
                  </div>

                  {/* Window Dimensions (Width x Height) */}
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                    विंडो / डोर एग्जैक्ट साइज़ (Exact Outer mm)
                  </h3>

                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        चौड़ाई (Exact Width mm)
                      </label>
                      <input
                        type="number"
                        value={casementExactW}
                        onChange={(e) => setCasementExactW(Math.max(100, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        ऊंचाई (Exact Height mm)
                      </label>
                      <input
                        type="number"
                        value={casementExactH}
                        onChange={(e) => setCasementExactH(Math.max(100, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Quick Preset Buttons for Dimensions */}
                  <div className="flex items-center gap-1.5 mb-4 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400">क्विक साइज:</span>
                    {[
                      { label: '3×4 Ft (900×1200)', w: 900, h: 1200 },
                      { label: '4×4 Ft (1200×1200)', w: 1200, h: 1200 },
                      { label: '3×7 Ft डोर (900×2100)', w: 900, h: 2100 },
                      { label: '5×7 Ft फ्रेंच (1500×2100)', w: 1500, h: 2100 },
                    ].map((sz) => (
                      <button
                        key={sz.label}
                        onClick={() => {
                          setCasementExactW(sz.w);
                          setCasementExactH(sz.h);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 text-slate-600 text-[10px] font-bold transition cursor-pointer"
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>

                  {/* Casement System Configuration Buttons */}
                  <div className="mb-4">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1.5">
                      कासमेंट पल्ले का प्रकार (Casement System)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setCasementSystemType('casement_single')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          casementSystemType === 'casement_single'
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-900 ring-1 ring-indigo-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">सिंगल कासमेंट (1 Sash)</span>
                        <span className="text-[10px] text-slate-500 font-normal">1 सिंगल ओपनिंग पल्ला</span>
                      </button>

                      <button
                        onClick={() => setCasementSystemType('casement_french')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          casementSystemType === 'casement_french'
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-900 ring-1 ring-indigo-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">फ्रेंच कासमेंट (French 2 Leaf)</span>
                        <span className="text-[10px] text-slate-500 font-normal">2 पल्ले बीच में ओपन (डबल डोर/विंडो)</span>
                      </button>

                      <button
                        onClick={() => setCasementSystemType('casement_tophung')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          casementSystemType === 'casement_tophung'
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-900 ring-1 ring-indigo-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">टॉप हंग (Top Hung)</span>
                        <span className="text-[10px] text-slate-500 font-normal">ऊपर से खुलने वाला वेंटिलेटर</span>
                      </button>

                      <button
                        onClick={() => setCasementSystemType('fixed')}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition flex flex-col cursor-pointer ${
                          casementSystemType === 'fixed'
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-900 ring-1 ring-indigo-500'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-slate-900 font-black">फिक्स फ्रेम (Fixed Glass)</span>
                        <span className="text-[10px] text-slate-500 font-normal">सीधा फ्रेम में ग्लास (नो सैश)</span>
                      </button>
                    </div>
                  </div>

                  {/* Profile Deductions Fine-tune Controls */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold text-slate-700">
                          फ्रेम प्रोफाइल हाइट (Frame Height - Fh)
                        </label>
                        <span className="text-xs font-mono font-bold text-indigo-700">{casementFrameHeight} mm</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[50, 60, 65, 70].map((val) => (
                          <button
                            key={val}
                            onClick={() => setCasementFrameHeight(val)}
                            className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                              casementFrameHeight === val
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {val}mm
                          </button>
                        ))}
                        <input
                          type="number"
                          value={casementFrameHeight}
                          onChange={(e) => setCasementFrameHeight(Number(e.target.value) || 0)}
                          className="w-16 px-2 py-0.5 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                          placeholder="Custom"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200">
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold text-slate-700">
                          बीडिंग प्रोफाइल हाइट (Beading Height - Bh)
                        </label>
                        <span className="text-xs font-mono font-bold text-emerald-700">{casementBeadingH} mm</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[18, 20, 22, 24].map((val) => (
                          <button
                            key={val}
                            onClick={() => setCasementBeadingH(val)}
                            className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                              casementBeadingH === val
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {val}mm
                          </button>
                        ))}
                        <input
                          type="number"
                          value={casementBeadingH}
                          onChange={(e) => setCasementBeadingH(Number(e.target.value) || 0)}
                          className="w-16 px-2 py-0.5 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                          placeholder="Custom"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Glass Type & Windows Qty */}
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">ग्लास टाइप (Glass Spec)</label>
                      <select
                        value={casementGlassType}
                        onChange={(e) => setCasementGlassType(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 bg-white"
                      >
                        <option value="5mm Clear Toughened">5mm Clear Toughened</option>
                        <option value="6mm Clear Toughened">6mm Clear Toughened</option>
                        <option value="5mm Frosted Toughened">5mm Frosted / Pinhead</option>
                        <option value="5mm Tinted Grey">5mm Tinted Grey / Black</option>
                        <option value="12mm DGU (5+6A+5)">12mm DGU Double Glazed</option>
                        <option value="24mm DGU (6+12A+6)">24mm DGU Double Glazed</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">विंडो कुल संख्या (Qty)</label>
                      <input
                        type="number"
                        min="1"
                        value={casementQty}
                        onChange={(e) => setCasementQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Educational Formula Summary Box */}
                <div className="bg-indigo-50 p-3.5 rounded-xl border border-indigo-200 text-indigo-950 text-xs">
                  <div className="font-bold flex items-center gap-1.5 text-indigo-900 mb-1.5">
                    <Info className="w-4 h-4 text-indigo-700" />
                    <span>कारखाने का कासमेंट फार्मूला (Casement Deduction Steps)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-indigo-900/90 leading-relaxed">
                    <li><strong>फ्रेम कटिंग:</strong> एग्जैक्ट चौड़ाई/ऊंचाई + 6 mm (+3mm वेल्डिंग प्रति साइड)।</li>
                    <li><strong>सैश कटिंग:</strong> (फ्रेम कटिंग - 2×Fh + {casementSashOverlap}mm ओवरलैप) ÷ पल्ले।</li>
                    <li><strong>बीडिंग कटिंग:</strong> सैश कटिंग - (2×Bh) - {casementBeadingMelting} mm मेल्टिंग।</li>
                    <li><strong>ग्लास कटिंग:</strong> बीडिंग कटिंग साइज़ - {casementGlassClearance} mm क्लीयरेंस।</li>
                  </ol>
                </div>
              </div>

              {/* Right Column: 4-Step Exact Calculation Cards & Workshop Slips */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Step 1: Frame Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-indigo-100 text-indigo-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 1: FRAME
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      फ्रेम कटिंग साइज़ (+6mm)
                    </span>
                    <div className="text-xl font-black text-slate-900 mt-1 font-mono">
                      {casementCalculations.frameCutW} × {casementCalculations.frameCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {casementExactW} + 6 = {casementCalculations.frameCutW} mm<br />
                      H: {casementExactH} + 6 = {casementCalculations.frameCutH} mm
                    </div>
                  </div>

                  {/* Step 2: Sash Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 2: SASH
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      सैश कटिंग साइज़ ({casementCalculations.sashQtyPerWindow} पल्ला)
                    </span>
                    <div className="text-xl font-black text-indigo-900 mt-1 font-mono">
                      {casementCalculations.sashCutW} × {casementCalculations.sashCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {casementCalculations.sashFormulaDescW}<br />
                      H: {casementCalculations.sashFormulaDescH}
                    </div>
                  </div>

                  {/* Step 3: Beading Cutting */}
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      STEP 3: BEADING
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      बीडिंग कटिंग साइज़ (-{casementBeadingMelting}mm)
                    </span>
                    <div className="text-xl font-black text-emerald-900 mt-1 font-mono">
                      {casementCalculations.beadingCutW} × {casementCalculations.beadingCutH} <span className="text-xs font-normal text-slate-500">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-100 font-mono">
                      W: {casementCalculations.beadingFormulaDescW}<br />
                      H: {casementCalculations.beadingFormulaDescH}
                    </div>
                  </div>

                  {/* Step 4: Glass Cutting */}
                  <div className="bg-gradient-to-br from-indigo-600 to-purple-700 p-3.5 rounded-xl text-white shadow-md relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-bl">
                      FINAL: GLASS
                    </div>
                    <span className="text-[10px] font-bold uppercase text-indigo-200 tracking-wider">
                      ग्लास कटिंग साइज़ (-{casementGlassClearance}mm)
                    </span>
                    <div className="text-2xl font-black text-amber-300 mt-1 font-mono">
                      {casementCalculations.glassCutW} × {casementCalculations.glassCutH} <span className="text-sm font-normal text-white">mm</span>
                    </div>
                    <div className="text-[10px] text-indigo-100 mt-1.5 bg-white/10 p-1.5 rounded border border-white/15 font-mono">
                      W: {casementCalculations.glassFormulaDescW}<br />
                      H: {casementCalculations.glassFormulaDescH}
                    </div>
                  </div>
                </div>

                {/* Printable Workshop & Glass Order Slip */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 mb-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
                        कांच प्लांट आर्डर पर्ची (Casement Glass Factory Order)
                      </h4>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-600">
                      कुल एरिया: <span className="text-indigo-700 font-black">{casementCalculations.totalGlassSqFt}</span> Sq.Ft
                    </span>
                  </div>

                  <table className="w-full text-xs text-left border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold">
                        <th className="border border-slate-200 px-2.5 py-1.5">विवरण (Description)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">ग्लास साइज़ (W × H mm)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">मात्रा (Panes)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">एरिया (Sq.Ft)</th>
                        <th className="border border-slate-200 px-2.5 py-1.5 text-center">कांच प्रकार (Glass Spec)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200 hover:bg-slate-50">
                        <td className="border border-slate-200 px-2.5 py-2 font-bold text-slate-800">
                          {activeCasementProfile.name} (
                          {casementSystemType === 'casement_single'
                            ? '1-Leaf Casement'
                            : casementSystemType === 'casement_french'
                            ? 'French 2-Leaf'
                            : casementSystemType === 'casement_tophung'
                            ? 'Top Hung'
                            : 'Fixed Frame'}
                          )
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-mono font-black text-indigo-700 text-sm">
                          {casementCalculations.glassCutW} × {casementCalculations.glassCutH} mm
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-bold text-slate-800">
                          {casementCalculations.totalGlassPanes} नग
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-mono font-bold text-slate-700">
                          {casementCalculations.totalGlassSqFt}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-bold text-slate-600">
                          {casementGlassType}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Workshop Profile Cutting Summary */}
                  <div className="mt-4 pt-3 border-t border-slate-200">
                    <h5 className="text-[11px] font-black uppercase text-slate-700 mb-2 flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-emerald-600" />
                      वर्कशॉप कटिंग मास्टर पर्ची (Casement Cutting Schedule)
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">आउटर फ्रेम (45° माइटर):</span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          T/B: {casementCalculations.frameCutW} mm ({2 * casementQty} pcs)<br />
                          L/R: {casementCalculations.frameCutH} mm ({2 * casementQty} pcs)
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">
                          सैश प्रोफाइल ({casementCalculations.sashQtyPerWindow} पल्ला):
                        </span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {casementCalculations.sashQtyPerWindow > 0 ? (
                            <>
                              W: {casementCalculations.sashCutW} mm ({casementCalculations.sashQtyPerWindow * 2 * casementQty} pcs)<br />
                              H: {casementCalculations.sashCutH} mm ({casementCalculations.sashQtyPerWindow * 2 * casementQty} pcs)
                            </>
                          ) : (
                            'फिक्स ग्लास (नो सैश)'
                          )}
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">बीडिंग प्रोफाइल (-{casementBeadingMelting}mm):</span>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          W: {casementCalculations.beadingCutW} mm ({2 * (casementCalculations.sashQtyPerWindow || 1) * casementQty} pcs)<br />
                          H: {casementCalculations.beadingCutH} mm ({2 * (casementCalculations.sashQtyPerWindow || 1) * casementQty} pcs)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* =========================================================
               TAB 3: CUSTOM MULLION & MULTI-BAY WINDOW DESIGN
               ========================================================= */
            <div className="flex flex-col gap-5">
              {/* Top Controls: Exact Frame Dimensions & Mullion Setup */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-wrap">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      कुल चौड़ाई (Outer Width mm)
                    </label>
                    <input
                      type="number"
                      value={mullionExactW}
                      onChange={(e) => setMullionExactW(Math.max(200, Number(e.target.value) || 0))}
                      className="w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-bold font-mono text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      कुल ऊंचाई (Outer Height mm)
                    </label>
                    <input
                      type="number"
                      value={mullionExactH}
                      onChange={(e) => setMullionExactH(Math.max(200, Number(e.target.value) || 0))}
                      className="w-28 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm font-bold font-mono text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      मुलियन विड्थ (Mullion Width mm)
                    </label>
                    <div className="flex items-center gap-1">
                      {[50, 60, 70, 74].map((mw) => (
                        <button
                          key={mw}
                          onClick={() => setMullionWidthProfile(mw)}
                          className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                            mullionWidthProfile === mw
                              ? 'bg-teal-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {mw}mm
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      बीडिंग विड्थ (Bh mm)
                    </label>
                    <div className="flex items-center gap-1">
                      {[18, 20, 22].map((bw) => (
                        <button
                          key={bw}
                          onClick={() => setMullionBeadingH(bw)}
                          className={`px-2 py-1 rounded text-xs font-bold transition cursor-pointer ${
                            mullionBeadingH === bw
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {bw}mm
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Templates Selector */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-500 mr-1">लेआउट टेम्पलेट:</span>
                  {[
                    { id: 'top_transom_slider', label: '1. टॉप वेंट + स्लाइडर' },
                    { id: 'top_transom_casement', label: '2. टॉप वेंट + कासमेंट' },
                    { id: 'bay_3_panel', label: '3. तीन-बे (3-Bay)' },
                    { id: 'grid_4_panel', label: '4. चार-पैनल ग्रिड' },
                  ].map((tpl) => (
                    <button
                      key={tpl.id}
                      onClick={() => handleSelectTemplate(tpl.id as any)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        customTemplate === tpl.id
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sections Breakdown & Visual Preview Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Sections List & Deductions */}
                <div className="lg:col-span-8 flex flex-col gap-3">
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-teal-600" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                          सेक्शन-वाइज कटिंग व ग्लास साइज (Pocket Sizing Sheet)
                        </h4>
                      </div>
                      <span className="text-xs font-bold text-teal-700">
                        {customMullionCalculations.computedSections.length} सेक्शंस
                      </span>
                    </div>

                    <div className="space-y-3">
                      {customMullionCalculations.computedSections.map((sec, idx) => (
                        <div
                          key={sec.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-xs text-slate-800">{sec.name}</span>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                                Pocket: {sec.width} × {sec.height} mm
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <select
                                value={sec.type}
                                onChange={(e) => {
                                  const updated = [...sections];
                                  updated[idx].type = e.target.value as any;
                                  setSections(updated);
                                }}
                                className="px-2 py-1 rounded border border-slate-300 text-xs font-bold bg-white"
                              >
                                <option value="fixed">फिक्स ग्लास (Fixed Light)</option>
                                <option value="slider_2t">2-ट्रैक स्लाइडिंग पल्ला</option>
                                <option value="casement_single">सिंगल कासमेंट पल्ला</option>
                                <option value="casement_french">डबल फ्रेंच कासमेंट</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/60 text-xs">
                            <div className="bg-white p-2 rounded border border-slate-100">
                              <span className="text-[10px] text-slate-400 block font-bold">सैश कटिंग:</span>
                              <span className="font-mono font-bold text-slate-800">
                                {sec.secSashW > 0 ? `${sec.secSashW} × ${sec.secSashH} mm` : 'नो सैश'}
                              </span>
                            </div>

                            <div className="bg-white p-2 rounded border border-slate-100">
                              <span className="text-[10px] text-slate-400 block font-bold">बीडिंग कटिंग (-6mm):</span>
                              <span className="font-mono font-bold text-emerald-700">
                                {sec.secBeadingW} × {sec.secBeadingH} mm
                              </span>
                            </div>

                            <div className="bg-teal-50 p-2 rounded border border-teal-200">
                              <span className="text-[10px] text-teal-800 block font-black">ग्लास साइज़ (-4mm):</span>
                              <span className="font-mono font-black text-teal-950 text-sm">
                                {sec.secGlassW} × {sec.secGlassH} mm
                              </span>
                            </div>

                            <div className="bg-white p-2 rounded border border-slate-100">
                              <span className="text-[10px] text-slate-400 block font-bold">ग्लास एरिया:</span>
                              <span className="font-mono font-bold text-slate-800">
                                {sec.glassSqFt} Sq.Ft ({sec.totalPanesInSec} नग)
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Visual CAD Blueprint Preview */}
                <div className="lg:col-span-4 flex flex-col gap-3">
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col items-center">
                    <span className="text-xs font-black uppercase text-slate-700 mb-2">
                      मुलियन लेआउट चित्र (Visual Preview)
                    </span>

                    <svg
                      viewBox="0 0 300 300"
                      className="w-full h-56 bg-slate-900 rounded-xl p-2 shadow-inner border border-slate-700"
                    >
                      <rect x="20" y="20" width="260" height="260" fill="none" stroke="#38bdf8" strokeWidth="4" />
                      {customTemplate === 'top_transom_slider' || customTemplate === 'top_transom_casement' ? (
                        <>
                          <line x1="20" y1="90" x2="280" y2="90" stroke="#f59e0b" strokeWidth="4" />
                          <rect x="25" y="25" width="250" height="60" fill="#38bdf8" fillOpacity="0.2" />
                          <text x="150" y="60" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="bold">
                            Top Fixed ({sections[0]?.width || mullionExactW} × {sections[0]?.height || 500})
                          </text>
                          <rect x="25" y="95" width="122" height="180" fill="#60a5fa" fillOpacity="0.3" stroke="#93c5fd" />
                          <rect x="153" y="95" width="122" height="180" fill="#60a5fa" fillOpacity="0.3" stroke="#93c5fd" />
                          <text x="86" y="190" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Sash 1
                          </text>
                          <text x="214" y="190" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Sash 2
                          </text>
                        </>
                      ) : customTemplate === 'bay_3_panel' ? (
                        <>
                          <line x1="105" y1="20" x2="105" y2="280" stroke="#f59e0b" strokeWidth="4" />
                          <line x1="195" y1="20" x2="195" y2="280" stroke="#f59e0b" strokeWidth="4" />
                          <rect x="25" y="25" width="75" height="250" fill="#38bdf8" fillOpacity="0.2" />
                          <rect x="110" y="25" width="80" height="250" fill="#60a5fa" fillOpacity="0.3" stroke="#93c5fd" />
                          <rect x="200" y="25" width="75" height="250" fill="#38bdf8" fillOpacity="0.2" />
                          <text x="62" y="150" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                            Fixed L
                          </text>
                          <text x="150" y="150" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                            Center Sash
                          </text>
                          <text x="238" y="150" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                            Fixed R
                          </text>
                        </>
                      ) : (
                        <>
                          <line x1="150" y1="20" x2="150" y2="280" stroke="#f59e0b" strokeWidth="4" />
                          <line x1="20" y1="150" x2="280" y2="150" stroke="#f59e0b" strokeWidth="4" />
                          <text x="85" y="90" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Bay 1
                          </text>
                          <text x="215" y="90" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Bay 2
                          </text>
                          <text x="85" y="220" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Bay 3
                          </text>
                          <text x="215" y="220" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            Bay 4
                          </text>
                        </>
                      )}
                    </svg>

                    <div className="w-full mt-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-slate-600 font-bold">ग्लास पीस की कुल संख्या:</span>
                        <span className="font-mono font-bold text-slate-900">{customMullionCalculations.totalPanesCount} नग</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-600 font-bold">कुल ग्लास एरिया:</span>
                        <span className="font-mono font-black text-teal-700">{customMullionCalculations.totalAssemblyGlassSqFt} Sq.Ft</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* FOOTER ACTIONS BAR */}
        {/* ------------------------------------------------------------- */}
        <div className="px-5 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-bold">फैक्ट्री नियम:</span>
            <span>फ्रेम +6mm → सैश (2×Fh माइनस +ओवरलैप +गैप) ÷ पल्ले → बीडिंग (2×Bh माइनस -6mm) → ग्लास -4mm क्लीयरेंस</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleCopyWhatsAppSlip}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs cursor-pointer active:scale-95"
            >
              <Copy className="w-4 h-4" />
              <span>WhatsApp कांच पर्ची कॉपी करें</span>
            </button>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer active:scale-95"
            >
              <Printer className="w-4 h-4" />
              <span>प्रिंट / PDF सेव करें</span>
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-700 text-xs font-bold transition border border-slate-300 cursor-pointer"
            >
              बंद करें (Close)
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* PROFILE & DEDUCTION CONFIG SETTINGS MODAL (sting butun modal) */}
      {/* ------------------------------------------------------------- */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Settings Header */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white leading-tight">
                    प्रोफ़ाइल व डिडक्शन सेटिंग्स (Profile & Formula Settings)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    स्लाइडिंग व कासमेंट के फ्रेम, सैश, बीडिंग और क्लीयरेंस मान दर्ज करें
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowSettingsModal(false);
                  setIsAddingNewProfile(false);
                  setEditingProfileId(null);
                }}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Category Selector inside Settings: Frame vs Beading */}
            <div className="flex border-b border-slate-200 bg-slate-100 px-3 sm:px-5 pt-2 sm:pt-2.5 shrink-0 gap-1.5 sm:gap-2 overflow-x-auto">
              <button
                onClick={() => {
                  setSettingsCategory('sliding');
                  setIsAddingNewProfile(false);
                  setEditingProfileId(null);
                  setIsAddingNewBeading(false);
                  setEditingBeadingId(null);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
                  settingsCategory === 'sliding'
                    ? 'bg-white border-blue-600 text-blue-800 shadow-xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-4 h-4 text-blue-600" />
                <span>🪟 1. स्लाइडिंग फ़्रेम (Sliding Frames)</span>
              </button>

              <button
                onClick={() => {
                  setSettingsCategory('casement');
                  setIsAddingNewProfile(false);
                  setEditingProfileId(null);
                  setIsAddingNewBeading(false);
                  setEditingBeadingId(null);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
                  settingsCategory === 'casement'
                    ? 'bg-white border-indigo-600 text-indigo-800 shadow-xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <DoorOpen className="w-4 h-4 text-indigo-600" />
                <span>🚪 2. कासमेंट फ़्रेम (Casement Frames)</span>
              </button>

              <button
                onClick={() => {
                  setSettingsCategory('beading');
                  setIsAddingNewProfile(false);
                  setEditingProfileId(null);
                  setIsAddingNewBeading(false);
                  setEditingBeadingId(null);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-black rounded-t-xl transition border-t-2 shrink-0 cursor-pointer ${
                  settingsCategory === 'beading'
                    ? 'bg-white border-emerald-600 text-emerald-800 shadow-xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Scissors className="w-4 h-4 text-emerald-600" />
                <span>📏 3. बीडिंग प्रोफाइल (Beading Profiles - अलग से)</span>
              </button>
            </div>

            {/* Settings Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* =========================================================
                  SECTION A: BEADING PROFILE MANAGEMENT (अलग से सेव व एडिट)
                  ========================================================= */}
              {settingsCategory === 'beading' ? (
                <div>
                  {isAddingNewBeading || editingBeadingId ? (
                    /* Add / Edit Beading Form */
                    <div className="bg-emerald-50/70 p-4 sm:p-5 rounded-2xl border-2 border-emerald-300 shadow-md space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-emerald-200">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                            <Scissors className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-xs font-black text-emerald-950 uppercase block">
                              {isAddingNewBeading ? '+ नया बीडिंग प्रोफाइल जोड़ें' : 'बीडिंग विवरण एडिट करें'}
                            </span>
                            <span className="text-[11px] text-emerald-800 font-medium">
                              बीडिंग का नाम और बीडिंग साइड हाइट दर्ज करें
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setIsAddingNewBeading(false);
                            setEditingBeadingId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white text-xs font-bold text-slate-600 hover:text-slate-900 border border-emerald-300 cursor-pointer"
                        >
                          रद्द करें (Cancel)
                        </button>
                      </div>

                      {/* Beading Name */}
                      <div>
                        <label className="text-xs font-black text-slate-800 block mb-1">
                          बीडिंग प्रोफाइल का नाम (Beading Name / Spec)
                        </label>
                        <input
                          type="text"
                          value={formBeadingName}
                          onChange={(e) => setFormBeadingName(e.target.value)}
                          placeholder="उदा: 20mm स्टैंडर्ड सिंगल ग्लास बीडिंग / 14mm DGU डबल ग्लास"
                          className="w-full px-3.5 py-2.5 border-2 border-emerald-300 rounded-xl text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                        />
                      </div>

                      {/* Beading Side Height (Bh mm) */}
                      <div className="bg-white p-4 rounded-xl border-2 border-emerald-200 shadow-2xs">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                            बीडिंग साइड हाइट (Beading Side Height - Bh in mm)
                          </label>
                          <span className="text-sm font-mono font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                            {formBeadingHeightInput} mm
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mb-2.5">
                          ग्लास बीडिंग की गहराई/साइड हाइट (कांच कटौती हेतु)
                        </p>

                        <div className="flex items-center gap-2 mb-2.5">
                          <input
                            type="number"
                            value={formBeadingHeightInput}
                            onChange={(e) => setFormBeadingHeightInput(Number(e.target.value) || 0)}
                            className="w-full px-3 py-2 border-2 border-slate-300 rounded-lg text-sm font-mono font-black text-slate-900 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:outline-none"
                            placeholder="mm"
                          />
                          <span className="text-xs font-bold text-slate-500">mm</span>
                        </div>

                        {/* Quick Presets for Beading */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-400">कॉमन बीडिंग:</span>
                          {[14, 16, 18, 20, 22, 24].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setFormBeadingHeightInput(val)}
                              className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                                formBeadingHeightInput === val
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              {val === 14 ? '14mm (DGU)' : val === 16 ? '16mm (DGU)' : `${val}mm`}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-emerald-200">
                        <button
                          onClick={() => {
                            setIsAddingNewBeading(false);
                            setEditingBeadingId(null);
                          }}
                          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          रद्द करें (Cancel)
                        </button>
                        <button
                          onClick={handleSaveBeading}
                          className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md cursor-pointer active:scale-95"
                        >
                          <Save className="w-4 h-4" />
                          <span>सेव करें (Save Beading Profile)</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-700">
                            उपलब्ध बीडिंग प्रोफ़ाइल्स (Beading Profiles List):
                          </span>
                          <p className="text-[10px] text-slate-500">
                            इन्हें किसी भी फ्रेम के साथ अलग से चुना जा सकता है
                          </p>
                        </div>
                        <button
                          onClick={handleStartAddBeading}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs cursor-pointer active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ नया बीडिंग जोड़ें</span>
                        </button>
                      </div>

                      {/* Beading Profile Cards List */}
                      <div className="space-y-2.5">
                        {beadingProfiles.map((b) => (
                          <div
                            key={b.id}
                            className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs hover:border-emerald-400 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs sm:text-sm font-black text-slate-900 truncate">{b.name}</h4>
                                {b.isDefault && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase">
                                    डिफ़ॉल्ट
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-xs mt-1.5">
                                <span className="bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 text-emerald-950 font-bold flex items-center gap-1">
                                  <span className="text-slate-500 font-normal">बीडिंग साइड हाइट (Bh):</span>
                                  <strong className="font-mono text-emerald-700">{b.beadingHeight} mm</strong>
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => {
                                  if (mode === 'sliding') {
                                    setSelectedSlidingBeadingId(b.id);
                                    setSlidingBeadingH(b.beadingHeight);
                                  } else {
                                    setSelectedCasementBeadingId(b.id);
                                    setCasementBeadingH(b.beadingHeight);
                                  }
                                  setShowSettingsModal(false);
                                  setCopiedToast(`चयनित बीडिंग: ${b.name} (${b.beadingHeight}mm)`);
                                  setTimeout(() => setCopiedToast(null), 2500);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs cursor-pointer active:scale-95 flex items-center gap-1"
                                title="इस बीडिंग को वर्तमान विंडो में चुनें"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>चुनें (Select)</span>
                              </button>

                              <button
                                onClick={() => handleStartEditBeading(b)}
                                className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                                title="एडिट करें"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {!b.isDefault && (
                                <button
                                  onClick={() => handleDeleteBeading(b.id)}
                                  className="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 cursor-pointer"
                                  title="हटाएं"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* =========================================================
                   SECTION B: FRAME PROFILE MANAGEMENT (फ़्रेम व सैश हाइट)
                   ========================================================= */
                <div>
                  {isAddingNewProfile || editingProfileId ? (
                    <div className="bg-amber-50/70 p-4 sm:p-5 rounded-2xl border-2 border-amber-300 shadow-md space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-amber-200">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold">
                            <Edit3 className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-xs font-black text-amber-950 uppercase block">
                              {isAddingNewProfile
                                ? `+ नया ${settingsCategory === 'sliding' ? 'स्लाइडिंग' : 'कासमेंट'} फ़्रेम जोड़ें`
                                : `फ़्रेम विवरण एडिट करें`}
                            </span>
                            <span className="text-[11px] text-amber-800 font-medium">
                              केवल फ़्रेम की हाइट और सैश साइड हाइट दर्ज करें (बीडिंग अलग टैब में है)
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setIsAddingNewProfile(false);
                            setEditingProfileId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white text-xs font-bold text-slate-600 hover:text-slate-900 border border-amber-300 cursor-pointer"
                        >
                          रद्द करें (Cancel)
                        </button>
                      </div>

                      {/* Frame Profile Series Name */}
                      <div>
                        <label className="text-xs font-black text-slate-800 block mb-1">
                          फ़्रेम सीरीज़ नाम (Frame Series / Brand Name)
                        </label>
                        <input
                          type="text"
                          value={formProfileName}
                          onChange={(e) => setFormProfileName(e.target.value)}
                          placeholder={
                            settingsCategory === 'sliding'
                              ? 'उदा: Standard 42mm Slider / Alupure 60mm / Kommerling'
                              : 'उदा: Standard 60mm Casement / Heavy 70mm Door / Alupure'
                          }
                          className="w-full px-3.5 py-2.5 border-2 border-amber-300 rounded-xl text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
                        />
                      </div>

                      {/* ONLY TWO MAIN SETTINGS: 1. FRAME HEIGHT & 2. SASH SIDE HEIGHT */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        {/* 1. FRAME KI HIGHT (फ़्रेम की हाइट) */}
                        <div className="bg-white p-4 rounded-xl border-2 border-blue-200 shadow-2xs">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-black text-blue-950 flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                              1. फ़्रेम की हाइट (Frame Height - Fh)
                            </label>
                            <span className="text-sm font-mono font-black text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
                              {formFrameHeight} mm
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mb-2.5">
                            आउटर फ्रेम सेक्शन की हाइट (फ्रेम कटिंग में से 2 बार माइनस होती है)
                          </p>

                          <div className="flex items-center gap-2 mb-2.5">
                            <input
                              type="number"
                              value={formFrameHeight}
                              onChange={(e) => setFormFrameHeight(Number(e.target.value) || 0)}
                              className="w-full px-3 py-2 border-2 border-slate-300 rounded-lg text-sm font-mono font-black text-slate-900 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
                              placeholder="mm"
                            />
                            <span className="text-xs font-bold text-slate-500">mm</span>
                          </div>

                          {/* Quick presets for Frame Height */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold text-slate-400">कॉमन:</span>
                            {(settingsCategory === 'sliding' ? [42, 50, 52, 60] : [50, 60, 65, 70]).map((val) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => setFormFrameHeight(val)}
                                className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                                  formFrameHeight === val
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                {val}mm
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 2. SASH SIDE HIGHT (सैश साइड हाइट) */}
                        <div className="bg-white p-4 rounded-xl border-2 border-indigo-200 shadow-2xs">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                              2. सैश साइड हाइट (Sash Side Height / Width)
                            </label>
                            <span className="text-sm font-mono font-black text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                              {formSashFaceWidth} mm
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mb-2.5">
                            पल्ले (सैश) की साइड/फेस हाइट (सैश प्रोफाइल चौड़ाई)
                          </p>

                          <div className="flex items-center gap-2 mb-2.5">
                            <input
                              type="number"
                              value={formSashFaceWidth}
                              onChange={(e) => setFormSashFaceWidth(Number(e.target.value) || 0)}
                              className="w-full px-3 py-2 border-2 border-slate-300 rounded-lg text-sm font-mono font-black text-slate-900 bg-slate-50 focus:bg-white focus:border-indigo-600 focus:outline-none"
                              placeholder="mm"
                            />
                            <span className="text-xs font-bold text-slate-500">mm</span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold text-slate-400">कॉमन:</span>
                            {(settingsCategory === 'sliding' ? [55, 60, 66, 70] : [68, 75, 78, 85]).map((val) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => setFormSashFaceWidth(val)}
                                className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                                  formSashFaceWidth === val
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                {val}mm
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Optional Collapsed Advanced Deductions Accordion */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
                          className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                        >
                          <span>{showAdvancedSettings ? '▲ अतिरिक्त सेटिंग्स छिपाएं (Hide)' : '▼ अन्य डिडक्शन छूट (Optional Advanced Deductions)'}</span>
                        </button>

                        {showAdvancedSettings && (
                          <div className="mt-2.5 p-3.5 rounded-xl bg-white border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <label className="text-[10px] font-bold text-slate-600 block mb-0.5">वेल्डिंग (+mm):</label>
                              <input
                                type="number"
                                value={formFrameWelding}
                                onChange={(e) => setFormFrameWelding(Number(e.target.value) || 0)}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono"
                              />
                              <span className="text-[9px] text-slate-400">डिफ़ॉल्ट +6mm</span>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-slate-600 block mb-0.5">सैश ओवरलैप (mm):</label>
                              <input
                                type="number"
                                value={formSashOverlap}
                                onChange={(e) => setFormSashOverlap(Number(e.target.value) || 0)}
                                className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono"
                              />
                              <span className="text-[9px] text-slate-400">डिफ़ॉल्ट 16mm</span>
                            </div>
                            {settingsCategory === 'sliding' && (
                              <div>
                                <label className="text-[10px] font-bold text-slate-600 block mb-0.5">इंटरलॉक गैप (+mm):</label>
                                <input
                                  type="number"
                                  value={formInterlockGap}
                                  onChange={(e) => setFormInterlockGap(Number(e.target.value) || 0)}
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono"
                                />
                                <span className="text-[9px] text-slate-400">डिफ़ॉल्ट +6mm</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-amber-200">
                        <button
                          onClick={() => {
                            setIsAddingNewProfile(false);
                            setEditingProfileId(null);
                          }}
                          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          रद्द करें (Cancel)
                        </button>
                        <button
                          onClick={handleSaveProfile}
                          className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md cursor-pointer active:scale-95"
                        >
                          <Save className="w-4 h-4" />
                          <span>सेव करें (Save Frame Profile)</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-700">
                            उपलब्ध {settingsCategory === 'sliding' ? 'स्लाइडिंग' : 'कासमेंट'} फ़्रेम प्रोफ़ाइल्स:
                          </span>
                          <p className="text-[10px] text-slate-500">
                            फ़्रेम की हाइट और सैश प्रोफाइल चौड़ाई
                          </p>
                        </div>
                        <button
                          onClick={() => handleStartAddProfile(settingsCategory)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs cursor-pointer active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ नया फ़्रेम जोड़ें</span>
                        </button>
                      </div>

                      {/* List of Configured Frame Profiles */}
                      <div className="space-y-2.5">
                        {profiles
                          .filter((p) => p.category === settingsCategory)
                          .map((p) => (
                            <div
                              key={p.id}
                              className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs hover:border-blue-400 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4 className="text-xs sm:text-sm font-black text-slate-900 truncate">{p.name}</h4>
                                  {p.isDefault && (
                                    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[9px] font-black uppercase">
                                      डिफ़ॉल्ट
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 sm:gap-2.5 text-xs mt-1.5 flex-wrap">
                                  <span className="bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 text-blue-950 font-bold flex items-center gap-1">
                                    <span className="text-slate-500 font-normal">फ़्रेम की हाइट:</span>
                                    <strong className="font-mono text-blue-700">{p.frameHeight} mm</strong>
                                  </span>
                                  <span className="bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-950 font-bold flex items-center gap-1">
                                    <span className="text-slate-500 font-normal">सैश साइड हाइट:</span>
                                    <strong className="font-mono text-indigo-700">{p.sashFaceWidth || (p.category === 'sliding' ? 60 : 75)} mm</strong>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  onClick={() => {
                                    if (p.category === 'sliding') {
                                      setSelectedSlidingProfileId(p.id);
                                    } else {
                                      setSelectedCasementProfileId(p.id);
                                    }
                                    setShowSettingsModal(false);
                                    setCopiedToast(`चयनित फ़्रेम: ${p.name}`);
                                    setTimeout(() => setCopiedToast(null), 2500);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs cursor-pointer active:scale-95 flex items-center gap-1"
                                  title="इस फ़्रेम को इनपुट में चुनें"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>चुनें (Select)</span>
                                </button>

                                <button
                                  onClick={() => handleStartEditProfile(p)}
                                  className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                                  title="एडिट करें"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                {!p.isDefault && (
                                  <button
                                    onClick={() => handleDeleteProfile(p.id)}
                                    className="p-2 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 cursor-pointer"
                                    title="हटाएं"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Settings Footer */}
            <div className="px-5 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
              {settingsCategory === 'beading' ? (
                <button
                  onClick={handleResetDefaultBeading}
                  className="text-xs font-bold text-slate-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>बीडिंग फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करें</span>
                </button>
              ) : (
                <button
                  onClick={handleResetDefaultProfiles}
                  className="text-xs font-bold text-slate-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>फ़्रेम फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करें</span>
                </button>
              )}

              <button
                onClick={() => {
                  setShowSettingsModal(false);
                  setIsAddingNewProfile(false);
                  setEditingProfileId(null);
                  setIsAddingNewBeading(false);
                  setEditingBeadingId(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black shadow-xs cursor-pointer"
              >
                हो गया (Done)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
