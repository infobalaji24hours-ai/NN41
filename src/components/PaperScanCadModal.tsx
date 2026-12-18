import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  Bot,
  Layers,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  Sliders,
  Eye,
  Check,
  GraduationCap,
  Plus,
  Trash2,
  Download,
  FileUp,
  Split,
  Columns,
  Rows,
  Ruler,
  BookOpen,
} from 'lucide-react';
import { GlassType, SashType, UPVCFrame, UPVCProject } from '../types/upvc';
import {
  AISketchBlueprint,
  AISketchFramePlan,
  AISketchRule,
  AISketchRuleCategory,
  AITaughtSketchExample,
} from '../types/aiSketch';
import {
  analyzeImageGeometry,
  performTokenFreeOcr,
  parsePaperDrawingContent,
  SAMPLE_PAPER_ORDERS,
  SamplePaperOrder,
} from '../utils/paperCadVisionEngine';
import {
  buildProjectFromAIBlueprint,
  compressSketchImageForStorage,
  DEFAULT_STARTER_AI_RULES,
  loadAISketchExamples,
  loadAISketchRules,
  normalizeAIBlueprint,
  saveAISketchExamples,
  saveAISketchRules,
} from '../utils/aiSketchTraining';
import { loadAIMathProfile } from '../utils/inchSootMath';
import {
  extractVisualSketchFingerprintFromImage,
  thinkAndSolveSketchOffline,
  verifyLearnedExampleMatch,
} from '../utils/localSketchBrain';
import { AIBlueprintPreviewSvg } from './AIBlueprintPreviewSvg';
import { saveDatasetSample } from '../utils/datasetStorage';
import {
  analyzeSketchWithLocalQwenAgent,
  GeminiVisionStatus,
  getGeminiVisionStatus,
  getLocalQwenAgentStatus,
  LocalQwenStatus,
  SubAiReportItem,
  syncMemoryToBackendAgent,
} from '../utils/llmSketchService';

interface PaperScanCadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyProject: (newProject: UPVCProject) => void;
  onSwitchToSideDock?: () => void;
  onCreateNewDesignWithImage?: (imageDataUrl: string, hintText?: string) => void;
  onOpen3D?: () => void;
  onOpenCuttingList?: () => void;
  onOpenQuotation?: () => void;
  lang?: 'hi' | 'en';
}

const SASH_CHOICES: { value: SashType; labelHi: string; labelEn: string }[] = [
  { value: 'fixed', labelHi: 'Fixed (फिक्स कांच)', labelEn: 'Fixed Glass' },
  { value: 'casement_left', labelHi: 'Casement Left (बायां पल्ला)', labelEn: 'Casement Left' },
  { value: 'casement_right', labelHi: 'Casement Right (दायां पल्ला)', labelEn: 'Casement Right' },
  { value: 'top_hung', labelHi: 'Top Hung (ऊपर खुलने वाला)', labelEn: 'Top Hung Vent' },
  { value: 'french_open', labelHi: 'French Double Door (डबल पल्ला)', labelEn: 'French Double Door' },
  { value: 'casement_door_3side', labelHi: '3-Side Door (दरवाज़ा 3-साइड)', labelEn: '3-Side Casement Door' },
  { value: 'slider_2s', labelHi: '2-Track Slider (2-ट्रैक)', labelEn: '2-Track Slider' },
  { value: 'slider_3t_2p_mesh', labelHi: '3-Track + Mesh (3-ट्रैक + जाली)', labelEn: '3-Track + Mesh' },
  { value: 'slider_3s_mesh', labelHi: '3-Track 3-Shutter Mesh', labelEn: '3-Shutter + Mesh' },
  { value: 'slider_4s_oxxo', labelHi: '4-Panel Slider (OXXO)', labelEn: '4-Panel Slider (OXXO)' },
  { value: 'slider_6s_meeting', labelHi: '6-Panel Center Meeting', labelEn: '6-Panel Center Meeting' },
  { value: 'slider_3t_6p_2mesh', labelHi: '3T 6-Panel + 2 Mesh (लॉक)', labelEn: '3T 6-Panel + 2 Mesh' },
  { value: 'mesh_sash', labelHi: 'Fixed/Open Mesh (मच्छर जाली)', labelEn: 'Mosquito Mesh' },
  { value: 'mesh_slider_left', labelHi: 'SS Slide Mesh (← Left)', labelEn: 'SS Slide Mesh (← Left)' },
  { value: 'mesh_slider_right', labelHi: 'SS Slide Mesh (Right →)', labelEn: 'SS Slide Mesh (Right →)' },
  { value: 'exhaust_fan', labelHi: 'Exhaust Fan (एग्जॉस्ट फैन)', labelEn: 'Exhaust Fan Cutout' },
  { value: 'ac_provision', labelHi: 'AC Box (विंडो AC)', labelEn: 'Window AC Provision' },
  { value: 'louver', labelHi: 'Louver (हवा जाली / लूवर)', labelEn: 'Ventilation Louver' },
  { value: 'upvc_panel', labelHi: 'uPVC Solid Panel', labelEn: 'uPVC Solid Panel' },
];

export const PaperScanCadModal: React.FC<PaperScanCadModalProps> = ({
  isOpen,
  onClose,
  onApplyProject,
  onSwitchToSideDock,
  onCreateNewDesignWithImage,
  onOpen3D,
  onOpenCuttingList,
  lang = 'hi',
}) => {
  // Active step: 'input' | 'analyzing' | 'review' | 'applied'
  const [step, setStep] = useState<'input' | 'analyzing' | 'review' | 'applied'>('input');
  const [inputTab, setInputTab] = useState<'upload' | 'camera' | 'teach' | 'samples'>('upload');

  // Sketch image & prompt
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [userHint, setUserHint] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Analysis progress
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStatus, setProgressStatus] = useState<string>('');
  const [usedModelName, setUsedModelName] = useState<string>('Gemini Vision CAD AI');
  const [subAiReports, setSubAiReports] = useState<SubAiReportItem[]>([]);
  const [localQwenStatus, setLocalQwenStatus] = useState<LocalQwenStatus | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<GeminiVisionStatus | null>(null);

  // Editable Blueprint (supports multi-frame 2mm coupling + mullions + per-pocket control)
  const [blueprint, setBlueprint] = useState<AISketchBlueprint>(() => normalizeAIBlueprint(null));
  const [selectedFrameIdx, setSelectedFrameIdx] = useState<number>(0);
  const [selectedPocketCoord, setSelectedPocketCoord] = useState<{
    frameIdx: number;
    row: number;
    col: number;
  }>({ frameIdx: 0, row: 0, col: 0 });

  // Quick Feet -> mm converter state inside review
  const [feetInputW, setFeetInputW] = useState<string>('');
  const [feetInputH, setFeetInputH] = useState<string>('');

  // Teachable AI Knowledge State
  const [taughtRules, setTaughtRules] = useState<AISketchRule[]>(() => loadAISketchRules());
  const [taughtExamples, setTaughtExamples] = useState<AITaughtSketchExample[]>(() => loadAISketchExamples());
  const [newRuleSymbol, setNewRuleSymbol] = useState<string>('');
  const [newRuleMeaning, setNewRuleMeaning] = useState<string>('');
  const [newRuleCategory, setNewRuleCategory] = useState<AISketchRuleCategory>('sash');

  // Teach Example Save Banner
  const [teachTitle, setTeachTitle] = useState<string>('');
  const [teachNote, setTeachNote] = useState<string>('');
  const [teachSavedToast, setTeachSavedToast] = useState<string | null>(null);
  const [teachUploadMode, setTeachUploadMode] = useState<boolean>(false);

  // Camera streaming
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const teachFileInputRef = useRef<HTMLInputElement | null>(null);
  const importPackRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    saveAISketchRules(taughtRules);
  }, [taughtRules]);

  useEffect(() => {
    saveAISketchExamples(taughtExamples);
  }, [taughtExamples]);

  useEffect(() => {
    if (isOpen) {
      void getGeminiVisionStatus().then((st) => st && setGeminiStatus(st));
      void getLocalQwenAgentStatus().then((st) => st && setLocalQwenStatus(st));
      void syncMemoryToBackendAgent({
        rules: loadAISketchRules(),
        examples: loadAISketchExamples(),
        mathProfile: loadAIMathProfile(),
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const startCamera = async () => {
    setCameraError(null);
    setErrorMsg(null);
    try {
      stopCamera();
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      console.error('Camera access failed:', err);
      setCameraError(
        lang === 'hi'
          ? 'कैमरा खोलने में असमर्थ। कृपया फ़ोटो अपलोड विकल्प का उपयोग करें या कैमरा अनुमति दें।'
          : 'Unable to access camera. Please allow permissions or upload a photo.'
      );
      setCameraActive(false);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setImageSrc(dataUrl);
    setInputTab('upload');
    setErrorMsg(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, forTeaching = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setImageSrc(dataUrl);
        setErrorMsg(null);
        if (forTeaching) {
          // Open directly into blueprint editor so user can teach the AI on this photo
          const starter = normalizeAIBlueprint({
            projectTitle: 'सिखाया गया नया स्केच (Taught Sketch)',
            confidence: 100,
            summaryHindi: 'कृपया इस फोटो के अनुसार फ्रेम, साइज, मुलियन और पल्ले सेट करके "AI को सिखाएं" दबाएं।',
            detectedDimensionsNote: 'Manual Teaching Mode',
            frames: [
              {
                id: 'frame-1',
                name: 'Frame 1',
                widthMm: 1500,
                heightMm: 1200,
                series: 'casement_60',
                color: 'white',
                glassType: 'clear_6mm',
                verticalMullionsMm: [750],
                horizontalTransomsMm: [],
                pockets: [
                  { row: 0, col: 0, sashType: 'fixed', openDirection: 'out' },
                  { row: 0, col: 1, sashType: 'casement_right', openDirection: 'out' },
                ],
              },
            ],
            couplings: [],
          });
          setBlueprint(starter);
          setSelectedFrameIdx(0);
          setSelectedPocketCoord({ frameIdx: 0, row: 0, col: 0 });
          setTeachTitle('');
          setTeachNote(userHint || '');
          setTeachUploadMode(true);
          setStep('review');
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  /**
   * Smart Multimodal CAD AI: Uses Gemini 4 Hydrogen Vision when configured,
   * with automatic fallback to Backend Multi-AI + Qwen2.5-1.5B-Instruct!
   */
  const runLlmVisionAnalysis = async (targetDataUrl: string, sampleTextOverride?: string) => {
    setErrorMsg(null);
    setSubAiReports([]);
    setImageSrc(targetDataUrl);
    setStep('analyzing');
    setProgressPercent(25);
    setProgressStatus(
      geminiStatus?.configured
        ? lang === 'hi'
          ? '🤖 Gemini Multimodal Vision CAD AI स्केच, सूत-माप, मुलियन और कप्लिंग पढ़ रहा है...'
          : '🤖 Gemini Multimodal Vision CAD AI analyzing sketch, soot math & frames...'
        : lang === 'hi'
          ? '🤖 बैकएंड Geometry AI, Math AI, Dataset AI और Qwen2.5-1.5B एजेंट स्केच समझ रहे हैं...'
          : '🤖 Local Qwen2.5-1.5B + Backend Sub-AIs analyzing sketch...'
    );

    try {
      const mathProfile = loadAIMathProfile();
      setProgressPercent(60);
      const res = await analyzeSketchWithLocalQwenAgent({
        imageSrc: targetDataUrl,
        userHint,
        mathProfile,
        taughtRules,
        taughtExamples,
        sampleOcrOverride: sampleTextOverride,
      });

      setProgressPercent(95);
      setUsedModelName(res.model);
      setSubAiReports(res.subAiReports || []);
      setBlueprint(res.blueprint);
      setSelectedFrameIdx(0);
      setSelectedPocketCoord({ frameIdx: 0, row: 0, col: 0 });
      setTeachTitle(res.blueprint.projectTitle);
      setTeachUploadMode(false);
      setProgressPercent(100);
      setStep('review');
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'AI एजेंट विश्लेषण विफल रहा। नीचे ऑफलाइन ब्राउज़र AI बटन आज़माएं।'
      );
      setStep('input');
    }
  };

  /**
   * 100% Pure Offline Smart Brain Analysis (0 Tokens — Visual Fingerprint + OCR + Taught Memory + 0.125 Math)
   */
  const runOfflineLocalAnalysis = async (targetDataUrl: string, sampleTextOverride?: string) => {
    setErrorMsg(null);
    setImageSrc(targetDataUrl);
    setStep('analyzing');
    setProgressPercent(20);
    setProgressStatus(
      lang === 'hi'
        ? `ऑफलाइन AI दिमाग इमेज, सिखाए उदाहरण (${taughtExamples.length}) व 0.125 सूत गणित से डिज़ाइन समझ रहा है...`
        : `Running Offline Brain (${taughtExamples.length} examples, ${taughtRules.filter((r) => r.enabled).length} rules)...`
    );

    try {
      const mathProfile = loadAIMathProfile();
      setProgressPercent(55);
      const solved = await thinkAndSolveSketchOffline({
        imageSrc: targetDataUrl,
        userHint: sampleTextOverride ? `${sampleTextOverride}\n${userHint}` : userHint,
        mathProfile,
        taughtExamplesOverride: taughtExamples,
        skipOcrIfFaster: Boolean(sampleTextOverride),
      });

      setProgressPercent(95);
      setUsedModelName('offline-brain');
      setBlueprint(solved.blueprint);
      setSelectedFrameIdx(0);
      setSelectedPocketCoord({ frameIdx: 0, row: 0, col: 0 });
      setTeachTitle(solved.blueprint.projectTitle);
      setTeachUploadMode(false);
      setProgressPercent(100);
      setStep('review');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Offline scan failed.');
      setStep('input');
    }
  };

  // Helper to update selected frame cleanly & keep pockets grid aligned
  const updateSelectedFrame = (updater: (frame: AISketchFramePlan) => AISketchFramePlan) => {
    setBlueprint((prev) => {
      const nextFrames = prev.frames.map((f, idx) => (idx === selectedFrameIdx ? updater(f) : f));
      return normalizeAIBlueprint({ ...prev, frames: nextFrames });
    });
  };

  const activeFrame = blueprint.frames[selectedFrameIdx] || blueprint.frames[0];
  const activeCols = (activeFrame?.verticalMullionsMm.length || 0) + 1;
  const activeRows = (activeFrame?.horizontalTransomsMm.length || 0) + 1;

  const currentPocket =
    activeFrame?.pockets.find(
      (p) => p.row === selectedPocketCoord.row && p.col === selectedPocketCoord.col
    ) || activeFrame?.pockets[0];

  const handleAddVerticalMullion = () => {
    updateSelectedFrame((f) => {
      const count = f.verticalMullionsMm.length + 1;
      const redistributed = Array.from({ length: count }, (_, i) =>
        Math.round((f.widthMm / (count + 1)) * (i + 1))
      );
      return { ...f, verticalMullionsMm: redistributed };
    });
  };

  const handleRemoveVerticalMullion = () => {
    updateSelectedFrame((f) => {
      if (f.verticalMullionsMm.length === 0) return f;
      const count = f.verticalMullionsMm.length - 1;
      const redistributed = Array.from({ length: count }, (_, i) =>
        Math.round((f.widthMm / (count + 1)) * (i + 1))
      );
      return { ...f, verticalMullionsMm: redistributed };
    });
    setSelectedPocketCoord({ frameIdx: selectedFrameIdx, row: 0, col: 0 });
  };

  const handleAddHorizontalTransom = () => {
    updateSelectedFrame((f) => {
      const count = f.horizontalTransomsMm.length + 1;
      const next =
        count === 1
          ? [Math.round(f.heightMm * 0.28)]
          : Array.from({ length: count }, (_, i) => Math.round((f.heightMm / (count + 1)) * (i + 1)));
      return { ...f, horizontalTransomsMm: next };
    });
  };

  const handleRemoveHorizontalTransom = () => {
    updateSelectedFrame((f) => {
      if (f.horizontalTransomsMm.length === 0) return f;
      return { ...f, horizontalTransomsMm: f.horizontalTransomsMm.slice(0, -1) };
    });
    setSelectedPocketCoord({ frameIdx: selectedFrameIdx, row: 0, col: 0 });
  };

  const handleAddCoupledFrame = (direction: 'horizontal' | 'vertical') => {
    setBlueprint((prev) => {
      const base = prev.frames[selectedFrameIdx] || prev.frames[0];
      const newIdx = prev.frames.length;
      const newFrame: AISketchFramePlan = {
        id: `frame-${newIdx + 1}`,
        name: `Frame ${newIdx + 1}`,
        widthMm: direction === 'horizontal' ? 900 : base.widthMm,
        heightMm: direction === 'vertical' ? 450 : base.heightMm,
        series: base.series,
        color: base.color,
        glassType: base.glassType,
        verticalMullionsMm: [],
        horizontalTransomsMm: [],
        pockets: [{ row: 0, col: 0, sashType: direction === 'vertical' ? 'fixed' : 'casement_right', openDirection: 'out' }],
      };
      return normalizeAIBlueprint({
        ...prev,
        frames: [...prev.frames, newFrame],
        couplings: [
          ...prev.couplings,
          {
            sourceFrameIndex: selectedFrameIdx,
            targetFrameIndex: newIdx,
            direction,
            gapMm: 2,
            couplerType: 'flat_2mm',
          },
        ],
      });
    });
    setSelectedFrameIdx(blueprint.frames.length);
    setSelectedPocketCoord({ frameIdx: blueprint.frames.length, row: 0, col: 0 });
  };

  const handleRemoveSelectedFrame = () => {
    if (blueprint.frames.length <= 1) return;
    setBlueprint((prev) => {
      const nextFrames = prev.frames.filter((_, i) => i !== selectedFrameIdx);
      const nextCouplings = prev.couplings
        .filter((c) => c.sourceFrameIndex !== selectedFrameIdx && c.targetFrameIndex !== selectedFrameIdx)
        .map((c) => ({
          ...c,
          sourceFrameIndex: c.sourceFrameIndex > selectedFrameIdx ? c.sourceFrameIndex - 1 : c.sourceFrameIndex,
          targetFrameIndex: c.targetFrameIndex > selectedFrameIdx ? c.targetFrameIndex - 1 : c.targetFrameIndex,
        }));
      return normalizeAIBlueprint({ ...prev, frames: nextFrames, couplings: nextCouplings });
    });
    setSelectedFrameIdx(0);
    setSelectedPocketCoord({ frameIdx: 0, row: 0, col: 0 });
  };

  const handleApplyFeetQuickConvert = () => {
    const parseFtOrIn = (val: string): number | null => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const ftInMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*['f]?\s*(\d+(?:\.\d+)?)?\s*["i]?$/i);
      if (ftInMatch) {
        const ft = parseFloat(ftInMatch[1] || '0');
        const inch = parseFloat(ftInMatch[2] || '0');
        if (ft > 0 && ft <= 25) {
          return Math.round(ft * 304.8 + inch * 25.4);
        }
      }
      const num = parseFloat(trimmed);
      if (Number.isFinite(num) && num > 0 && num <= 25) {
        return Math.round(num * 304.8);
      }
      return null;
    };
    const wMm = parseFtOrIn(feetInputW);
    const hMm = parseFtOrIn(feetInputH);
    if (!wMm && !hMm) return;
    updateSelectedFrame((f) => ({
      ...f,
      widthMm: wMm || f.widthMm,
      heightMm: hMm || f.heightMm,
    }));
  };

  const handleTeachSaveExample = async () => {
    if (!imageSrc) return;
    const [thumb, { fingerprint }] = await Promise.all([
      compressSketchImageForStorage(imageSrc, 420, 0.78),
      extractVisualSketchFingerprintFromImage(imageSrc),
    ]);
    const newExample: AITaughtSketchExample = {
      id: `ex-${Date.now()}`,
      title: teachTitle.trim() || blueprint.projectTitle || `कॉपी स्केच #${taughtExamples.length + 1}`,
      thumbnailDataUrl: thumb,
      userNote: teachNote.trim() || blueprint.summaryHindi,
      sourceDimensionText: userHint.trim() || undefined,
      visualFingerprint: fingerprint,
      blueprint: normalizeAIBlueprint(blueprint),
      createdAt: new Date().toISOString(),
    };
    const nextList = [newExample, ...taughtExamples.slice(0, 14)];
    setTaughtExamples(nextList);
    void saveDatasetSample(newExample);
    void syncMemoryToBackendAgent({ rules: taughtRules, examples: nextList, mathProfile: loadAIMathProfile() });

    // Run instant self-check so user knows right away whether Offline Brain learned this image
    const solved = await thinkAndSolveSketchOffline({
      imageSrc,
      userHint: newExample.sourceDimensionText || '',
      mathProfile: loadAIMathProfile(),
      taughtExamplesOverride: nextList,
      skipOcrIfFaster: true,
    });
    const report = verifyLearnedExampleMatch(
      newExample,
      solved.blueprint,
      solved.bestVisualMatchPercent
    );

    setTeachSavedToast(
      lang === 'hi'
        ? `✅ लोकल व बैकएंड Qwen एजेंट ने याद कर लिया! (जांच: ${report.overallMatchPercent}% • Visual ${report.visualPercent}%)`
        : `✅ Saved & Synced to Backend Agent (${report.overallMatchPercent}% match)!`
    );
    setTimeout(() => setTeachSavedToast(null), 5000);
  };

  const handleAddRule = () => {
    if (!newRuleSymbol.trim() || !newRuleMeaning.trim()) return;
    const rule: AISketchRule = {
      id: `rule-${Date.now()}`,
      symbolOrPattern: newRuleSymbol.trim(),
      meaning: newRuleMeaning.trim(),
      category: newRuleCategory,
      enabled: true,
    };
    const nextRules = [rule, ...taughtRules];
    setTaughtRules(nextRules);
    void syncMemoryToBackendAgent({ rules: nextRules, examples: taughtExamples });
    setNewRuleSymbol('');
    setNewRuleMeaning('');
  };

  const handleExportTrainingPack = () => {
    const pack = {
      version: 1,
      exportedAt: new Date().toISOString(),
      rules: taughtRules,
      examples: taughtExamples,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `upvc_ai_sketch_training_pack.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTrainingPack = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (Array.isArray(parsed.rules)) {
          setTaughtRules(parsed.rules);
        }
        if (Array.isArray(parsed.examples)) {
          setTaughtExamples(parsed.examples);
        }
        setTeachSavedToast(
          lang === 'hi' ? '✅ AI ट्रेनिंग पैक सफलतापूर्वक लोड हो गया!' : '✅ AI training pack imported!'
        );
        setTimeout(() => setTeachSavedToast(null), 3500);
      } catch {
        setErrorMsg(lang === 'hi' ? 'अमान्य ट्रेनिंग पैक JSON फ़ाइल।' : 'Invalid training pack JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGenerateCad = () => {
    const finalProject = buildProjectFromAIBlueprint(blueprint);
    onApplyProject(finalProject);
    setStep('applied');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-6xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-linear-to-r from-indigo-950 via-slate-900 to-slate-900 px-4 sm:px-5 py-3.5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                  {lang === 'hi'
                    ? 'AI कॉपी-स्केच मॉडल (Teachable Copy-to-CAD)'
                    : 'Teachable AI Copy-Sketch to CAD Studio'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>
                    {geminiStatus?.configured
                      ? '🟢 Gemini Vision CAD AI'
                      : localQwenStatus?.ready
                        ? '🟢 Qwen2.5-1.5B + Multi-AI'
                        : 'CAD Multi-AI Backend'}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {taughtRules.filter((r) => r.enabled).length} नियम • {localQwenStatus?.knowledgeStats?.totalExamples || taughtExamples.length} सीखे उदाहरण
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {lang === 'hi'
                  ? 'कॉपी पर हाथ से बनी ड्राइंग का फोटो दें या AI को अपने सिंबल व स्केच सिखाएं — पूरा मल्टी-फ्रेम CAD डिज़ाइन अपने-आप बनेगा'
                  : 'Upload/capture a hand-drawn notebook sketch or teach your own drawing rules & examples'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onSwitchToSideDock && (
              <button
                onClick={() => {
                  stopCamera();
                  onClose();
                  onSwitchToSideDock();
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 shadow cursor-pointer"
                title="साइड पैनल में खोलें ताकि आप कैनवास पर माउस से खुद बनाकर AI को सिखा सकें"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'साइड में खोलें (माउस से सिखाएं)' : 'Open Side Watch-Me Mode'}</span>
              </button>
            )}
            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* Error Alert Banner */}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>{errorMsg}</div>
              </div>
              <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Teach Saved Toast */}
          {teachSavedToast && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{teachSavedToast}</span>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 1: INPUT & TEACH TABS                                      */}
          {/* =============================================================== */}
          {step === 'input' && (
            <div className="space-y-4">
              {/* Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                <button
                  onClick={() => {
                    stopCamera();
                    setInputTab('upload');
                  }}
                  className={`flex-1 min-w-[130px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'upload'
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'कॉपी फोटो अपलोड' : 'Upload Sketch'}</span>
                </button>

                <button
                  onClick={() => {
                    setInputTab('camera');
                    startCamera();
                  }}
                  className={`flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'camera'
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'कैमरा से फोटो लें' : 'Camera Photo'}</span>
                </button>

                <button
                  onClick={() => {
                    stopCamera();
                    setInputTab('teach');
                  }}
                  className={`flex-1 min-w-[140px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'teach'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-amber-300 hover:text-amber-200 hover:bg-slate-800/70 border border-amber-500/20'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>
                    {lang === 'hi'
                      ? `AI को सिखाएं (${taughtRules.filter((r) => r.enabled).length}+${taughtExamples.length})`
                      : `Teach AI (${taughtRules.filter((r) => r.enabled).length}+${taughtExamples.length})`}
                  </span>
                </button>

                <button
                  onClick={() => {
                    stopCamera();
                    setInputTab('samples');
                  }}
                  className={`flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'samples'
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'सैंपल स्केच' : 'Sample Sketches'}</span>
                </button>
              </div>

              {/* TAB: UPLOAD PHOTO */}
              {inputTab === 'upload' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  {/* Dropzone / Selected Image Preview */}
                  <div className="lg:col-span-7 flex flex-col">
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 min-h-[240px] border-2 border-dashed border-slate-700 hover:border-blue-500 rounded-2xl p-4 flex flex-col items-center justify-center text-center cursor-pointer bg-slate-950/60 hover:bg-slate-800/30 transition group relative overflow-hidden"
                    >
                      {imageSrc ? (
                        <div className="w-full flex flex-col items-center gap-2">
                          <img
                            src={imageSrc}
                            alt="Selected Copy Sketch"
                            className="max-h-56 rounded-xl border border-slate-700 object-contain bg-white"
                          />
                          <span className="text-[11px] text-blue-300 font-semibold">
                            {lang === 'hi' ? 'फोटो बदलने के लिए यहाँ क्लिक करें' : 'Click here to choose another photo'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="w-14 h-14 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-3 group-hover:scale-105 transition">
                            <Upload className="w-7 h-7" />
                          </div>
                          <h3 className="text-sm font-bold text-white mb-1">
                            {lang === 'hi'
                              ? 'कागज़ / कॉपी की हाथ से बनी ड्राइंग का फोटो अपलोड करें'
                              : 'Upload Hand-Drawn Copy / Notebook Sketch'}
                          </h3>
                          <p className="text-xs text-slate-400 max-w-md leading-relaxed">
                            {lang === 'hi'
                              ? 'पेन या पेंसिल से कॉपी में बना खिड़की/दरवाज़े का नक्शा, माप (mm, इंच या फुट), मुलियन और 2mm कप्लिंग जोड़ AI सीधे पढ़ लेगा।'
                              : 'Supports pen/pencil sketches with mm, inch, or feet measurements, mullions, sashes, and 2mm coupled frames.'}
                          </p>
                          <div className="mt-3 px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">
                            {lang === 'hi' ? 'फ़ोटो चुनें (Select Photo)' : 'Browse Photo'}
                          </div>
                        </>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, false)}
                      />
                    </div>
                  </div>

                  {/* Right Side Controls: Note + Analyze Buttons */}
                  <div className="lg:col-span-5 bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span>{lang === 'hi' ? 'AI के लिए अतिरिक्त निर्देश (वैकल्पिक)' : 'Extra Hint for AI (Optional)'}</span>
                        </span>
                      </div>

                      <textarea
                        rows={4}
                        value={userHint}
                        onChange={(e) => setUserHint(e.target.value)}
                        placeholder={
                          lang === 'hi'
                            ? 'जैसे: माप फुट में है (5x4), ऊपर फिक्स कांच, नीचे 3-ट्रैक + मच्छर जाली, या दो फ्रेम 2mm कप्लिंग से जुड़े हैं...'
                            : 'e.g., Measurements are in feet (5x4), top fixed glass, bottom 3-track slider with mesh, 2mm coupling...'
                        }
                        className="w-full bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-xs text-white placeholder:text-slate-500 outline-none resize-none"
                      />

                      <div className="p-2.5 rounded-xl bg-indigo-950/50 border border-indigo-500/25 text-[11px] text-indigo-200 space-y-1">
                        <div className="font-bold text-indigo-300 flex items-center gap-1">
                          <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
                          <span>
                            {lang === 'hi'
                              ? `सक्रिय AI ज्ञान: ${taughtRules.filter((r) => r.enabled).length} सिंबल नियम + ${taughtExamples.length} सिखाए उदाहरण`
                              : `Active AI Memory: ${taughtRules.filter((r) => r.enabled).length} rules + ${taughtExamples.length} examples`}
                          </span>
                        </div>
                        <p className="text-slate-400 text-[10px]">
                          {lang === 'hi'
                            ? 'AI आपकी सिखाई हुई शॉर्टकट भाषा और पुराने सुधारों को ध्यान में रखकर पूरा डिज़ाइन बनाता है।'
                            : 'The AI prioritizes all symbol rules and sketch examples you have taught.'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      {imageSrc && onCreateNewDesignWithImage && (
                        <button
                          onClick={() => {
                            stopCamera();
                            onCreateNewDesignWithImage(imageSrc, userHint);
                          }}
                          className="w-full py-3 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer bg-linear-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 shadow-lg"
                        >
                          <Plus className="w-4 h-4" />
                          <span>
                            {lang === 'hi'
                              ? '✏️ डिज़ाइन बनाएं (असली CAD कैनवास पर नया डिज़ाइन)'
                              : '✏️ Create New Design on Real CAD Canvas'}
                          </span>
                        </button>
                      )}

                      <button
                        onClick={() => {
                          if (imageSrc) {
                            runLlmVisionAnalysis(imageSrc);
                          } else {
                            fileInputRef.current?.click();
                          }
                        }}
                        className="w-full py-3 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer bg-linear-to-r from-indigo-600 via-blue-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-600/30"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>
                          {lang === 'hi'
                            ? imageSrc
                              ? geminiStatus?.configured
                                ? '🤖 Gemini Vision CAD AI से बनाएं (सटीक फोटो पहचान)'
                                : '🤖 स्मार्ट CAD AI + Qwen2.5-1.5B से बनाएं'
                              : geminiStatus?.configured
                                ? '🤖 Select Photo & Build with Gemini Vision CAD AI'
                                : '🤖 Select Photo & Build with Smart CAD AI'
                            : imageSrc
                              ? geminiStatus?.configured
                                ? '🤖 Build with Gemini Vision CAD AI'
                                : '🤖 Build with Smart CAD Multi-AI + Qwen2.5-1.5B'
                              : '🤖 Select Photo & Build with Smart CAD AI'}
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          if (imageSrc) {
                            runOfflineLocalAnalysis(imageSrc);
                          } else {
                            fileInputRef.current?.click();
                          }
                        }}
                        className="w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow"
                      >
                        <Bot className="w-4 h-4 text-amber-300" />
                        <span>
                          {lang === 'hi'
                            ? imageSrc
                              ? '⚡ तेज़ ब्राउज़र AI से बनाएं (Instant 0ms)'
                              : '⚡ फोटो चुनें व तेज़ ब्राउज़र AI चलाएं'
                            : imageSrc
                              ? '⚡ Instant Browser Brain (0ms / 0 Tokens)'
                              : '⚡ Select Photo & Run Browser Brain'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: CAMERA */}
              {inputTab === 'camera' && (
                <div className="flex flex-col items-center space-y-3">
                  {cameraError ? (
                    <div className="p-6 bg-slate-950 rounded-2xl border border-rose-500/40 text-center space-y-3 max-w-md">
                      <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
                      <div className="text-xs text-rose-200">{cameraError}</div>
                      <button
                        onClick={() => setInputTab('upload')}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs text-white font-semibold"
                      >
                        {lang === 'hi' ? 'अपलोड टैब पर जाएं' : 'Go to Upload Tab'}
                      </button>
                    </div>
                  ) : (
                    <div className="relative w-full max-w-xl aspect-video bg-black rounded-2xl overflow-hidden border-2 border-slate-700 shadow-lg">
                      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                      <div className="absolute inset-4 border-2 border-dashed border-amber-400/70 rounded-xl pointer-events-none flex items-end justify-center pb-2">
                        <span className="text-[10px] bg-black/70 text-amber-300 px-2.5 py-0.5 rounded font-semibold">
                          {lang === 'hi' ? 'कॉपी की ड्राइंग को फ्रेम के अंदर रखें' : 'Align copy drawing inside frame'}
                        </span>
                      </div>
                    </div>
                  )}

                  {cameraActive && (
                    <button
                      onClick={capturePhoto}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{lang === 'hi' ? 'फोटो खींचें और आगे बढ़ें' : 'Capture Sketch Photo'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* TAB: TEACH AI (AI को सिखाएं) */}
              {inputTab === 'teach' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left: Custom Symbol Rules */}
                  <div className="lg:col-span-6 bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4" />
                          <span>{lang === 'hi' ? '1. कॉपी सिंबल व शॉर्टकट नियम सिखाएं' : '1. Teach Custom Symbol Rules'}</span>
                        </h3>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {lang === 'hi'
                            ? 'आप अपनी कॉपी में जो अक्षर या निशान बनाते हैं (जैसे "J = जाली", "|| = 2mm जोड़"), यहाँ लिख दें:'
                            : 'Define shorthand symbols you draw in your notebook:'}
                        </p>
                      </div>
                      <button
                        onClick={() => setTaughtRules(DEFAULT_STARTER_AI_RULES)}
                        className="text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        Reset Defaults
                      </button>
                    </div>

                    {/* Add New Rule Form */}
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={newRuleSymbol}
                          onChange={(e) => setNewRuleSymbol(e.target.value)}
                          placeholder={lang === 'hi' ? 'निशान जैसे: J / SS' : 'Symbol e.g. J / SS'}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <select
                          value={newRuleCategory}
                          onChange={(e) => setNewRuleCategory(e.target.value as AISketchRuleCategory)}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          <option value="sash">Sash / Shutter</option>
                          <option value="frame">Frame / Coupling</option>
                          <option value="dimension">Dimension / Unit</option>
                          <option value="hardware">Fan / AC / Lock</option>
                          <option value="general">General Rule</option>
                        </select>
                        <button
                          onClick={handleAddRule}
                          className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg px-3 py-1.5 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'नियम जोड़ें' : 'Add Rule'}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={newRuleMeaning}
                        onChange={(e) => setNewRuleMeaning(e.target.value)}
                        placeholder={
                          lang === 'hi'
                            ? 'इसका मतलब लिखें: जैसे "बाथरूम साइड छोटा वेंटिलेशन पल्ला + फ्रोस्टेड कांच"'
                            : 'Meaning e.g. "3-Track slider with right-side SS mesh"'
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>

                    {/* Rules List */}
                    <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                      {taughtRules.map((rule) => (
                        <div
                          key={rule.id}
                          className={`p-2 rounded-xl border flex items-start justify-between gap-2 text-xs ${
                            rule.enabled
                              ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                              : 'bg-slate-950/50 border-slate-800/70 text-slate-500'
                          }`}
                        >
                          <label className="flex items-start gap-2 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) =>
                                setTaughtRules((prev) =>
                                  prev.map((r) => (r.id === rule.id ? { ...r, enabled: e.target.checked } : r))
                                )
                              }
                              className="mt-0.5 rounded text-amber-500"
                            />
                            <div>
                              <div className="font-bold text-amber-300">
                                {rule.symbolOrPattern}{' '}
                                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 ml-1">
                                  {rule.category}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300 mt-0.5">{rule.meaning}</div>
                            </div>
                          </label>
                          <button
                            onClick={() => setTaughtRules((prev) => prev.filter((r) => r.id !== rule.id))}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Delete rule"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Visual Taught Sketch Examples */}
                  <div className="lg:col-span-6 bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4" />
                          <span>{lang === 'hi' ? '2. सिखाए गए ड्राइंग उदाहरण (Visual Memory)' : '2. Visual Taught Sketch Examples'}</span>
                        </h3>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {lang === 'hi'
                            ? 'AI आपकी कॉपी के असली उदाहरण देखकर उसी हिसाब से नए डिज़ाइन बनाता है।'
                            : 'AI uses up to 3 saved examples as visual few-shot references on every scan.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={handleExportTrainingPack}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          title="Export AI Memory JSON"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export</span>
                        </button>
                        <button
                          onClick={() => importPackRef.current?.click()}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          title="Import AI Memory JSON"
                        >
                          <FileUp className="w-3 h-3" />
                          <span>Import</span>
                        </button>
                        <input
                          ref={importPackRef}
                          type="file"
                          accept=".json"
                          className="hidden"
                          onChange={handleImportTrainingPack}
                        />
                      </div>
                    </div>

                    {/* Button to upload a photo specifically for Teaching */}
                    <button
                      onClick={() => teachFileInputRef.current?.click()}
                      className="w-full py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {lang === 'hi'
                          ? 'अपनी कॉपी का फोटो अपलोड कर नया उदाहरण सिखाएं'
                          : 'Upload Copy Photo & Teach Exact CAD Layout'}
                      </span>
                    </button>
                    <input
                      ref={teachFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, true)}
                    />

                    {/* Examples List */}
                    <div className="flex-1 space-y-2 max-h-[265px] overflow-y-auto pr-1">
                      {taughtExamples.length === 0 ? (
                        <div className="p-6 text-center border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs">
                          {lang === 'hi'
                            ? 'अभी कोई उदाहरण सेव नहीं है। ऊपर बटन दबाएं या किसी भी स्केच को Review करके "AI को सिखाएं" बटन दबाएं।'
                            : 'No visual examples saved yet. Upload a sketch above or save one after reviewing any AI scan.'}
                        </div>
                      ) : (
                        taughtExamples.map((ex, idx) => (
                          <div
                            key={ex.id}
                            className="p-2.5 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center gap-3"
                          >
                            <img
                              src={ex.thumbnailDataUrl}
                              alt={ex.title}
                              className="w-14 h-14 rounded-lg object-cover bg-white border border-slate-700 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">{ex.title}</span>
                                {idx < 3 && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                                    ACTIVE FEW-SHOT
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">{ex.userNote}</div>
                              <div className="text-[10px] text-blue-300 font-mono mt-0.5">
                                {ex.blueprint.frames.length} Frame(s) •{' '}
                                {ex.blueprint.frames.map((f) => `${f.widthMm}×${f.heightMm}`).join(' + ')} mm
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => {
                                  setImageSrc(ex.thumbnailDataUrl);
                                  setBlueprint(normalizeAIBlueprint(ex.blueprint));
                                  setSelectedFrameIdx(0);
                                  setSelectedPocketCoord({ frameIdx: 0, row: 0, col: 0 });
                                  setTeachTitle(ex.title);
                                  setTeachNote(ex.userNote);
                                  setTeachUploadMode(true);
                                  setStep('review');
                                }}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-300 hover:text-white cursor-pointer"
                                title="Edit / Preview"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setTaughtExamples((prev) => prev.filter((item) => item.id !== ex.id))
                                }
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                                title="Remove example"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: SAMPLES */}
              {inputTab === 'samples' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {SAMPLE_PAPER_ORDERS.map((sample: SamplePaperOrder) => (
                    <div
                      key={sample.id}
                      className="bg-slate-950 border border-slate-800 hover:border-blue-500/60 rounded-2xl p-3 flex flex-col justify-between transition"
                    >
                      <div className="space-y-2.5">
                        <div className="aspect-video w-full bg-white rounded-xl overflow-hidden border border-slate-700">
                          <img src={sample.sampleImageUrl} alt={sample.title} className="w-full h-full object-contain" />
                        </div>
                        <h4 className="text-xs font-bold text-white">
                          {lang === 'hi' ? sample.titleHindi : sample.title}
                        </h4>
                        <p className="text-[11px] text-slate-400 leading-snug">{sample.description}</p>
                      </div>
                      <div className="mt-3 flex gap-1.5">
                        <button
                          onClick={() => runOfflineLocalAnalysis(sample.sampleImageUrl, sample.mockOcrText)}
                          className="flex-1 py-2 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>{lang === 'hi' ? 'टेस्ट खोलें' : 'Open Demo'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 2: ANALYZING PROGRESS                                      */}
          {/* =============================================================== */}
          {step === 'analyzing' && (
            <div className="max-w-lg mx-auto py-12 text-center space-y-5">
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
                <div className="absolute inset-2 rounded-full bg-slate-950 flex items-center justify-center text-blue-400">
                  <Bot className="w-8 h-8 animate-pulse" />
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-white mb-1">
                  {lang === 'hi' ? 'AI मॉडल ड्राइंग समझ रहा है...' : 'AI Model Reading Your Copy Sketch...'}
                </h3>
                <p className="text-xs text-blue-300 font-medium">{progressStatus}</p>
              </div>

              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-blue-500 via-indigo-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {imageSrc && (
                <img
                  src={imageSrc}
                  alt="Scanning"
                  className="w-40 h-28 mx-auto rounded-xl object-contain bg-white border border-slate-700 opacity-80"
                />
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 3: REVIEW, MULTI-FRAME EDIT & TEACH AI                     */}
          {/* =============================================================== */}
          {step === 'review' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* LEFT COLUMN: Original Photo + Live SVG Blueprint Preview */}
              <div className="lg:col-span-5 space-y-3 flex flex-col">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    <span>{lang === 'hi' ? 'लाइव CAD प्रीव्यू (पॉकेट पर क्लिक कर बदलें)' : 'Live CAD Preview (Click any bay)'}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      usedModelName === 'offline-brain'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
                    }`}
                  >
                    {usedModelName === 'offline-brain'
                      ? 'Browser Brain (0 Token)'
                      : usedModelName}{' '}
                    • {blueprint.confidence}%
                  </span>
                </div>

                <AIBlueprintPreviewSvg
                  blueprint={blueprint}
                  selectedFrameIdx={selectedFrameIdx}
                  selectedPocketCoord={selectedPocketCoord}
                  onSelectFrame={(idx) => {
                    setSelectedFrameIdx(idx);
                    setSelectedPocketCoord({ frameIdx: idx, row: 0, col: 0 });
                  }}
                  onSelectPocket={(fIdx, row, col) => setSelectedPocketCoord({ frameIdx: fIdx, row, col })}
                />

                {imageSrc && (
                  <div className="bg-slate-950 rounded-xl border border-slate-800 p-2.5 space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center justify-between">
                      <span>{lang === 'hi' ? 'असली कॉपी फोटो (Original Sketch)' : 'Original Copy Sketch'}</span>
                      <button
                        onClick={() => setStep('input')}
                        className="text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{lang === 'hi' ? 'दूसरा फोटो' : 'New Sketch'}</span>
                      </button>
                    </div>
                    <img
                      src={imageSrc}
                      alt="Original Copy"
                      className="w-full max-h-40 object-contain rounded-lg bg-white"
                    />
                  </div>
                )}

                {/* AI Summary & Backend Sub-AI Reports */}
                <div className="bg-indigo-950/40 border border-indigo-500/30 rounded-xl p-3 text-xs space-y-1.5">
                  <div className="font-bold text-indigo-300">{blueprint.projectTitle}</div>
                  <div className="text-[11px] text-slate-300 leading-relaxed">{blueprint.summaryHindi}</div>
                  <div className="text-[10px] text-amber-300 font-mono">{blueprint.detectedDimensionsNote}</div>
                  {blueprint.mathBreakdownHindi && (
                    <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-[10px] text-emerald-200 font-mono">
                      🧮 {blueprint.mathBreakdownHindi}
                    </div>
                  )}
                  {subAiReports.length > 0 && (
                    <div className="pt-1 space-y-1">
                      {subAiReports.map((rep) => (
                        <div key={rep.id} className="text-[10px] text-slate-300 bg-slate-950/60 px-2 py-1 rounded border border-slate-800">
                          <b className="text-indigo-200">{rep.agentName}:</b> {rep.verdictHindi}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN: Multi-Frame Editor, Pocket Assigner & Teach Action */}
              <div className="lg:col-span-7 space-y-3">
                {/* Frame Selector & 2mm Coupling Toolbar */}
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {blueprint.frames.map((f, idx) => (
                        <button
                          key={f.id}
                          onClick={() => {
                            setSelectedFrameIdx(idx);
                            setSelectedPocketCoord({ frameIdx: idx, row: 0, col: 0 });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            idx === selectedFrameIdx
                              ? 'bg-blue-600 text-white shadow'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          F{idx + 1} ({f.widthMm}×{f.heightMm})
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleAddCoupledFrame('horizontal')}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Add 2mm Horizontal Coupled Frame"
                      >
                        <Split className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? '+ 2mm साइड फ्रेम' : '+2mm Side'}</span>
                      </button>
                      <button
                        onClick={() => handleAddCoupledFrame('vertical')}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Add 2mm Top/Bottom Coupled Frame"
                      >
                        <Split className="w-3.5 h-3.5 rotate-90" />
                        <span>{lang === 'hi' ? '+ 2mm ऊपर/नीचे' : '+2mm Vertical'}</span>
                      </button>
                      {blueprint.frames.length > 1 && (
                        <button
                          onClick={handleRemoveSelectedFrame}
                          className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 cursor-pointer"
                          title="Delete current frame"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Selected Frame Properties */}
                {activeFrame && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3">
                    {/* Dimensions + Feet Helper */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          {lang === 'hi' ? 'चौड़ाई Width (mm)' : 'Width (mm)'}
                        </label>
                        <input
                          type="number"
                          min={350}
                          max={6000}
                          value={activeFrame.widthMm}
                          onChange={(e) =>
                            updateSelectedFrame((f) => ({ ...f, widthMm: Number(e.target.value) || 350 }))
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          {lang === 'hi' ? 'ऊँचाई Height (mm)' : 'Height (mm)'}
                        </label>
                        <input
                          type="number"
                          min={350}
                          max={3600}
                          value={activeFrame.heightMm}
                          onChange={(e) =>
                            updateSelectedFrame((f) => ({ ...f, heightMm: Number(e.target.value) || 350 }))
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          {lang === 'hi' ? 'प्रोफ़ाइल सीरीज' : 'Series'}
                        </label>
                        <select
                          value={activeFrame.series}
                          onChange={(e) =>
                            updateSelectedFrame((f) => ({
                              ...f,
                              series: e.target.value as UPVCFrame['series'],
                            }))
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          <option value="casement_60">Casement 60mm</option>
                          <option value="casement_70">Casement 70mm</option>
                          <option value="sliding_62">2-Track 62mm</option>
                          <option value="sliding_88">Sliding 88mm</option>
                          <option value="sliding_3track">3-Track 112mm</option>
                          <option value="door_premium">Door 60/70mm</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          {lang === 'hi' ? 'रंग (Color)' : 'Color'}
                        </label>
                        <select
                          value={activeFrame.color}
                          onChange={(e) => updateSelectedFrame((f) => ({ ...f, color: e.target.value }))}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                        >
                          <option value="white">Standard White</option>
                          <option value="anthracite">Anthracite Grey</option>
                          <option value="golden_oak">Golden Oak</option>
                          <option value="walnut">Walnut Wood</option>
                          <option value="matt_black">Matt Black</option>
                          <option value="mahogany">Mahogany</option>
                        </select>
                      </div>
                    </div>

                    {/* Quick Feet/Inch Converter Strip */}
                    <div className="flex flex-wrap items-center gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                      <Ruler className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-[10px] font-bold text-slate-300">
                        {lang === 'hi' ? 'फुट से mm:' : 'Feet to mm:'}
                      </span>
                      <input
                        type="text"
                        placeholder="W (e.g. 5'6)"
                        value={feetInputW}
                        onChange={(e) => setFeetInputW(e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[11px] text-white"
                      />
                      <span className="text-slate-500 text-xs">×</span>
                      <input
                        type="text"
                        placeholder="H (e.g. 4)"
                        value={feetInputH}
                        onChange={(e) => setFeetInputH(e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[11px] text-white"
                      />
                      <button
                        onClick={handleApplyFeetQuickConvert}
                        className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold cursor-pointer"
                      >
                        Apply mm
                      </button>

                      <div className="ml-auto flex items-center gap-3 text-[11px] text-slate-300">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activeFrame.hasCenterLock)}
                            onChange={(e) =>
                              updateSelectedFrame((f) => ({ ...f, hasCenterLock: e.target.checked }))
                            }
                          />
                          <span>Center Lock</span>
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activeFrame.isThreeSidedFrame)}
                            onChange={(e) =>
                              updateSelectedFrame((f) => ({ ...f, isThreeSidedFrame: e.target.checked }))
                            }
                          />
                          <span>3-Side Door</span>
                        </label>
                      </div>
                    </div>

                    {/* Mullions, Transoms & SS Slide Mesh Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs text-slate-200 font-semibold">
                          <Columns className="w-3.5 h-3.5 text-blue-400" />
                          <span>Mullions ({activeFrame.verticalMullionsMm.length})</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={handleRemoveVerticalMullion}
                            className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <button
                            onClick={handleAddVerticalMullion}
                            className="w-6 h-6 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs text-slate-200 font-semibold">
                          <Rows className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Transoms ({activeFrame.horizontalTransomsMm.length})</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={handleRemoveHorizontalTransom}
                            className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <button
                            onClick={handleAddHorizontalTransom}
                            className="w-6 h-6 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-emerald-300 truncate">SS Mesh:</span>
                        <select
                          value={
                            activeFrame.ssSlideMesh?.enabled ? activeFrame.ssSlideMesh.side : 'off'
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            updateSelectedFrame((f) => ({
                              ...f,
                              ssSlideMesh:
                                val === 'off'
                                  ? undefined
                                  : { enabled: true, side: val as 'left' | 'right' | 'double' },
                            }));
                          }}
                          className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-white"
                        >
                          <option value="off">Off</option>
                          <option value="left">Left →</option>
                          <option value="right">← Right</option>
                          <option value="double">Double</option>
                        </select>
                      </div>
                    </div>

                    {/* Pocket-by-Pocket Assigner */}
                    <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'hi'
                              ? `पॉकेट / खाना सेटिंग (${activeRows}×${activeCols} ग्रिड — चुनें: Row ${selectedPocketCoord.row + 1}, Col ${selectedPocketCoord.col + 1})`
                              : `Pocket Editor (${activeRows}×${activeCols} Grid — Row ${selectedPocketCoord.row + 1}, Col ${selectedPocketCoord.col + 1})`}
                          </span>
                        </div>

                        {/* Quick Pocket Chips */}
                        <div className="flex flex-wrap gap-1">
                          {activeFrame.pockets.map((pk) => {
                            const active =
                              pk.row === selectedPocketCoord.row && pk.col === selectedPocketCoord.col;
                            return (
                              <button
                                key={`${pk.row}-${pk.col}`}
                                onClick={() =>
                                  setSelectedPocketCoord({
                                    frameIdx: selectedFrameIdx,
                                    row: pk.row,
                                    col: pk.col,
                                  })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                  active
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                              >
                                R{pk.row + 1}C{pk.col + 1}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {currentPocket && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'hi' ? 'पल्ले का प्रकार (Sash Type)' : 'Sash Type'}
                            </label>
                            <select
                              value={currentPocket.sashType}
                              onChange={(e) => {
                                const nextSash = e.target.value as SashType;
                                updateSelectedFrame((f) => ({
                                  ...f,
                                  pockets: f.pockets.map((pk) =>
                                    pk.row === currentPocket.row && pk.col === currentPocket.col
                                      ? {
                                          ...pk,
                                          sashType: nextSash,
                                          hasMesh: nextSash.includes('mesh'),
                                          hasFanCutout: nextSash === 'exhaust_fan',
                                        }
                                      : pk
                                  ),
                                }));
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                            >
                              {SASH_CHOICES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {lang === 'hi' ? opt.labelHi : opt.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'hi' ? 'कांच (Glass Type)' : 'Glass Type'}
                            </label>
                            <select
                              value={currentPocket.glassType || activeFrame.glassType}
                              onChange={(e) => {
                                const nextGlass = e.target.value as GlassType;
                                updateSelectedFrame((f) => ({
                                  ...f,
                                  pockets: f.pockets.map((pk) =>
                                    pk.row === currentPocket.row && pk.col === currentPocket.col
                                      ? { ...pk, glassType: nextGlass }
                                      : pk
                                  ),
                                }));
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                            >
                              <option value="clear_5mm">Clear 5mm</option>
                              <option value="clear_6mm">Clear 6mm</option>
                              <option value="clear_8mm">Clear 8mm</option>
                              <option value="dgu_5_12_5">DGU 5-12-5 Double</option>
                              <option value="frosted">Frosted (Privacy)</option>
                              <option value="tint_bronze">Tint Bronze</option>
                              <option value="tint_green">Tint Green</option>
                              <option value="tint_blue">Tint Blue</option>
                              <option value="reflective_mirror">Reflective Mirror</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'hi' ? 'खुलने की दिशा (Opening)' : 'Opening'}
                            </label>
                            <select
                              value={currentPocket.openDirection || 'out'}
                              onChange={(e) => {
                                const dir = e.target.value as 'out' | 'in';
                                updateSelectedFrame((f) => ({
                                  ...f,
                                  pockets: f.pockets.map((pk) =>
                                    pk.row === currentPocket.row && pk.col === currentPocket.col
                                      ? { ...pk, openDirection: dir }
                                      : pk
                                  ),
                                }));
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                            >
                              <option value="out">{lang === 'hi' ? 'Outward (बाहर खुले)' : 'Outward'}</option>
                              <option value="in">{lang === 'hi' ? 'Inward (अंदर खुले)' : 'Inward'}</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Teach AI From This Correction Box */}
                <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-amber-300" />
                      <span>
                        {lang === 'hi'
                          ? 'AI को इस ड्राइंग से सिखाएं (भविष्य में AI यही पैटर्न अपनाएगा)'
                          : 'Teach AI from this sketch & layout'}
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={teachTitle}
                      onChange={(e) => setTeachTitle(e.target.value)}
                      placeholder={lang === 'hi' ? 'उदाहरण का नाम (जैसे: बालकनी 3T+फिक्स)' : 'Example title'}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={teachNote}
                      onChange={(e) => setTeachNote(e.target.value)}
                      placeholder={lang === 'hi' ? 'सिखाने का नोट (वैकल्पिक)' : 'Teaching note (optional)'}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Bottom Action Buttons */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  {imageSrc && (
                    <button
                      onClick={handleTeachSaveExample}
                      className="py-3 px-4 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/50 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4 text-amber-300" />
                      <span>
                        {teachUploadMode
                          ? lang === 'hi'
                            ? '🎓 AI मेमोरी में सेव करें'
                            : '🎓 Save Teaching Example'
                          : lang === 'hi'
                            ? '🎓 इस सुधार से AI को सिखाएं'
                            : '🎓 Teach AI This Correction'}
                      </span>
                    </button>
                  )}

                  <button
                    onClick={handleGenerateCad}
                    className="flex-1 py-3 px-4 rounded-xl bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-xl shadow-blue-600/30 transition flex items-center justify-center gap-2 group cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>
                      {lang === 'hi'
                        ? '📐 मुख्य CAD कैनवास पर लोड करें (Load Full Design)'
                        : '📐 Load Complete Design into CAD'}
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 4: APPLIED CONFIRMATION                                    */}
          {/* =============================================================== */}
          {step === 'applied' && (
            <div className="max-w-md mx-auto py-10 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 mx-auto shadow-lg shadow-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-white mb-1">
                  {lang === 'hi' ? 'कॉपी ड्राइंग से पूरा CAD डिज़ाइन तैयार!' : 'CAD Drawing Loaded Successfully!'}
                </h3>
                <p className="text-xs text-slate-300">
                  {lang === 'hi'
                    ? `${blueprint.frames.length} फ्रेम (${blueprint.frames.map((f) => `${f.widthMm}×${f.heightMm}`).join(' + ')} mm) मुख्य कैनवास पर लोड कर दिए गए हैं।`
                    : `Loaded ${blueprint.frames.length} frame(s) onto the active CAD canvas.`}
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs text-slate-400 text-left space-y-1">
                <div>✓ Multi-frame 2mm coupling alignment applied</div>
                <div>✓ Cutting list (+6mm weld allowance) & glass sizes ready</div>
                <div>✓ Individual pocket sashes & mullions configured</div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                {onOpen3D && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpen3D();
                    }}
                    className="py-2 px-3 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition cursor-pointer"
                  >
                    {lang === 'hi' ? '3D में देखें' : 'View 3D'}
                  </button>
                )}

                {onOpenCuttingList && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCuttingList();
                    }}
                    className="py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition cursor-pointer"
                  >
                    {lang === 'hi' ? 'कटिंग लिस्ट' : 'Cutting List'}
                  </button>
                )}
              </div>

              <button
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow transition cursor-pointer"
              >
                <span className="flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'CAD कैनवास पर काम जारी रखें' : 'Continue on CAD Canvas'}</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
