import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bot,
  GraduationCap,
  Calculator,
  BookOpen,
  Upload,
  Camera,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Trash2,
  Play,
  Square,
  Plus,
  RefreshCw,
  Ruler,
  Eye,
  Download,
  FileUp,
} from 'lucide-react';
import { UPVCProject } from '../types/upvc';
import {
  AIMathProfile,
  AISketchBlueprint,
  AISketchRule,
  AITaughtSketchExample,
} from '../types/aiSketch';
import {
  buildIncrementalStepProjectsFromBlueprint,
  buildProjectFromAIBlueprint,
  compressSketchImageForStorage,
  extractBlueprintFromProject,
  loadAISketchExamples,
  loadAISketchRules,
  normalizeAIBlueprint,
  saveAISketchExamples,
  saveAISketchRules,
} from '../utils/aiSketchTraining';
import {
  DEFAULT_AI_MATH_PROFILE,
  SOOT_0125_TABLE,
  loadAIMathProfile,
  parseWorkshopDimensionToken,
  parseWorkshopSizePair,
  resolveMmAutoThreshold,
  resolveSootNotationMode,
  saveAIMathProfile,
} from '../utils/inchSootMath';
import {
  LearnedVerificationReport,
  deriveAutoRulesFromMouseDemo,
  describeMouseProjectStep,
  extractVisualSketchFingerprintFromImage,
  thinkAndSolveSketchOffline,
  verifyLearnedExampleMatch,
} from '../utils/localSketchBrain';
import { performTokenFreeOcr } from '../utils/paperCadVisionEngine';
import { saveDatasetSample } from '../utils/datasetStorage';
import {
  analyzeSketchWithLocalQwenAgent,
  askLocalQwenAgentHindi,
  GeminiVisionStatus,
  getGeminiVisionStatus,
  getLocalQwenAgentStatus,
  LocalQwenStatus,
  SubAiReportItem,
  syncMemoryToBackendAgent,
} from '../utils/llmSketchService';

interface PendingWatchSample {
  imageDataUrl: string;
  sizeHint?: string;
  note?: string;
  token: number;
}

interface AITeachSideDockProps {
  isOpen: boolean;
  onClose: () => void;
  currentProject: UPVCProject;
  onApplyProjectToCanvas: (nextProject: UPVCProject, silentToast?: boolean) => void;
  onResetCanvasForTeaching: () => void;
  pendingWatchSample?: PendingWatchSample | null;
  lang?: 'hi' | 'en';
}

export const AITeachSideDock: React.FC<AITeachSideDockProps> = ({
  isOpen,
  onClose,
  currentProject,
  onApplyProjectToCanvas,
  onResetCanvasForTeaching,
  pendingWatchSample = null,
  lang = 'hi',
}) => {
  const [activeTab, setActiveTab] = useState<'watch' | 'autobuild' | 'math' | 'memory'>('watch');

  // Shared knowledge state (synced with PaperScanCadModal via localStorage)
  const [taughtRules, setTaughtRules] = useState<AISketchRule[]>(() => loadAISketchRules());
  const [taughtExamples, setTaughtExamples] = useState<AITaughtSketchExample[]>(() =>
    loadAISketchExamples()
  );
  const [mathProfile, setMathProfile] = useState<AIMathProfile>(() => loadAIMathProfile());

  // Watch-Me Teaching state
  const [watchImage, setWatchImage] = useState<string | null>(null);
  const [isWatching, setIsWatching] = useState<boolean>(false);
  const [writtenSizes, setWrittenSizes] = useState<string>('');
  const [calcExplanation, setCalcExplanation] = useState<string>('');
  const [demoTitle, setDemoTitle] = useState<string>('');
  const [watchEvents, setWatchEvents] = useState<string[]>([]);
  const [isSavingLearn, setIsSavingLearn] = useState<boolean>(false);
  const [lastSavedExample, setLastSavedExample] = useState<AITaughtSketchExample | null>(null);
  const [verifyReport, setVerifyReport] = useState<LearnedVerificationReport | null>(null);
  const [isVerifyingLearned, setIsVerifyingLearned] = useState<boolean>(false);
  const [aiLearnedFeedback, setAiLearnedFeedback] = useState<{
    summary: string;
    mathNote: string;
    addedRulesCount: number;
  } | null>(null);

  // Auto-Build state
  const [autoImage, setAutoImage] = useState<string | null>(null);
  const [autoHint, setAutoHint] = useState<string>('');
  const [isBuildingLive, setIsBuildingLive] = useState<boolean>(false);
  const [liveBuildStepLabel, setLiveBuildStepLabel] = useState<string>('');
  const [lastBlueprint, setLastBlueprint] = useState<AISketchBlueprint | null>(null);
  const [subAiReports, setSubAiReports] = useState<SubAiReportItem[]>([]);
  const [localQwenStatus, setLocalQwenStatus] = useState<LocalQwenStatus | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<GeminiVisionStatus | null>(null);
  const [agentQuestion, setAgentQuestion] = useState<string>('');
  const [agentAnswer, setAgentAnswer] = useState<string>('');
  const [isAskingAgent, setIsAskingAgent] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Math tester input
  const [mathTestInput, setMathTestInput] = useState<string>('48.125 x 36.5');

  // Custom Rule quick add in Memory tab
  const [newRuleSymbol, setNewRuleSymbol] = useState<string>('');
  const [newRuleMeaning, setNewRuleMeaning] = useState<string>('');

  // Camera state
  const [cameraTarget, setCameraTarget] = useState<'watch' | 'auto' | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watchFileRef = useRef<HTMLInputElement | null>(null);
  const autoFileRef = useRef<HTMLInputElement | null>(null);
  const importPackRef = useRef<HTMLInputElement | null>(null);
  const stepTimerRef = useRef<number[]>([]);
  const prevWatchProjectRef = useRef<UPVCProject | null>(null);

  useEffect(() => {
    saveAISketchRules(taughtRules);
  }, [taughtRules]);

  useEffect(() => {
    saveAISketchExamples(taughtExamples);
  }, [taughtExamples]);

  useEffect(() => {
    saveAIMathProfile(mathProfile);
  }, [mathProfile]);

  // Reload shared state & fetch backend Qwen2.5 Agent status when dock opens
  useEffect(() => {
    if (isOpen) {
      const rules = loadAISketchRules();
      const examples = loadAISketchExamples();
      const mp = loadAIMathProfile();
      setTaughtRules(rules);
      setTaughtExamples(examples);
      setMathProfile(mp);
      void getGeminiVisionStatus().then((st) => {
        if (st) setGeminiStatus(st);
      });
      void getLocalQwenAgentStatus().then((st) => {
        if (st) setLocalQwenStatus(st);
      });
      void syncMemoryToBackendAgent({ rules, examples, mathProfile: mp });
    }
  }, [isOpen]);

  // Pre-load image passed from Dataset Collector Hub into Watch-Me mode
  useEffect(() => {
    if (!pendingWatchSample?.imageDataUrl) return;
    setActiveTab('watch');
    setWatchImage(pendingWatchSample.imageDataUrl);
    if (pendingWatchSample.sizeHint) {
      setWrittenSizes(pendingWatchSample.sizeHint);
    }
    if (pendingWatchSample.note) {
      setCalcExplanation(pendingWatchSample.note);
    }
    setAiLearnedFeedback(null);
    setLastSavedExample(null);
    setVerifyReport(null);
    setWatchEvents([]);
    setIsWatching(true);
  }, [pendingWatchSample?.token]);

  // Cleanup camera & animation timers
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      stepTimerRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Track user's live mouse CAD changes while Watching
  const projectSignature = useMemo(() => {
    return (currentProject.frames || [])
      .map(
        (f, i) =>
          `F${i + 1}:${f.width}x${f.height}(M${(f.mullions || []).length})[${(f.pockets || [])
            .map((p) => p.sashType)
            .join(',')}]`
      )
      .join(' | ');
  }, [currentProject]);

  useEffect(() => {
    if (!isWatching) {
      prevWatchProjectRef.current = null;
      return;
    }
    const diffs = describeMouseProjectStep(prevWatchProjectRef.current, currentProject);
    prevWatchProjectRef.current = currentProject;
    if (diffs.length > 0) {
      setWatchEvents((prev) => [...diffs, ...prev].slice(0, 12));
    }
  }, [projectSignature, isWatching, currentProject]);

  // Live preview of user's typed notebook sizes -> mm
  const writtenSizesParsed = useMemo(() => {
    const pair = parseWorkshopSizePair(writtenSizes, mathProfile);
    if (pair) {
      return `${pair.width.explanationHindi} | ${pair.height.explanationHindi}`;
    }
    const single = parseWorkshopDimensionToken(writtenSizes, mathProfile);
    if (single) {
      return single.explanationHindi;
    }
    return null;
  }, [writtenSizes, mathProfile]);

  // Math Tab interactive tester
  const mathTestPreview = useMemo(() => {
    const pair = parseWorkshopSizePair(mathTestInput, mathProfile);
    if (pair) {
      return {
        isPair: true,
        resultMm: `${pair.width.mm} × ${pair.height.mm} mm`,
        steps: `${pair.width.explanationHindi}\n${pair.height.explanationHindi}`,
      };
    }
    const single = parseWorkshopDimensionToken(mathTestInput, mathProfile);
    if (single) {
      return {
        isPair: false,
        resultMm: `${single.mm} mm`,
        steps: single.explanationHindi,
      };
    }
    return null;
  }, [mathTestInput, mathProfile]);

  if (!isOpen) return null;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraTarget(null);
  };

  const openCameraFor = async (target: 'watch' | 'auto') => {
    setErrorMsg(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCameraTarget(target);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setErrorMsg('कैमरा नहीं खुल सका। कृपया फोटो अपलोड करें।');
    }
  };

  const captureCameraPhoto = () => {
    if (!videoRef.current || !cameraTarget) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (cameraTarget === 'watch') {
      setWatchImage(dataUrl);
      setIsWatching(true);
    } else {
      setAutoImage(dataUrl);
    }
    stopCamera();
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>, target: 'watch' | 'auto') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = ev.target?.result as string;
      if (!url) return;
      setErrorMsg(null);
      if (target === 'watch') {
        setWatchImage(url);
        setAiLearnedFeedback(null);
        setLastSavedExample(null);
        setVerifyReport(null);
        setIsWatching(true);
      } else {
        setAutoImage(url);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  /**
   * Pure Offline Watch-Me Learner:
   * Captures visual fingerprint + OCR + Mouse-built CAD Blueprint + Auto-extracted Rules (0 Tokens!).
   */
  const handleSaveWatchMeDemo = async () => {
    if (!watchImage) {
      setErrorMsg('पहले कॉपी की फोटो चुनें, फिर कैनवास पर डिजाइन बनाएं।');
      return;
    }

    setErrorMsg(null);
    setVerifyReport(null);
    setIsSavingLearn(true);

    try {
      const [thumb, { fingerprint, geom }] = await Promise.all([
        compressSketchImageForStorage(watchImage, 420, 0.78),
        extractVisualSketchFingerprintFromImage(watchImage),
      ]);

      const ocrText = await performTokenFreeOcr(
        geom.preprocessedDataUrl || watchImage,
        undefined,
        geom
      ).catch(() => '');

      const builtBp = extractBlueprintFromProject(currentProject, {
        projectTitle:
          demoTitle.trim() ||
          `सीखा हुआ डिज़ाइन #${taughtExamples.length + 1} (${currentProject.frames[0]?.width}×${currentProject.frames[0]?.height}mm)`,
        summaryHindi:
          calcExplanation.trim() ||
          `माउस द्वारा ${currentProject.frames.length} फ्रेम का डिज़ाइन (${writtenSizes || 'कॉपी माप'})`,
        detectedDimensionsNote: writtenSizes
          ? `${writtenSizes} → ${currentProject.frames.map((f) => `${f.width}×${f.height}mm`).join(' + ')}`
          : currentProject.frames.map((f) => `${f.width}×${f.height}mm`).join(' + '),
        mathBreakdownHindi: writtenSizesParsed || calcExplanation.trim() || undefined,
      });

      const newExample: AITaughtSketchExample = {
        id: `watch-ex-${Date.now()}`,
        title: builtBp.projectTitle,
        thumbnailDataUrl: thumb,
        userNote: calcExplanation.trim() || builtBp.summaryHindi,
        sourceDimensionText: writtenSizes.trim() || undefined,
        builtFromMouseDemo: true,
        ocrText: ocrText.trim() || undefined,
        mouseStepsSummary: watchEvents.slice(0, 8),
        visualFingerprint: fingerprint,
        blueprint: builtBp,
        createdAt: new Date().toISOString(),
      };

      const updatedExamples = [newExample, ...taughtExamples.slice(0, 14)];
      setTaughtExamples(updatedExamples);
      setLastSavedExample(newExample);
      setIsWatching(false);
      void saveDatasetSample(newExample);

      const autoRules = deriveAutoRulesFromMouseDemo({
        blueprint: builtBp,
        writtenSizes,
        explanation: calcExplanation,
        ocrText,
        existingRules: taughtRules,
      });

      const nextRules = autoRules.length > 0 ? [...autoRules, ...taughtRules] : taughtRules;
      if (autoRules.length > 0) {
        setTaughtRules(nextRules);
      }

      // Immediately teach Backend Qwen2.5 Agent & Knowledge Store too!
      void syncMemoryToBackendAgent({
        rules: nextRules,
        examples: updatedExamples,
        mathProfile,
      }).then(() => getLocalQwenAgentStatus().then((st) => st && setLocalQwenStatus(st)));

      setAiLearnedFeedback({
        summary: `लोकल AI व बैकएंड Qwen2.5 एजेंट ने इस फोटो का नक्शा (${fingerprint.detectedCols}×${fingerprint.detectedRows} ग्रिड), आपके माउस के ${watchEvents.length || 1} कदम, और ${builtBp.frames.length} फ्रेम पक्का याद कर लिए हैं!`,
        mathNote: builtBp.detectedDimensionsNote,
        addedRulesCount: autoRules.length,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'उदाहरण सेव करने में समस्या आई।');
    } finally {
      setIsSavingLearn(false);
    }
  };

  /**
   * Instant Check Button: Tests whether the Offline Brain truly learned this image!
   * Runs visual scan from scratch (ignoring the saved label) and draws live on CadCanvas.
   */
  const handleVerifyLearnedImage = async (
    exampleToVerify: AITaughtSketchExample,
    imageForVerification?: string
  ) => {
    const targetImg = imageForVerification || exampleToVerify.thumbnailDataUrl;
    if (!targetImg) return;

    setErrorMsg(null);
    setIsVerifyingLearned(true);
    setVerifyReport(null);
    setLiveBuildStepLabel('ऑफलाइन AI दिमाग बिना नकल किए इमेज को दोबारा पढ़कर टेस्ट कर रहा है...');

    try {
      const solved = await thinkAndSolveSketchOffline({
        imageSrc: targetImg,
        userHint: exampleToVerify.sourceDimensionText || '',
        mathProfile,
        taughtExamplesOverride: taughtExamples.some((x) => x.id === exampleToVerify.id)
          ? taughtExamples
          : [exampleToVerify, ...taughtExamples],
      });

      const report = verifyLearnedExampleMatch(
        exampleToVerify,
        solved.blueprint,
        solved.bestVisualMatchPercent
      );
      setVerifyReport(report);
      setLastBlueprint(solved.blueprint);
      executeAnimatedCanvasBuild(solved.blueprint);
    } catch (err: any) {
      setErrorMsg(err?.message || 'टेस्ट विफल रहा।');
    } finally {
      setIsVerifyingLearned(false);
    }
  };

  /**
   * Animate step-by-step AI build directly on the main CAD Canvas so user watches AI work!
   */
  const executeAnimatedCanvasBuild = (bp: AISketchBlueprint) => {
    stepTimerRef.current.forEach((id) => window.clearTimeout(id));
    stepTimerRef.current = [];

    const steps = buildIncrementalStepProjectsFromBlueprint(bp);
    setIsBuildingLive(true);

    steps.forEach((st, idx) => {
      const timerId = window.setTimeout(() => {
        setLiveBuildStepLabel(st.labelHindi);
        onApplyProjectToCanvas(st.project, idx < steps.length - 1);
        if (idx === steps.length - 1) {
          setIsBuildingLive(false);
        }
      }, idx * 500);
      stepTimerRef.current.push(timerId);
    });
  };

  /**
   * Smart Hybrid CAD AI Auto-Build (Gemini 4 Hydrogen Vision first, Qwen2.5-1.5B + Multi-AI fallback)
   */
  const handleRunLlmAutoBuild = async () => {
    if (!autoImage) {
      autoFileRef.current?.click();
      return;
    }
    setErrorMsg(null);
    setSubAiReports([]);
    setIsBuildingLive(true);
    setLiveBuildStepLabel(
      geminiStatus?.configured
        ? '🤖 Gemini Multimodal Vision CAD AI फोटो, सूत-माप और सिखाए पैटर्न से डिज़ाइन बना रहा है...'
        : '🤖 बैकएंड Sub-AI + Qwen2.5-1.5B एजेंट सभी सिखाए डेटा से सोच रहा है...'
    );

    try {
      const res = await analyzeSketchWithLocalQwenAgent({
        imageSrc: autoImage,
        userHint: autoHint,
        mathProfile,
        taughtRules,
        taughtExamples,
      });

      if (res.subAiReports) {
        setSubAiReports(res.subAiReports);
      }
      setLastBlueprint(res.blueprint);
      executeAnimatedCanvasBuild(res.blueprint);
      setLiveBuildStepLabel(
        `✅ ${res.model} ने डिज़ाइन तैयार किया (${res.inferenceMs ? `${(res.inferenceMs / 1000).toFixed(1)}s` : 'Ready'})!`
      );
      void getLocalQwenAgentStatus().then((st) => st && setLocalQwenStatus(st));
    } catch (err: any) {
      setIsBuildingLive(false);
      setLiveBuildStepLabel('');
      setErrorMsg(err?.message || 'AI एजेंट विफल रहा। नीचे तेज़ ब्राउज़र AI बटन आज़माएं।');
    }
  };

  /**
   * Watch-Me Mode Helper: Smart CAD AI reads photo & pre-draws starter CAD
   */
  const handleLlmPreFillForTeaching = async () => {
    if (!watchImage) return;
    setErrorMsg(null);
    setIsBuildingLive(true);
    setLiveBuildStepLabel('🤖 CAD Vision AI फोटो पढ़कर कैनवास पर शुरुआती डिज़ाइन बना रहा है...');
    try {
      const res = await analyzeSketchWithLocalQwenAgent({
        imageSrc: watchImage,
        userHint: [writtenSizes, calcExplanation].filter(Boolean).join('\n'),
        mathProfile,
        taughtRules,
        taughtExamples,
      });
      const starterProj = buildProjectFromAIBlueprint(res.blueprint);
      onApplyProjectToCanvas(starterProj);
      if (!writtenSizes.trim() && res.blueprint.detectedDimensionsNote) {
        setWrittenSizes(res.blueprint.detectedDimensionsNote);
      }
      if (!demoTitle.trim() && res.blueprint.projectTitle) {
        setDemoTitle(res.blueprint.projectTitle);
      }
      if (res.subAiReports) setSubAiReports(res.subAiReports);
      setLastBlueprint(res.blueprint);
      setIsWatching(true);
      setWatchEvents((prev) => [
        `🤖 ${res.model} ने कैनवास भर दिया (${res.blueprint.frames.map((f) => `${f.widthMm}×${f.heightMm}`).join(' + ')}) — जरूरत हो तो माउस से सुधारें`,
        ...prev,
      ]);
      setLiveBuildStepLabel('✅ CAD AI ने शुरुआती डिज़ाइन बना दिया! माउस से सुधारकर नीचे "AI को सिखाएं" दबाएं।');
    } catch (err: any) {
      setLiveBuildStepLabel('');
      setErrorMsg(err?.message || 'प्री-फ़िल विफल रहा। आप माउस से खुद बना सकते हैं।');
    } finally {
      setIsBuildingLive(false);
    }
  };

  /**
   * 100% Pure In-Browser Offline Smart Brain Auto-Build directly onto live CAD canvas (Instant 0 Tokens!)
   */
  const handleRunOfflineAutoBuild = async () => {
    if (!autoImage) {
      autoFileRef.current?.click();
      return;
    }
    setErrorMsg(null);
    setSubAiReports([]);
    setIsBuildingLive(true);
    setLiveBuildStepLabel('तेज़ ब्राउज़र AI इमेज, सिखाए उदाहरण व 0.125 सूत गणित से सोच रहा है...');

    try {
      const solved = await thinkAndSolveSketchOffline({
        imageSrc: autoImage,
        userHint: autoHint,
        mathProfile,
        taughtExamplesOverride: taughtExamples,
      });

      setLastBlueprint(solved.blueprint);
      executeAnimatedCanvasBuild(solved.blueprint);
    } catch (err: any) {
      setIsBuildingLive(false);
      setLiveBuildStepLabel('');
      setErrorMsg(err?.message || 'ब्राउज़र AI स्कैन विफल रहा।');
    }
  };

  const handleAskBackendAgent = async () => {
    if (!agentQuestion.trim()) return;
    setIsAskingAgent(true);
    try {
      const res = await askLocalQwenAgentHindi(agentQuestion.trim());
      setAgentAnswer(res.answerHindi);
    } catch (err: any) {
      setAgentAnswer(err?.message || 'जवाब नहीं मिला।');
    } finally {
      setIsAskingAgent(false);
    }
  };

  /**
   * Quick "Teach AI This Correction" right from Auto-Build tab after tweaking with mouse!
   */
  const handleTeachCorrectionFromAutoBuild = async () => {
    if (!autoImage) return;
    setIsSavingLearn(true);
    try {
      const [thumb, { fingerprint, geom }] = await Promise.all([
        compressSketchImageForStorage(autoImage, 420, 0.74),
        extractVisualSketchFingerprintFromImage(autoImage),
      ]);
      const ocrText = await performTokenFreeOcr(
        geom.ocrCleanDataUrl || geom.preprocessedDataUrl || autoImage,
        undefined,
        geom
      ).catch(() => '');
      const correctedBp = extractBlueprintFromProject(currentProject, {
        projectTitle: lastBlueprint?.projectTitle || 'सुधारा गया स्केच',
        summaryHindi: `AI बनाने के बाद यूज़र ने माउस से सही किया (${autoHint || 'manual adjustment'})`,
        detectedDimensionsNote: currentProject.frames
          .map((f) => `${f.width}×${f.height}mm`)
          .join(' + '),
      });
      const correctedExample: AITaughtSketchExample = {
        id: `fix-ex-${Date.now()}`,
        title: correctedBp.projectTitle,
        thumbnailDataUrl: thumb,
        userNote: autoHint || correctedBp.summaryHindi,
        sourceDimensionText: autoHint || undefined,
        builtFromMouseDemo: true,
        ocrText: ocrText.trim() || undefined,
        visualFingerprint: fingerprint,
        blueprint: correctedBp,
        createdAt: new Date().toISOString(),
      };
      const nextList = [correctedExample, ...taughtExamples.slice(0, 14)];
      setTaughtExamples(nextList);
      void saveDatasetSample(correctedExample);
      void syncMemoryToBackendAgent({ rules: taughtRules, examples: nextList, mathProfile });
      setLiveBuildStepLabel('✅ आपका माउस सुधार लोकल व बैकएंड Qwen मेमोरी में सेव हो गया!');
    } finally {
      setIsSavingLearn(false);
    }
  };

  const handleExportTrainingPack = () => {
    const pack = {
      version: 2,
      exportedAt: new Date().toISOString(),
      mathProfile,
      rules: taughtRules,
      examples: taughtExamples,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'upvc_ai_teacher_memory.json';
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
        if (parsed.mathProfile) setMathProfile({ ...DEFAULT_AI_MATH_PROFILE, ...parsed.mathProfile });
        if (Array.isArray(parsed.rules)) setTaughtRules(parsed.rules);
        if (Array.isArray(parsed.examples)) setTaughtExamples(parsed.examples);
      } catch {
        setErrorMsg('अमान्य JSON फ़ाइल।');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside className="fixed md:static inset-y-0 right-0 z-40 w-full sm:w-[400px] bg-slate-900 text-slate-100 border-l border-slate-700/80 flex flex-col shrink-0 shadow-2xl">
      {/* Dock Header */}
      <div className="px-3.5 py-2.5 bg-linear-to-r from-indigo-950 via-slate-900 to-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow">
            <GraduationCap className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
              <span>{geminiStatus?.configured ? 'Gemini Vision CAD AI' : 'CAD Multi-AI + Qwen2.5'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                {localQwenStatus?.knowledgeStats?.totalExamples || taughtExamples.length} सीखे
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {geminiStatus?.configured
                ? '🟢 Gemini 4 Hydrogen Vision + Soot-Math तैयार'
                : localQwenStatus?.ready
                  ? '🟢 Qwen2.5-1.5B-Instruct लोकल एजेंट तैयार'
                  : localQwenStatus?.loading
                    ? '🟡 लोकल Qwen2.5-1.5B मॉडल लोड हो रहा है...'
                    : 'Multimodal Vision + Multi-AI + माउस ट्रेनिंग'}
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Close Side AI Panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 4 Compact Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1.5 bg-slate-950 border-b border-slate-800 shrink-0">
        <button
          onClick={() => {
            stopCamera();
            setActiveTab('watch');
          }}
          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition ${
            activeTab === 'watch'
              ? 'bg-amber-500 text-slate-950 shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>मुझे देखो</span>
        </button>

        <button
          onClick={() => {
            stopCamera();
            setActiveTab('autobuild');
          }}
          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition ${
            activeTab === 'autobuild'
              ? 'bg-blue-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          <span>AI बनाए</span>
        </button>

        <button
          onClick={() => {
            stopCamera();
            setActiveTab('math');
          }}
          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition ${
            activeTab === 'math'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>इंच-सूत गणित</span>
        </button>

        <button
          onClick={() => {
            stopCamera();
            setActiveTab('memory');
          }}
          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition ${
            activeTab === 'memory'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>मेमोरी ({taughtExamples.length})</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-[11px] flex items-start justify-between gap-2">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Camera Modal Stream Inline if Active */}
        {cameraTarget && (
          <div className="bg-black rounded-xl border border-amber-400/60 p-2 space-y-2">
            <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-lg max-h-44 object-cover" />
            <div className="flex gap-2">
              <button
                onClick={captureCameraPhoto}
                className="flex-1 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                📸 फोटो खींचें
              </button>
              <button
                onClick={stopCamera}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                रद्द
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1: WATCH ME BUILD (मैं खुद बनाऊं, AI देखे और सीखे)            */}
        {/* =================================================================== */}
        {activeTab === 'watch' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 leading-relaxed">
              <b>तरीका:</b> ① कॉपी की फोटो दें → ② बाएँ मुख्य कैनवास पर अपने माउस से खुद पूरा डिज़ाइन बनाएं → ③ नीचे लिखें कि आपने माप कैसे निकाला → ④ <b>"मैंने बना दिया — AI को सिखाएं"</b> दबाएं। ऐसे कई बार सिखाकर AI को पक्का करें!
            </div>

            {/* Step 1: Copy Image Picker */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-white">1. कॉपी की ड्राइंग फोटो:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => watchFileRef.current?.click()}
                    className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>फोटो</span>
                  </button>
                  <button
                    onClick={() => openCameraFor('watch')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3 h-3" />
                    <span>कैमरा</span>
                  </button>
                </div>
              </div>
              <input
                ref={watchFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'watch')}
              />

              {watchImage ? (
                <div className="space-y-2">
                  <img
                    src={watchImage}
                    alt="Copy Drawing Reference"
                    className="w-full max-h-44 object-contain rounded-lg bg-white border border-slate-700"
                  />
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      disabled={isBuildingLive}
                      onClick={handleLlmPreFillForTeaching}
                      className="w-full py-2 px-3 rounded-xl bg-linear-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>
                        {isBuildingLive
                          ? 'CAD Vision AI पढ़कर बना रहा है...'
                          : geminiStatus?.configured
                            ? '🤖 Gemini Vision CAD AI से ऑटो-ड्रा करें'
                            : '🤖 लोकल Qwen2.5-1.5B एजेंट से ऑटो-ड्रा करें'}
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        onResetCanvasForTeaching();
                        setIsWatching(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-linear-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>✏️ खाली कैनवास पर माउस से खुद बनाएं</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => watchFileRef.current?.click()}
                  className="h-24 border border-dashed border-slate-700 hover:border-blue-500 rounded-lg flex flex-col items-center justify-center text-slate-400 text-[11px] cursor-pointer"
                >
                  <Upload className="w-5 h-5 mb-1 text-blue-400" />
                  <span>यहाँ क्लिक कर कॉपी फोटो अपलोड करें</span>
                </div>
              )}
            </div>

            {/* Step 2: Live Watch-Me Recorder Box */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isWatching ? 'bg-rose-500 animate-ping' : 'bg-slate-600'
                    }`}
                  />
                  <span>2. माउस रिकॉर्डिंग (Live CAD):</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={onResetCanvasForTeaching}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold cursor-pointer"
                    title="नया खाली 1000×1000 फ्रेम शुरू करें"
                  >
                    🧹 खाली कैनवास
                  </button>
                  <button
                    onClick={() => setIsWatching(!isWatching)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                      isWatching
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {isWatching ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isWatching ? 'देख रहा है...' : 'चालू करें'}</span>
                  </button>
                </div>
              </div>

              {/* Current CAD snapshot badge */}
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-blue-200 font-mono space-y-1">
                {currentProject.frames.map((f, i) => (
                  <div key={f.id}>
                    F{i + 1}: <b>{f.width}×{f.height}mm</b> • {(f.mullions || []).length} मुलियन • [
                    {f.pockets.map((p) => p.sashType).join(', ')}]
                  </div>
                ))}
                {(currentProject.couplings || []).length > 0 && (
                  <div className="text-amber-300">
                    ✓ {currentProject.couplings.length} कप्लिंग ({currentProject.couplings.map((c) => `${c.gap}mm`).join(', ')})
                  </div>
                )}
              </div>

              {watchEvents.length > 0 && (
                <div className="text-[10px] text-slate-400 space-y-0.5 max-h-16 overflow-y-auto">
                  {watchEvents.slice(0, 3).map((ev, i) => (
                    <div key={i} className="truncate">
                      • {ev}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 3: Inch/Soot Size & User Math Explanation */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                <Ruler className="w-3.5 h-3.5" />
                <span>3. कॉपी में लिखा माप और आपका हिसाब:</span>
              </div>

              <input
                type="text"
                value={writtenSizes}
                onChange={(e) => setWrittenSizes(e.target.value)}
                placeholder="कागज़ का माप: जैसे 48.125 x 36.5 या 1200 x 900"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              {writtenSizesParsed && (
                <div className="px-2 py-1 rounded bg-emerald-950/60 border border-emerald-500/30 text-[10px] text-emerald-300 font-mono">
                  गणित जांच: {writtenSizesParsed}
                </div>
              )}

              <input
                type="text"
                value={demoTitle}
                onChange={(e) => setDemoTitle(e.target.value)}
                placeholder="डिज़ाइन नाम: जैसे बाथरूम फैन + फिक्स या 3T बालकनी"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />

              <textarea
                rows={2}
                value={calcExplanation}
                onChange={(e) => setCalcExplanation(e.target.value)}
                placeholder="AI को समझाएं: जैसे 'मैंने 48 इंच 4 सूत को 1232mm मानकर 5mm कम किया, बायाँ फिक्स और दायाँ 3-ट्रैक जाली बनाया'"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white resize-none"
              />
            </div>

            {/* Save & Learn Button */}
            <button
              disabled={isSavingLearn || !watchImage}
              onClick={handleSaveWatchMeDemo}
              className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                watchImage && !isSavingLearn
                  ? 'bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-amber-300" />
              <span>
                {isSavingLearn
                  ? 'AI आपके बनाए डिज़ाइन व गणित को समझ रहा है...'
                  : '✅ मैंने बना दिया — AI को सिखाएं (Save & Learn)'}
              </span>
            </button>

            {/* AI Confirmation + INSTANT CHECK BUTTON ("सीखा या नहीं") */}
            {aiLearnedFeedback && (
              <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 space-y-2 text-[11px]">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>ऑफलाइन AI दिमाग ने सीख लिया! ({taughtExamples.length} याद)</span>
                </div>
                <p className="text-slate-200 leading-relaxed">{aiLearnedFeedback.summary}</p>
                <div className="text-[10px] text-amber-300 font-mono">{aiLearnedFeedback.mathNote}</div>
                {aiLearnedFeedback.addedRulesCount > 0 && (
                  <div className="text-[10px] text-indigo-300 font-semibold">
                    + {aiLearnedFeedback.addedRulesCount} नया नियम अपने-आप नियम सूची में जुड़ गया!
                  </div>
                )}

                {/* INSTANT TEST BUTTON */}
                {lastSavedExample && (
                  <button
                    disabled={isVerifyingLearned || isBuildingLive}
                    onClick={() => handleVerifyLearnedImage(lastSavedExample, watchImage || undefined)}
                    className="w-full py-2 px-3 rounded-xl bg-linear-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isVerifyingLearned
                        ? 'जांच चल रही है...'
                        : '⚡ तुरंत जांचें: AI ने यह इमेज सीखी या नहीं?'}
                    </span>
                  </button>
                )}

                {/* Verification Scorecard */}
                {verifyReport && (
                  <div
                    className={`p-2.5 rounded-xl border space-y-1.5 ${
                      verifyReport.passed
                        ? 'bg-emerald-900/40 border-emerald-400/50 text-emerald-100'
                        : 'bg-amber-900/40 border-amber-400/50 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between font-black text-xs">
                      <span>
                        {verifyReport.passed
                          ? `✅ टेस्ट पास! (${verifyReport.overallMatchPercent}% सटीक)`
                          : `⚠️ आंशिक मैच (${verifyReport.overallMatchPercent}%)`}
                      </span>
                      <span className="text-[10px] font-mono">
                        Visual: {verifyReport.visualPercent}%
                      </span>
                    </div>
                    <div className="space-y-1">
                      {verifyReport.checks.map((c, idx) => (
                        <div key={idx} className="text-[10px] flex items-center justify-between gap-2">
                          <span className={c.ok ? 'text-emerald-300' : 'text-amber-300'}>
                            {c.ok ? '✓' : '✗'} {c.label}
                          </span>
                          <span className="font-mono text-slate-300 truncate">{c.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  onClick={() => {
                    setWatchImage(null);
                    setWrittenSizes('');
                    setCalcExplanation('');
                    setDemoTitle('');
                    setWatchEvents([]);
                    setAiLearnedFeedback(null);
                    setLastSavedExample(null);
                    setVerifyReport(null);
                    onResetCanvasForTeaching();
                  }}
                  className="mt-1 w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>अगला नया स्केच सिखाएं (Repeat Training)</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: OFFLINE BRAIN AUTO-BUILD LIVE ON MAIN CANVAS                 */}
        {/* =================================================================== */}
        {activeTab === 'autobuild' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-400/30 text-[11px] text-indigo-200 leading-relaxed">
              <div className="flex items-center justify-between gap-2 font-bold text-white mb-0.5">
                <span>
                  {geminiStatus?.configured
                    ? '🤖 Gemini 4 Hydrogen Vision CAD AI'
                    : '🤖 बैकएंड Qwen2.5-1.5B-Instruct एजेंट'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px]">
                  {geminiStatus?.configured ? 'Multimodal' : 'Local'} • {localQwenStatus?.knowledgeStats?.totalExamples || taughtExamples.length} डेटासेट
                </span>
              </div>
              {geminiStatus?.configured ? (
                <>
                  <b>Gemini Vision AI</b> आपकी कॉपी की फोटो खुद देखकर, <b>OCR + (N+सूत÷8)×25.4 Math</b> और सिखाए <b>Dataset</b> के साथ सटीक uPVC CAD डिज़ाइन बनाता है।
                </>
              ) : (
                <>
                  हमारे बैकएंड पर <b>Geometry AI</b>, <b>OCR + (N+सूत÷8)×25.4 Math AI</b> और <b>Dataset AI</b> सभी काम करते हैं — और <b>Qwen2.5-1.5B-Instruct</b> एजेंट इन सबको समझकर पक्का फ़ैसला लेता है।
                </>
              )}
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-white">कॉपी ड्राइंग चुनें:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => autoFileRef.current?.click()}
                    className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>फोटो</span>
                  </button>
                  <button
                    onClick={() => openCameraFor('auto')}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3 h-3" />
                    <span>कैमरा</span>
                  </button>
                </div>
              </div>
              <input
                ref={autoFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'auto')}
              />

              {autoImage ? (
                <img
                  src={autoImage}
                  alt="Auto Build Sketch"
                  className="w-full max-h-44 object-contain rounded-lg bg-white border border-slate-700"
                />
              ) : (
                <div
                  onClick={() => autoFileRef.current?.click()}
                  className="h-24 border border-dashed border-slate-700 hover:border-blue-500 rounded-lg flex flex-col items-center justify-center text-slate-400 text-[11px] cursor-pointer"
                >
                  <Upload className="w-5 h-5 mb-1 text-blue-400" />
                  <span>यहाँ क्लिक कर कॉपी फोटो अपलोड करें</span>
                </div>
              )}

              <textarea
                rows={2}
                value={autoHint}
                onChange={(e) => setAutoHint(e.target.value)}
                placeholder="यदि साइज साफ न दिखे तो लिखें: जैसे 40¹ x 30² या 1200 x 900"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white resize-none"
              />
            </div>

            <div className="space-y-2">
              <button
                disabled={isBuildingLive}
                onClick={handleRunLlmAutoBuild}
                className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                  !isBuildingLive
                    ? 'bg-linear-to-r from-indigo-600 via-blue-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-600/30'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>
                  {isBuildingLive
                    ? 'CAD AI सोच रहा है...'
                    : autoImage
                      ? geminiStatus?.configured
                        ? '🤖 Gemini Vision CAD AI से बनाएं (फोटो पढ़कर)'
                        : '🤖 Qwen2.5-1.5B एजेंट + सभी AI से बनाएं'
                      : '🤖 फोटो चुनें व CAD AI से बनाएं'}
                </span>
              </button>

              <button
                disabled={isBuildingLive}
                onClick={handleRunOfflineAutoBuild}
                className={`w-full py-2 px-3 rounded-xl font-bold text-[11px] flex items-center justify-center gap-2 transition cursor-pointer ${
                  !isBuildingLive
                    ? 'bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {isBuildingLive
                    ? 'कैनवास पर बन रहा है...'
                    : autoImage
                      ? '⚡ तेज़ ब्राउज़र AI से बनाएं (Instant 0ms)'
                      : '⚡ फोटो चुनें व तेज़ ब्राउज़र AI चलाएं'}
                </span>
              </button>
            </div>

            {liveBuildStepLabel && (
              <div className="p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-500/40 text-xs text-indigo-200 font-semibold flex items-center gap-2">
                <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${isBuildingLive ? 'animate-spin' : ''}`} />
                <span>{liveBuildStepLabel}</span>
              </div>
            )}

            {subAiReports.length > 0 && (
              <div className="bg-slate-950 border border-indigo-500/30 rounded-xl p-2.5 space-y-1.5 text-[10px]">
                <div className="text-[10px] font-extrabold text-amber-300 flex items-center justify-between">
                  <span>🧠 CAD AI विश्लेषण रिपोर्ट</span>
                  <span className="text-emerald-300">
                    {geminiStatus?.configured ? 'Gemini Vision' : 'Multi-AI'}
                  </span>
                </div>
                {subAiReports.map((rep) => (
                  <div
                    key={rep.id}
                    className={`p-1.5 rounded-lg border ${
                      rep.id === 'qwen_agent'
                        ? 'bg-indigo-950/70 border-indigo-400/40 text-indigo-100'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[10px] text-white flex items-center justify-between">
                      <span>{rep.agentName}</span>
                      <span className="text-emerald-300 font-mono">{rep.confidence}%</span>
                    </div>
                    <div className="text-slate-300 mt-0.5 leading-snug">{rep.verdictHindi}</div>
                  </div>
                ))}
              </div>
            )}

            {lastBlueprint && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-white truncate">{lastBlueprint.projectTitle}</div>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold shrink-0">
                    {lastBlueprint.confidence}% मैच
                  </span>
                </div>
                {lastBlueprint.reasoningStepsHindi && lastBlueprint.reasoningStepsHindi.length > 0 && subAiReports.length === 0 && (
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 space-y-0.5 text-[10px] text-slate-300">
                    <div className="text-[9px] font-bold text-indigo-300 uppercase">दिमाग का विश्लेषण:</div>
                    {lastBlueprint.reasoningStepsHindi.map((stepLine, idx) => (
                      <div key={idx}>{stepLine}</div>
                    ))}
                  </div>
                )}
                {lastBlueprint.mathBreakdownHindi && (
                  <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/30 text-emerald-200 font-mono text-[10px]">
                    🧮 {lastBlueprint.mathBreakdownHindi}
                  </div>
                )}
                <div className="text-slate-300">{lastBlueprint.summaryHindi}</div>
                {autoImage && (
                  <button
                    disabled={isSavingLearn}
                    onClick={handleTeachCorrectionFromAutoBuild}
                    className="w-full py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>माउस से सुधार कर लिया? AI को सिखाएं</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick Interactive Q&A with CAD Assistant */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="text-[10px] font-bold text-slate-300">
                💬 {geminiStatus?.configured ? 'Gemini CAD इंजीनियर से पूछें (सूत गणित / कटिंग / सीरीज):' : 'बैकएंड Qwen2.5-1.5B CAD एजेंट से पूछें:'}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={agentQuestion}
                  onChange={(e) => setAgentQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAskBackendAgent()}
                  placeholder="जैसे: 40¹ x 30² कितना mm होगा?"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                />
                <button
                  disabled={isAskingAgent}
                  onClick={handleAskBackendAgent}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {isAskingAgent ? '...' : 'पूछें'}
                </button>
              </div>
              {agentAnswer && (
                <div className="p-2 rounded-lg bg-indigo-950/60 border border-indigo-500/30 text-[11px] text-indigo-100 leading-relaxed">
                  {agentAnswer}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: INCH, SOOT & FEET WORKSHOP MATH RULES                        */}
        {/* =================================================================== */}
        {activeTab === 'math' && (
          <div className="space-y-3">
            {/* Live Interactive Inch-Soot Calculator Tester */}
            <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3 space-y-2">
              <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                <Calculator className="w-4 h-4" />
                <span>इंच-सूत गणित जांच (Live Math Tester)</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed">
                <b>नियम:</b> नंबर के ऊपर छोटा अंक (1, 2, 3... सूत) हो तो{' '}
                <b className="text-amber-300">(सूत ÷ 8 + मुख्य नंबर) × 25.4 = mm</b>{' '}
                (जैसे <code>40¹</code> = (40 + 1÷8) × 25.4 = 1019 mm) •{' '}
                <span className="text-emerald-300 font-semibold">
                  &gt;{resolveMmAutoThreshold(mathProfile)} ⇒ mm | ≤{resolveMmAutoThreshold(mathProfile)} ⇒ इंच
                </span>
              </p>

              {/* Compact 0.125 Soot Chart */}
              <div className="grid grid-cols-4 gap-1 text-[9px] font-mono">
                {SOOT_0125_TABLE.map((row) => (
                  <button
                    key={row.soot}
                    type="button"
                    onClick={() => setMathTestInput(`40.${row.soot} x 30.2`)}
                    className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-left cursor-pointer"
                    title={`${row.soot} सूत = ${row.soot}÷8 = ${row.inchDecimal} इंच = ${row.mm} mm`}
                  >
                    <span className="text-amber-300 font-bold">{row.soot}÷8</span>=
                    <span className="text-emerald-300">{row.inchDecimal}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setMathTestInput('40¹ x 30²')}
                  className="px-1.5 py-1 rounded bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-500/30 text-indigo-200 text-left cursor-pointer"
                  title="ऊपर लिखे सूत का उदाहरण जांचें"
                >
                  <b>40¹×30²</b>
                </button>
              </div>

              <input
                type="text"
                value={mathTestInput}
                onChange={(e) => setMathTestInput(e.target.value)}
                placeholder="उदाहरण: 40¹ x 30² या 48.3 x 36 या 1720 x 1940"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
              />
              {mathTestPreview ? (
                <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-500/30 space-y-1">
                  <div className="text-sm font-black text-emerald-300 font-mono">
                    = {mathTestPreview.resultMm}
                  </div>
                  <pre className="text-[10px] text-slate-300 whitespace-pre-wrap font-mono">
                    {mathTestPreview.steps}
                  </pre>
                </div>
              ) : (
                <div className="text-[10px] text-slate-500">
                  उदाहरण लिखकर देखें: <code>40¹ x 30²</code>, <code>48-4 x 36-2</code>, <code>1720 x 1940</code>
                </div>
              )}
            </div>

            {/* Shop Math Settings */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
              <div className="font-bold text-amber-300">आपकी दुकान का गणित नियम (Shop Math Rule):</div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  सूत लिखने का तरीका (Soot Format):
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setMathProfile((p) => ({
                        ...p,
                        sootNotationMode: 'decimal_0125',
                        dotMeansSoot: false,
                      }))
                    }
                    className={`p-2 rounded-lg text-left border cursor-pointer ${
                      resolveSootNotationMode(mathProfile) === 'decimal_0125'
                        ? 'bg-emerald-600/25 text-emerald-200 border-emerald-500'
                        : 'bg-slate-900 text-slate-300 border-slate-800'
                    }`}
                  >
                    <div className="font-bold text-[11px]">0.125" = 1 सूत</div>
                    <div className="text-[9px] text-slate-400">48.125 = 1s, 48.5 = 4s</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMathProfile((p) => ({
                        ...p,
                        sootNotationMode: 'dot_1_to_7',
                        dotMeansSoot: true,
                      }))
                    }
                    className={`p-2 rounded-lg text-left border cursor-pointer ${
                      resolveSootNotationMode(mathProfile) === 'dot_1_to_7'
                        ? 'bg-emerald-600/25 text-emerald-200 border-emerald-500'
                        : 'bg-slate-900 text-slate-300 border-slate-800'
                    }`}
                  >
                    <div className="font-bold text-[11px]">डॉट (.1-.7) = सूत</div>
                    <div className="text-[9px] text-slate-400">48.4 = 48" 4 सूत</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    mm बनाम इंच सीमा (Threshold):
                  </label>
                  <select
                    value={resolveMmAutoThreshold(mathProfile)}
                    onChange={(e) =>
                      setMathProfile((p) => ({
                        ...p,
                        mmAutoThreshold: Number(e.target.value) || 200,
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value={200}>&gt; 200 = mm, ≤ 200 = इंच</option>
                    <option value={250}>&gt; 250 = mm, ≤ 250 = इंच</option>
                    <option value={300}>&gt; 300 = mm, ≤ 300 = इंच</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    ≤ {resolveMmAutoThreshold(mathProfile)} वाले अंक मानें:
                  </label>
                  <select
                    value={mathProfile.bareNumberDefaultUnit}
                    onChange={(e) =>
                      setMathProfile((p) => ({
                        ...p,
                        bareNumberDefaultUnit: e.target.value as 'inch' | 'feet' | 'mm',
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="inch">इंच (Inches)</option>
                    <option value="feet">फुट (Feet)</option>
                    <option value="mm">सीधे mm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  लूज़ / जाँच कटौती (mm):
                </label>
                <select
                  value={mathProfile.clearanceDeductionMm}
                  onChange={(e) =>
                    setMathProfile((p) => ({
                      ...p,
                      clearanceDeductionMm: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                >
                  <option value={0}>0 mm (कोई कटौती नहीं)</option>
                  <option value={-3}>-3 mm घटाएं</option>
                  <option value={-5}>-5 mm घटाएं</option>
                  <option value={-6}>-6 mm घटाएं</option>
                  <option value={-10}>-10 mm घटाएं</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">राउंडिंग नियम:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setMathProfile((p) => ({ ...p, roundingStepMm: 1 }))}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      mathProfile.roundingStepMm === 1
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    सटीक 1 mm
                  </button>
                  <button
                    onClick={() => setMathProfile((p) => ({ ...p, roundingStepMm: 5 }))}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      mathProfile.roundingStepMm === 5
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    5 mm राउंड (जैसे 1230)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  AI को अपना गणित नियम लिखकर समझाएं:
                </label>
                <textarea
                  rows={3}
                  value={mathProfile.customMathExplanation}
                  onChange={(e) =>
                    setMathProfile((p) => ({ ...p, customMathExplanation: e.target.value }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-[11px] text-white resize-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 4: TAUGHT EXAMPLES & CUSTOM RULES MEMORY                        */}
        {/* =================================================================== */}
        {activeTab === 'memory' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                सिखाई गई ड्राइंग ({taughtExamples.length}) व नियम ({taughtRules.filter((r) => r.enabled).length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleExportTrainingPack}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export</span>
                </button>
                <button
                  onClick={() => importPackRef.current?.click()}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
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

            {/* Saved Watch-Me Examples */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {taughtExamples.length === 0 ? (
                <div className="p-4 text-center rounded-xl border border-dashed border-slate-800 text-[11px] text-slate-500">
                  अभी कोई उदाहरण सेव नहीं है। "मुझे देखो" टैब से अपनी पहली कॉपी ड्राइंग सिखाएं!
                </div>
              ) : (
                taughtExamples.map((ex, i) => (
                  <div
                    key={ex.id}
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2.5"
                  >
                    <img
                      src={ex.thumbnailDataUrl}
                      alt={ex.title}
                      className="w-12 h-12 rounded-lg object-cover bg-white border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-white truncate">{ex.title}</span>
                        {i < 4 && (
                          <span className="px-1 rounded bg-emerald-500/20 text-emerald-300 text-[8px] font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      {ex.sourceDimensionText && (
                        <div className="text-[10px] text-amber-300 font-mono truncate">
                          कागज़: {ex.sourceDimensionText}
                        </div>
                      )}
                      <div className="text-[10px] text-blue-300 font-mono truncate">
                        CAD: {ex.blueprint.frames.map((f) => `${f.widthMm}×${f.heightMm}`).join(' + ')}mm
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => {
                          setActiveTab('watch');
                          setWatchImage(ex.thumbnailDataUrl);
                          setLastSavedExample(ex);
                          handleVerifyLearnedImage(ex, ex.thumbnailDataUrl);
                        }}
                        className="p-1 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 cursor-pointer"
                        title="तुरंत टेस्ट करें (सीखा या नहीं)"
                      >
                        <Sparkles className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => onApplyProjectToCanvas(buildProjectFromAIBlueprint(ex.blueprint))}
                        className="p-1 rounded bg-slate-800 hover:bg-blue-600 text-slate-300 hover:text-white cursor-pointer"
                        title="कैनवास पर खोलें"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => setTaughtExamples((prev) => prev.filter((item) => item.id !== ex.id))}
                        className="p-1 rounded bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                        title="हटाएं"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick Add Custom Symbol Rule */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-amber-300">नया सिंबल / शॉर्टकट जोड़ें:</div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newRuleSymbol}
                  onChange={(e) => setNewRuleSymbol(e.target.value)}
                  placeholder="निशान (जैसे SS / ||)"
                  className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={newRuleMeaning}
                  onChange={(e) => setNewRuleMeaning(e.target.value)}
                  placeholder="मतलब लिखें..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                />
                <button
                  onClick={() => {
                    if (!newRuleSymbol.trim() || !newRuleMeaning.trim()) return;
                    setTaughtRules((prev) => [
                      {
                        id: `side-rule-${Date.now()}`,
                        symbolOrPattern: newRuleSymbol.trim(),
                        meaning: newRuleMeaning.trim(),
                        category: 'general',
                        enabled: true,
                      },
                      ...prev,
                    ]);
                    setNewRuleSymbol('');
                    setNewRuleMeaning('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {taughtRules.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-900 text-[10px]"
                  >
                    <label className="flex items-center gap-1.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={r.enabled}
                        onChange={(e) =>
                          setTaughtRules((prev) =>
                            prev.map((item) =>
                              item.id === r.id ? { ...item, enabled: e.target.checked } : item
                            )
                          )
                        }
                      />
                      <span className="font-bold text-amber-300 shrink-0">{r.symbolOrPattern}:</span>
                      <span className="text-slate-300 truncate">{r.meaning}</span>
                    </label>
                    <button
                      onClick={() => setTaughtRules((prev) => prev.filter((item) => item.id !== r.id))}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
