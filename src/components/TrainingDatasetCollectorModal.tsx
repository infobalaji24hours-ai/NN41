import React, { useState, useEffect, useRef } from 'react';
import {
  Database,
  Upload,
  Camera,
  Download,
  FileUp,
  Trash2,
  X,
  CheckCircle2,
  Sparkles,
  MousePointerClick,
  Eye,
  AlertCircle,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { UPVCProject } from '../types/upvc';
import { AITaughtSketchExample } from '../types/aiSketch';
import {
  buildProjectFromAIBlueprint,
  loadAISketchRules,
  saveAISketchRules,
} from '../utils/aiSketchTraining';
import { loadAIMathProfile } from '../utils/inchSootMath';
import {
  thinkAndSolveSketchOffline,
  verifyLearnedExampleMatch,
} from '../utils/localSketchBrain';
import {
  DatasetInsightReport,
  buildDatasetExportBundle,
  compileDatasetInsights,
  deleteDatasetSample,
  getAllDatasetSamples,
  importDatasetBundleFromJson,
} from '../utils/datasetStorage';
import type { DatasetQueuePhoto } from './DatasetCollectorCanvasDock';

interface TrainingDatasetCollectorModalProps {
  isOpen: boolean;
  initialTab?: 'collect' | 'vault';
  queue: DatasetQueuePhoto[];
  onQueueChange: (nextQueue: DatasetQueuePhoto[]) => void;
  onClose: () => void;
  onStartDrawingInRealCAD: (queueToUse: DatasetQueuePhoto[], startIndex: number) => void;
  onApplyProjectToCanvas: (project: UPVCProject) => void;
  onSavedCountChange?: (count: number) => void;
  lang?: 'hi' | 'en';
}

export const TrainingDatasetCollectorModal: React.FC<TrainingDatasetCollectorModalProps> = ({
  isOpen,
  initialTab = 'collect',
  queue,
  onQueueChange,
  onClose,
  onStartDrawingInRealCAD,
  onApplyProjectToCanvas,
  onSavedCountChange,
}) => {
  const [subView, setSubView] = useState<'collect' | 'vault'>(initialTab);
  const [savedSamples, setSavedSamples] = useState<AITaughtSketchExample[]>([]);
  const [insights, setInsights] = useState<DatasetInsightReport | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justUploadedStartIdx, setJustUploadedStartIdx] = useState<number | null>(null);

  // Camera
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const batchFileRef = useRef<HTMLInputElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const refreshDataset = async () => {
    const all = await getAllDatasetSamples();
    setSavedSamples(all);
    setInsights(compileDatasetInsights(all, loadAISketchRules()));
    onSavedCountChange?.(all.length);
  };

  useEffect(() => {
    if (isOpen) {
      setSubView(initialTab);
      refreshDataset();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 4000);
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setErrorMsg(null);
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
      setErrorMsg('कैमरा नहीं खुल सका। कृपया मोबाइल गैलरी से फोटो अपलोड करें।');
    }
  };

  const captureCameraPhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const startIdx = queue.length;
    onQueueChange([
      ...queue,
      {
        id: `cam-${Date.now()}`,
        name: `कैमरा स्केच ${queue.length + 1}`,
        dataUrl,
      },
    ]);
    setJustUploadedStartIdx(startIdx);
    stopCamera();
    showToast('📸 फोटो आ गई! नीचे "डिज़ाइन बनाएं" दबाकर नया डिज़ाइन शुरू करें।');
  };

  const handleBatchImagesPick = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      if (valid.length === 0) return;
      const startIdx = queue.length;
      onQueueChange([...queue, ...valid]);
      setJustUploadedStartIdx(startIdx);
      setSubView('collect');
      showToast(`📸 ${valid.length} फोटो अपलोड हो गईं! अब "डिज़ाइन बनाएं" पर क्लिक करें।`);
    });
    e.target.value = '';
  };

  const handleTrainOfflineNow = async () => {
    const existingRules = loadAISketchRules();
    const report = compileDatasetInsights(savedSamples, existingRules);
    setInsights(report);

    if (report.autoDiscoveredRules.length > 0) {
      saveAISketchRules([...report.autoDiscoveredRules, ...existingRules]);
      showToast(
        `🧠 ऑफलाइन AI ट्रेन हो गया! ${savedSamples.length} सैंपल से ${report.autoDiscoveredRules.length} नए नियम सीखे गए।`
      );
    } else {
      showToast(
        `🧠 ऑफलाइन AI ने ${savedSamples.length} सैंपल के विज़ुअल पैटर्न और साइज़ याद कर लिए हैं!`
      );
    }
  };

  const handleDownloadFullDataset = async () => {
    const bundle = await buildDatasetExportBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `upvc_ai_dataset_${bundle.totalSamples}_samples.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      `📦 ${bundle.totalSamples} सैंपल वाला पूरा डेटासेट (.json) डाउनलोड हो गया! अब आप यह फ़ाइल मुझे चैट में दे सकते हैं।`
    );
  };

  const handleImportDatasetFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const res = await importDatasetBundleFromJson(String(ev.target?.result || '{}'));
        await refreshDataset();
        showToast(
          `✅ ${res.importedSamplesCount} नए सैंपल और ${res.importedRulesCount} नियम लोड हो गए!`
        );
      } catch {
        setErrorMsg('अमान्य डेटासेट JSON फ़ाइल।');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDeleteSample = async (id: string) => {
    const next = await deleteDatasetSample(id);
    setSavedSamples(next);
    setInsights(compileDatasetInsights(next, loadAISketchRules()));
    onSavedCountChange?.(next.length);
  };

  const handleQuickTestSample = async (sample: AITaughtSketchExample) => {
    if (!sample.thumbnailDataUrl) return;
    try {
      const solved = await thinkAndSolveSketchOffline({
        imageSrc: sample.thumbnailDataUrl,
        userHint: sample.sourceDimensionText || '',
        mathProfile: loadAIMathProfile(),
        taughtExamplesOverride: savedSamples,
      });
      const report = verifyLearnedExampleMatch(
        sample,
        solved.blueprint,
        solved.bestVisualMatchPercent
      );
      showToast(
        `⚡ टेस्ट स्कोर: ${report.overallMatchPercent}% (Visual ${report.visualPercent}%) — ${
          report.passed ? '✅ AI ने पक्का सीख लिया!' : '⚠️ थोड़ा और सुधार करें'
        }`
      );
    } catch {
      setErrorMsg('टेस्ट चलाने में त्रुटि आई।');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-5xl max-h-[93vh] shadow-2xl overflow-hidden flex flex-col text-slate-100">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-linear-to-r from-purple-950 via-slate-900 to-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-purple-500 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                  AI डेटा कलेक्टर व ट्रेनिंग हब (Real Designer Mode)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  {savedSamples.length} सैंपल इकट्ठा
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                कॉपी की फोटो डालें और हमारे असली CAD डिज़ाइनर (Toolbar + Canvas) पर डिज़ाइन बनाकर सेव करें
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSubView('collect')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                subView === 'collect'
                  ? 'bg-purple-600 text-white shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              1. फोटो डालें & बनाएं
            </button>
            <button
              onClick={() => {
                refreshDataset();
                setSubView('vault');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                subView === 'vault'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              2. इकट्ठा डेटासेट ({savedSamples.length})
            </button>
            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Alerts */}
        {toastMsg && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Hidden Inputs */}
        <input
          ref={batchFileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleBatchImagesPick}
          className="hidden"
        />
        <input
          ref={importFileRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportDatasetFile}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {subView === 'collect' ? (
            <>
              {/* Upload / Camera Zone */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <span>📸 स्टेप 1: कॉपी ड्राइंग की फोटो चुनें (एक या एक साथ कई)</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      फोटो चुनने के बाद नीचे <strong className="text-amber-300">"हमारे असली CAD डिज़ाइनर में बनाना शुरू करें"</strong> दबाएं — वही पूरा असली डिज़ाइनर खुलेगा जिसमें आप रोज़ काम करते हैं।
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => batchFileRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
                    >
                      <Upload className="w-4 h-4" />
                      <span>कई फोटो अपलोड करें</span>
                    </button>
                    <button
                      onClick={openCamera}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
                    >
                      <Camera className="w-4 h-4" />
                      <span>कैमरा खोलें</span>
                    </button>
                  </div>
                </div>

                {cameraOpen && (
                  <div className="bg-black rounded-xl border border-amber-400/60 p-3 space-y-2 max-w-md">
                    <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-lg max-h-56 object-cover" />
                    <div className="flex gap-2">
                      <button
                        onClick={captureCameraPhoto}
                        className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                      >
                        📸 फोटो खींचें
                      </button>
                      <button
                        onClick={stopCamera}
                        className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        बंद
                      </button>
                    </div>
                  </div>
                )}

                {/* Queue Grid */}
                {queue.length > 0 ? (
                  <div className="space-y-3">
                    {/* Prominent Immediate Action Prompt right after Upload */}
                    <div className="p-3.5 rounded-2xl bg-linear-to-r from-amber-500/20 via-emerald-500/15 to-amber-500/20 border-2 border-amber-400/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={queue[justUploadedStartIdx ?? queue.length - 1]?.dataUrl || queue[0].dataUrl}
                          alt="Uploaded"
                          className="w-12 h-12 rounded-xl object-cover border border-amber-300 bg-black shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-amber-200">
                            {justUploadedStartIdx !== null
                              ? '✅ फोटो अपलोड हो गई! अब इसका नया डिज़ाइन बनाएं:'
                              : `📸 ${queue.length} फोटो तैयार हैं — नया डिज़ाइन शुरू करें:`}
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">
                            टैप करते ही असली CAD कैनवास पर नया खाली फ्रेम खुलेगा और साइड में यह फोटो रहेगी
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onStartDrawingInRealCAD(queue, justUploadedStartIdx ?? 0)}
                        className="px-5 py-3 rounded-xl bg-linear-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                      >
                        <MousePointerClick className="w-4 h-4" />
                        <span>✏️ डिज़ाइन बनाएं (नया डिज़ाइन)</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300">
                        कतार में {queue.length} फोटो तैयार हैं (किसी भी फोटो का नया डिज़ाइन शुरू करने के लिए क्लिक करें):
                      </span>
                      <button
                        onClick={() => {
                          setJustUploadedStartIdx(null);
                          onQueueChange([]);
                        }}
                        className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                      >
                        कतार खाली करें
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                      {queue.map((img, idx) => (
                        <div
                          key={img.id}
                          className="group bg-slate-900 border border-slate-800 hover:border-amber-400 rounded-xl overflow-hidden flex flex-col"
                        >
                          <div className="relative h-28 bg-black/50">
                            <img
                              src={img.dataUrl}
                              alt={img.name}
                              className="w-full h-full object-contain p-1"
                            />
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-black">
                              #{idx + 1}
                            </span>
                            <button
                              onClick={() => onQueueChange(queue.filter((x) => x.id !== img.id))}
                              className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-rose-300 hover:text-rose-200 cursor-pointer"
                              title="हटाएं"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            onClick={() => onStartDrawingInRealCAD(queue, idx)}
                            className="w-full py-2 px-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <MousePointerClick className="w-3.5 h-3.5" />
                            <span>डिज़ाइन बनाएं</span>
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Big Primary Launch CTA */}
                    <button
                      onClick={() => onStartDrawingInRealCAD(queue, 0)}
                      className="w-full py-3.5 px-5 rounded-2xl bg-linear-to-r from-amber-400 via-orange-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm shadow-xl flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <Layers className="w-5 h-5" />
                      <span>✏️ हमारे असली CAD डिज़ाइनर में नया डिज़ाइन बनाएं ({queue.length} फोटो)</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <div className="p-6 rounded-xl border border-dashed border-slate-700 text-center space-y-3">
                    <div className="text-xs text-slate-400">
                      अभी कोई कॉपी फोटो नहीं चुनी गई है। ऊपर से 1 या 20 फोटो चुनें — फिर फोटो के साथ आपका पूरा असली CAD डिज़ाइनर खुल जाएगा।
                    </div>
                    <button
                      onClick={() => onStartDrawingInRealCAD([], 0)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <MousePointerClick className="w-4 h-4 text-amber-300" />
                      <span>बिना फोटो के सीधे असली CAD डिज़ाइनर + फोटो पैनल खोलें</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Info Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="font-extrabold text-amber-300 mb-1">1. आपका वही असली डिज़ाइनर</div>
                  <div className="text-[11px] text-slate-400">
                    इसमें वही टूलबार, सैश पैलेट, स्लाइडिंग गैलरी, मुलियन, 2mm कपलर, कलर और क्लिक-टू-एडिट साइज़ मिलेगा जैसा आप रोज़ चलाते हैं।
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="font-extrabold text-emerald-300 mb-1">2. फोटो साइड में खुली रहेगी</div>
                  <div className="text-[11px] text-slate-400">
                    कैनवास के साइड में आपकी कॉपी फोटो (ज़ूम के साथ) दिखेगी। बनाकर 1 क्लिक में सेव करें और अगली फोटो अपने-आप आ जाएगी।
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="font-extrabold text-purple-300 mb-1">3. डेटा इकट्ठा करके मुझे दें</div>
                  <div className="text-[11px] text-slate-400">
                    खूब सारे सैंपल सेव करने के बाद टैब-2 से <strong>.json फ़ाइल डाउनलोड</strong> करके मुझे दें — मैं पूरा डेटा समझकर AI में पक्का फिट कर दूँगा।
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: DATASET VAULT, LOCAL TRAIN & EXPORT JSON */
            <div className="space-y-4">
              {/* Top Stats & Export Bar */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="px-3 py-2 rounded-xl bg-purple-950/50 border border-purple-500/30">
                    <div className="text-xl font-black text-white">{insights?.totalSamples ?? savedSamples.length}</div>
                    <div className="text-[10px] font-bold text-purple-300">कुल सैंपल</div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-blue-950/50 border border-blue-500/30">
                    <div className="text-xl font-black text-white">{insights?.totalFrames ?? 0}</div>
                    <div className="text-[10px] font-bold text-blue-300">कुल फ्रेम</div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-500/30">
                    <div className="text-xl font-black text-white">{insights?.coupledDesignsCount ?? 0}</div>
                    <div className="text-[10px] font-bold text-amber-300">कपल्ड सेट</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleTrainOfflineNow}
                    disabled={savedSamples.length === 0}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>अभी ऑफलाइन AI ट्रेन करें</span>
                  </button>
                  <button
                    onClick={handleDownloadFullDataset}
                    disabled={savedSamples.length === 0}
                    className="px-4 py-2.5 rounded-xl bg-linear-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-40"
                  >
                    <Download className="w-4 h-4" />
                    <span>पूरा डेटासेट डाउनलोड (.json)</span>
                  </button>
                  <button
                    onClick={() => importFileRef.current?.click()}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>Import</span>
                  </button>
                </div>
              </div>

              {/* Pattern Insights */}
              {insights && insights.topSashes.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-400">डेटासेट में सबसे ज़्यादा डिज़ाइन:</span>
                  {insights.topSashes.slice(0, 6).map((s) => (
                    <span
                      key={s.name}
                      className="px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-200 border border-indigo-500/30 font-bold"
                    >
                      {s.name}: {s.count}
                    </span>
                  ))}
                </div>
              )}

              {/* Saved Samples Grid */}
              {savedSamples.length === 0 ? (
                <div className="p-10 rounded-2xl bg-slate-950 border border-dashed border-slate-800 text-center space-y-2">
                  <Database className="w-8 h-8 text-slate-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-400">अभी कोई डेटासेट सैंपल सेव नहीं है</div>
                  <div className="text-xs text-slate-500">
                    टैब-1 से कॉपी की फोटो चुनें, हमारे असली CAD डिज़ाइनर पर डिज़ाइन बनाएं और सेव करें।
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {savedSamples.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        {s.thumbnailDataUrl && (
                          <img
                            src={s.thumbnailDataUrl}
                            alt={s.title}
                            className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-white truncate">{s.title}</div>
                          <div className="text-[10px] text-emerald-300 font-semibold mt-0.5">
                            {s.blueprint.frames.length} फ्रेम •{' '}
                            {s.blueprint.frames.map((f) => `${f.widthMm}×${f.heightMm}`).join(' + ')}mm
                          </div>
                          {s.sourceDimensionText && (
                            <div className="text-[10px] text-amber-300 truncate">
                              लिखा माप: {s.sourceDimensionText}
                            </div>
                          )}
                          {s.userNote && (
                            <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{s.userNote}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                        <button
                          onClick={() => handleQuickTestSample(s)}
                          className="flex-1 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>टेस्ट करें</span>
                        </button>
                        <button
                          onClick={() => {
                            onApplyProjectToCanvas(buildProjectFromAIBlueprint(s.blueprint));
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-blue-600/25 hover:bg-blue-600/35 border border-blue-500/40 text-blue-200 text-[10px] font-bold cursor-pointer"
                        >
                          कैनवस में खोलें
                        </button>
                        <button
                          onClick={() => handleDeleteSample(s.id)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 text-rose-400 cursor-pointer"
                          title="हटाएं"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
