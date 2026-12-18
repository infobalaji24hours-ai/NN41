import React, { useState, useRef, useMemo } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Maximize2,
  Minimize2,
  Plus,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { UPVCProject } from '../types/upvc';
import { AITaughtSketchExample } from '../types/aiSketch';
import {
  compressSketchImageForStorage,
  extractBlueprintFromProject,
  loadAISketchExamples,
  loadAISketchRules,
  saveAISketchExamples,
  saveAISketchRules,
} from '../utils/aiSketchTraining';
import {
  loadAIMathProfile,
  parseWorkshopDimensionToken,
  parseWorkshopSizePair,
} from '../utils/inchSootMath';
import {
  LearnedVerificationReport,
  deriveAutoRulesFromMouseDemo,
  extractVisualSketchFingerprintFromImage,
  thinkAndSolveSketchOffline,
  verifyLearnedExampleMatch,
} from '../utils/localSketchBrain';
import { performTokenFreeOcr } from '../utils/paperCadVisionEngine';
import { saveDatasetSample } from '../utils/datasetStorage';

export interface DatasetQueuePhoto {
  id: string;
  name: string;
  dataUrl: string;
}

interface DatasetCollectorCanvasDockProps {
  isOpen: boolean;
  onClose: () => void;
  queue: DatasetQueuePhoto[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  onAddPhotos: (items: DatasetQueuePhoto[]) => void;
  onRemovePhoto: (id: string) => void;
  currentProject: UPVCProject;
  onApplySizeToActiveFrame: (widthMm: number, heightMm: number) => void;
  onResetCanvasForNext: () => void;
  onApplyProjectToCanvas: (project: UPVCProject) => void;
  onOpenDatasetVault: () => void;
  totalSavedCount: number;
  onSavedCountChange: (nextCount: number) => void;
}

export const DatasetCollectorCanvasDock: React.FC<DatasetCollectorCanvasDockProps> = ({
  isOpen,
  onClose,
  queue,
  activeIndex,
  onSelectIndex,
  onAddPhotos,
  onRemovePhoto,
  currentProject,
  onApplySizeToActiveFrame,
  onResetCanvasForNext,
  onApplyProjectToCanvas,
  onOpenDatasetVault,
  totalSavedCount,
  onSavedCountChange,
}) => {
  const [sizeInput, setSizeInput] = useState<string>('');
  const [designTitle, setDesignTitle] = useState<string>('');
  const [designNote, setDesignNote] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isZoomedPhoto, setIsZoomedPhoto] = useState<boolean>(false);
  const [isMinimizedMobile, setIsMinimizedMobile] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSavedExample, setLastSavedExample] = useState<AITaughtSketchExample | null>(null);
  const [verifyReport, setVerifyReport] = useState<LearnedVerificationReport | null>(null);
  const [showNewDesignPromptForPhoto, setShowNewDesignPromptForPhoto] = useState<boolean>(false);

  // Inline camera stream
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const addFileRef = useRef<HTMLInputElement | null>(null);

  const mathProfile = useMemo(() => loadAIMathProfile(), []);

  const parsedSize = useMemo(() => {
    if (!sizeInput.trim()) return null;
    const pair = parseWorkshopSizePair(sizeInput, mathProfile);
    if (pair) return pair;
    const single = parseWorkshopDimensionToken(sizeInput, mathProfile);
    return single ? { single } : null;
  }, [sizeInput, mathProfile]);

  if (!isOpen) return null;

  const activePhoto = queue[activeIndex] || null;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setErrorMsg(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setErrorMsg('कैमरा नहीं खुल सका। कृपया फोटो अपलोड करें।');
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    onAddPhotos([
      {
        id: `cam-${Date.now()}`,
        name: `कैमरा फोटो ${queue.length + 1}`,
        dataUrl,
      },
    ]);
    onSelectIndex(queue.length);
    setShowNewDesignPromptForPhoto(true);
    stopCamera();
  };

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    Promise.all(
      files.map(
        (file: File, idx: number) =>
          new Promise<DatasetQueuePhoto>((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              resolve({
                id: `q-${Date.now()}-${idx}`,
                name: file.name,
                dataUrl: String(ev.target?.result || ''),
              });
            };
            reader.readAsDataURL(file);
          })
      )
    ).then((loaded) => {
      const valid = loaded.filter((x) => x.dataUrl);
      if (valid.length > 0) {
        const nextIdx = queue.length;
        onAddPhotos(valid);
        onSelectIndex(nextIdx);
        setShowNewDesignPromptForPhoto(true);
        setStatusBanner(`📸 ${valid.length} नई फोटो आ गई! "नया डिज़ाइन बनाएं" दबाकर बनाना शुरू करें।`);
      }
    });
    e.target.value = '';
  };

  const handleStartFreshNewDesign = () => {
    setSizeInput('');
    setDesignTitle('');
    setDesignNote('');
    setVerifyReport(null);
    setLastSavedExample(null);
    setShowNewDesignPromptForPhoto(false);
    onResetCanvasForNext();
    setStatusBanner('🆕 कैनवास पर नया डिज़ाइन शुरू हो गया! अब बाएँ टूल्स से डिज़ाइन बनाएं।');
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsMinimizedMobile(true);
    }
  };

  const handleApplyParsedSizeToCanvas = () => {
    if (!parsedSize || !('width' in parsedSize)) return;
    onApplySizeToActiveFrame(parsedSize.width.mm, parsedSize.height.mm);
    setStatusBanner(`📏 कैनवास का साइज़ ${parsedSize.width.mm} × ${parsedSize.height.mm} mm हो गया!`);
  };

  const handleSaveCurrentDesignToDataset = async (advanceToNext: boolean) => {
    if (!activePhoto) {
      setErrorMsg('कृपया पहले कम से कम 1 कॉपी फोटो जोड़ें।');
      return;
    }

    setErrorMsg(null);
    setVerifyReport(null);
    setIsSaving(true);

    try {
      const [thumb, { fingerprint, geom }] = await Promise.all([
        compressSketchImageForStorage(activePhoto.dataUrl, 480, 0.8),
        extractVisualSketchFingerprintFromImage(activePhoto.dataUrl),
      ]);

      const ocrText = await performTokenFreeOcr(
        geom.preprocessedDataUrl || activePhoto.dataUrl,
        undefined,
        geom
      ).catch(() => '');

      const framesSummary = currentProject.frames
        .map((f) => `${Math.round(f.width)}×${Math.round(f.height)}mm`)
        .join(' + ');

      const bp = extractBlueprintFromProject(currentProject, {
        projectTitle:
          designTitle.trim() ||
          `डेटासेट डिज़ाइन #${totalSavedCount + 1} (${framesSummary})`,
        summaryHindi:
          designNote.trim() ||
          `असली CAD कैनवास पर बनाया गया (${currentProject.frames.length} फ्रेम • ${framesSummary})`,
        detectedDimensionsNote: sizeInput.trim()
          ? `${sizeInput.trim()} → ${framesSummary}`
          : framesSummary,
      });

      const example: AITaughtSketchExample = {
        id: `ds-${Date.now()}`,
        title: bp.projectTitle,
        thumbnailDataUrl: thumb,
        userNote: designNote.trim() || bp.summaryHindi,
        sourceDimensionText: sizeInput.trim() || undefined,
        builtFromMouseDemo: true,
        ocrText: ocrText.trim() || undefined,
        visualFingerprint: fingerprint,
        blueprint: bp,
        createdAt: new Date().toISOString(),
      };

      const allSaved = await saveDatasetSample(example);
      onSavedCountChange(allSaved.length);
      setLastSavedExample(example);

      // Sync quick memory & auto-discovered rules
      const existingMem = loadAISketchExamples();
      saveAISketchExamples([example, ...existingMem.filter((x) => x.id !== example.id)].slice(0, 20));
      const existingRules = loadAISketchRules();
      const autoRules = deriveAutoRulesFromMouseDemo({
        blueprint: bp,
        writtenSizes: sizeInput,
        explanation: designNote,
        ocrText,
        existingRules,
      });
      if (autoRules.length > 0) {
        saveAISketchRules([...autoRules, ...existingRules]);
      }

      if (advanceToNext && activeIndex + 1 < queue.length) {
        onSelectIndex(activeIndex + 1);
        setSizeInput('');
        setDesignTitle('');
        setDesignNote('');
        onResetCanvasForNext();
        setStatusBanner(
          `✅ फोटो #${activeIndex + 1} सेव हो गई! (कुल ${allSaved.length} डेटासेट) — अब फोटो #${activeIndex + 2} बनाएं।`
        );
      } else {
        setStatusBanner(
          `✅ डेटासेट में पक्का सेव हो गया! (कुल ${allSaved.length} सैंपल इकट्ठा)`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'डेटासेट सेव करने में समस्या आई।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleInstantTestSaved = async () => {
    if (!lastSavedExample || !activePhoto) return;
    setIsTesting(true);
    setErrorMsg(null);
    try {
      const solved = await thinkAndSolveSketchOffline({
        imageSrc: activePhoto.dataUrl,
        userHint: lastSavedExample.sourceDimensionText || '',
        mathProfile,
      });
      const report = verifyLearnedExampleMatch(
        lastSavedExample,
        solved.blueprint,
        solved.bestVisualMatchPercent
      );
      setVerifyReport(report);
    } catch (err: any) {
      setErrorMsg(err?.message || 'टेस्ट नहीं चल सका।');
    } finally {
      setIsTesting(false);
    }
  };

  // Compact mobile minimized floating bar so user can freely work on full mobile CadCanvas
  if (isMinimizedMobile) {
    return (
      <div className="md:hidden fixed top-14 left-2 right-2 z-40 bg-slate-900/95 border border-purple-400/50 rounded-xl px-3 py-2 text-white shadow-2xl flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activePhoto && (
            <img
              src={activePhoto.dataUrl}
              alt="Copy"
              className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-black text-amber-300 truncate">
              फोटो {queue.length > 0 ? `${activeIndex + 1}/${queue.length}` : '0'} • डेटासेट ({totalSavedCount})
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {currentProject.frames.map((f) => `${Math.round(f.width)}×${Math.round(f.height)}`).join(' + ')} mm
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => handleSaveCurrentDesignToDataset(true)}
            disabled={isSaving || !activePhoto}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black cursor-pointer disabled:opacity-50"
          >
            {isSaving ? '...' : '✅ सेव करें'}
          </button>
          <button
            onClick={() => setIsMinimizedMobile(false)}
            className="px-2 py-1.5 rounded-lg bg-purple-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>फोटो</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <aside className="fixed md:static inset-y-0 right-0 z-40 w-full sm:w-[370px] bg-slate-900 text-slate-100 border-l border-purple-500/40 flex flex-col shrink-0 shadow-2xl">
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-linear-to-r from-purple-950 via-slate-900 to-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow">
              <Database className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white flex items-center gap-1.5 truncate">
                <span>कॉपी फोटो & डेटासेट मोड</span>
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                  {totalSavedCount} सेव
                </span>
              </div>
              <div className="text-[10px] text-purple-200 truncate">
                बाएँ हमारे असली CAD डिज़ाइनर पर डिज़ाइन बनाएं
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setIsMinimizedMobile(true)}
              className="md:hidden p-1.5 rounded-lg bg-slate-800 text-amber-300 hover:bg-slate-700 cursor-pointer"
              title="कैनवस देखने के लिए छोटा करें"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="बंद करें"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Quick Top Action Bar: Open Vault/Export & Add Photos */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onOpenDatasetVault}
              className="py-2 px-2.5 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-100 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-amber-300" />
              <span>डेटासेट व Export ({totalSavedCount})</span>
            </button>
            <button
              onClick={() => addFileRef.current?.click()}
              className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>+ और फोटो डालें</span>
            </button>
          </div>

          <input
            ref={addFileRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleAddFiles}
            className="hidden"
          />

          {errorMsg && (
            <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-[11px] flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {statusBanner && (
            <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold">
              {statusBanner}
            </div>
          )}

          {/* Camera Inline */}
          {cameraOpen && (
            <div className="bg-black rounded-xl border border-amber-400/60 p-2 space-y-2">
              <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-lg max-h-40 object-cover" />
              <div className="flex gap-2">
                <button
                  onClick={capturePhoto}
                  className="flex-1 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  📸 फोटो खींचें
                </button>
                <button
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                >
                  बंद
                </button>
              </div>
            </div>
          )}

          {/* Copy Photo Reference Box */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-extrabold text-amber-300">
                कॉपी फोटो {queue.length > 0 ? `(${activeIndex + 1} / ${queue.length})` : '(कोई फोटो नहीं)'}
              </div>
              <div className="flex items-center gap-1">
                {queue.length > 1 && (
                  <>
                    <button
                      onClick={() => onSelectIndex(Math.max(0, activeIndex - 1))}
                      disabled={activeIndex === 0}
                      className="p-1 rounded bg-slate-800 text-slate-200 disabled:opacity-30 cursor-pointer"
                      title="पिछली फोटो"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onSelectIndex(Math.min(queue.length - 1, activeIndex + 1))}
                      disabled={activeIndex >= queue.length - 1}
                      className="p-1 rounded bg-slate-800 text-slate-200 disabled:opacity-30 cursor-pointer"
                      title="अगली फोटो"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  onClick={openCamera}
                  className="p-1 rounded bg-slate-800 text-emerald-300 hover:bg-slate-700 cursor-pointer"
                  title="कैमरे से फोटो लें"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activePhoto ? (
              <div className="relative group">
                <img
                  src={activePhoto.dataUrl}
                  alt={activePhoto.name}
                  onClick={() => setIsZoomedPhoto(true)}
                  className="w-full max-h-52 object-contain rounded-xl bg-black/50 border border-slate-800 cursor-zoom-in"
                />
                <button
                  onClick={() => setIsZoomedPhoto(true)}
                  className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/75 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>बड़ा देखें</span>
                </button>
                <button
                  onClick={() => onRemovePhoto(activePhoto.id)}
                  className="absolute top-2 right-2 p-1 rounded-lg bg-black/75 text-rose-300 hover:text-rose-200 cursor-pointer"
                  title="कतार से हटाएं"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 py-2">
                <button
                  onClick={() => addFileRef.current?.click()}
                  className="py-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>फोटो चुनें</span>
                </button>
                <button
                  onClick={openCamera}
                  className="py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>कैमरा</span>
                </button>
              </div>
            )}

            {/* Thumbnail Queue Strip */}
            {queue.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pt-1 pb-0.5">
                {queue.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => onSelectIndex(idx)}
                    className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === activeIndex ? 'border-amber-400' : 'border-slate-800 opacity-65'
                    }`}
                  >
                    <img src={item.dataUrl} alt={item.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Immediate 'Design Banaye (Naya Design)' Button whenever an image is loaded */}
            {activePhoto && (
              <button
                onClick={handleStartFreshNewDesign}
                className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow ${
                  showNewDesignPromptForPhoto
                    ? 'bg-linear-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 ring-2 ring-amber-300/60'
                    : 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {showNewDesignPromptForPhoto
                    ? '✏️ डिज़ाइन बनाएं (इस फोटो का नया डिज़ाइन शुरू करें)'
                    : '🆕 इस फोटो के लिए नया डिज़ाइन शुरू करें'}
                </span>
              </button>
            )}
          </div>

          {/* Live Canvas Readout */}
          <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70 space-y-1">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              अभी कैनवास पर आपका डिज़ाइन:
            </div>
            <div className="text-xs font-extrabold text-white">
              {currentProject.frames.length} फ्रेम •{' '}
              {currentProject.frames
                .map((f) => `${Math.round(f.width)}×${Math.round(f.height)}mm`)
                .join(' + ')}
            </div>
            <div className="text-[10px] text-emerald-300">
              जैसा रोज़ बनाते हैं वैसे ही बाएँ टूलबार, सैश पैलेट और कैनवास से पूरा डिज़ाइन बनाएं।
            </div>
          </div>

          {/* Optional Inch/Soot Size & Note */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                <Ruler className="w-3 h-3" />
                <span>कॉपी पर लिखा साइज़ (इंच.सूत या mm — वैकल्पिक)</span>
              </label>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={sizeInput}
                onChange={(e) => setSizeInput(e.target.value)}
                placeholder="जैसे: 48.125 x 36.5 या 1200 x 1500"
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
              {parsedSize && 'width' in parsedSize && (
                <button
                  onClick={handleApplyParsedSizeToCanvas}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                  title="यह mm साइज़ अभी कैनवास के फ्रेम पर लागू करें"
                >
                  कैनवास पर लगाएं
                </button>
              )}
            </div>
            {parsedSize && 'width' in parsedSize && (
              <div className="text-[10px] text-emerald-300 bg-emerald-950/40 rounded px-2 py-1">
                = {parsedSize.width.mm} × {parsedSize.height.mm} mm
              </div>
            )}

            <input
              type="text"
              value={designTitle}
              onChange={(e) => setDesignTitle(e.target.value)}
              placeholder="डिज़ाइन का नाम (जैसे: 3-ट्रैक जाली, 2 पल्ला + फिक्स)"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-purple-400 focus:outline-none"
            />
            <input
              type="text"
              value={designNote}
              onChange={(e) => setDesignNote(e.target.value)}
              placeholder="नोट (जैसे: बायाँ फिक्स, बीच फैन, नीचे डोर)"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-purple-400 focus:outline-none"
            />
          </div>

          {/* Save Buttons */}
          <div className="space-y-2">
            <button
              onClick={() => handleSaveCurrentDesignToDataset(true)}
              disabled={isSaving || !activePhoto}
              className="w-full py-3 rounded-xl bg-linear-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSaving
                  ? 'सेव हो रहा है...'
                  : activeIndex + 1 < queue.length
                    ? '✅ सेव करें और अगली फोटो लाएं →'
                    : '✅ डेटासेट में सेव करें'}
              </span>
            </button>

            {activeIndex + 1 < queue.length && (
              <button
                onClick={() => handleSaveCurrentDesignToDataset(false)}
                disabled={isSaving || !activePhoto}
                className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer disabled:opacity-45"
              >
                सिर्फ सेव करें (अगली पर न जाएं)
              </button>
            )}

            {lastSavedExample && (
              <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 space-y-2">
                <button
                  onClick={handleInstantTestSaved}
                  disabled={isTesting}
                  className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{isTesting ? 'टेस्ट चल रहा है...' : '⚡ तुरंत जांचें: AI ने यह इमेज सीखी या नहीं?'}</span>
                </button>
                {verifyReport && (
                  <div className="text-[11px] text-amber-100 space-y-1">
                    <div
                      className={`font-black ${
                        verifyReport.passed ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {verifyReport.passed
                        ? '✅ AI ने यह इमेज पक्का सीख ली!'
                        : '⚠️ मिलान थोड़ा कम रहा'}{' '}
                      ({verifyReport.overallMatchPercent}%)
                    </div>
                    <div className="space-y-0.5 text-[10px] text-slate-300">
                      {verifyReport.checks.slice(0, 3).map((chk, i) => (
                        <div key={i}>
                          {chk.ok ? '✓' : '✗'} {chk.label}: {chk.detail}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Fullscreen Zoom Photo Overlay */}
      {isZoomedPhoto && activePhoto && (
        <div
          onClick={() => setIsZoomedPhoto(false)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            onClick={() => setIsZoomedPhoto(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activePhoto.dataUrl}
            alt={activePhoto.name}
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
          />
          <div className="absolute bottom-4 px-4 py-2 rounded-full bg-slate-900/90 text-amber-300 text-xs font-bold flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>फोटो देखने के बाद कहीं भी क्लिक करें और असली CAD कैनवास पर डिज़ाइन बनाएं</span>
          </div>
        </div>
      )}
    </>
  );
};
