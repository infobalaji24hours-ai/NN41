import React from 'react';
import {
  Save,
  RotateCcw,
  RotateCw,
  Pencil,
  Box,
  Scissors,
  FileSpreadsheet,
  Sparkles,
  ChevronDown,
  FolderOpen,
  LayoutDashboard,
  Download,
  Printer,
  Image,
  FileCode,
  FileJson,
  Sliders,
  Receipt,
  Bot,
  ShieldAlert,
  User,
  LogIn,
  LogOut,
  Calculator,
  Menu,
  X,
  Layers,
  Smartphone,
  GraduationCap,
} from 'lucide-react';
import { UPVCProject } from '../types/upvc';
import { UserSession } from '../types/auth';
import {
  downloadCadSvg,
  downloadCadPng,
  downloadCadDxf,
  downloadCuttingListCsv,
  downloadCostBreakupCsv,
  downloadQuotationCsv,
  downloadProjectJson,
} from '../utils/exportUtils';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  project: UPVCProject;
  onUpdateProjectName: (name: string) => void;
  onUpdateRefNo: (ref: string) => void;
  onUpdateLocation: (loc: string) => void;
  onLoadTemplate: (templateId: string) => void;
  onNewDesign1000: () => void;
  onOpenSavedProjects: () => void;
  onResetProject: () => void;
  onOpenGuide: () => void;
  onOpen3D: () => void;
  onOpenCuttingList: () => void;
  onOpenGlassCalculator?: () => void;
  onOpenQuotation: () => void;
  onOpenExportDrawing?: (initialMode?: 'cad' | 'cost_breakup' | 'both') => void;
  onOpenSlidingGallery?: () => void;
  lang: 'hi' | 'en';
  setLang: (lang: 'hi' | 'en') => void;
  onSaveProject: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onAutoAlignCoupledAssembly?: () => void;
  onBackToHome?: () => void;
  onBackToCustomerProject?: () => void;
  customerName?: string;
  onOpenPaperScanBot?: () => void;
  onOpenSideAITeacher?: () => void;
  onLoad4PanelFSSF?: () => void;
  currentUser?: UserSession | null;
  onOpenAuthModal?: () => void;
  onOpenAdminPanel?: () => void;
  onLogout?: () => void;
  mobileScale?: number;
  onSetMobileScale?: (scale: number) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  project,
  onUpdateProjectName,
  onUpdateRefNo,
  onUpdateLocation,
  onLoadTemplate,
  onNewDesign1000,
  onOpenSavedProjects,
  onResetProject,
  onOpenGuide,
  onOpen3D,
  onOpenCuttingList,
  onOpenGlassCalculator,
  onOpenQuotation,
  onOpenExportDrawing,
  onOpenSlidingGallery,
  lang,
  setLang,
  onSaveProject,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onAutoAlignCoupledAssembly,
  onBackToHome,
  onBackToCustomerProject,
  customerName,
  onOpenPaperScanBot,
  onOpenSideAITeacher,
  onLoad4PanelFSSF,
  currentUser,
  onOpenAuthModal,
  onOpenAdminPanel,
  onLogout,
  mobileScale = 0.52,
  onSetMobileScale,
}) => {
  const [showDownloadMenu, setShowDownloadMenu] = React.useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);

  return (
    <>
      <header className="h-14 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between shrink-0 z-30 shadow-xs">
        {/* ------------------------------------------------------------- */}
        {/* LEFT HEADER: Dashboard Back button, Customer Project button, Design ref */}
        {/* ------------------------------------------------------------- */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 text-xs min-w-0">
          {/* Back to Customer Project Hub */}
          {onBackToCustomerProject ? (
            <button
              onClick={onBackToCustomerProject}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition shrink-0 cursor-pointer"
              title="Return to Customer Designs Hub (ग्राहक के प्रोजेक्ट पर वापस जाएँ)"
            >
              <span>←</span>
              <span className="hidden sm:inline">{customerName ? `${customerName} Project` : 'Customer Hub'}</span>
              <span className="sm:hidden font-mono">Hub</span>
            </button>
          ) : onBackToHome ? (
            <button
              onClick={onBackToHome}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition shrink-0 cursor-pointer"
              title="Return to ERP Dashboard (डैशबोर्ड पर जाएँ)"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline">ERP Home</span>
            </button>
          ) : null}

          {/* Design ref */}
          <div className="flex items-center gap-1 text-slate-700 font-semibold sm:border-l sm:border-slate-200 sm:pl-3">
            <Pencil className="w-3.5 h-3.5 text-blue-600 hidden xs:inline" />
            <span className="text-slate-500 hidden sm:inline">Ref:</span>
            <input
              type="text"
              value={project.referenceNo || 'UPVC-2026-001'}
              onChange={(e) => onUpdateRefNo(e.target.value)}
              className="w-20 sm:w-24 px-1.5 py-0.5 border border-slate-300 rounded font-medium text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50 hover:bg-white text-xs"
              placeholder="Ref No..."
            />
          </div>

          {/* Location */}
          <div className="items-center gap-1.5 text-slate-700 font-semibold border-l border-slate-200 pl-3 hidden md:flex">
            <span className="text-slate-500">Location:</span>
            <input
              type="text"
              value={project.clientName || 'Balcony / Bedroom'}
              onChange={(e) => onUpdateLocation(e.target.value)}
              className="w-32 px-1.5 py-0.5 border border-slate-300 rounded font-medium text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50 hover:bg-white text-xs"
              placeholder="Location..."
            />
          </div>

          {/* Sliding Models Catalog Quick Button */}
          {onOpenSlidingGallery && (
            <div className="border-l border-slate-200 pl-3 hidden xl:block">
              <button
                onClick={onOpenSlidingGallery}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold transition text-xs shadow-2xs cursor-pointer"
                title="18 Sliding Models Catalog (स्लाइडिंग मॉडल्स W1..W18)"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>Sliding Models</span>
                <span className="text-[9px] bg-blue-600 text-white px-1 rounded-full font-mono">18</span>
              </button>
            </div>
          )}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* MOBILE ACTIONS (Shown only on lg:hidden)                      */}
        {/* ------------------------------------------------------------- */}
        <div className="flex lg:hidden items-center gap-1.5">
          {/* Quick Mobile Scale Toggle Button (आधा साइज़ 50% या सामान्य 100%) */}
          {onSetMobileScale && (
            <button
              onClick={() => {
                const nextScale = mobileScale <= 0.6 ? 1.0 : 0.50;
                onSetMobileScale(nextScale);
              }}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg font-black text-xs shadow-xs border transition cursor-pointer active:scale-95 ${
                mobileScale <= 0.6
                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ring-1 ring-amber-400/50'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
              title={`फ़ोन साइज़ टॉगल: वर्तमान ${Math.round(mobileScale * 100)}% (टैप कर आधा 50% या सामान्य 100% करें)`}
            >
              <Smartphone className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[10px] font-mono">{Math.round(mobileScale * 100)}%</span>
            </button>
          )}

          {/* Quick Save */}
          <button
            onClick={onSaveProject}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer"
            title="Save Design (सेव करें)"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Save</span>
          </button>

          {/* Quick AI Copy Sketch */}
          {onOpenPaperScanBot && (
            <button
              onClick={onOpenPaperScanBot}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              title="कॉपी ड्राइंग से AI डिज़ाइन (AI Copy Sketch)"
            >
              <Bot className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden xs:inline">AI</span>
            </button>
          )}

          {/* Quick Glass Calc */}
          {onOpenGlassCalculator && (
            <button
              onClick={onOpenGlassCalculator}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              title="ग्लास साइज़ कैलकुलेटर"
            >
              <Calculator className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden xs:inline">कांच</span>
            </button>
          )}


          {/* Mobile Hamburger Menu Toggle */}
          <button
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition cursor-pointer"
            title="सभी विकल्प व टूल्स खोलें (Open Menu)"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </button>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* DESKTOP ACTIONS: Save Button, Undo, Redo, 3D/Cutting, Reset   */}
        {/* ------------------------------------------------------------- */}
        <div className="hidden lg:flex items-center gap-2">
          {/* Undo / Redo */}
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={onUndo}
            disabled={!canUndo}
            className={`p-1.5 rounded transition ${
              canUndo ? 'text-slate-700 hover:bg-white' : 'text-slate-300 cursor-not-allowed'
            }`}
            title="Undo (पूर्ववत करें)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className={`p-1.5 rounded transition ${
              canRedo ? 'text-slate-700 hover:bg-white' : 'text-slate-300 cursor-not-allowed'
            }`}
            title="Redo"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Auto-Align Multi-Frame Assembly Button */}
        {project.frames.length > 1 && onAutoAlignCoupledAssembly && (
          <button
            onClick={onAutoAlignCoupledAssembly}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            title="Auto-Align Multi-Frame Assembly & Fix 2mm Gaps (सभी फ्रेम और 2mm कप्लिंग जोड़ ठीक करें)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Align 2mm</span>
          </button>
        )}

        {/* Cutting List & Factory BOM Button */}
        <button
          onClick={onOpenCuttingList}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
          title="Open Factory Cutting List & Material BOM (कटिंग लिस्ट व निर्माण सूची खोलें)"
        >
          <Scissors className="w-3.5 h-3.5 text-white" />
          <span>{lang === 'hi' ? 'कटिंग लिस्ट (Cutting List)' : 'Cutting List (कटिंग)'}</span>
        </button>

        {/* AI Copy Sketch to CAD Button */}
        {onOpenPaperScanBot && (
          <button
            onClick={onOpenPaperScanBot}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-linear-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            title="कॉपी की हाथ से बनी ड्राइंग से पूरा CAD डिज़ाइन बनाएं"
          >
            <Bot className="w-3.5 h-3.5 text-amber-300" />
            <span>{lang === 'hi' ? 'AI कॉपी ड्राइंग' : 'AI Copy Sketch'}</span>
          </button>
        )}

        {/* Side AI Watch-Me Trainer & Inch/Soot Math Dock Button */}
        {onOpenSideAITeacher && (
          <button
            onClick={onOpenSideAITeacher}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-xs transition cursor-pointer"
            title="साइड AI ट्रेनर: माउस से खुद बनाकर AI को सिखाएं और इंच-सूत गणित सेट करें"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'AI सिखाएं (Side)' : 'Teach AI'}</span>
          </button>
        )}

        {/* Glass & Cutting Size Calculator Button */}
        {onOpenGlassCalculator && (
          <button
            onClick={onOpenGlassCalculator}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-linear-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            title="ग्लास और कटिंग साइज़ निकालने का तरीका (Glass & Profile Cutting Formula Tool)"
          >
            <Calculator className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">{lang === 'hi' ? 'ग्लास साइज़ (Glass)' : 'Glass Calc (कांच)'}</span>
            <span className="sm:hidden">Glass</span>
          </button>
        )}

        {/* Blue SAVE Button */}
        <button
          onClick={onSaveProject}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
          title="Save Design to Project (प्रोजेक्ट सेव करें)"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save</span>
        </button>

        {/* Export & Download Dropdown Menu */}
        <div className="relative">
          <button
            onClick={() => setShowDownloadMenu(!showDownloadMenu)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            title="Download & Export CAD, Images, PDF, Cutting Sheet"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
            <ChevronDown className="w-3 h-3 text-emerald-200" />
          </button>

          {showDownloadMenu && (
            <div className="absolute top-full right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 text-slate-800">
              <div className="text-[10px] font-black text-slate-400 px-2.5 py-1 uppercase tracking-wider">
                Download & Export Options
              </div>

              {onOpenExportDrawing && (
                <>
                  <button
                    onClick={() => {
                      onOpenExportDrawing('cad');
                      setShowDownloadMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 text-blue-700 transition text-xs font-bold flex items-center gap-2"
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    <div>
                      <div>Architectural Print Sheet (PDF)</div>
                      <div className="text-[10px] text-slate-400 font-normal">A4/A3 drawing with ISO title block</div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onOpenExportDrawing('cost_breakup');
                      setShowDownloadMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 text-emerald-800 transition text-xs font-bold flex items-center gap-2"
                  >
                    <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                    <div>
                      <div className="flex items-center gap-1">
                        <span>Cost Breakup Report (PDF / Print)</span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] bg-emerald-100 text-emerald-800 font-extrabold">NEW</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-normal">विस्तृत लागत विवरण, हार्डवेयर व सारांश शीट</div>
                    </div>
                  </button>
                </>
              )}

              <button
                onClick={() => {
                  downloadCadSvg(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <div>
                  <div className="font-bold">CAD Vector SVG (.svg)</div>
                  <div className="text-[10px] text-slate-400">Scale drawing with dimension callouts</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadCadPng(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <Image className="w-3.5 h-3.5 text-indigo-600" />
                <div>
                  <div className="font-bold">High-Res PNG Image (.png)</div>
                  <div className="text-[10px] text-slate-400">Crisp image for client sharing</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadCadDxf(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-50 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <FileCode className="w-3.5 h-3.5 text-amber-600" />
                <div>
                  <div className="font-bold">AutoCAD / CNC DXF (.dxf)</div>
                  <div className="text-[10px] text-slate-400">Machine cutting & CAD import format</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadCuttingListCsv(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <Scissors className="w-3.5 h-3.5 text-slate-600" />
                <div>
                  <div className="font-bold">Cutting List CSV (.csv)</div>
                  <div className="text-[10px] text-slate-400">Excel profile saw lengths & angles</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadCostBreakupCsv(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-teal-50 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                <div>
                  <div className="font-bold text-teal-900">Cost Breakup CSV (.csv)</div>
                  <div className="text-[10px] text-slate-400">आइटम कोड, दर व कुल लागत एक्सेल शीट</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadQuotationCsv(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 text-slate-800 transition text-xs font-semibold flex items-center gap-2"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <div>
                  <div className="font-bold">Quotation BOM CSV (.csv)</div>
                  <div className="text-[10px] text-slate-400">Commercial costing with GST</div>
                </div>
              </button>

              <button
                onClick={() => {
                  downloadProjectJson(project);
                  setShowDownloadMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-800 transition text-xs font-semibold flex items-center gap-2 border-t border-slate-100 mt-1"
              >
                <FileJson className="w-3.5 h-3.5 text-slate-500" />
                <div>
                  <div className="font-bold">Project Backup JSON (.json)</div>
                  <div className="text-[10px] text-slate-400">Complete raw project definition</div>
                </div>
              </button>

            </div>
          )}
        </div>

        {/* User Account / Admin Control Button */}
        {currentUser?.isAdmin ? (
          <div className="flex items-center gap-1.5 pl-1.5 border-l border-slate-200">
            <button
              onClick={onOpenAdminPanel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs transition animate-pulse cursor-pointer"
              title="मास्टर एडमिन कंट्रोल पैनल"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin Panel</span>
            </button>
            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                title="एडमिन लॉगआउट करें"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : currentUser ? (
          <div className="flex items-center gap-1.5 pl-1.5 border-l border-slate-200">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 rounded-lg text-xs font-semibold text-slate-700">
              <User className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden md:inline max-w-[120px] truncate">{currentUser.name}</span>
              <span className="text-[10px] text-slate-400 font-mono">({currentUser.mobile})</span>
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                title="खाता लॉगआउट करें (Logout)"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          onOpenAuthModal && (
            <div className="pl-1.5 border-l border-slate-200">
              <button
                onClick={onOpenAuthModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>लॉगिन / रजिस्टर</span>
              </button>
            </div>
          )
        )}
      </div>
      </header>

      {/* ------------------------------------------------------------- */}
      {/* MOBILE SLIDE-OVER DRAWER MENU (Complete Tools Hub for Phones)  */}
      {/* ------------------------------------------------------------- */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          {/* Drawer Sheet */}
          <div className="relative w-[85vw] max-w-sm h-full bg-white shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-250">
            {/* Drawer Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black tracking-tight text-white leading-tight">
                    uPVC CAD Studio
                  </h3>
                  <p className="text-[10px] text-blue-200 font-medium">
                    {project.referenceNo || 'UPVC-2026-001'} • {project.frames.length} Frame(s)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body Scroll */}
            <div className="flex-1 overflow-y-auto p-3 space-y-4 text-slate-800">
              {/* PHONE DISPLAY SIZE CONTROLLER (फोन स्क्रीन साइज: 50% आधा, 65% मध्यम, 100% सामान्य) */}
              {onSetMobileScale && (
                <div className="p-3 bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl text-white shadow-lg space-y-2 border border-slate-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-black text-xs text-amber-400">
                      <Smartphone className="w-4 h-4 text-amber-400" />
                      <span>फ़ोन स्क्रीन साइज़ (Phone Scale)</span>
                    </div>
                    <span className="text-[10px] font-mono bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full font-black">
                      {Math.round(mobileScale * 100)}%
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-snug">
                    फोन की स्क्रीन पर सभी चीज़ें छोटी व व्यवस्थित दिखाने के लिए आधा साइज़ (50%) चुनें:
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      onClick={() => onSetMobileScale(0.50)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-black flex flex-col items-center justify-center transition active:scale-95 cursor-pointer ${
                        mobileScale <= 0.55
                          ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      <span>50% आधा</span>
                      <span className="text-[8px] font-bold opacity-80">(अनुशंसित)</span>
                    </button>
                    <button
                      onClick={() => onSetMobileScale(0.65)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-black flex flex-col items-center justify-center transition active:scale-95 cursor-pointer ${
                        mobileScale > 0.55 && mobileScale <= 0.75
                          ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      <span>65% मध्यम</span>
                      <span className="text-[8px] font-bold opacity-80">(Medium)</span>
                    </button>
                    <button
                      onClick={() => onSetMobileScale(1.0)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-black flex flex-col items-center justify-center transition active:scale-95 cursor-pointer ${
                        mobileScale > 0.75
                          ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      <span>100% बड़ा</span>
                      <span className="text-[8px] font-bold opacity-80">(Normal)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* PRIMARY HIGHLIGHTED TOOLS */}
              <div className="space-y-2">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                  मुख्य निर्माण टूल्स (Fabrication Tools)
                </div>

                {/* AI Copy Sketch Bot Button */}
                {onOpenPaperScanBot && (
                  <button
                    onClick={() => {
                      onOpenPaperScanBot();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-700 text-white shadow-md flex items-center gap-3 transition active:scale-98 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                      <Bot className="w-5 h-5 text-amber-300" />
                    </div>
                    <div>
                      <div className="text-xs font-black">AI कॉपी-स्केच मॉडल (Teachable AI)</div>
                      <div className="text-[10px] text-indigo-100">कॉपी की ड्राइंग से पूरा CAD डिज़ाइन बनाएं</div>
                    </div>
                  </button>
                )}

                {/* Side AI Watch-Me Teacher */}
                {onOpenSideAITeacher && (
                  <button
                    onClick={() => {
                      onOpenSideAITeacher();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md flex items-center gap-3 transition active:scale-98 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-black/10 flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5 text-slate-950" />
                    </div>
                    <div>
                      <div className="text-xs font-black">साइड AI ट्रेनर (Watch Me + इंच-सूत गणित)</div>
                      <div className="text-[10px] text-slate-900 font-semibold">खुद बनाकर सिखाएं व अपना हिसाब सेट करें</div>
                    </div>
                  </button>
                )}

                {/* Glass Size Calculator Button */}
                {onOpenGlassCalculator && (
                  <button
                    onClick={() => {
                      onOpenGlassCalculator();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 text-white shadow-md flex items-center gap-3 transition active:scale-98 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                      <Calculator className="w-5 h-5 text-amber-300" />
                    </div>
                    <div>
                      <div className="text-xs font-black">ग्लास साइज़ कैलकुलेटर (Glass Calc)</div>
                      <div className="text-[10px] text-teal-100">साधारण 2T/3T, कासमेंट व कस्टम मुलियन फॉर्मूला</div>
                    </div>
                  </button>
                )}

                {/* Cutting List Button */}
                <button
                  onClick={() => {
                    onOpenCuttingList();
                    setIsMobileDrawerOpen(false);
                  }}
                  className="w-full text-left p-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-md flex items-center gap-3 transition active:scale-98 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                    <Scissors className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <div className="text-xs font-black">कटिंग लिस्ट व बीओएम (Cutting List)</div>
                    <div className="text-[10px] text-emerald-100">प्रोफाइल कटिंग साइज, ग्लास व हार्डवेयर लिस्ट</div>
                  </div>
                </button>

                {/* Quotation Table Button */}
              </div>

              {/* WINDOW TEMPLATES & SPECIALS */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                  डिज़ाइन शॉर्टकट (Design Templates)
                </div>

                {/* 18 Sliding Models Catalog */}
                {onOpenSlidingGallery && (
                  <button
                    onClick={() => {
                      onOpenSlidingGallery();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 font-bold text-xs flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 text-blue-600" />
                    <div>
                      <div>18 स्लाइडिंग मॉडल्स कैटलॉग (W1..W18)</div>
                      <div className="text-[10px] text-blue-600 font-normal">मुलियन, टॉप-लाइट व मेष वाले मॉडल्स</div>
                    </div>
                  </button>
                )}

                {/* Auto Align 2mm Coupler */}
                {project.frames.length > 1 && onAutoAlignCoupledAssembly && (
                  <button
                    onClick={() => {
                      onAutoAlignCoupledAssembly();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold text-xs flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <div>
                      <div>ऑटो-अलाइन 2mm कप्लिंग जोड़ (Auto-Align)</div>
                      <div className="text-[10px] text-indigo-600 font-normal">सभी कप्लिंग फ्रेम्स की दूरी 2mm सेट करें</div>
                    </div>
                  </button>
                )}

                {/* 3D Realism View */}
                {onOpen3D && (
                  <button
                    onClick={() => {
                      onOpen3D();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 font-bold text-xs flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Box className="w-4 h-4 text-purple-600" />
                    <div>
                      <div>3D रियलिस्टिक व्यू (3D Realism)</div>
                      <div className="text-[10px] text-purple-600 font-normal">कांच परावर्तन व प्रोफ़ाइल रंग का 3D दृश्य</div>
                    </div>
                  </button>
                )}
              </div>

              {/* DOWNLOAD & EXPORT OPTIONS */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                  एक्सपोर्ट व डाउनलोड (Download & Print)
                </div>

                {onOpenExportDrawing && (
                  <>
                    <button
                      onClick={() => {
                        onOpenExportDrawing('cad');
                        setIsMobileDrawerOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                    >
                      <Printer className="w-4 h-4 text-blue-600" />
                      <span>Architectural Print Sheet (PDF)</span>
                    </button>
                    <button
                      onClick={() => {
                        onOpenExportDrawing('cost_breakup');
                        setIsMobileDrawerOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                    >
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      <span>Cost Breakup Report (PDF)</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => {
                    downloadCadSvg(project);
                    setIsMobileDrawerOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>CAD Vector SVG (.svg)</span>
                </button>

                <button
                  onClick={() => {
                    downloadCadPng(project);
                    setIsMobileDrawerOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                >
                  <Image className="w-4 h-4 text-indigo-600" />
                  <span>High-Res PNG Image (.png)</span>
                </button>

                <button
                  onClick={() => {
                    downloadCadDxf(project);
                    setIsMobileDrawerOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                >
                  <FileCode className="w-4 h-4 text-amber-600" />
                  <span>AutoCAD / CNC DXF (.dxf)</span>
                </button>

                <button
                  onClick={() => {
                    downloadCuttingListCsv(project);
                    setIsMobileDrawerOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2"
                >
                  <Scissors className="w-4 h-4 text-slate-600" />
                  <span>Cutting List CSV (.csv)</span>
                </button>
              </div>

              {/* SETTINGS & AUTH */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                {/* Language Toggle */}
                {setLang && (
                  <div className="flex items-center justify-between px-2 py-1.5 bg-slate-50 rounded-xl">
                    <span className="text-xs font-bold text-slate-600">भाषा / Language:</span>
                    <button
                      onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-xs"
                    >
                      {lang === 'hi' ? '🇮🇳 हिन्दी (Switch EN)' : '🇬🇧 English (Switch HI)'}
                    </button>
                  </div>
                )}

                {/* Back to ERP Dashboard */}
                {onBackToHome && (
                  <button
                    onClick={() => {
                      onBackToHome();
                      setIsMobileDrawerOpen(false);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                  >
                    <LayoutDashboard className="w-4 h-4 text-blue-400" />
                    <span>ERP Dashboard (डैशबोर्ड पर जाएँ)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
