import React, { useState, useRef } from 'react';
import {
  X,
  Printer,
  Download,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileText,
  Sparkles,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import { ExactPdfBlobResult } from '../utils/exportUtils';

export interface NewPdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfResult: ExactPdfBlobResult | null;
  title?: string;
  onPrintDirect?: () => void;
}

export const NewPdfPreviewModal: React.FC<NewPdfPreviewModalProps> = ({
  isOpen,
  onClose,
  pdfResult,
  title = 'PDF New Preview (नया PDF प्रिव्यू व प्रिंट)',
  onPrintDirect,
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [viewMode, setViewMode] = useState<'canvas' | 'embed'>('canvas');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  if (!isOpen || !pdfResult) return null;

  const handleDownload = () => {
    try {
      pdfResult.pdf.save(pdfResult.filename);
    } catch (err) {
      // Fallback using blob anchor
      const a = document.createElement('a');
      a.href = pdfResult.blobUrl;
      a.download = pdfResult.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handlePrint = () => {
    if (onPrintDirect) {
      onPrintDirect();
      return;
    }

    try {
      if (iframeRef.current && iframeRef.current.contentWindow) {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      }
    } catch (e) {
      // In case cross-origin or blob restriction occurs
    }

    // Direct browser print fallback
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-950/85 backdrop-blur-md overflow-hidden animate-in fade-in duration-200">
      {/* Hidden print iframe for direct PDF printing */}
      <iframe
        ref={iframeRef}
        src={pdfResult.blobUrl}
        className="hidden"
        title="PDF Print Helper"
      />

      {/* Top Header Bar */}
      <div className="bg-slate-900 border-b border-slate-700/80 px-4 sm:px-6 py-3 flex items-center justify-between text-white shrink-0 shadow-lg">
        {/* Left: Title & File Info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-xl shadow-md ring-1 ring-violet-400/30">
            <Sparkles className="w-5 h-5 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-1.5 truncate">
                <span>{title}</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black border border-emerald-400/30 shrink-0">
                100% Exact A4 Output
              </span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-bold border border-indigo-400/30 shrink-0">
                {pdfResult.pageCount} {pdfResult.pageCount > 1 ? 'Pages' : 'Page'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 truncate mt-0.5">
              फ़ाइल: <strong className="text-white font-mono">{pdfResult.filename}</strong> • जैसा स्क्रीन व एक्सेल में है, वैसा नया PDF तैयार हुआ
            </p>
          </div>
        </div>

        {/* Center / Right: Quick Controls & Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Zoom controls (for canvas view) */}
          {viewMode === 'canvas' && (
            <div className="hidden md:flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(60, z - 15))}
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-700 rounded transition cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono text-slate-200 font-bold min-w-[42px] text-center">
                {zoomLevel}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(160, z + 15))}
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-700 rounded transition cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(100)}
                className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white hover:bg-slate-700 rounded transition cursor-pointer ml-0.5"
                title="Reset Zoom to 100%"
              >
                100%
              </button>
            </div>
          )}

          {/* View Mode Toggle: High-Res Paper vs PDF Reader */}
          <div className="hidden sm:flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('canvas')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${
                viewMode === 'canvas'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Clean High-Res A4 Paper Pages View"
            >
              <FileText className="w-3 h-3" />
              <span>A4 Paper</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('embed')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${
                viewMode === 'embed'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Native PDF Viewer with scroll & search"
            >
              <Eye className="w-3 h-3" />
              <span>PDF Viewer</span>
            </button>
          </div>

          {/* Open in New Window/Tab Button */}
          <a
            href={pdfResult.blobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            title="PDF को नई विंडो / अलग टैब में खोलें"
          >
            <ExternalLink className="w-3.5 h-3.5 text-indigo-300" />
            <span className="hidden sm:inline">नई विंडो में खोलें</span>
            <span className="sm:hidden">खोलें</span>
          </a>

          {/* Print PDF Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md active:scale-95 ring-1 ring-blue-400/40"
            title="प्रिंट करें या Save as PDF के रूप में सहेजें"
          >
            <Printer className="w-3.5 h-3.5 text-white" />
            <span>प्रिंट (Print)</span>
          </button>

          {/* Download PDF Button */}
          <button
            type="button"
            onClick={handleDownload}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md active:scale-95 ring-1 ring-rose-400/40"
            title="PDF फ़ाइल डाउनलोड करें"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span className="hidden sm:inline">डाउनलोड PDF</span>
            <span className="sm:hidden">डाउनलोड</span>
          </button>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer ml-1"
            title="बंद करें (Close)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Preview Container */}
      <div className="flex-1 overflow-auto bg-slate-900/95 p-3 sm:p-6 flex flex-col items-center">
        {viewMode === 'embed' ? (
          /* Native PDF Iframe / Embed */
          <div className="w-full max-w-5xl h-full bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-700 flex flex-col">
            <iframe
              src={`${pdfResult.blobUrl}#toolbar=1&navpanes=0`}
              className="w-full h-full border-0"
              title="New Generated PDF Preview"
            />
          </div>
        ) : (
          /* High-Fidelity A4 Paper Pages View */
          <div
            className="flex flex-col items-center gap-8 my-auto transition-transform duration-150 origin-top"
            style={{ transform: `scale(${zoomLevel / 100})` }}
          >
            {pdfResult.pageImages.map((pageImg, idx) => (
              <div
                key={idx}
                className="relative bg-white rounded-sm shadow-[0_20px_60px_-15px_rgba(0,0,0,0.7)] border border-slate-300 overflow-hidden"
                style={{ width: '794px', maxWidth: '96vw' }}
              >
                {/* Page Number Watermark Badge */}
                <div className="absolute top-2 right-3 z-10 px-2 py-0.5 rounded-full bg-slate-900/70 text-white text-[10px] font-bold backdrop-blur-xs select-none">
                  Page {idx + 1} of {pdfResult.pageCount}
                </div>

                {/* Crystal Clear Page Image */}
                <img
                  src={pageImg}
                  alt={`Page ${idx + 1}`}
                  className="w-full h-auto block select-none pointer-events-none"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Floating Info & Quick Print bar */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-4 py-2.5 flex items-center justify-between text-xs text-slate-300 shrink-0">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="hidden sm:inline">
            यह PDF सीधे आपके ऑन-स्क्रीन व एक्सेल फॉर्मेट से बनाया गया है। इसमें सभी खिड़की-दरवाजे CAD ड्रॉइंग, रेट व नियम मौजूद हैं।
          </span>
          <span className="sm:hidden">
            100% हूबहू नया PDF तैयार है।
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>प्रिंट (Print)</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>डाउनलोड (Save)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
