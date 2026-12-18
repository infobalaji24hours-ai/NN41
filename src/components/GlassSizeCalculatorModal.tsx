import React, { useState, useMemo } from 'react';
import {
  Calculator,
  X,
  Layers,
  Ruler,
  Maximize2,
  CheckCircle2,
  Copy,
  Printer,
  Sparkles,
  ArrowRight,
  Info,
  Sliders,
  Scissors,
  SplitSquareVertical,
  Columns,
  Grid,
  FileSpreadsheet,
  Download,
  Flame,
  ShieldAlert,
} from 'lucide-react';
import { UPVCProject, UPVCFrame } from '../types/upvc';
import { getGlassDisplayName } from '../utils/glassUtils';

interface GlassSizeCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProject?: UPVCProject;
  lang?: 'hi' | 'en';
}

type CalculatorMode = 'simple' | 'custom_mullion';
type SimpleTypology =
  | '2t_slider'
  | '3t_slider'
  | '2t_4p_slider'
  | 'casement_single'
  | 'casement_double'
  | 'casement_door'
  | 'fixed_glass';

type CustomMullionTemplate =
  | 'from_canvas'
  | 'top_fixed_bottom_2t'
  | 'top_fixed_bottom_casement'
  | 'three_bay_mullions'
  | 'door_with_top_light'
  | 'two_bay_mullion';

export const GlassSizeCalculatorModal: React.FC<GlassSizeCalculatorModalProps> = ({
  isOpen,
  onClose,
  currentProject,
  lang = 'hi',
}) => {
  if (!isOpen) return null;

  // Active Mode: 'simple' (साधारण) or 'custom_mullion' (कस्टम डिज़ाइन - मुलियन)
  const [activeMode, setActiveMode] = useState<CalculatorMode>('simple');

  // =========================================================================
  // OPTION 1: SIMPLE CALCULATOR STATE (साधारण - 2T, 3T, Casement)
  // =========================================================================
  const [simpleTypology, setSimpleTypology] = useState<SimpleTypology>('2t_slider');

  // Exact Window / Door Size in mm
  const [exactWidth, setExactWidth] = useState<number>(1200);
  const [exactHeight, setExactHeight] = useState<number>(1200);

  // Profile Heights & Deductions (with factory defaults matching user specifications)
  const [frameHeight, setFrameHeight] = useState<number>(60); // फ्रेम प्रोफाइल हाइट/फेस (e.g. 60mm)
  const [beadingHeight, setBeadingHeight] = useState<number>(20); // बीडिंग हाइट (e.g. 20mm)
  const [frameWeldingAllowance, setFrameWeldingAllowance] = useState<number>(6); // +6mm फ्रेम कटिंग
  const [overlapAllowance, setOverlapAllowance] = useState<number>(16); // +16mm ओवरलैप
  const [gapAllowance, setGapAllowance] = useState<number>(6); // +6mm दोनों पल्लों के बीच का गैप रोकने के लिए
  const [beadingMeltingDeduction, setBeadingMeltingDeduction] = useState<number>(6); // -6mm मेल्टिंग / कटिंग
  const [glassBeadingClearance, setGlassBeadingClearance] = useState<number>(4); // -4mm बीडिंग से ग्लास क्लीयरेंस

  const [copiedSimple, setCopiedSimple] = useState<boolean>(false);

  // Quick Preset Sizes for Simple mode
  const quickPresets = [
    { label: '4 × 4 Ft (1200 × 1200)', w: 1200, h: 1200 },
    { label: '5 × 4 Ft (1500 × 1200)', w: 1500, h: 1200 },
    { label: '6 × 5 Ft (1800 × 1500)', w: 1800, h: 1500 },
    { label: '8 × 5 Ft (2400 × 1500 - 3T)', w: 2400, h: 1500 },
    { label: '3 × 7 Ft (900 × 2100 - Door)', w: 900, h: 2100 },
    { label: '4 × 7 Ft (1200 × 2100 - Door)', w: 1200, h: 2100 },
  ];

  // =========================================================================
  // SIMPLE MATHEMATICAL ENGINE (USER'S EXACT FORMULAS)
  // =========================================================================
  const simpleCalculations = useMemo(() => {
    const W = Math.max(200, exactWidth);
    const H = Math.max(200, exactHeight);

    // 1. Frame Cutting Size = Exact Size + 6mm (+3mm each corner)
    const frameCutW = W + frameWeldingAllowance;
    const frameCutH = H + frameWeldingAllowance;

    // 2. Sash Cutting Size
    let sashCutW = 0;
    let sashCutH = 0;
    let sashQty = 1;
    let sashFormulaDescW = '';
    let sashFormulaDescH = '';
    let panelsCount = 2;

    const innerW = frameCutW - 2 * frameHeight;
    const innerH = frameCutH - 2 * frameHeight;

    if (simpleTypology === '2t_slider') {
      // User's formula: (Frame cut W - 2*Frame H + 16mm overlap + 6mm gap) / 2
      panelsCount = 2;
      sashQty = 2;
      sashCutW = Math.round((innerW + overlapAllowance + gapAllowance) / 2);
      sashCutH = Math.round(innerH + overlapAllowance);
      sashFormulaDescW = `(${frameCutW} - (2 × ${frameHeight}) + ${overlapAllowance} + ${gapAllowance}) ÷ 2 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutH} mm`;
    } else if (simpleTypology === '3t_slider') {
      // 3-Track 3-Panel Slider: 3 panels, 2 overlaps
      panelsCount = 3;
      sashQty = 3;
      sashCutW = Math.round((innerW + 2 * overlapAllowance + 2 * gapAllowance) / 3);
      sashCutH = Math.round(innerH + overlapAllowance);
      sashFormulaDescW = `(${frameCutW} - (2 × ${frameHeight}) + (2 × ${overlapAllowance}) + (2 × ${gapAllowance})) ÷ 3 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutH} mm`;
    } else if (simpleTypology === '2t_4p_slider') {
      // 2-Track 4-Panel Slider (Fix-Slide-Slide-Fix meeting at center)
      panelsCount = 4;
      sashQty = 4;
      sashCutW = Math.round((innerW + 2 * overlapAllowance + 2 * gapAllowance) / 4);
      sashCutH = Math.round(innerH + overlapAllowance);
      sashFormulaDescW = `(${frameCutW} - (2 × ${frameHeight}) + (2 × ${overlapAllowance}) + (2 × ${gapAllowance})) ÷ 4 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutH} mm`;
    } else if (simpleTypology === 'casement_single' || simpleTypology === 'casement_door') {
      // User's formula for casement:
      // Frame cut size se Frame height 2 baar minus hoga or 16mm plus hoga overlap ka (height width same formula)
      sashQty = 1;
      sashCutW = Math.round(innerW + overlapAllowance);
      sashCutH = Math.round(innerH + overlapAllowance);
      sashFormulaDescW = `${frameCutW} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutH} mm`;
    } else if (simpleTypology === 'casement_double') {
      // Double leaf French window / door (2 openable sashes meeting at center)
      sashQty = 2;
      sashCutW = Math.round((innerW + overlapAllowance) / 2);
      sashCutH = Math.round(innerH + overlapAllowance);
      sashFormulaDescW = `(${frameCutW} - (2 × ${frameHeight}) + ${overlapAllowance}) ÷ 2 = ${sashCutW} mm`;
      sashFormulaDescH = `${frameCutH} - (2 × ${frameHeight}) + ${overlapAllowance} = ${sashCutH} mm`;
    } else {
      // Fixed Glass (No Sash, beading directly inside frame)
      sashQty = 0;
      sashCutW = innerW;
      sashCutH = innerH;
      sashFormulaDescW = `फ्रेम इनर क्लियर चौड़ाई = ${innerW} mm`;
      sashFormulaDescH = `फ्रेम इनर क्लियर ऊँचाई = ${innerH} mm`;
    }

    // 3. Beading Cutting Size
    // User's formula: Sash cutting size me se Beading height 2 baar minus karna h fir -6mm melting ka
    // (ye beading ke height width dono ka h)
    const baseCutW = sashQty > 0 ? sashCutW : innerW;
    const baseCutH = sashQty > 0 ? sashCutH : innerH;

    const beadingCutW = Math.round(baseCutW - 2 * beadingHeight - beadingMeltingDeduction);
    const beadingCutH = Math.round(baseCutH - 2 * beadingHeight - beadingMeltingDeduction);
    const beadingFormulaDescW = `${baseCutW} - (2 × ${beadingHeight}) - ${beadingMeltingDeduction} (Melting) = ${beadingCutW} mm`;
    const beadingFormulaDescH = `${baseCutH} - (2 × ${beadingHeight}) - ${beadingMeltingDeduction} (Melting) = ${beadingCutH} mm`;

    // 4. Glass Cutting Size
    // User's formula: Beading cutting jo aaya usme se -4mm karne par aayega
    const glassCutW = Math.round(beadingCutW - glassBeadingClearance);
    const glassCutH = Math.round(beadingCutH - glassBeadingClearance);
    const glassFormulaDescW = `${beadingCutW} - ${glassBeadingClearance} mm = ${glassCutW} mm`;
    const glassFormulaDescH = `${beadingCutH} - ${glassBeadingClearance} mm = ${glassCutH} mm`;

    // Area calculations
    const glassQty = sashQty > 0 ? sashQty : 1;
    const singleGlassSqM = (glassCutW * glassCutH) / 1000000;
    const singleGlassSqFt = singleGlassSqM * 10.7639;
    const totalGlassSqFt = singleGlassSqFt * glassQty;

    return {
      W,
      H,
      frameCutW,
      frameCutH,
      innerW,
      innerH,
      sashCutW,
      sashCutH,
      sashQty,
      sashFormulaDescW,
      sashFormulaDescH,
      beadingCutW,
      beadingCutH,
      beadingQtyPerSash: 4, // 2 Top/Bot + 2 Left/Right
      totalBeadingPcs: (sashQty > 0 ? sashQty : 1) * 4,
      beadingFormulaDescW,
      beadingFormulaDescH,
      glassCutW,
      glassCutH,
      glassQty,
      glassFormulaDescW,
      glassFormulaDescH,
      singleGlassSqFt: Number(singleGlassSqFt.toFixed(2)),
      totalGlassSqFt: Number(totalGlassSqFt.toFixed(2)),
    };
  }, [
    exactWidth,
    exactHeight,
    simpleTypology,
    frameHeight,
    beadingHeight,
    frameWeldingAllowance,
    overlapAllowance,
    gapAllowance,
    beadingMeltingDeduction,
    glassBeadingClearance,
  ]);

  // =========================================================================
  // OPTION 2: CUSTOM / MULLION STATE (मुलियन वाला कस्टम डिज़ाइन)
  // =========================================================================
  const [customTemplate, setCustomMullionTemplate] = useState<CustomMullionTemplate>(
    currentProject && currentProject.frames && currentProject.frames.length > 0 && currentProject.frames[0].mullions?.length > 0
      ? 'from_canvas'
      : 'top_fixed_bottom_2t'
  );

  const [customTotalW, setCustomTotalW] = useState<number>(() => {
    if (currentProject?.frames?.[0]) return Math.round(currentProject.frames[0].width);
    return 1200;
  });
  const [customTotalH, setCustomTotalH] = useState<number>(() => {
    if (currentProject?.frames?.[0]) return Math.round(currentProject.frames[0].height);
    return 1800;
  });

  const [mullionProfileWidth, setMullionProfileWidth] = useState<number>(74); // 74mm or 60mm mullion face
  const [customMullionPos, setCustomMullionPos] = useState<number>(500); // 500mm transom from top

  const [topSashType, setTopSashType] = useState<'fixed' | 'top_hung' | 'exhaust_fan'>('fixed');
  const [bottomSashType, setBottomSashType] = useState<'slider_2s' | 'casement_single' | 'casement_double' | 'fixed'>('slider_2s');

  const [copiedCustom, setCopiedCustom] = useState<boolean>(false);

  // =========================================================================
  // CUSTOM MULLION MATHEMATICAL ENGINE (SECTIONS & POCKETS DEDUCTION)
  // =========================================================================
  const customCalculations = useMemo(() => {
    const W = Math.max(300, customTotalW);
    const H = Math.max(300, customTotalH);

    // Frame Cutting Size
    const frameCutW = W + frameWeldingAllowance;
    const frameCutH = H + frameWeldingAllowance;

    // Mullion Cutting Length (Cut straight 90° or V-notch to fit between outer frames)
    // Formula: Inner Width or Inner Height + 4mm joint welding/miter allowance
    const mullionLength = Math.max(50, frameCutW - 2 * frameHeight + 4);

    // Upper Section (Top Light) Clear Opening
    // Position customMullionPos is from outer top edge of frame
    const topOuterH = Math.min(H - 300, Math.max(250, customMullionPos));
    const botOuterH = H - topOuterH;

    // Top Pocket Clear Opening
    const topPocketW = Math.max(50, frameCutW - 2 * frameHeight);
    const topPocketH = Math.max(50, topOuterH - frameHeight - mullionProfileWidth / 2);

    // Bottom Pocket Clear Opening
    const botPocketW = Math.max(50, frameCutW - 2 * frameHeight);
    const botPocketH = Math.max(50, botOuterH - frameHeight - mullionProfileWidth / 2);

    // --- TOP SECTION SIZING (Usually Fixed Glass or Top Hung) ---
    let topSashW = 0;
    let topSashH = 0;
    let topBeadingW = 0;
    let topBeadingH = 0;
    let topGlassW = 0;
    let topGlassH = 0;
    let topGlassQty = 1;

    if (topSashType === 'fixed') {
      // Direct fixed glass into top pocket
      topBeadingW = Math.round(topPocketW - 2 * beadingHeight - beadingMeltingDeduction);
      topBeadingH = Math.round(topPocketH - 2 * beadingHeight - beadingMeltingDeduction);
      topGlassW = Math.round(topBeadingW - glassBeadingClearance);
      topGlassH = Math.round(topBeadingH - glassBeadingClearance);
      topGlassQty = 1;
    } else {
      // Top hung openable sash inside pocket
      topSashW = Math.round(topPocketW + overlapAllowance);
      topSashH = Math.round(topPocketH + overlapAllowance);
      topBeadingW = Math.round(topSashW - 2 * beadingHeight - beadingMeltingDeduction);
      topBeadingH = Math.round(topSashH - 2 * beadingHeight - beadingMeltingDeduction);
      topGlassW = Math.round(topBeadingW - glassBeadingClearance);
      topGlassH = Math.round(topBeadingH - glassBeadingClearance);
      topGlassQty = 1;
    }

    // --- BOTTOM SECTION SIZING (Slider or Casement) ---
    let botSashW = 0;
    let botSashH = 0;
    let botSashQty = 2;
    let botBeadingW = 0;
    let botBeadingH = 0;
    let botGlassW = 0;
    let botGlassH = 0;
    let botGlassQty = 2;

    if (bottomSashType === 'slider_2s') {
      // 2-Track Slider in bottom opening
      botSashQty = 2;
      botGlassQty = 2;
      botSashW = Math.round((botPocketW + overlapAllowance + gapAllowance) / 2);
      botSashH = Math.round(botPocketH + overlapAllowance);
      botBeadingW = Math.round(botSashW - 2 * beadingHeight - beadingMeltingDeduction);
      botBeadingH = Math.round(botSashH - 2 * beadingHeight - beadingMeltingDeduction);
      botGlassW = Math.round(botBeadingW - glassBeadingClearance);
      botGlassH = Math.round(botBeadingH - glassBeadingClearance);
    } else if (bottomSashType === 'casement_single') {
      botSashQty = 1;
      botGlassQty = 1;
      botSashW = Math.round(botPocketW + overlapAllowance);
      botSashH = Math.round(botPocketH + overlapAllowance);
      botBeadingW = Math.round(botSashW - 2 * beadingHeight - beadingMeltingDeduction);
      botBeadingH = Math.round(botSashH - 2 * beadingHeight - beadingMeltingDeduction);
      botGlassW = Math.round(botBeadingW - glassBeadingClearance);
      botGlassH = Math.round(botBeadingH - glassBeadingClearance);
    } else if (bottomSashType === 'casement_double') {
      botSashQty = 2;
      botGlassQty = 2;
      botSashW = Math.round((botPocketW + overlapAllowance) / 2);
      botSashH = Math.round(botPocketH + overlapAllowance);
      botBeadingW = Math.round(botSashW - 2 * beadingHeight - beadingMeltingDeduction);
      botBeadingH = Math.round(botSashH - 2 * beadingHeight - beadingMeltingDeduction);
      botGlassW = Math.round(botBeadingW - glassBeadingClearance);
      botGlassH = Math.round(botBeadingH - glassBeadingClearance);
    } else {
      // Bottom Fixed Glass
      botSashQty = 0;
      botGlassQty = 1;
      botBeadingW = Math.round(botPocketW - 2 * beadingHeight - beadingMeltingDeduction);
      botBeadingH = Math.round(botPocketH - 2 * beadingHeight - beadingMeltingDeduction);
      botGlassW = Math.round(botBeadingW - glassBeadingClearance);
      botGlassH = Math.round(botBeadingH - glassBeadingClearance);
    }

    // Total Glass Area
    const topAreaSqFt = Number((((topGlassW * topGlassH) / 1000000) * 10.7639 * topGlassQty).toFixed(2));
    const botAreaSqFt = Number((((botGlassW * botGlassH) / 1000000) * 10.7639 * botGlassQty).toFixed(2));
    const totalCustomGlassSqFt = Number((topAreaSqFt + botAreaSqFt).toFixed(2));

    return {
      W,
      H,
      frameCutW,
      frameCutH,
      mullionLength,
      topOuterH,
      botOuterH,
      topPocketW,
      topPocketH,
      botPocketW,
      botPocketH,
      topSashW,
      topSashH,
      topBeadingW,
      topBeadingH,
      topGlassW,
      topGlassH,
      topGlassQty,
      botSashW,
      botSashH,
      botSashQty,
      botBeadingW,
      botBeadingH,
      botGlassW,
      botGlassH,
      botGlassQty,
      topAreaSqFt,
      botAreaSqFt,
      totalCustomGlassSqFt,
    };
  }, [
    customTotalW,
    customTotalH,
    customMullionPos,
    mullionProfileWidth,
    frameHeight,
    beadingHeight,
    topSashType,
    bottomSashType,
    frameWeldingAllowance,
    overlapAllowance,
    gapAllowance,
    beadingMeltingDeduction,
    glassBeadingClearance,
  ]);

  // Copy Simple sizes to clipboard
  const handleCopySimple = () => {
    const s = simpleCalculations;
    const text =
      `=== uPVC / ALUM GLASS & PROFILE CUTTING SHEET ===\n` +
      `Design: ${simpleTypology.toUpperCase().replace(/_/g, ' ')}\n` +
      `Exact Size: ${s.W} × ${s.H} mm\n` +
      `-----------------------------------------------\n` +
      `1. FRAME CUTTING SIZE (+6mm):\n` +
      `   Width:  ${s.frameCutW} mm (Qty: 2, 45°/45°)\n` +
      `   Height: ${s.frameCutH} mm (Qty: 2, 45°/45°)\n\n` +
      `2. SASH CUTTING SIZE (Frame H=${frameHeight}mm, +16mm overlap, +6mm gap):\n` +
      (s.sashQty > 0
        ? `   Width:  ${s.sashCutW} mm (Qty: ${s.sashQty})\n   Height: ${s.sashCutH} mm (Qty: ${s.sashQty})\n\n`
        : `   Fixed Glass (No Sash)\n\n`) +
      `3. BEADING CUTTING SIZE (Beading H=${beadingHeight}mm, -6mm melting):\n` +
      `   Width:  ${s.beadingCutW} mm (Qty: ${s.glassQty * 2})\n` +
      `   Height: ${s.beadingCutH} mm (Qty: ${s.glassQty * 2})\n\n` +
      `4. GLASS CUTTING SIZE (-4mm clearance):\n` +
      `   GLASS:  ${s.glassCutW} × ${s.glassCutH} mm (Qty: ${s.glassQty} Pcs)\n` +
      `   Total Glass Area: ${s.totalGlassSqFt} Sq.Ft\n` +
      `===============================================`;

    navigator.clipboard.writeText(text);
    setCopiedSimple(true);
    setTimeout(() => setCopiedSimple(false), 3000);
  };

  // Copy Custom sizes to clipboard
  const handleCopyCustom = () => {
    const c = customCalculations;
    const text =
      `=== uPVC MULLION WINDOW GLASS & PROFILE SHEET ===\n` +
      `Exact Size: ${c.W} × ${c.H} mm (Transom @ ${c.topOuterH}mm from top)\n` +
      `-----------------------------------------------\n` +
      `1. FRAME CUTTING SIZE (+6mm):\n` +
      `   Width:  ${c.frameCutW} mm (Qty: 2, 45°/45°)\n` +
      `   Height: ${c.frameCutH} mm (Qty: 2, 45°/45°)\n\n` +
      `2. TRANSOM / MULLION CUTTING SIZE (90° Square):\n` +
      `   Length: ${c.mullionLength} mm (Qty: 1)\n\n` +
      `3. TOP SECTION (Top Light - ${topSashType.toUpperCase()}):\n` +
      `   Opening: ${c.topPocketW} × ${c.topPocketH} mm\n` +
      (topSashType !== 'fixed' ? `   Sash:    ${c.topSashW} × ${c.topSashH} mm\n` : '') +
      `   Beading: ${c.topBeadingW} × ${c.topBeadingH} mm\n` +
      `   GLASS:   ${c.topGlassW} × ${c.topGlassH} mm (Qty: ${c.topGlassQty} Pc, ${c.topAreaSqFt} Sq.Ft)\n\n` +
      `4. BOTTOM SECTION (${bottomSashType.toUpperCase()}):\n` +
      `   Opening: ${c.botPocketW} × ${c.botPocketH} mm\n` +
      (c.botSashQty > 0 ? `   Sash:    ${c.botSashW} × ${c.botSashH} mm (Qty: ${c.botSashQty})\n` : '') +
      `   Beading: ${c.botBeadingW} × ${c.botBeadingH} mm (Qty: ${c.botGlassQty * 4})\n` +
      `   GLASS:   ${c.botGlassW} × ${c.botGlassH} mm (Qty: ${c.botGlassQty} Pcs, ${c.botAreaSqFt} Sq.Ft)\n\n` +
      `TOTAL GLASS AREA: ${c.totalCustomGlassSqFt} Sq.Ft\n` +
      `===============================================`;

    navigator.clipboard.writeText(text);
    setCopiedCustom(true);
    setTimeout(() => setCopiedCustom(false), 3000);
  };

  // Print function
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-2 sm:p-4 animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-6xl h-[95vh] flex flex-col shadow-2xl overflow-hidden text-slate-100 font-sans">
        {/* Top Header */}
        <div className="px-5 py-3.5 bg-slate-800/90 border-b border-slate-700/80 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Calculator className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  ग्लास व सैश साइज कैलकुलेटर (Glass & Profile Sizing Engine)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  WORKSHOP FORMULAS
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                फ्रेम कटिंग (+6mm), सैश कटिंग (-2×Frame H +16mm +6mm), बीडिंग (-2×Beading H -6mm) व ग्लास साइज (-4mm)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Print Sheet (प्रिंट करें)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">प्रिंट (Print)</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition border border-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2-Option Tabs Bar as explicitly requested: Simple vs Custom (Mullion) */}
        <div className="px-5 py-2.5 bg-slate-800/50 border-b border-slate-700/60 flex items-center justify-between flex-wrap gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 p-1 bg-slate-950/60 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveMode('simple')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition cursor-pointer ${
                activeMode === 'simple'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Ruler className="w-4 h-4" />
              <span>ऑप्शन 1: साधारण कैलकुलेटर (Simple 2T, 3T, Casement)</span>
            </button>

            <button
              onClick={() => setActiveMode('custom_mullion')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black transition cursor-pointer ${
                activeMode === 'custom_mullion'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <SplitSquareVertical className="w-4 h-4" />
              <span>ऑप्शन 2: कस्टम डिज़ाइन (Custom Mullions & Partitions)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>सटीक मिलीमीटर (mm) कटिंग व ग्लास फॉर्मूला लागू</span>
          </div>
        </div>

        {/* Scrollable Main Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-slate-950/30">
          {/* ================================================================= */}
          {/* MODE 1: SIMPLE CALCULATOR (साधारण - 2T, 3T, Casement Window/Door) */}
          {/* ================================================================= */}
          {activeMode === 'simple' && (
            <div className="space-y-6">
              {/* Top Controls Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Typology Selector */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-400" />
                      1. डिज़ाइन का प्रकार (Typology)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: '2t_slider', name: '2-Track Slider (2 पल्ले)', icon: '↔️' },
                      { id: '3t_slider', name: '3-Track Slider (3 पल्ले)', icon: '◀▶' },
                      { id: '2t_4p_slider', name: '4-Panel Slider (Fix-Slide)', icon: '🔒' },
                      { id: 'casement_single', name: 'Casement Window (सिंगल)', icon: '🪟' },
                      { id: 'casement_double', name: 'French Window (डबल पल्ला)', icon: '🚪' },
                      { id: 'casement_door', name: 'Casement Door (दरवाजा)', icon: '🚪' },
                      { id: 'fixed_glass', name: 'Fixed Glass (फिक्स ग्लास)', icon: '🖼️' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setSimpleTypology(t.id as SimpleTypology)}
                        className={`px-3 py-2.5 rounded-lg text-left text-xs font-bold transition border cursor-pointer flex items-center gap-2 ${
                          simpleTypology === t.id
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/60 shadow-xs'
                            : 'bg-slate-800/60 text-slate-300 border-slate-700/60 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="text-sm">{t.icon}</span>
                        <span className="truncate">{t.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Window / Door Exact Size Inputs */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-emerald-400" />
                      2. विंडो / डोर का एक्सैक्ट साइज (mm)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        चौड़ाई (Exact Width mm)
                      </label>
                      <input
                        type="number"
                        value={exactWidth}
                        onChange={(e) => setExactWidth(Number(e.target.value) || 0)}
                        step={1}
                        min={200}
                        max={6000}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-lg font-mono font-black text-white focus:outline-hidden focus:border-blue-500"
                      />
                      <span className="text-[10px] text-slate-500 block mt-1">
                        {(exactWidth / 304.8).toFixed(1)} Ft / {(exactWidth / 25.4).toFixed(1)} In
                      </span>
                    </div>

                    <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        ऊँचाई (Exact Height mm)
                      </label>
                      <input
                        type="number"
                        value={exactHeight}
                        onChange={(e) => setExactHeight(Number(e.target.value) || 0)}
                        step={1}
                        min={200}
                        max={4000}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-lg font-mono font-black text-white focus:outline-hidden focus:border-blue-500"
                      />
                      <span className="text-[10px] text-slate-500 block mt-1">
                        {(exactHeight / 304.8).toFixed(1)} Ft / {(exactHeight / 25.4).toFixed(1)} In
                      </span>
                    </div>
                  </div>

                  {/* Preset Dimension Buttons */}
                  <div className="pt-1">
                    <div className="text-[10px] font-bold text-slate-400 mb-1.5">रेडीमेड साइज (Quick Presets):</div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickPresets.map((p, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            setExactWidth(p.w);
                            setExactHeight(p.h);
                          }}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-mono border border-slate-700 transition cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Profile & Factory Parameters */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      3. प्रोफाइल व कटिंग पैरामीटर (Settings)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-0.5 font-bold">
                        फ्रेम फेस हाइट (mm)
                      </label>
                      <input
                        type="number"
                        value={frameHeight}
                        onChange={(e) => setFrameHeight(Number(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm font-mono font-bold text-amber-300"
                      />
                      <span className="text-[10px] text-slate-500">Default 60mm</span>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 block mb-0.5 font-bold">
                        बीडिंग हाइट (mm)
                      </label>
                      <input
                        type="number"
                        value={beadingHeight}
                        onChange={(e) => setBeadingHeight(Number(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm font-mono font-bold text-amber-300"
                      />
                      <span className="text-[10px] text-slate-500">Default 20mm</span>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 block mb-0.5 font-bold">
                        ओवरलैप (+16mm)
                      </label>
                      <input
                        type="number"
                        value={overlapAllowance}
                        onChange={(e) => setOverlapAllowance(Number(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm font-mono font-bold text-cyan-300"
                      />
                      <span className="text-[10px] text-slate-500">+16 Overlap</span>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 block mb-0.5 font-bold">
                        गैप अलाउंस (+6mm)
                      </label>
                      <input
                        type="number"
                        value={gapAllowance}
                        onChange={(e) => setGapAllowance(Number(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm font-mono font-bold text-cyan-300"
                      />
                      <span className="text-[10px] text-slate-500">+6 No Gap</span>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400 bg-slate-950/40 p-2 rounded border border-slate-800">
                    <span>बीडिंग मेल्टिंग: <strong className="text-white">-{beadingMeltingDeduction}mm</strong></span>
                    <span>ग्लास क्लीयरेंस: <strong className="text-white">-{glassBeadingClearance}mm</strong></span>
                  </div>
                </div>
              </div>

              {/* Step-by-Step Live Calculation Cards matching User's exact prompt */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                    स्टेप-बाय-स्टेप कटिंग व ग्लास साइज कैलकुलेशन (Step-by-Step Breakdown)
                  </h3>
                  <button
                    onClick={handleCopySimple}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {copiedSimple ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSimple ? 'कॉपी हो गया! (Copied)' : 'साइज कॉपी करें (Copy All)'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Step 1 & 2: Frame Cutting Size */}
                  <div className="bg-slate-900 border-2 border-blue-500/40 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden group hover:border-blue-500 transition">
                    <div className="absolute top-0 right-0 px-2.5 py-0.5 rounded-bl-lg bg-blue-600 text-[10px] font-black uppercase text-white">
                      STEP 1: FRAME
                    </div>
                    <div>
                      <div className="text-xs font-bold text-blue-400 mb-1">1. आउटर फ्रेम कटिंग साइज (+6mm)</div>
                      <div className="text-[11px] text-slate-400 mb-3">
                        एक्सैक्ट साइज में +6mm जुड़ने पर (3mm दोनों साइड कॉर्नर वेल्डिंग/मेल्टिंग)
                      </div>

                      <div className="space-y-2 bg-slate-950/70 p-3 rounded-lg font-mono">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">टॉप व बॉटम फ्रेम:</span>
                          <span className="font-bold text-white text-sm">
                            {simpleCalculations.frameCutW} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {simpleCalculations.W} + 6 = {simpleCalculations.frameCutW} mm (Qty: 2, 45°)
                        </div>

                        <div className="border-t border-slate-800 my-1"></div>

                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">लेफ्ट व राइट फ्रेम:</span>
                          <span className="font-bold text-white text-sm">
                            {simpleCalculations.frameCutH} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {simpleCalculations.H} + 6 = {simpleCalculations.frameCutH} mm (Qty: 2, 45°)
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 text-[11px] text-blue-300/80 bg-blue-950/30 px-2.5 py-1.5 rounded border border-blue-900/50 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                      <span>कट्स: 45°/45° माइटर कट (4 पीस)</span>
                    </div>
                  </div>

                  {/* Step 3: Sash Cutting Size */}
                  <div className="bg-slate-900 border-2 border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden group hover:border-emerald-500 transition">
                    <div className="absolute top-0 right-0 px-2.5 py-0.5 rounded-bl-lg bg-emerald-600 text-[10px] font-black uppercase text-white">
                      STEP 2: SASH
                    </div>
                    <div>
                      <div className="text-xs font-bold text-emerald-400 mb-1">2. सैश कटिंग साइज (-2×Frame H +16mm)</div>
                      <div className="text-[11px] text-slate-400 mb-3">
                        फ्रेम हाइट 2 बार माइनस + 16mm ओवरलैप (+6mm गैप)
                      </div>

                      {simpleCalculations.sashQty > 0 ? (
                        <div className="space-y-2 bg-slate-950/70 p-3 rounded-lg font-mono">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-400">सैश चौड़ाई (W):</span>
                            <span className="font-bold text-emerald-300 text-sm">
                              {simpleCalculations.sashCutW} mm
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate" title={simpleCalculations.sashFormulaDescW}>
                            {simpleCalculations.sashFormulaDescW}
                          </div>

                          <div className="border-t border-slate-800 my-1"></div>

                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-400">सैश ऊँचाई (H):</span>
                            <span className="font-bold text-emerald-300 text-sm">
                              {simpleCalculations.sashCutH} mm
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate" title={simpleCalculations.sashFormulaDescH}>
                            {simpleCalculations.sashFormulaDescH}
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-950/70 p-4 rounded-lg text-center text-xs text-slate-400">
                          फिक्स ग्लास (No Sash Profile Required)
                        </div>
                      )}
                    </div>

                    <div className="mt-3 text-[11px] text-emerald-300/80 bg-emerald-950/30 px-2.5 py-1.5 rounded border border-emerald-900/50 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      <span>
                        कुल सैश: <strong className="text-white">{simpleCalculations.sashQty} पल्ले</strong> ({simpleCalculations.sashQty * 2} W + {simpleCalculations.sashQty * 2} H पीस)
                      </span>
                    </div>
                  </div>

                  {/* Step 4: Beading Cutting Size */}
                  <div className="bg-slate-900 border-2 border-amber-500/40 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden group hover:border-amber-500 transition">
                    <div className="absolute top-0 right-0 px-2.5 py-0.5 rounded-bl-lg bg-amber-600 text-[10px] font-black uppercase text-white">
                      STEP 3: BEADING
                    </div>
                    <div>
                      <div className="text-xs font-bold text-amber-400 mb-1">3. बीडिंग कटिंग साइज (-2×Beading -6mm)</div>
                      <div className="text-[11px] text-slate-400 mb-3">
                        सैश कटिंग में से 2×बीडिंग हाइट माइनस फिर -6mm मेल्टिंग
                      </div>

                      <div className="space-y-2 bg-slate-950/70 p-3 rounded-lg font-mono">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">बीडिंग चौड़ाई (W):</span>
                          <span className="font-bold text-amber-300 text-sm">
                            {simpleCalculations.beadingCutW} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate" title={simpleCalculations.beadingFormulaDescW}>
                          {simpleCalculations.beadingFormulaDescW}
                        </div>

                        <div className="border-t border-slate-800 my-1"></div>

                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-400">बीडिंग ऊँचाई (H):</span>
                          <span className="font-bold text-amber-300 text-sm">
                            {simpleCalculations.beadingCutH} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate" title={simpleCalculations.beadingFormulaDescH}>
                          {simpleCalculations.beadingFormulaDescH}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 text-[11px] text-amber-300/80 bg-amber-950/30 px-2.5 py-1.5 rounded border border-amber-900/50 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                      <span>
                        कुल बीडिंग: <strong className="text-white">{simpleCalculations.totalBeadingPcs} पीस</strong> (45° miter cuts)
                      </span>
                    </div>
                  </div>

                  {/* Step 5: Final Glass Cutting Size */}
                  <div className="bg-slate-900 border-2 border-cyan-400 rounded-xl p-4 flex flex-col justify-between relative overflow-hidden shadow-lg shadow-cyan-500/10 group hover:border-cyan-300 transition">
                    <div className="absolute top-0 right-0 px-2.5 py-0.5 rounded-bl-lg bg-cyan-600 text-[10px] font-black uppercase text-white animate-pulse">
                      STEP 4: FINAL GLASS
                    </div>
                    <div>
                      <div className="text-xs font-bold text-cyan-300 mb-1 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        4. फाइनल ग्लास कटिंग साइज (-4mm)
                      </div>
                      <div className="text-[11px] text-slate-400 mb-3">
                        बीडिंग कटिंग साइज में से -4mm करने पर प्राप्त साइज
                      </div>

                      <div className="space-y-2 bg-slate-950/90 p-3 rounded-lg font-mono border border-cyan-500/30">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-cyan-200">ग्लास चौड़ाई:</span>
                          <span className="font-extrabold text-cyan-300 text-base">
                            {simpleCalculations.glassCutW} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {simpleCalculations.glassFormulaDescW}
                        </div>

                        <div className="border-t border-slate-800 my-1"></div>

                        <div className="flex justify-between items-center text-xs">
                          <span className="text-cyan-200">ग्लास ऊँचाई:</span>
                          <span className="font-extrabold text-cyan-300 text-base">
                            {simpleCalculations.glassCutH} mm
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {simpleCalculations.glassFormulaDescH}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 text-xs text-cyan-100 bg-cyan-950/50 p-2 rounded border border-cyan-800 flex items-center justify-between">
                      <span>ग्लास पीस: <strong className="text-white text-sm">{simpleCalculations.glassQty} पीस</strong></span>
                      <span>कुल एरिया: <strong className="text-cyan-300 text-sm">{simpleCalculations.totalGlassSqFt} Sq.Ft</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Complete Workshop Cutting Sheet Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
                <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-black uppercase tracking-wider text-white">
                      कारखाना प्रोडक्शन कटिंग शीट (Workshop Production Cutting Table)
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    Window Type: <strong className="text-white">{simpleTypology.toUpperCase().replace(/_/g, ' ')}</strong> | Outer Size: <strong className="text-white">{simpleCalculations.W} × {simpleCalculations.H} mm</strong>
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-950 text-slate-300 font-bold border-b border-slate-800">
                        <th className="px-3 py-2.5 text-center">क्र. सं.</th>
                        <th className="px-3 py-2.5">आइटम / प्रोफाइल विवरण</th>
                        <th className="px-3 py-2.5 text-center">कटिंग फार्मूला (Deduction)</th>
                        <th className="px-3 py-2.5 text-center">कटिंग चौड़ाई (W mm)</th>
                        <th className="px-3 py-2.5 text-center">कटिंग ऊँचाई (H mm)</th>
                        <th className="px-3 py-2.5 text-center">मात्रा (Qty)</th>
                        <th className="px-3 py-2.5 text-center">कटिंग एंगल (Mitre)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {/* 1. Outer Frame Horizontal */}
                      <tr className="hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 text-center text-slate-400">1</td>
                        <td className="px-3 py-2.5 font-bold text-white">
                          आउटर फ्रेम (Top / Bottom Track)
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400">Exact Width + 6 mm</td>
                        <td className="px-3 py-2.5 text-center font-bold text-blue-300 text-sm">
                          {simpleCalculations.frameCutW}
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                        <td className="px-3 py-2.5 text-center font-bold text-white">2 Pcs</td>
                        <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                      </tr>

                      {/* 2. Outer Frame Vertical */}
                      <tr className="hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 text-center text-slate-400">2</td>
                        <td className="px-3 py-2.5 font-bold text-white">
                          आउटर फ्रेम (Left / Right Track)
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400">Exact Height + 6 mm</td>
                        <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                        <td className="px-3 py-2.5 text-center font-bold text-blue-300 text-sm">
                          {simpleCalculations.frameCutH}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-white">2 Pcs</td>
                        <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                      </tr>

                      {/* 3. Sash Profiles */}
                      {simpleCalculations.sashQty > 0 && (
                        <>
                          <tr className="hover:bg-slate-800/40 bg-emerald-950/10">
                            <td className="px-3 py-2.5 text-center text-slate-400">3</td>
                            <td className="px-3 py-2.5 font-bold text-emerald-300">
                              सैश प्रोफाइल (Sash Top/Bottom Rails)
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-400 text-[10px]">
                              (-2×Frame H + 16mm + 6mm) ÷ {simpleCalculations.sashQty}
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-emerald-300 text-sm">
                              {simpleCalculations.sashCutW}
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                            <td className="px-3 py-2.5 text-center font-bold text-white">
                              {simpleCalculations.sashQty * 2} Pcs
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                          </tr>

                          <tr className="hover:bg-slate-800/40 bg-emerald-950/10">
                            <td className="px-3 py-2.5 text-center text-slate-400">4</td>
                            <td className="px-3 py-2.5 font-bold text-emerald-300">
                              सैश प्रोफाइल (Sash Left/Right Stile)
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-400 text-[10px]">
                              -2×Frame H + 16mm Overlap
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                            <td className="px-3 py-2.5 text-center font-bold text-emerald-300 text-sm">
                              {simpleCalculations.sashCutH}
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-white">
                              {simpleCalculations.sashQty * 2} Pcs
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                          </tr>
                        </>
                      )}

                      {/* 4. Beading Profiles */}
                      <tr className="hover:bg-slate-800/40 bg-amber-950/10">
                        <td className="px-3 py-2.5 text-center text-slate-400">5</td>
                        <td className="px-3 py-2.5 font-bold text-amber-300">
                          ग्लेज़िंग बीडिंग (Glazing Bead W)
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400 text-[10px]">
                          Sash Cut W - (2×Beading H) - 6mm
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-amber-300 text-sm">
                          {simpleCalculations.beadingCutW}
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                        <td className="px-3 py-2.5 text-center font-bold text-white">
                          {simpleCalculations.glassQty * 2} Pcs
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                      </tr>

                      <tr className="hover:bg-slate-800/40 bg-amber-950/10">
                        <td className="px-3 py-2.5 text-center text-slate-400">6</td>
                        <td className="px-3 py-2.5 font-bold text-amber-300">
                          ग्लेज़िंग बीडिंग (Glazing Bead H)
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400 text-[10px]">
                          Sash Cut H - (2×Beading H) - 6mm
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-500">-</td>
                        <td className="px-3 py-2.5 text-center font-bold text-amber-300 text-sm">
                          {simpleCalculations.beadingCutH}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-white">
                          {simpleCalculations.glassQty * 2} Pcs
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-400">45° / 45°</td>
                      </tr>

                      {/* 5. Final Glass Panes */}
                      <tr className="bg-cyan-950/30 hover:bg-cyan-950/50 border-t-2 border-cyan-500/40 font-bold">
                        <td className="px-3 py-3 text-center text-cyan-300">★</td>
                        <td className="px-3 py-3 text-cyan-300 text-sm flex items-center gap-2">
                          <span>🪟 ग्लास साइज (Final Glass Pane)</span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-cyan-500/20 text-cyan-200">
                            Toughened / DGU
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-cyan-200/80 text-[11px]">
                          Beading Cutting - 4 mm
                        </td>
                        <td className="px-3 py-3 text-center text-cyan-300 text-base font-extrabold">
                          {simpleCalculations.glassCutW} mm
                        </td>
                        <td className="px-3 py-3 text-center text-cyan-300 text-base font-extrabold">
                          {simpleCalculations.glassCutH} mm
                        </td>
                        <td className="px-3 py-3 text-center text-white text-sm font-extrabold">
                          {simpleCalculations.glassQty} Pcs
                        </td>
                        <td className="px-3 py-3 text-center text-cyan-200 text-xs">
                          {simpleCalculations.totalGlassSqFt} Sq.Ft
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODE 2: CUSTOM / MULLION DESIGN (मुलियन वाला कस्टम डिज़ाइन) */}
          {/* ================================================================= */}
          {activeMode === 'custom_mullion' && (
            <div className="space-y-6">
              {/* Template & Dimension Inputs */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 1. Custom Template Selector */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <SplitSquareVertical className="w-3.5 h-3.5 text-indigo-400" />
                      1. मुलियन डिज़ाइन चुनें (Template)
                    </span>
                  </div>

                  <div className="space-y-2">
                    {[
                      {
                        id: 'top_fixed_bottom_2t',
                        name: 'टॉप फिक्स + बॉटम 2T स्लाइडर (Top Light + Slider)',
                        desc: 'ऊपर फिक्स ग्लास, नीचे 2-ट्रैक स्लाइडिंग विंडो',
                        icon: '🪟',
                      },
                      {
                        id: 'top_fixed_bottom_casement',
                        name: 'टॉप फिक्स + बॉटम केसमेंट (Top Light + Casement)',
                        desc: 'ऊपर फिक्स ग्लास, नीचे ओपन होने वाला पल्ला',
                        icon: '🚪',
                      },
                      {
                        id: 'door_with_top_light',
                        name: 'डोर विद टॉप लाइट (Door + Transom)',
                        desc: 'ऊपर 400mm फिक्स, नीचे 2000mm मुख्य दरवाजा',
                        icon: '🚪',
                      },
                      {
                        id: 'three_bay_mullions',
                        name: '3-Bay Window (मुलियन पार्टीशन 3 हिस्से)',
                        desc: '2 वर्टिकल मुलियन, 3 बराबर या कस्टम हिस्से',
                        icon: '🏛️',
                      },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          setCustomMullionTemplate(t.id as CustomMullionTemplate);
                          if (t.id === 'door_with_top_light') {
                            setCustomTotalW(900);
                            setCustomTotalH(2400);
                            setCustomMullionPos(400);
                            setTopSashType('fixed');
                            setBottomSashType('casement_single');
                          } else if (t.id === 'top_fixed_bottom_2t') {
                            setCustomTotalW(1200);
                            setCustomTotalH(1800);
                            setCustomMullionPos(500);
                            setTopSashType('fixed');
                            setBottomSashType('slider_2s');
                          } else if (t.id === 'top_fixed_bottom_casement') {
                            setCustomTotalW(1000);
                            setCustomTotalH(1600);
                            setCustomMullionPos(450);
                            setTopSashType('fixed');
                            setBottomSashType('casement_single');
                          }
                        }}
                        className={`w-full p-2.5 rounded-lg text-left text-xs transition border cursor-pointer flex items-start gap-2.5 ${
                          customTemplate === t.id
                            ? 'bg-indigo-600/20 text-indigo-200 border-indigo-500/60 shadow-xs'
                            : 'bg-slate-800/60 text-slate-300 border-slate-700/60 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="text-base mt-0.5">{t.icon}</span>
                        <div>
                          <div className="font-bold">{t.name}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{t.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Total Assembly Dimensions */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-emerald-400" />
                      2. कुल बाहरी साइज (Overall Assembly mm)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        कुल चौड़ाई (Width mm)
                      </label>
                      <input
                        type="number"
                        value={customTotalW}
                        onChange={(e) => setCustomTotalW(Number(e.target.value) || 0)}
                        step={1}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-lg font-mono font-black text-white focus:outline-hidden focus:border-indigo-500"
                      />
                    </div>

                    <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        कुल ऊँचाई (Height mm)
                      </label>
                      <input
                        type="number"
                        value={customTotalH}
                        onChange={(e) => setCustomTotalH(Number(e.target.value) || 0)}
                        step={1}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-lg font-mono font-black text-white focus:outline-hidden focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Transom Position Slider / Input */}
                  <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-300 font-bold">ट्रांसॉम (मुलियन) की दूरी टॉप से:</span>
                      <span className="font-mono font-black text-indigo-300 text-sm">{customMullionPos} mm</span>
                    </div>
                    <input
                      type="range"
                      min={250}
                      max={Math.max(300, customTotalH - 300)}
                      step={10}
                      value={customMullionPos}
                      onChange={(e) => setCustomMullionPos(Number(e.target.value))}
                      className="w-full accent-indigo-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>ऊपर का हिस्सा: {customCalculations.topOuterH} mm</span>
                      <span>नीचे का हिस्सा: {customCalculations.botOuterH} mm</span>
                    </div>
                  </div>
                </div>

                {/* 3. Section Types & Mullion Width */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      3. सेक्शन्स व प्रोफाइल सेटिंग (Pockets)
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        ऊपर का सेक्शन (Top Section Type):
                      </label>
                      <select
                        value={topSashType}
                        onChange={(e) => setTopSashType(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <option value="fixed">फिक्स ग्लास (Fixed Glass Pane)</option>
                        <option value="top_hung">टॉप हंग वेंटिलेटर (Top Hung Window)</option>
                        <option value="exhaust_fan">एग्जॉस्ट फैन कटआउट (Exhaust Fan)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        नीचे का सेक्शन (Bottom Section Type):
                      </label>
                      <select
                        value={bottomSashType}
                        onChange={(e) => setBottomSashType(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <option value="slider_2s">2-ट्रैक स्लाइडर (2-Track 2-Panel Slider)</option>
                        <option value="casement_single">केसमेंट ओपन सिंगल (Single Openable)</option>
                        <option value="casement_double">डबल पल्ला (Double French Leaf)</option>
                        <option value="fixed">फिक्स ग्लास (Bottom Fixed Glass)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-[10px] text-slate-400 block font-bold">मुलियन प्रोफाइल चौड़ाई</label>
                        <input
                          type="number"
                          value={mullionProfileWidth}
                          onChange={(e) => setMullionProfileWidth(Number(e.target.value) || 0)}
                          className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono font-bold text-white"
                        />
                        <span className="text-[9px] text-slate-500">Default 74mm</span>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block font-bold">फ्रेम प्रोफाइल हाइट</label>
                        <input
                          type="number"
                          value={frameHeight}
                          onChange={(e) => setFrameHeight(Number(e.target.value) || 0)}
                          className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono font-bold text-white"
                        />
                        <span className="text-[9px] text-slate-500">Default 60mm</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Visual CAD Representation & Step Details */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Interactive 2D Visual Box */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col items-center justify-center">
                  <div className="text-xs font-bold text-slate-300 mb-3 flex items-center justify-between w-full">
                    <span>CAD एलिवेशन व ग्लास साइज लेआउट</span>
                    <span className="text-indigo-400 font-mono text-[11px]">{customCalculations.W} × {customCalculations.H} mm</span>
                  </div>

                  <div className="relative w-full max-w-[280px] h-[340px] bg-slate-950 rounded-xl border-4 border-slate-700 p-2 flex flex-col justify-between shadow-inner">
                    {/* Top Pocket Visual */}
                    <div
                      style={{ height: `${(customCalculations.topOuterH / customCalculations.H) * 100}%` }}
                      className="w-full bg-blue-500/15 border-2 border-dashed border-blue-400/80 rounded flex flex-col items-center justify-center text-center p-1 relative overflow-hidden"
                    >
                      <div className="text-[10px] font-black text-blue-300 uppercase tracking-wider">
                        टॉप फिक्स (Top Light)
                      </div>
                      <div className="font-mono text-xs font-black text-white mt-0.5">
                        {customCalculations.topGlassW} × {customCalculations.topGlassH} mm
                      </div>
                      <div className="text-[9px] text-blue-200 mt-0.5">
                        {customCalculations.topAreaSqFt} Sq.Ft (Qty: {customCalculations.topGlassQty})
                      </div>
                    </div>

                    {/* Transom Mullion Visual Bar */}
                    <div className="w-full h-3 bg-slate-600 border-y border-slate-500 flex items-center justify-center text-[8px] font-bold text-white my-1 shadow-xs">
                      मुलियन 74mm ({customCalculations.mullionLength}mm कट)
                    </div>

                    {/* Bottom Pocket Visual */}
                    <div
                      style={{ height: `${(customCalculations.botOuterH / customCalculations.H) * 100}%` }}
                      className="w-full bg-emerald-500/15 border-2 border-emerald-400/80 rounded flex flex-col items-center justify-center text-center p-1 relative overflow-hidden"
                    >
                      <div className="text-[10px] font-black text-emerald-300 uppercase tracking-wider">
                        बॉटम ({bottomSashType.toUpperCase().replace(/_/g, ' ')})
                      </div>
                      <div className="font-mono text-sm font-black text-emerald-200 mt-0.5">
                        {customCalculations.botGlassW} × {customCalculations.botGlassH} mm
                      </div>
                      <div className="text-[9px] text-emerald-300/80 mt-0.5">
                        {customCalculations.botGlassQty} Pcs ({customCalculations.botAreaSqFt} Sq.Ft)
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-[11px] text-slate-400 text-center font-mono">
                    कुल ग्लास एरिया: <strong className="text-white text-xs">{customCalculations.totalCustomGlassSqFt} Sq.Ft</strong>
                  </div>
                </div>

                {/* Section-by-Section Cutting Breakdown */}
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      मुलियन विंडो के प्रत्येक सेक्शन का कटिंग व ग्लास माप
                    </h4>
                    <button
                      onClick={handleCopyCustom}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {copiedCustom ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCustom ? 'कॉपी हो गया! (Copied)' : 'मुलियन साइज कॉपी करें (Copy)'}</span>
                    </button>
                  </div>

                  {/* 1. Mullion & Frame Cut Card */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
                      <span className="text-[11px] font-bold text-blue-400 block mb-1">
                        1. आउटर फ्रेम कटिंग (+6mm):
                      </span>
                      <div className="font-mono text-xs text-white space-y-1">
                        <div>W: <strong>{customCalculations.frameCutW} mm</strong> (Top/Bot 2 Pcs, 45°)</div>
                        <div>H: <strong>{customCalculations.frameCutH} mm</strong> (Left/Right 2 Pcs, 45°)</div>
                      </div>
                    </div>

                    <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
                      <span className="text-[11px] font-bold text-amber-400 block mb-1">
                        2. ट्रांसॉम / मुलियन कटिंग (90° Straight Cut):
                      </span>
                      <div className="font-mono text-xs text-white space-y-1">
                        <div>कटिंग लंबाई: <strong className="text-amber-300 text-sm">{customCalculations.mullionLength} mm</strong> (Qty: 1)</div>
                        <div className="text-[10px] text-slate-400">फॉर्मूला: Frame Cut W - 2×Frame H + 4mm joint</div>
                      </div>
                    </div>
                  </div>

                  {/* 2. Top Light Section Details */}
                  <div className="bg-slate-900 border border-blue-500/30 rounded-xl p-3.5 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold text-blue-400 border-b border-slate-800 pb-1.5">
                      <span>3. टॉप लाइट सेक्शन (Top Light - {topSashType.toUpperCase()}):</span>
                      <span className="text-slate-400">क्लियर ओपनिंग: {customCalculations.topPocketW} × {customCalculations.topPocketH} mm</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                      {topSashType !== 'fixed' && (
                        <div className="bg-slate-950/80 p-2 rounded">
                          <span className="text-[10px] text-slate-400 block">सैश कटिंग:</span>
                          <strong className="text-emerald-300">{customCalculations.topSashW} × {customCalculations.topSashH} mm</strong>
                        </div>
                      )}
                      <div className="bg-slate-950/80 p-2 rounded">
                        <span className="text-[10px] text-slate-400 block">बीडिंग कटिंग (-6mm):</span>
                        <strong className="text-amber-300">{customCalculations.topBeadingW} × {customCalculations.topBeadingH} mm</strong>
                      </div>
                      <div className="bg-slate-950/80 p-2 rounded border border-cyan-500/40">
                        <span className="text-[10px] text-cyan-300 block font-bold">★ टॉप ग्लास साइज (-4mm):</span>
                        <strong className="text-cyan-300 text-sm">{customCalculations.topGlassW} × {customCalculations.topGlassH} mm</strong>
                      </div>
                    </div>
                  </div>

                  {/* 3. Bottom Section Details */}
                  <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold text-emerald-400 border-b border-slate-800 pb-1.5">
                      <span>4. बॉटम सेक्शन ({bottomSashType.toUpperCase().replace(/_/g, ' ')}):</span>
                      <span className="text-slate-400">क्लियर ओपनिंग: {customCalculations.botPocketW} × {customCalculations.botPocketH} mm</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                      {customCalculations.botSashQty > 0 && (
                        <div className="bg-slate-950/80 p-2 rounded">
                          <span className="text-[10px] text-slate-400 block">सैश कटिंग (Qty: {customCalculations.botSashQty}):</span>
                          <strong className="text-emerald-300">{customCalculations.botSashW} × {customCalculations.botSashH} mm</strong>
                        </div>
                      )}
                      <div className="bg-slate-950/80 p-2 rounded">
                        <span className="text-[10px] text-slate-400 block">बीडिंग कटिंग (-6mm):</span>
                        <strong className="text-amber-300">{customCalculations.botBeadingW} × {customCalculations.botBeadingH} mm</strong>
                      </div>
                      <div className="bg-slate-950/80 p-2 rounded border border-cyan-500/40">
                        <span className="text-[10px] text-cyan-300 block font-bold">★ बॉटम ग्लास साइज (-4mm):</span>
                        <strong className="text-cyan-300 text-sm">
                          {customCalculations.botGlassW} × {customCalculations.botGlassH} mm
                        </strong>
                        <span className="text-[10px] text-slate-400 block">({customCalculations.botGlassQty} पीस, {customCalculations.botAreaSqFt} Sq.Ft)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Status / Footer Bar */}
        <div className="px-5 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between flex-wrap gap-2 text-xs text-slate-400 flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-white font-bold">कटिंग सूत्र (Summary Rule):</span>
            <span className="text-slate-300">
              Frame = <strong className="text-blue-400">+6mm</strong> |
              Sash = <strong className="text-emerald-400">-2×Frame H +16mm (+6mm)</strong> |
              Beading = <strong className="text-amber-400">-2×Beading H -6mm</strong> |
              Glass = <strong className="text-cyan-400">Beading -4mm</strong>
            </span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold transition cursor-pointer"
          >
            बंद करें (Close)
          </button>
        </div>
      </div>
    </div>
  );
};
