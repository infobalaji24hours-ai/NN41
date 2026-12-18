import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  CheckCircle2,
  SlidersHorizontal,
  Layers,
  Save,
  RotateCcw,
  Eye,
  EyeOff,
  Copy,
  ChevronRight,
  ShieldCheck,
  Ruler,
  Maximize2,
  Sparkles,
  Link2,
  Box,
  Calculator,
  Download,
} from 'lucide-react';
import {
  CustomSeries,
  SeriesFrameProfile,
  SeriesSashProfile,
  SeriesMullionProfile,
  SeriesCouplingProfile,
  SeriesBeadingProfile,
  ManufacturingNiyamRules,
  INITIAL_CUSTOM_SERIES,
  INITIAL_MANUFACTURING_NIYAM,
  STORAGE_KEY_CUSTOM_SERIES,
  STORAGE_KEY_FABRICATION_RULES,
  loadCustomSeriesWithMigration,
  loadFabricationRulesWithMigration,
  calcAutoRiDeduction,
} from '../constants/customSeriesMaster';
import {
  ActiveDesignSeriesItem,
  saveAllDesignSeries,
  EVENT_ACTIVE_SERIES_UPDATED,
} from '../constants/activeDesignSeries';

interface DesignSeriesPopupSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang?: 'hi' | 'en';
}

type ProfileSubTab = 'all' | 'frame' | 'sash' | 'mullion' | 'coupling' | 'beading' | 'formulas';

export const DesignSeriesPopupSettingsModal: React.FC<DesignSeriesPopupSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  // 1. All Series List (loaded via v1->v2 migration with DURON 60MM defaults)
  const [seriesList, setSeriesList] = useState<CustomSeries[]>(() => loadCustomSeriesWithMigration());

  // 1b. Formula Constants (all 11 DURON 60MM cutting rules)
  const [rules, setRules] = useState<ManufacturingNiyamRules>(() => loadFabricationRulesWithMigration());

  // 2. Active Tab: 'casement' | 'sliding'
  const [activeCategory, setActiveCategory] = useState<'casement' | 'sliding'>('casement');

  // 3. Active Profile Sub-Form Tab
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>('all');

  // 4. Selected Series ID
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('');

  // 5. Toast & inline confirmation states (no window.alert / window.confirm)
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Refresh from storage whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setSeriesList(loadCustomSeriesWithMigration());
      setRules(loadFabricationRulesWithMigration());
      setConfirmReset(false);
      setConfirmDeleteId(null);
    }
  }, [isOpen]);

  // Sync selected series on load or category switch
  useEffect(() => {
    const listForCategory = seriesList.filter((s) => s.type === activeCategory);
    if (listForCategory.length > 0) {
      if (!listForCategory.some((s) => s.id === selectedSeriesId)) {
        setSelectedSeriesId(listForCategory[0].id);
      }
    } else {
      setSelectedSeriesId('');
    }
  }, [activeCategory, seriesList, selectedSeriesId]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const currentCategoryList = seriesList.filter((s) => s.type === activeCategory);
  const activePopupCount = currentCategoryList.filter((s) => s.isActiveInPopup !== false).length;

  const currentSeries =
    seriesList.find((s) => s.id === selectedSeriesId) ||
    currentCategoryList[0] ||
    seriesList[0];

  // Helper to update current series
  const updateCurrentSeries = (updater: (s: CustomSeries) => CustomSeries) => {
    if (!currentSeries) return;
    setSeriesList((prev) =>
      prev.map((s) => (s.id === currentSeries.id ? updater(s) : s))
    );
  };

  // Toggle active in pop-up
  const handleToggleActiveInPopup = (seriesId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSeriesList((prev) =>
      prev.map((s) => {
        if (s.id === seriesId) {
          const currentVal = s.isActiveInPopup !== false;
          return { ...s, isActiveInPopup: !currentVal };
        }
        return s;
      })
    );
  };

  // Add New Series (initialized with DURON 60MM exact profile defaults)
  const handleAddNewSeries = () => {
    const newId = `series-${Date.now()}`;
    const isCasement = activeCategory === 'casement';
    const defaultName = isCasement
      ? `Casement 60mm System ${currentCategoryList.length + 1}`
      : `Sliding 60mm System ${currentCategoryList.length + 1}`;

    const newSeries: CustomSeries = {
      id: newId,
      name: defaultName,
      brand: 'Custom',
      type: activeCategory,
      seriesHeight: 60,
      isActiveInPopup: true,
      frames: [
        {
          id: `f-${Date.now()}-1`,
          code: isCasement ? 'CWH60-02' : 'SWH60-01',
          name: isCasement ? 'Casement Frame' : 'Two Track Frame',
          height: isCasement ? 58 : 62,
          beadingSideHeight: isCasement ? 40 : 52,
          reinforcementDeduction: isCasement ? 76 : 100,
          weightKgPerM: 0,
          riWeightKgPerM: 0,
          reinforcementCode: isCasement ? 'RI-CWH60-02' : 'RI-SWH60-01',
        },
      ],
      sashes: [
        {
          id: `s-${Date.now()}-1`,
          code: isCasement ? 'CWH60-03' : 'SWH60-03',
          name: isCasement ? 'Outward Window Sash' : 'Sliding Sash 57mm',
          sashType: 'window',
          realHeight: isCasement ? 78 : 57,
          beadingSideHeight: isCasement ? 60 : 41,
          reinforcementDeduction: isCasement ? 152 : 110,
          weightKgPerM: 0,
          riWeightKgPerM: 0,
          reinforcementCode: isCasement ? 'RI-CWH60-03' : 'RI-SWH60-03',
        },
      ],
      mullions: isCasement ? ['CWH60-05', 'CWH60-11'] : ['FLY-MULLION'],
      mullionProfiles: isCasement
        ? [
            {
              id: `m-${Date.now()}-1`,
              code: 'CWH60-05',
              name: 'Casement Mullion',
              height: 72,
              beadingSideHeight: 18,
              reinforcementDeduction: 10,
              weightKgPerM: 0,
              riWeightKgPerM: 0,
              reinforcementCode: 'RI-CWH60-05',
            },
            {
              id: `m-${Date.now()}-2`,
              code: 'CWH60-11',
              name: 'Z Mullion',
              height: 72,
              beadingSideHeight: 18,
              reinforcementDeduction: 68,
              weightKgPerM: 0,
              riWeightKgPerM: 0,
              reinforcementCode: 'RI-CWH60-11',
            },
          ]
        : [
            {
              id: `m-${Date.now()}-1`,
              code: 'FLY-MULLION',
              name: 'Sliding Fly Mullion Interlock',
              height: 60,
              beadingSideHeight: 18,
              reinforcementDeduction: 10,
              weightKgPerM: 0,
              riWeightKgPerM: 0,
              reinforcementCode: 'RI-SM60',
            },
          ],
      couplings: [
        {
          id: `cp-${Date.now()}-1`,
          code: 'COUP-2MM',
          name: '2mm Expansion Flat Coupler',
          widthMm: 2,
          reinforcementCode: 'None',
        },
      ],
      beading: [
        {
          id: `b-${Date.now()}-1`,
          code: isCasement ? 'CWH60-08' : 'SWH60-12',
          name: isCasement ? 'Sash Beading 35.5mm (Casement)' : 'Sash Beading 25.2mm (Sliding)',
          maxGlass: 8,
          weightKgPerM: 0,
        },
      ],
      glassOffset1: rules.beadGap || 6,
      glassOffset2: rules.casementBeadingAllowance || 4,
    };

    setSeriesList((prev) => [...prev, newSeries]);
    setSelectedSeriesId(newId);
    showToast(`✓ नई सीरीज "${defaultName}" जोड़ी गई`);
  };

  // Duplicate / Clone current series
  const handleCloneSeries = (series: CustomSeries, e: React.MouseEvent) => {
    e.stopPropagation();
    const clonedId = `series-${Date.now()}`;
    const cloned: CustomSeries = {
      ...JSON.parse(JSON.stringify(series)),
      id: clonedId,
      name: `${series.name} (Copy)`,
      isActiveInPopup: true,
    };
    setSeriesList((prev) => [...prev, cloned]);
    setSelectedSeriesId(clonedId);
    showToast(`✓ सीरीज कॉपी बनाई गई: "${cloned.name}"`);
  };

  // Delete series (inline 2-click confirm, no window.alert/confirm)
  const handleDeleteSeries = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentCategoryList.length <= 1) {
      showToast('⚠️ कम से कम एक सीरीज़ होना आवश्यक है');
      return;
    }
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((prev) => (prev === id ? null : prev)), 3500);
      return;
    }
    const remaining = seriesList.filter((s) => s.id !== id);
    setSeriesList(remaining);
    setConfirmDeleteId(null);
    if (selectedSeriesId === id) {
      const next = remaining.find((s) => s.type === activeCategory) || remaining[0];
      if (next) setSelectedSeriesId(next.id);
    }
    showToast('सीरीज हटाई गई');
  };

  // =========================================================
  // SUB-FORM ACTION HANDLERS (DURON 60MM Specs + Auto RI)
  // =========================================================

  // 1. Add Frame ("FORM SERIES FRAME")
  const handleAddFrame = () => {
    if (!currentSeries) return;
    const isSliding = currentSeries.type === 'sliding';
    const count = (currentSeries.frames || []).length + 1;
    const nVal = isSliding ? 62 : 58;
    const bVal = isSliding ? 52 : 40;
    const rdVal = calcAutoRiDeduction(isSliding ? 'sframe' : 'cframe', nVal);
    const newFrame: SeriesFrameProfile = {
      id: `f-${Date.now()}`,
      code: isSliding ? `SWH60-${String(count).padStart(2, '0')}` : `CWH60-${String(count).padStart(2, '0')}`,
      name: isSliding ? `Sliding Frame Variant ${count}` : `Casement Frame Variant ${count}`,
      height: nVal,
      beadingSideHeight: bVal,
      reinforcementDeduction: rdVal,
      weightKgPerM: 0,
      riWeightKgPerM: 0,
      reinforcementCode: `RI-FR-${count}`,
    };
    updateCurrentSeries((s) => ({
      ...s,
      frames: [...(s.frames || []), newFrame],
    }));
    showToast('+ नया फ्रेम प्रोफाइल जोड़ा गया');
  };

  // 2. Add Sash ("FORM SERIES SASH")
  const handleAddSash = (sashType: 'window' | 'door') => {
    if (!currentSeries) return;
    const isSliding = currentSeries.type === 'sliding';
    const count = (currentSeries.sashes || []).length + 1;
    const isDoor = sashType === 'door';
    const nVal = isSliding ? (isDoor ? 75 : 57) : isDoor ? 104 : 78;
    const bVal = isSliding ? (isDoor ? 59 : 41) : isDoor ? 85 : 60;
    const rdVal = calcAutoRiDeduction(isSliding ? 'ssash' : 'csash', nVal);
    const newSash: SeriesSashProfile = {
      id: `sash-${Date.now()}`,
      code: isSliding ? `SWH60-S${count}` : isDoor ? `CWH60-D${count}` : `CWH60-W${count}`,
      name: isSliding
        ? isDoor
          ? `Sliding Door Sash ${nVal}mm`
          : `Sliding Sash ${nVal}mm`
        : isDoor
        ? `Door Sash ${count}`
        : `Window Sash ${count}`,
      sashType,
      realHeight: nVal,
      beadingSideHeight: bVal,
      reinforcementDeduction: rdVal,
      weightKgPerM: 0,
      riWeightKgPerM: 0,
      reinforcementCode: isDoor ? `RI-DSASH-${count}` : `RI-WSASH-${count}`,
    };
    updateCurrentSeries((s) => ({
      ...s,
      sashes: [...(s.sashes || []), newSash],
    }));
    showToast(`+ नया ${isDoor ? 'डोर' : 'विंडो'} सैश प्रोफाइल जोड़ा गया`);
  };

  // 3. Add Mullion ("FORM SERIES MOULION")
  const handleAddMullion = () => {
    if (!currentSeries) return;
    const count = ((currentSeries.mullionProfiles || []).length || (currentSeries.mullions || []).length) + 1;
    const code = `CWH60-M${String(count).padStart(2, '0')}`;
    const newMullion: SeriesMullionProfile = {
      id: `mull-${Date.now()}`,
      code,
      name: `Casement Mullion ${count}`,
      height: 72,
      beadingSideHeight: 18,
      reinforcementDeduction: calcAutoRiDeduction('mullion', 72, code),
      weightKgPerM: 0,
      riWeightKgPerM: 0,
      reinforcementCode: `RI-MUL-${count}`,
    };
    updateCurrentSeries((s) => ({
      ...s,
      mullionProfiles: [...(s.mullionProfiles || []), newMullion],
      mullions: [...(s.mullions || []), newMullion.code],
    }));
    showToast('+ नया मुलियन प्रोफाइल जोड़ा गया');
  };

  // 4. Add Coupling ("FORM SERIES COUPLING")
  const handleAddCoupling = () => {
    if (!currentSeries) return;
    const count = (currentSeries.couplings || []).length + 1;
    const newCoupling: SeriesCouplingProfile = {
      id: `coup-${Date.now()}`,
      code: `COUP-${count}`,
      name: count === 1 ? '2mm Flat Coupler' : `Coupler Profile ${count}`,
      widthMm: count === 1 ? 2 : 10,
      reinforcementCode: 'None',
    };
    updateCurrentSeries((s) => ({
      ...s,
      couplings: [...(s.couplings || []), newCoupling],
    }));
    showToast('+ नया कप्लिंग प्रोफाइल जोड़ा गया');
  };

  // 5. Add Beading ("FORM SERIES BEDING")
  const handleAddBeading = () => {
    if (!currentSeries) return;
    const count = (currentSeries.beading || []).length + 1;
    const newBead: SeriesBeadingProfile = {
      id: `bead-${Date.now()}`,
      code: currentSeries.type === 'sliding' ? `SWH60-B${count}` : `CWH60-B${count}`,
      name: `Sash Beading ${count}`,
      maxGlass: 8,
      weightKgPerM: 0,
    };
    updateCurrentSeries((s) => ({
      ...s,
      beading: [...(s.beading || []), newBead],
    }));
    showToast('+ नई बीडिंग जोड़ी गई');
  };

  // Load exact DURON 60MM data from HTML calculator (preserves user's custom series)
  const handleLoadDuron60Master = () => {
    const duronDefaults = INITIAL_CUSTOM_SERIES.filter((s) => s.id === 'casement-60' || s.id === 'sliding-60');
    const others = seriesList.filter((s) => s.id !== 'casement-60' && s.id !== 'sliding-60');
    const merged = [...JSON.parse(JSON.stringify(duronDefaults)), ...others];
    setSeriesList(merged);
    setRules({ ...INITIAL_MANUFACTURING_NIYAM });
    const targetId = activeCategory === 'casement' ? 'casement-60' : 'sliding-60';
    setSelectedSeriesId(targetId);
    showToast('✓ DURON 60MM (सभी 16 प्रोफाइल + 11 फॉर्मूला नियम) लोड हो गए! सेव करने के लिए नीचे Save दबाएँ।');
  };

  // Reset to Defaults (inline 2-click confirm, no window.confirm)
  const handleResetDefaults = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setConfirmReset(false);
    const freshSeries = JSON.parse(JSON.stringify(INITIAL_CUSTOM_SERIES)) as CustomSeries[];
    const freshRules = { ...INITIAL_MANUFACTURING_NIYAM };
    setSeriesList(freshSeries);
    setRules(freshRules);
    localStorage.setItem(STORAGE_KEY_CUSTOM_SERIES, JSON.stringify(freshSeries));
    localStorage.setItem(STORAGE_KEY_FABRICATION_RULES, JSON.stringify(freshRules));

    const activeItems: ActiveDesignSeriesItem[] = freshSeries.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      brand: s.brand,
      frameWidthMm: s.frames[0]?.height || s.seriesHeight || 60,
      sashWidthMm: s.sashes[0]?.realHeight || s.sashes[0]?.beadingSideHeight || 60,
      tracks: s.type === 'sliding' ? 2 : undefined,
      isActive: s.isActiveInPopup !== false,
      isDefault: true,
    }));
    saveAllDesignSeries(activeItems);
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new CustomEvent('seriesSettingsUpdated', { detail: { seriesList: freshSeries, rules: freshRules } }));
    showToast('🔄 DURON 60MM डिफ़ॉल्ट प्रोफाइल व सभी नियम रीसेट हो गए');
  };

  // Save All Changes (Series + Profiles + Formula Constants)
  const handleSaveAllAndApply = () => {
    try {
      // Sync glass gap totals inside rules
      const syncedRules: ManufacturingNiyamRules = {
        ...rules,
        casementGlassConstant: (Number(rules.beadGap) || 6) + (Number(rules.casementBeadingAllowance) || 4),
        slidingGlassClearance: Number(rules.beadGap) || 6,
      };

      // Sync glassOffset1/2 on series from formula rules
      const syncedSeries = seriesList.map((s) => ({
        ...s,
        glassOffset1: syncedRules.beadGap,
        glassOffset2: syncedRules.casementBeadingAllowance,
      }));

      // 1. Save Full Custom Series Master + Fabrication Rules
      localStorage.setItem(STORAGE_KEY_CUSTOM_SERIES, JSON.stringify(syncedSeries));
      localStorage.setItem(STORAGE_KEY_FABRICATION_RULES, JSON.stringify(syncedRules));

      // 2. Build Active Design Series for Popups
      const activeItems: ActiveDesignSeriesItem[] = syncedSeries.map((s) => {
        const frameW = s.frames && s.frames[0]?.height ? s.frames[0].height : s.seriesHeight || 60;
        const sashW =
          s.sashes && s.sashes[0]?.realHeight
            ? s.sashes[0].realHeight
            : s.sashes && s.sashes[0]?.beadingSideHeight
            ? s.sashes[0].beadingSideHeight
            : 60;
        return {
          id: s.id,
          name: s.name,
          type: s.type,
          brand: s.brand,
          frameWidthMm: Number(frameW) || 60,
          sashWidthMm: Number(sashW) || 60,
          tracks: s.type === 'sliding' ? 2 : undefined,
          isActive: s.isActiveInPopup !== false,
          isDefault: false,
        };
      });
      saveAllDesignSeries(activeItems);

      // 3. Dispatch events to immediately notify open windows
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('seriesSettingsUpdated', { detail: { seriesList: syncedSeries, rules: syncedRules } }));
      window.dispatchEvent(new CustomEvent(EVENT_ACTIVE_SERIES_UPDATED, { detail: activeItems }));

      showToast('✅ सभी सीरीज, DURON 60MM प्रोफाइल्स व कटिंग फॉर्मूले सेव और लागू हो गए!');
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (e) {
      console.error(e);
      showToast('❌ त्रुटि: सेटिंग्स सेव नहीं हो सकी');
    }
  };

  // Normalized Mullion list (backwards compatible with string[])
  const mullionList: SeriesMullionProfile[] = (currentSeries?.mullionProfiles && currentSeries.mullionProfiles.length > 0)
    ? currentSeries.mullionProfiles
    : (currentSeries?.mullions || []).map((codeStr, idx) => {
        const code = typeof codeStr === 'string' ? codeStr : (codeStr as any).code || 'CWH60-05';
        return {
          id: `m-${idx}`,
          code,
          name: typeof codeStr === 'string' ? (/11|Z/i.test(code) ? 'Z Mullion' : `Casement Mullion (${code})`) : (codeStr as any).name || 'Casement Mullion',
          height: 72,
          beadingSideHeight: 18,
          reinforcementDeduction: calcAutoRiDeduction('mullion', 72, code),
          weightKgPerM: 0,
          riWeightKgPerM: 0,
          reinforcementCode: `RI-${code}`,
        };
      });

  // Normalized Coupling list
  const couplingList: SeriesCouplingProfile[] = (currentSeries?.couplings && currentSeries.couplings.length > 0)
    ? currentSeries.couplings
    : [
        { id: 'c-def-1', code: 'COUP-2MM', name: '2mm Expansion Coupler', widthMm: 2, reinforcementCode: 'None' },
        { id: 'c-def-2', code: 'COUP-60-BOX', name: 'Heavy Box Coupler 60x60mm', widthMm: 60, reinforcementCode: 'RI-BOX-60' },
      ];

  return (
    <div
      id="design-series-popup-settings-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 font-sans animate-in fade-in duration-150"
    >
      <div className="bg-[#f8fafc] rounded-2xl shadow-2xl max-w-7xl w-full border border-slate-200 overflow-hidden flex flex-col h-[94vh] animate-in zoom-in-95 duration-150">
        
        {/* =========================================================
            TOP HEADER BAR
           ========================================================= */}
        <header className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between border-b border-indigo-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-amber-300 shadow-md">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight">
                  डिज़ाइन सीरीज सेटिंग्स (Design Series & Profile Master)
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 uppercase tracking-wide">
                  SERIES + RI SETUP
                </span>
              </div>
              <p className="text-xs text-indigo-200 font-medium">
                केसमेंट व स्लाइडिंग सीरीज, फ्रेम, सैश, मुलियन, कप्लिंग, बीडिंग और RI रिइन्फोर्समेंट कोड्स मास्टर
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {toastMsg && (
              <span className="text-xs font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/50 px-3 py-1.5 rounded-lg flex items-center gap-1.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                {toastMsg}
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="बंद करें"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* =========================================================
            CATEGORY SELECTOR BAR: CASEMENT vs SLIDING
           ========================================================= */}
        <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-2xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveCategory('casement')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer ${
                activeCategory === 'casement'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>🪟 केसमेंट सीरीज़ (Casement / Openable)</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                  activeCategory === 'casement' ? 'bg-white text-blue-700' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {seriesList.filter((s) => s.type === 'casement' && s.isActiveInPopup !== false).length} पॉप-अप चालू
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('sliding')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer ${
                activeCategory === 'sliding'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>🚪 स्लाइडिंग सीरीज़ (Sliding / Slider)</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                  activeCategory === 'sliding' ? 'bg-white text-indigo-700' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {seriesList.filter((s) => s.type === 'sliding' && s.isActiveInPopup !== false).length} पॉप-अप चालू
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={handleLoadDuron60Master}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              title="DURON 60MM के सभी 16 प्रोफाइल (b, n, RI Cut) और 11 फॉर्मूला नियम लोड करें"
            >
              <Download className="w-3.5 h-3.5" />
              <span>DURON 60MM डेटा लोड करें</span>
            </button>
            <button
              type="button"
              onClick={handleAddNewSeries}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ नई सीरीज़ जोड़ें</span>
            </button>
          </div>
        </div>

        {/* =========================================================
            MAIN 2-COLUMN WORKSPACE: LEFT CATALOG + RIGHT PROFILE FORMS
           ========================================================= */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[340px_1fr] overflow-hidden">
          
          {/* =========================================================
              LEFT SIDEBAR: SERIES LIST & POPUP TOGGLE
             ========================================================= */}
          <aside className="border-r border-slate-200 bg-white p-3.5 flex flex-col gap-3 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                {activeCategory === 'casement' ? 'CASEMENT' : 'SLIDING'} सीरीज सूची ({currentCategoryList.length})
              </span>
              <span className="text-[11px] text-slate-400 font-semibold">
                {activePopupCount} सक्रिय
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {currentCategoryList.map((series) => {
                const isSelected = series.id === currentSeries?.id;
                const isActiveInPop = series.isActiveInPopup !== false;

                return (
                  <div
                    key={series.id}
                    onClick={() => setSelectedSeriesId(series.id)}
                    className={`p-3 rounded-xl border transition cursor-pointer flex flex-col gap-2 relative ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-800 shadow-md ring-2 ring-indigo-500/50'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
                    }`}
                  >
                    {/* Top Row: Series Name & Brand */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-xs line-clamp-1">
                          {series.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[9px] font-black px-1.5 py-0.2 rounded-sm uppercase tracking-wider ${
                              isSelected
                                ? 'bg-slate-800 text-amber-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {series.brand || 'General'}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {series.seriesHeight || 60}mm
                          </span>
                        </div>
                      </div>

                      {/* Delete & Clone Action Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleCloneSeries(series, e)}
                          className={`p-1 rounded-md transition cursor-pointer ${
                            isSelected
                              ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                          }`}
                          title="इस सीरीज की कॉपी बनाएँ (Duplicate)"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSeries(series.id, e)}
                          className={`px-1.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 text-[10px] font-bold ${
                            confirmDeleteId === series.id
                              ? 'bg-rose-600 text-white'
                              : isSelected
                              ? 'text-rose-400 hover:text-rose-300 hover:bg-slate-800'
                              : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                          }`}
                          title="सीरीज डिलीट करें"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {confirmDeleteId === series.id && <span>Confirm?</span>}
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Active in Popups Switcher */}
                    <div
                      className={`pt-2 border-t flex items-center justify-between ${
                        isSelected ? 'border-slate-800' : 'border-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => handleToggleActiveInPopup(series.id, e)}
                        className={`text-[10px] font-bold px-2 py-1 rounded-md flex items-center gap-1.5 transition cursor-pointer ${
                          isActiveInPop
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : isSelected
                            ? 'bg-slate-800 text-slate-400 border border-slate-700'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                        title={isActiveInPop ? 'पॉप-अप में चालू है' : 'पॉप-अप में बंद है'}
                      >
                        {isActiveInPop ? (
                          <>
                            <Eye className="w-3 h-3 text-emerald-400" />
                            <span>पॉप-अप में चालू ✅</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3 text-slate-400" />
                            <span>पॉप-अप में बंद ❌</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1 text-[10px] opacity-75 font-mono">
                        <span>F:{(series.frames || []).length}</span>
                        <span>•</span>
                        <span>S:{(series.sashes || []).length}</span>
                        <span>•</span>
                        <span>M:{(series.mullionProfiles || series.mullions || []).length}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {currentCategoryList.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl">
                  कोई सीरीज नहीं मिली। ऊपर + नई सीरीज़ जोड़ें बटन दबाएँ।
                </div>
              )}
            </div>
          </aside>

          {/* =========================================================
              RIGHT WORKSPACE: SELECTED SERIES DETAILED PROFILES
              ("FORM SERIES जो SAVE H उसमे")
             ========================================================= */}
          <main className="p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto">
            
            {currentSeries ? (
              <>
                {/* 1. TOP SERIES MASTER CONFIGURATION CARD */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-tight">
                        सीरीज़ मास्टर विवरण (Series Information)
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleActiveInPopup(currentSeries.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                          currentSeries.isActiveInPopup !== false
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-200 text-slate-600 border border-slate-300'
                        }`}
                      >
                        {currentSeries.isActiveInPopup !== false ? (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            <span>पॉप-अप में चालू (Active)</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                            <span>पॉप-अप में बंद (Hidden)</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Series Name */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        सीरीज़ का नाम (Series Name) *
                      </label>
                      <input
                        type="text"
                        value={currentSeries.name}
                        onChange={(e) =>
                          updateCurrentSeries((s) => ({ ...s, name: e.target.value }))
                        }
                        placeholder="उदा. Casement 60 Series"
                        className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {/* Company / Brand */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        कंपनी / ब्रांड (Brand)
                      </label>
                      <input
                        type="text"
                        value={currentSeries.brand}
                        onChange={(e) =>
                          updateCurrentSeries((s) => ({ ...s, brand: e.target.value }))
                        }
                        placeholder="उदा. Duron, Prominance, Kommerling, Veka"
                        className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {/* Main Nominal Height (MM) */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        मूल सीरीज़ साइज (Nominal Size MM)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={currentSeries.seriesHeight || 60}
                          onChange={(e) =>
                            updateCurrentSeries((s) => ({
                              ...s,
                              seriesHeight: Number(e.target.value) || 60,
                            }))
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 bg-white focus:outline-none focus:border-blue-600 pr-10"
                        />
                        <span className="absolute right-3 top-2.5 text-[11px] font-bold text-slate-400">
                          mm
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. SUB-FORMS NAVIGATOR TABS (Exact match with user notebook):
                     (1) FORM SERIES SASH
                     (2) FORM SERIES MOULION
                     (3) FORM SERIES COUPLING
                     (4) FORM SERIES BEDING
                     (5) FORM SERIES FRAME
                */}
                <div className="flex items-center gap-1.5 bg-slate-200/80 p-1 rounded-xl overflow-x-auto shrink-0 select-none">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                      activeSubTab === 'all'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    सभी फॉर्म (All 6)
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('frame')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'frame'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>🖼️ (5) FRAME</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      {(currentSeries.frames || []).length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('sash')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'sash'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>🪟 (1) SASH</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      {(currentSeries.sashes || []).length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('mullion')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'mullion'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>➕ (2) MOULION</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      {mullionList.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('coupling')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'coupling'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>🔗 (3) COUPLING</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      {couplingList.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('beading')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'beading'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>🔲 (4) BEDING</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      {(currentSeries.beading || []).length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('formulas')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeSubTab === 'formulas'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>(6) FORMULAS</span>
                    <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-black">
                      11
                    </span>
                  </button>
                </div>

                {/* =========================================================
                    SUB-FORM (5): FORM SERIES FRAME (फ्रेम / चौखट प्रोफाइल)
                    Notebook Rule: "INPUT ME PUCHE FRAME HIGHT" + "REINFORCEMENT RI ISKE FORM ME CODE NO"
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'frame') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (5) FORM SERIES FRAME (फ्रेम / चौखट प्रोफाइल)
                          </h3>
                          <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {(currentSeries.frames || []).length} Frames
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          इस फॉर्म में <strong>Frame Height</strong> और <strong>RI Reinforcement Code No</strong> दर्ज करें।
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddFrame}
                        className="px-3 py-1.5 rounded-lg text-xs font-black text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ नया फ्रेम जोड़ें</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(currentSeries.frames || []).map((frame, index) => (
                        <div
                          key={frame.id}
                          className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-2.5 relative group hover:border-blue-300 transition shadow-2xs"
                        >
                          <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                            <span className="text-xs font-extrabold text-blue-900">
                              FRAME #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                updateCurrentSeries((s) => ({
                                  ...s,
                                  frames: (s.frames || []).filter((_, i) => i !== index),
                                }));
                              }}
                              className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-0.5"
                              title="Delete Frame"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            {/* Frame Name */}
                            <div className="col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Frame Name / विवरण
                              </label>
                              <input
                                type="text"
                                value={frame.name || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], name: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                placeholder="Outer Frame Heavy"
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                              />
                            </div>

                            {/* Frame Code */}
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Frame Code
                              </label>
                              <input
                                type="text"
                                value={frame.code}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], code: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-blue-700 bg-white"
                              />
                            </div>

                            {/* Bead Side Height (b) */}
                            <div>
                              <label className="block text-[10px] font-black text-amber-900 uppercase">
                                📐 Bead Side H (b) MM *
                              </label>
                              <input
                                type="number"
                                value={frame.beadingSideHeight ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], beadingSideHeight: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border-2 border-amber-400 rounded-md text-xs font-black text-amber-950 bg-amber-50/40"
                              />
                            </div>

                            {/* Non-Bead Side Height (n) */}
                            <div>
                              <label className="block text-[10px] font-black text-blue-900 uppercase">
                                📏 Non-Bead Side H (n) MM *
                              </label>
                              <input
                                type="number"
                                value={frame.height}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const autoRd = calcAutoRiDeduction(
                                    currentSeries.type === 'sliding' ? 'sframe' : 'cframe',
                                    val,
                                    frame.code
                                  );
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], height: val, reinforcementDeduction: autoRd };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border-2 border-blue-400 rounded-md text-xs font-black text-slate-900 bg-blue-50/40"
                              />
                            </div>

                            {/* RI Cut − Deduction (rd) */}
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="block text-[10px] font-black text-rose-900 uppercase">
                                  ✂️ RI Cut − (MM)
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const autoRd = calcAutoRiDeduction(
                                      currentSeries.type === 'sliding' ? 'sframe' : 'cframe',
                                      frame.height,
                                      frame.code
                                    );
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.frames];
                                      arr[index] = { ...arr[index], reinforcementDeduction: autoRd };
                                      return { ...s, frames: arr };
                                    });
                                  }}
                                  className="text-[9px] font-black text-blue-600 hover:underline cursor-pointer"
                                  title={currentSeries.type === 'sliding' ? 'Auto: 100mm' : 'Auto: 2×n − 40'}
                                >
                                  Auto ({currentSeries.type === 'sliding' ? '100' : '2n−40'})
                                </button>
                              </div>
                              <input
                                type="number"
                                value={
                                  frame.reinforcementDeduction ??
                                  calcAutoRiDeduction(
                                    currentSeries.type === 'sliding' ? 'sframe' : 'cframe',
                                    frame.height,
                                    frame.code
                                  )
                                }
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], reinforcementDeduction: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border border-rose-300 rounded-md text-xs font-black text-rose-900 bg-rose-50/40"
                              />
                            </div>

                            {/* Profile kg/m & RI kg/m */}
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Profile kg/m
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={frame.weightKgPerM ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], weightKgPerM: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                RI kg/m
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={frame.riWeightKgPerM ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], riWeightKgPerM: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                              />
                            </div>

                            {/* Reinforcement RI Code No */}
                            <div className="col-span-2">
                              <label className="block text-[10px] font-black text-purple-900 uppercase">
                                🛡️ Reinforcement (RI) Code No *
                              </label>
                              <input
                                type="text"
                                value={frame.reinforcementCode || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateCurrentSeries((s) => {
                                    const arr = [...s.frames];
                                    arr[index] = { ...arr[index], reinforcementCode: val };
                                    return { ...s, frames: arr };
                                  });
                                }}
                                placeholder="उदा. RI-CWH60-02, RI-SWH60-01"
                                className="w-full px-2.5 py-1.5 border border-purple-300 rounded-md text-xs font-bold text-purple-900 bg-purple-50/30"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* =========================================================
                    SUB-FORM (1): FORM SERIES SASH (सैश / पल्ला प्रोफाइल)
                    Notebook Rule: "INPUT ME PUCHE BEADING SIDE HIGHT" + "REINFORCEMENT RI ISKE FORM ME CODE NO"
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'sash') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (1) FORM SERIES SASH (सैश / पल्ला प्रोफाइल)
                          </h3>
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {(currentSeries.sashes || []).length} Sashes
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          इस फॉर्म में <strong>Beading Side Height</strong>, <strong>Sash Real Height</strong> और <strong>RI Code No</strong> दर्ज करें।
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddSash('window')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-black text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ 🪟 विंडो सैश</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleAddSash('door')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-black text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ 🚪 डोर सैश</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(currentSeries.sashes || []).map((sash, index) => {
                        const isDoor = sash.sashType === 'door';

                        return (
                          <div
                            key={sash.id}
                            className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-2.5 relative group hover:border-emerald-300 transition shadow-2xs"
                          >
                            <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-extrabold text-emerald-900">
                                  SASH #{index + 1}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                    isDoor
                                      ? 'bg-teal-100 text-teal-800 border border-teal-200'
                                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}
                                >
                                  {isDoor ? '🚪 Door Sash' : '🪟 Window Sash'}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    sashes: (s.sashes || []).filter((_, i) => i !== index),
                                  }));
                                }}
                                className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-0.5"
                                title="Delete Sash"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {/* Sash Category & Profile Name */}
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                  प्रकार (Category)
                                </label>
                                <select
                                  value={sash.sashType}
                                  onChange={(e) => {
                                    const val = e.target.value as 'window' | 'door';
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], sashType: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                                >
                                  <option value="window">🪟 Window Sash</option>
                                  <option value="door">🚪 Door Sash</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                  Sash Code
                                </label>
                                <input
                                  type="text"
                                  value={sash.code}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], code: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-emerald-700 bg-white"
                                />
                              </div>

                              <div className="col-span-2">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                  Sash Name / विवरण
                                </label>
                                <input
                                  type="text"
                                  value={sash.name}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], name: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                                />
                              </div>

                              {/* Bead Side Height (b) */}
                              <div>
                                <label className="block text-[10px] font-black text-amber-900 uppercase">
                                  📐 Bead Side H (b) MM *
                                </label>
                                <input
                                  type="number"
                                  value={sash.beadingSideHeight}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], beadingSideHeight: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border-2 border-amber-400 rounded-md text-xs font-black text-amber-950 bg-amber-50/50"
                                />
                              </div>

                              {/* Non-Bead Side Height (n) */}
                              <div>
                                <label className="block text-[10px] font-black text-emerald-900 uppercase">
                                  📏 Non-Bead Side H (n) MM *
                                </label>
                                <input
                                  type="number"
                                  value={sash.realHeight}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    const autoRd = calcAutoRiDeduction(
                                      currentSeries.type === 'sliding' ? 'ssash' : 'csash',
                                      val,
                                      sash.code
                                    );
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], realHeight: val, reinforcementDeduction: autoRd };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border-2 border-emerald-400 rounded-md text-xs font-black text-slate-900 bg-emerald-50/40"
                                />
                              </div>

                              {/* RI Cut − Deduction (rd = 2*n - 4) */}
                              <div>
                                <div className="flex items-center justify-between">
                                  <label className="block text-[10px] font-black text-rose-900 uppercase">
                                    ✂️ RI Cut − (MM)
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const autoRd = calcAutoRiDeduction(
                                        currentSeries.type === 'sliding' ? 'ssash' : 'csash',
                                        sash.realHeight,
                                        sash.code
                                      );
                                      updateCurrentSeries((s) => {
                                        const arr = [...s.sashes];
                                        arr[index] = { ...arr[index], reinforcementDeduction: autoRd };
                                        return { ...s, sashes: arr };
                                      });
                                    }}
                                    className="text-[9px] font-black text-emerald-700 hover:underline cursor-pointer"
                                    title="Auto: 2×n − 4"
                                  >
                                    Auto (2n−4)
                                  </button>
                                </div>
                                <input
                                  type="number"
                                  value={
                                    sash.reinforcementDeduction ??
                                    calcAutoRiDeduction(
                                      currentSeries.type === 'sliding' ? 'ssash' : 'csash',
                                      sash.realHeight,
                                      sash.code
                                    )
                                  }
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], reinforcementDeduction: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-rose-300 rounded-md text-xs font-black text-rose-900 bg-rose-50/40"
                                />
                              </div>

                              {/* Reinforcement RI Code No */}
                              <div>
                                <label className="block text-[10px] font-black text-purple-900 uppercase">
                                  🛡️ RI Code No *
                                </label>
                                <input
                                  type="text"
                                  value={sash.reinforcementCode || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], reinforcementCode: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  placeholder="उदा. RI-CWH60-03"
                                  className="w-full px-2.5 py-1.5 border border-purple-300 rounded-md text-xs font-bold text-purple-900 bg-purple-50/30"
                                />
                              </div>

                              {/* Profile kg/m & RI kg/m */}
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                  Profile kg/m
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={sash.weightKgPerM ?? 0}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], weightKgPerM: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                  RI kg/m
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={sash.riWeightKgPerM ?? 0}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    updateCurrentSeries((s) => {
                                      const arr = [...s.sashes];
                                      arr[index] = { ...arr[index], riWeightKgPerM: val };
                                      return { ...s, sashes: arr };
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* =========================================================
                    SUB-FORM (2): FORM SERIES MOULION (मुलियन / ट्रांसॉम प्रोफाइल)
                    Notebook Rule: "INPUT ME PUCHE MOLLION HIGHT" + "REINFORCEMENT RI ISKE FORM ME CODE NO"
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'mullion') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (2) FORM SERIES MOULION (मुलियन / ट्रांसॉम प्रोफाइल)
                          </h3>
                          <span className="bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {mullionList.length} Mullions
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          इस फॉर्म में <strong>Mullion Height</strong> और <strong>RI Reinforcement Code No</strong> दर्ज करें।
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddMullion}
                        className="px-3 py-1.5 rounded-lg text-xs font-black text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ नया मुलियन जोड़ें</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {mullionList.map((mull, index) => (
                        <div
                          key={mull.id || index}
                          className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-2.5 relative group hover:border-purple-300 transition shadow-2xs"
                        >
                          <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                            <span className="text-xs font-extrabold text-purple-900">
                              MOULION #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = mullionList.filter((_, i) => i !== index);
                                updateCurrentSeries((s) => ({
                                  ...s,
                                  mullionProfiles: nextList,
                                  mullions: nextList.map((m) => m.code),
                                }));
                              }}
                              className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-0.5"
                              title="Delete Mullion"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Mullion Name / विवरण
                              </label>
                              <input
                                type="text"
                                value={mull.name || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], name: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                placeholder="T-Mullion Standard"
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Profile Code
                              </label>
                              <input
                                type="text"
                                value={mull.code}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...mullionList];
                                  nextList[index] = {
                                    ...nextList[index],
                                    code: val,
                                    reinforcementDeduction: calcAutoRiDeduction('mullion', mull.height || 72, val),
                                  };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                    mullions: nextList.map((m) => m.code),
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-purple-700 bg-white"
                              />
                            </div>

                            {/* Bead Side Height (b = 18mm) */}
                            <div>
                              <label className="block text-[10px] font-black text-amber-900 uppercase">
                                📐 Bead Side H (b) MM *
                              </label>
                              <input
                                type="number"
                                value={mull.beadingSideHeight ?? 18}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], beadingSideHeight: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border-2 border-amber-400 rounded-md text-xs font-black text-amber-950 bg-amber-50/40"
                              />
                            </div>

                            {/* Non-Bead Side Height (n = 72mm) */}
                            <div>
                              <label className="block text-[10px] font-black text-purple-900 uppercase">
                                📏 Non-Bead Side H (n) MM *
                              </label>
                              <input
                                type="number"
                                value={mull.height || 72}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], height: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border-2 border-purple-400 rounded-md text-xs font-black text-purple-950 bg-purple-50/40"
                              />
                            </div>

                            {/* RI Cut − Deduction (10mm standard / 68mm Z-Mullion) */}
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="block text-[10px] font-black text-rose-900 uppercase">
                                  ✂️ RI Cut − (MM)
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const autoRd = calcAutoRiDeduction('mullion', mull.height || 72, mull.code);
                                    const nextList = [...mullionList];
                                    nextList[index] = { ...nextList[index], reinforcementDeduction: autoRd };
                                    updateCurrentSeries((s) => ({
                                      ...s,
                                      mullionProfiles: nextList,
                                    }));
                                  }}
                                  className="text-[9px] font-black text-purple-700 hover:underline cursor-pointer"
                                  title="Standard Mullion = 10mm, Z-Mullion (11/Z) = 68mm"
                                >
                                  Auto ({/11|Z/i.test(mull.code) ? '68' : '10'})
                                </button>
                              </div>
                              <input
                                type="number"
                                value={
                                  mull.reinforcementDeduction ??
                                  calcAutoRiDeduction('mullion', mull.height || 72, mull.code)
                                }
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], reinforcementDeduction: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border border-rose-300 rounded-md text-xs font-black text-rose-900 bg-rose-50/40"
                              />
                            </div>

                            {/* Profile kg/m & RI kg/m */}
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Profile kg/m
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={mull.weightKgPerM ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], weightKgPerM: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                RI kg/m
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={mull.riWeightKgPerM ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], riWeightKgPerM: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                              />
                            </div>

                            {/* Reinforcement RI Code No */}
                            <div className="col-span-2">
                              <label className="block text-[10px] font-black text-purple-900 uppercase">
                                🛡️ Reinforcement (RI) Code No *
                              </label>
                              <input
                                type="text"
                                value={mull.reinforcementCode || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...mullionList];
                                  nextList[index] = { ...nextList[index], reinforcementCode: val };
                                  updateCurrentSeries((s) => ({
                                    ...s,
                                    mullionProfiles: nextList,
                                  }));
                                }}
                                placeholder="उदा. RI-CWH60-05, RI-CWH60-11"
                                className="w-full px-2.5 py-1.5 border border-purple-300 rounded-md text-xs font-bold text-purple-900 bg-purple-50/30"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* =========================================================
                    SUB-FORM (3): FORM SERIES COUPLING (कप्लिंग प्रोफाइल)
                    Notebook Rule: "FORM SERIES COUPLING" + "REINFORCEMENT RI ISKE FORM ME CODE NO"
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'coupling') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (3) FORM SERIES COUPLING (कप्लिंग प्रोफाइल)
                          </h3>
                          <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {couplingList.length} Couplers
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          मल्टी-फ्रेम जोड़ के लिए <strong>Coupler Width (mm)</strong> और <strong>RI Reinforcement Code No</strong> दर्ज करें।
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddCoupling}
                        className="px-3 py-1.5 rounded-lg text-xs font-black text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ नई कप्लिंग जोड़ें</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {couplingList.map((coup, index) => (
                        <div
                          key={coup.id || index}
                          className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-2.5 relative group hover:border-amber-300 transition shadow-2xs"
                        >
                          <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                            <span className="text-xs font-extrabold text-amber-900">
                              COUPLING #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = couplingList.filter((_, i) => i !== index);
                                updateCurrentSeries((s) => ({
                                  ...s,
                                  couplings: nextList,
                                }));
                              }}
                              className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-0.5"
                              title="Delete Coupler"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Coupler Name / विवरण
                              </label>
                              <input
                                type="text"
                                value={coup.name}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...couplingList];
                                  nextList[index] = { ...nextList[index], name: val };
                                  updateCurrentSeries((s) => ({ ...s, couplings: nextList }));
                                }}
                                placeholder="2mm Expansion Flat Coupler"
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase">
                                Coupler Code
                              </label>
                              <input
                                type="text"
                                value={coup.code}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...couplingList];
                                  nextList[index] = { ...nextList[index], code: val };
                                  updateCurrentSeries((s) => ({ ...s, couplings: nextList }));
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-mono font-bold text-amber-800 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-black text-amber-900 uppercase">
                                📏 Coupler Gap / Width (MM) *
                              </label>
                              <input
                                type="number"
                                value={coup.widthMm}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  const nextList = [...couplingList];
                                  nextList[index] = { ...nextList[index], widthMm: val };
                                  updateCurrentSeries((s) => ({ ...s, couplings: nextList }));
                                }}
                                className="w-full px-2.5 py-1.5 border-2 border-amber-400 rounded-md text-xs font-black text-amber-950 bg-amber-50/40"
                              />
                            </div>

                            {/* Reinforcement RI Code No ("REINFORCEMENT RI ISKE FORM ME CODE NO") */}
                            <div className="col-span-2">
                              <label className="block text-[10px] font-black text-purple-900 uppercase">
                                🛡️ Reinforcement (RI) Code No *
                              </label>
                              <input
                                type="text"
                                value={coup.reinforcementCode || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextList = [...couplingList];
                                  nextList[index] = { ...nextList[index], reinforcementCode: val };
                                  updateCurrentSeries((s) => ({ ...s, couplings: nextList }));
                                }}
                                placeholder="उदा. None, RI-BOX-60"
                                className="w-full px-2.5 py-1.5 border border-purple-300 rounded-md text-xs font-bold text-purple-900 bg-purple-50/30"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* =========================================================
                    SUB-FORM (4): FORM SERIES BEDING (बीडिंग प्रोफाइल)
                    Notebook Rule: "ISME SIRF BEADING CODE OR NAME PUCHE BAS"
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'beading') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (4) FORM SERIES BEDING (ग्लास बीडिंग)
                          </h3>
                          <span className="bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {(currentSeries.beading || []).length} Beads
                          </span>
                        </div>
                        <p className="text-[11px] text-teal-800 font-bold">
                          ✓ नियम: इसमें सिर्फ Beading Code और Name ही पूछा गया है (कोई फालतू जटिल इनपुट नहीं)।
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddBeading}
                        className="px-3 py-1.5 rounded-lg text-xs font-black text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ नई बीडिंग जोड़ें</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {(currentSeries.beading || []).map((bead, index) => (
                        <div
                          key={bead.id}
                          className="bg-teal-50/30 border border-teal-200 rounded-xl p-3 flex flex-col gap-2 relative group hover:border-teal-400 transition shadow-2xs"
                        >
                          <div className="flex items-center justify-between border-b border-teal-100 pb-1">
                            <span className="text-xs font-extrabold text-teal-900">
                              BEADING #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                updateCurrentSeries((s) => ({
                                  ...s,
                                  beading: (s.beading || []).filter((_, i) => i !== index),
                                }));
                              }}
                              className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-0.5"
                              title="Delete Beading"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* EXACT 2 INPUTS AS REQUESTED IN HANDWRITTEN NOTE:
                              1. BEADING CODE
                              2. BEADING NAME
                          */}
                          <div>
                            <label className="block text-[10px] font-black text-teal-900 uppercase">
                              1. Beading Code (कोड) *
                            </label>
                            <input
                              type="text"
                              value={bead.code}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateCurrentSeries((s) => {
                                  const arr = [...s.beading];
                                  arr[index] = { ...arr[index], code: val };
                                  return { ...s, beading: arr };
                                });
                              }}
                              placeholder="उदा. CWH60-08, GB-24MM"
                              className="w-full px-2.5 py-1.5 border border-teal-300 rounded-md text-xs font-mono font-bold text-teal-900 bg-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-black text-teal-900 uppercase">
                              2. Beading Name (नाम) *
                            </label>
                            <input
                              type="text"
                              value={bead.name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateCurrentSeries((s) => {
                                  const arr = [...s.beading];
                                  arr[index] = { ...arr[index], name: val };
                                  return { ...s, beading: arr };
                                });
                              }}
                              placeholder="उदा. Sash Beading 35.5mm (Casement)"
                              className="w-full px-2.5 py-1.5 border border-teal-300 rounded-md text-xs font-bold text-slate-800 bg-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase">
                              Profile kg/m
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              value={bead.weightKgPerM ?? 0}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                updateCurrentSeries((s) => {
                                  const arr = [...s.beading];
                                  arr[index] = { ...arr[index], weightKgPerM: val };
                                  return { ...s, beading: arr };
                                });
                              }}
                              className="w-full px-2.5 py-1.5 border border-teal-200 rounded-md text-xs font-mono font-bold text-slate-800 bg-white"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* =========================================================
                    SUB-FORM (6): FORMULA CONSTANTS (DURON 60MM कटिंग नियम)
                   ========================================================= */}
                {(activeSubTab === 'all' || activeSubTab === 'formulas') && (
                  <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-slate-900">
                            (6) FORMULA CONSTANTS (DURON 60MM कटिंग फॉर्मूला नियम)
                          </h3>
                          <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            11 Constants
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          सभी केसमेंट, स्लाइडिंग, फ्रेंच फ्लाई मुलियन, Z-मुलियन, बीडिंग और ग्लास कटिंग नियम (mm में)
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setRules({ ...INITIAL_MANUFACTURING_NIYAM });
                          showToast('✓ सभी 11 फॉर्मूला नियम DURON 60MM मानों पर सेट हो गए');
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-black text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>डिफ़ॉल्ट फॉर्मूला रीसेट</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {[
                        { key: 'casementWeldAllowance' as const, label: 'Frame cutting = Opening +', def: 6 },
                        { key: 'casementSashConstant' as const, label: 'Casement sash overlap +', def: 16 },
                        { key: 'beadGap' as const, label: 'Beading gap −', def: 6 },
                        { key: 'casementBeadingAllowance' as const, label: 'Glass = Beading −', def: 4 },
                        { key: 'slidingSashOverlap' as const, label: 'Sliding sash overlap +', def: 16 },
                        { key: 'slidingSashHeightAdd' as const, label: 'Sliding sash height +', def: 18 },
                        { key: 'slidingSashWidthExtra' as const, label: 'Sliding sash width extra +', def: 4 },
                        { key: 'zMullionOffset' as const, label: 'Z mullion offset (n − val)', def: 36 },
                        { key: 'frenchFlyMullionDed' as const, label: 'French Fly Mullion = H −', def: 70 },
                        { key: 'frenchFlyMullionRiDed' as const, label: 'Fly Mullion RI = Cut −', def: 110 },
                        { key: 'frenchFlyMullionDedUp' as const, label: 'French+UpperFix Fly = H −', def: 48 },
                      ].map((item) => (
                        <div
                          key={item.key}
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-800 leading-tight">{item.label}</div>
                            <div className="text-[10px] text-slate-400 font-mono">Default: {item.def} mm</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              value={rules[item.key]}
                              onChange={(e) =>
                                setRules((prev) => ({
                                  ...prev,
                                  [item.key]: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-16 px-2 py-1 border border-slate-300 rounded-md text-xs font-mono font-black text-slate-900 bg-white text-right"
                            />
                            <span className="text-[10px] font-bold text-slate-400">mm</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 text-[11px] text-indigo-950 font-medium flex flex-wrap gap-x-4 gap-y-1">
                      <span><strong>Auto RI नियम:</strong></span>
                      <span>Casement Frame = <code className="font-mono font-bold">2×n − 40</code></span>
                      <span>Casement/Sliding Sash = <code className="font-mono font-bold">2×n − 4</code></span>
                      <span>Sliding Frame = <code className="font-mono font-bold">100mm</code></span>
                      <span>Mullion = <code className="font-mono font-bold">10mm</code> (Z-Mullion = <code className="font-mono font-bold">68mm</code>)</span>
                    </div>
                  </section>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
                कृपया बाईं ओर से एक सीरीज़ चुनें या + नई सीरीज़ जोड़ें।
              </div>
            )}
          </main>
        </div>

        {/* =========================================================
            BOTTOM FOOTER ACTION BAR
           ========================================================= */}
        <footer className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-lg">
          <button
            type="button"
            onClick={handleResetDefaults}
            className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-2xs ${
              confirmReset
                ? 'bg-rose-600 border-rose-700 text-white'
                : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
            }`}
          >
            <RotateCcw className={`w-3.5 h-3.5 ${confirmReset ? 'text-white' : 'text-slate-500'}`} />
            <span>
              {confirmReset
                ? 'पक्का रीसेट करें? दोबारा क्लिक करें (Confirm Reset)'
                : 'डिफ़ॉल्ट मानों पर रीसेट करें (DURON 60MM Reset)'}
            </span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition shadow-2xs"
            >
              रद्द करें (Cancel)
            </button>

            <button
              type="button"
              onClick={handleSaveAllAndApply}
              className="px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-black shadow-md cursor-pointer transition flex items-center gap-2 active:scale-98"
            >
              <Save className="w-4 h-4" />
              <span>💾 सभी सुरक्षित करें और लागू करें (Save All & Apply)</span>
            </button>
          </div>
        </footer>

      </div>
    </div>
  );
};
