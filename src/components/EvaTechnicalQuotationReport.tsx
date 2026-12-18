import React, { useState, useMemo, useRef } from 'react';
import { CustomerRecord, CustomerDesignCardItem } from '../types/erp';
import { UPVCFrame, CouplingConnection } from '../types/upvc';
import { CadElevationDrawing } from './CadElevationDrawing';
import { getMasterShopBankTerms, createFallbackCombinationWindow } from './ShriBalajiQuotationReport';
import {
  EVA_SAMPLE_META,
  EVA_SAMPLE_CUSTOMER,
  getEvaPdfSampleDesigns,
} from '../data/evaSampleProject';
import {
  Printer,
  Download,
  FileText,
  Edit3,
  Check,
  RotateCcw,
  Sparkles,
  Layers,
  Building2,
  CreditCard,
  ShieldCheck,
  X,
  Plus,
  Eye,
  Sliders,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

export interface EvaTechnicalQuotationReportProps {
  customer?: CustomerRecord | { id: string; name?: string; phone?: string; siteAddress?: string };
  designs?: CustomerDesignCardItem[];
  defaultQuoteNo?: string;
  onClose?: () => void;
}

export const EvaTechnicalQuotationReport: React.FC<EvaTechnicalQuotationReportProps> = ({
  customer,
  designs = [],
  defaultQuoteNo = 'SHR-QT-00000062',
  onClose,
}) => {
  const masterDefaults = getMasterShopBankTerms();

  // Mode: Use Customer's designs or Load PDF Reference Sample (11 Windows)
  const [dataMode, setDataMode] = useState<'current' | 'sample'>(() => {
    return (!designs || designs.length === 0) ? 'sample' : 'current';
  });

  // Active items list based on mode
  const rawDesigns = useMemo(() => {
    let list: CustomerDesignCardItem[] = [];
    if (dataMode === 'sample') {
      list = getEvaPdfSampleDesigns();
    } else if (designs && designs.length > 0) {
      list = [...designs];
    } else {
      list = getEvaPdfSampleDesigns();
    }

    // Ensure W1 combination window is always sorted first
    const w1Idx = list.findIndex((it) => it.tag === 'W1' || it.id?.toLowerCase().includes('w1'));
    if (w1Idx > 0) {
      const [w1Item] = list.splice(w1Idx, 1);
      list.unshift(w1Item);
    }
    return list;
  }, [dataMode, designs]);

  // Header & Meta State
  const [quoteNo, setQuoteNo] = useState<string>(() => {
    return customer?.id ? `SHR-QT-${customer.id.replace(/\D/g, '').padStart(8, '0') || '00000062'}` : defaultQuoteNo;
  });
  const [projectRef, setProjectRef] = useState<string>(() => {
    return customer?.siteAddress || (customer ? `${customer.name || 'Project'} Site` : 'SEC-5 P-14 F-A19');
  });
  const [quoteDate, setQuoteDate] = useState<string>(() => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  });
  const [clientName, setClientName] = useState<string>(() => {
    return customer?.name ? `Mr ${customer.name}` : 'Mr BD JHA';
  });

  // Company Details
  const [companyName, setCompanyName] = useState<string>(masterDefaults.companyName || 'Shri Balaji Traders');
  const [addressLine1, setAddressLine1] = useState<string>(masterDefaults.addressLine1 || 'K-39,Rajapuri Main Road, New Delhi');
  const [addressLine2, setAddressLine2] = useState<string>(masterDefaults.addressLine2 || 'West Delhi,110059,Delhi (IN),India');
  const [phone, setPhone] = useState<string>(masterDefaults.phone || '+91 9212244464');
  const [email, setEmail] = useState<string>('sonu42315@gmail.com');
  const [website, setWebsite] = useState<string>('');
  const [gstin, setGstin] = useState<string>(masterDefaults.gstin || '07BGOPS6824B2Z5');

  // Bank Details
  const [bankAccountName, setBankAccountName] = useState<string>(masterDefaults.bankAccountName || 'Shri Balaji Traders');
  const [bankName, setBankName] = useState<string>(masterDefaults.bankName || 'HDFC BANK');
  const [bankAccountNo, setBankAccountNo] = useState<string>(masterDefaults.bankAccountNo || '50200105544401');
  const [bankIfsc, setBankIfsc] = useState<string>(masterDefaults.bankIfsc || 'HDFC0004334');
  const [bankBranch, setBankBranch] = useState<string>(masterDefaults.bankBranch || 'RAJAPURI');

  // Commercial adjustments
  const [transportCost, setTransportCost] = useState<number>(1000);
  const [loadingCost, setLoadingCost] = useState<number>(1000);
  const [gstRate, setGstRate] = useState<number>(18);

  // Edit Mode toggle
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  // Editable Remarks map per item
  const [itemRemarks, setItemRemarks] = useState<Record<string, string>>({});

  // Pagination chunking: Page 1 = Cover Letter; Page 2..N = Windows (1 or 2 items per page); Last = Terms
  // To avoid overflow on printed A4 pages, large windows (> 2500mm or > 1800mm) get full page, small ones pair up.
  const windowPages = useMemo(() => {
    const pages: CustomerDesignCardItem[][] = [];
    let currentPage: CustomerDesignCardItem[] = [];

    rawDesigns.forEach((item) => {
      const isLarge = item.width >= 2400 || item.height >= 1800 || (item.projectData?.frames && item.projectData.frames.length > 1);
      if (isLarge) {
        if (currentPage.length > 0) {
          pages.push(currentPage);
          currentPage = [];
        }
        pages.push([item]);
      } else {
        if (currentPage.length >= 2) {
          pages.push(currentPage);
          currentPage = [];
        }
        currentPage.push(item);
      }
    });

    if (currentPage.length > 0) {
      pages.push(currentPage);
    }
    return pages;
  }, [rawDesigns]);

  // Financial totals across items
  const totals = useMemo(() => {
    let totalQty = 0;
    let totalAreaSqFt = 0;
    let basicVal = 0;

    rawDesigns.forEach((item) => {
      const qty = item.quantity || 1;
      const w = item.width || 1000;
      const h = item.height || 1000;
      const area = Number(((w * h * qty) / 92903.04).toFixed(3));
      const val = item.totalPrice || item.unitPrice * qty || 0;

      totalQty += qty;
      totalAreaSqFt += area;
      basicVal += val;
    });

    const subTotal = basicVal;
    const projectCost = subTotal + transportCost + loadingCost;
    const gstVal = Number(((projectCost * gstRate) / 100).toFixed(2));
    const grandTotal = projectCost + gstVal;
    const avgRateWithoutGst = totalAreaSqFt > 0 ? Number((subTotal / totalAreaSqFt).toFixed(2)) : 0;
    const avgRateWithGst = totalAreaSqFt > 0 ? Number((grandTotal / totalAreaSqFt).toFixed(2)) : 0;

    return {
      totalQty,
      totalAreaSqFt: Number(totalAreaSqFt.toFixed(2)),
      basicVal: Number(basicVal.toFixed(2)),
      subTotal: Number(subTotal.toFixed(2)),
      projectCost: Number(projectCost.toFixed(2)),
      gstVal,
      grandTotal: Number(grandTotal.toFixed(2)),
      avgRateWithoutGst,
      avgRateWithGst,
    };
  }, [rawDesigns, transportCost, loadingCost, gstRate]);

  // Total pages count: 1 (cover) + windowPages.length + 1 (terms)
  const totalPages = 1 + windowPages.length + 1;

  // Print Handler
  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 250);
  };

  // Helper to format currency
  const fmt = (n: number) => {
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <div className="w-full space-y-4">
      {/* ------------------------------------------------------------- */}
      {/* TOP CONTROL BAR (NO-PRINT) */}
      {/* ------------------------------------------------------------- */}
      <div className="no-print bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Heading & Status */}
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <span className="text-amber-400 font-black">📑 DETAIL PDF</span>
              <span>— विस्तृत तकनीकी कोटेशन (10-Page Technical Proposal)</span>
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-black border border-amber-400/40">
              User PDF Format
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Cover Letter • CAD Elevations • Computed Values • Profiles &amp; Accessories • Quote Total • Terms &amp; Pre-requisites
          </p>
        </div>

        {/* Center: Switch Data Mode */}
        <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 gap-1">
          <button
            type="button"
            onClick={() => setDataMode('sample')}
            className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              dataMode === 'sample'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
            title="Load the 11 windows (W1..W11) from the user's PDF report"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>PDF 11 Windows Sample (SEC-5 P-14)</span>
          </button>
          <button
            type="button"
            onClick={() => setDataMode('current')}
            className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              dataMode === 'current'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
            title="Use current customer project windows"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Current Project ({designs.length} Windows)</span>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {/* Edit Toggle */}
          <button
            type="button"
            onClick={() => setIsEditMode(!isEditMode)}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
              isEditMode
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white font-black'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            {isEditMode ? <Check className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            <span>{isEditMode ? 'Editing ON' : 'Edit Mode'}</span>
          </button>

          {/* Print / Save PDF Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer ring-2 ring-emerald-400/40"
            title="प्रिंट करें या PDF के रूप में सेव करें (Multi-Page A4 Print / PDF)"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF (प्रिंट)</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* MULTI-PAGE PRINTABLE CONTAINER (A4 FORMAT EXACT MATCH) */}
      {/* ------------------------------------------------------------- */}
      <div className="w-full flex flex-col items-center gap-8 py-4 bg-slate-200 p-2 sm:p-6 rounded-2xl border border-slate-300 overflow-x-auto">
        {/* Style tag for clean multi-page A4 printing */}
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            body {
              background: #ffffff !important;
              color: #000000 !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .no-print {
              display: none !important;
            }
            .eva-page {
              width: 210mm !important;
              min-height: 297mm !important;
              height: 297mm !important;
              padding: 12mm 15mm !important;
              margin: 0 !important;
              box-shadow: none !important;
              border: none !important;
              page-break-after: always !important;
              page-break-inside: avoid !important;
              box-sizing: border-box !important;
              overflow: hidden !important;
            }
          }
          .eva-page {
            width: 794px;
            min-height: 1123px;
            box-sizing: border-box;
            background: #ffffff;
            color: #000000;
            font-family: Arial, sans-serif;
          }
        `}} />

        {/* ============================================================= */}
        {/* PAGE 1: PROPOSAL COVER LETTER */}
        {/* ============================================================= */}
        <div className="eva-page relative p-10 shadow-2xl rounded-sm flex flex-col justify-between border border-slate-300">
          <div>
            {/* Header: Company Details (Top Right) */}
            <div className="flex flex-col items-end text-right text-[11px] leading-[15px] font-sans">
              <div className="text-sm font-bold text-black">{companyName}</div>
              <div>{addressLine1}</div>
              <div>{addressLine2}</div>
              <div>Contact No. : {phone}</div>
              <div>Email : {email}</div>
              {website && <div>Website : {website}</div>}
              <div className="font-semibold">GSTIN : {gstin}</div>
            </div>

            {/* Horizontal Line */}
            <div className="w-full h-px bg-black my-4" />

            {/* Sub-header Bar: Quote No. / Project / Date */}
            <div className="w-full text-right text-[10px] font-semibold text-black mb-8">
              Quote No. : {quoteNo} / Project : {projectRef} / Date : {quoteDate}
            </div>

            {/* Addressed To */}
            <div className="space-y-1 mb-8">
              <div className="text-xs font-bold text-black">To</div>
              <div className="text-sm font-bold text-black">{clientName}</div>
            </div>

            {/* Letter Body */}
            <div className="space-y-4 text-xs leading-[19px] text-black">
              <p>Dear Customer,</p>
              <p>We are delighted that you are considering our range of Windows and Doors for your premises.</p>
              <p>
                It has gained rapid acceptance across all cities of India for the overwhelming advantages of better
                protection from noise, heat, rain, dust and pollution.
              </p>
              <p>
                In drawing this proposal, it has been our endeavor to suggest designs which would enhance your comfort
                and aesthetics from inside and improve the facade of the building.
              </p>
              <p>
                It has a well-established service network to deliver seamless service at your doorstep. Our offer
                comprises of the following in enclosure for your kind perusal:
              </p>
              <div className="pl-6 space-y-1">
                <div>a. Window design, specification and value</div>
                <div>b. Terms and Conditions</div>
              </div>
              <p className="pt-2">We now look forward to be of service to you.</p>
            </div>

            {/* Signoff */}
            <div className="mt-10 space-y-12">
              <div className="text-xs font-bold text-black">For {companyName},</div>
              <div className="text-xs font-bold text-black border-t border-dashed border-slate-400 pt-2 inline-block">
                Authorized Signatory
              </div>
            </div>
          </div>

          {/* Page 1 Footer */}
          <div className="w-full pt-4 border-t border-slate-200 flex items-center justify-between text-[10px] font-bold text-slate-800">
            <span>1 of {totalPages}</span>
            <span>powered by EvA WinOptimize Software</span>
          </div>
        </div>

        {/* ============================================================= */}
        {/* PAGES 2 to N-1: ITEMIZED WINDOW SPECIFICATION CARDS */}
        {/* ============================================================= */}
        {windowPages.map((pageItems, pageIdx) => {
          const currentPageNum = 2 + pageIdx;
          const isPenultimatePage = pageIdx === windowPages.length - 1;

          return (
            <div
              key={pageIdx}
              className="eva-page relative p-8 shadow-2xl rounded-sm flex flex-col justify-between border border-slate-300"
            >
              <div>
                {/* Header: Company Details (Top Right) */}
                <div className="flex flex-col items-end text-right text-[10px] leading-[14px] font-sans">
                  <div className="text-xs font-bold text-black">{companyName}</div>
                  <div>{addressLine1}</div>
                  <div>{addressLine2}</div>
                  <div>Contact No. : {phone}</div>
                  <div>Email : {email}</div>
                  <div className="font-semibold">GSTIN : {gstin}</div>
                </div>

                {/* Horizontal Line */}
                <div className="w-full h-px bg-black my-2" />

                {/* Sub-header Bar: Quote No. / Project / Date */}
                <div className="w-full text-right text-[9.5px] font-semibold text-black mb-3">
                  Quote No. : {quoteNo} / Project : {projectRef} / Date : {quoteDate}
                </div>

                {/* Windows Container */}
                <div className="space-y-4">
                  {pageItems.map((item, itIdx) => {
                    const w = item.width || 1000;
                    const h = item.height || 1000;
                    const qty = item.quantity || 1;
                    const sqFt = Number(((w * h * qty) / 92903.04).toFixed(3));
                    const unitPrice = item.unitPrice || Math.round(sqFt * 550);
                    const totalPrice = unitPrice * qty;
                    const ratePerSqFt = sqFt > 0 ? Number((unitPrice / sqFt).toFixed(2)) : 500;
                    const estimatedKg = Number(((w * h * 0.00003) * 1.25).toFixed(2)) || 35.5;

                    let frames = item.projectData?.frames && item.projectData.frames.length > 0
                      ? item.projectData.frames
                      : [{
                          id: `f-${item.id}`,
                          name: item.tag,
                          x: 0,
                          y: 0,
                          width: w,
                          height: h,
                          frameProfileWidth: 60,
                          mullionProfileWidth: 60,
                          sashProfileWidth: 60,
                          color: 'white',
                          mullions: [],
                          pockets: [],
                        }];
                    let couplings = item.projectData?.couplings || [];

                    const isW1 = item.tag === 'W1' || item.id?.toLowerCase().includes('w1');
                    if (isW1 && frames.length < 3) {
                      const fb = createFallbackCombinationWindow();
                      frames = fb.frames;
                      couplings = fb.couplings;
                    }

                    // Has fan cutout check
                    const hasFan = frames.some((f) => (f.pockets || []).some((p) => p.sashType === 'fan_provision' || p.hasFanCutout));

                    return (
                      <div key={item.id || itIdx} className="w-full border border-black text-[10px] leading-tight">
                        {/* Table Top Header: Code, Size, Name, Profile System, Location, Glass */}
                        <div className="grid grid-cols-12 border-b border-black divide-x divide-black bg-slate-50/60">
                          <div className="col-span-2 p-1 font-bold">Code :</div>
                          <div className="col-span-3 p-1 font-mono font-bold">{item.tag}</div>
                          <div className="col-span-2 p-1 font-bold">Size :</div>
                          <div className="col-span-5 p-1 font-mono font-semibold">
                            W = {w}.00; H = {h}.00
                          </div>
                        </div>

                        <div className="grid grid-cols-12 border-b border-black divide-x divide-black">
                          <div className="col-span-2 p-1 font-bold">Name :</div>
                          <div className="col-span-3 p-1 font-bold">{item.tag}</div>
                          <div className="col-span-2 p-1 font-bold">Profile System :</div>
                          <div className="col-span-5 p-1 uppercase text-[9px] font-semibold">
                            {item.seriesName || 'DURON 60MM CASEMENT SERIES , DURON 60MM SLIDING SERIES'}
                          </div>
                        </div>

                        <div className="grid grid-cols-12 border-b border-black divide-x divide-black">
                          <div className="col-span-2 p-1 font-bold">Location :</div>
                          <div className="col-span-3 p-1">{item.location || '-'}</div>
                          <div className="col-span-2 p-1 font-bold">Glass :</div>
                          <div className="col-span-5 p-1 uppercase text-[9px] font-semibold">
                            {item.glassName || '(1,2,3,4) 6 MM CLEAR TOUGHNED GLASS'}
                          </div>
                        </div>

                        {/* Main Body Split: Left (CAD Elevation) | Right (Computed Values & Hardware) */}
                        <div className="grid grid-cols-12 divide-x divide-black">
                          {/* Left Column: CAD Drawing (Col Span 5) */}
                          <div className="col-span-5 p-2 flex flex-col items-center justify-between bg-white min-h-[190px]">
                            <div className="w-full flex-1 flex items-center justify-center">
                              <CadElevationDrawing
                                frames={frames}
                                couplings={couplings}
                                width="100%"
                                height={165}
                                showDimensions={true}
                                showLabels={true}
                                showHandles={true}
                                showArrows={true}
                                excelLegibilityMode={true}
                              />
                            </div>
                            <div className="w-full text-center text-[9px] font-bold text-slate-800 pt-1 border-t border-slate-200 mt-1">
                              View From Inside
                            </div>
                          </div>

                          {/* Right Column: Computed Values & Specs (Col Span 7) */}
                          <div className="col-span-7 flex flex-col divide-y divide-black">
                            {/* Computed Values Header & Table */}
                            <div>
                              <div className="bg-[#D9E1F2] px-2 py-0.5 font-bold text-[9px] text-black">
                                Computed Values
                              </div>
                              <table className="w-full border-collapse text-[9px]">
                                <tbody>
                                  <tr className="border-b border-slate-300">
                                    <td className="p-1 border-r border-slate-300 w-1/2">Sq.Ft. per window</td>
                                    <td className="p-1 text-right font-mono font-semibold">{sqFt} Sq.Ft.</td>
                                  </tr>
                                  <tr className="border-b border-slate-300">
                                    <td className="p-1 border-r border-slate-300">Value per Sq.Ft.</td>
                                    <td className="p-1 text-right font-mono font-semibold">{fmt(ratePerSqFt)} INR</td>
                                  </tr>
                                  <tr className="border-b border-slate-300">
                                    <td className="p-1 border-r border-slate-300">Unit Price</td>
                                    <td className="p-1 text-right font-mono font-semibold">{fmt(unitPrice)} INR</td>
                                  </tr>
                                  <tr className="border-b border-slate-300">
                                    <td className="p-1 border-r border-slate-300">Quantity</td>
                                    <td className="p-1 text-right font-mono font-semibold">{qty} Pcs</td>
                                  </tr>
                                  <tr className="border-b border-slate-300">
                                    <td className="p-1 border-r border-slate-300 font-bold">Value</td>
                                    <td className="p-1 text-right font-mono font-bold">{fmt(totalPrice)} INR</td>
                                  </tr>
                                  <tr>
                                    <td className="p-1 border-r border-slate-300">Weight</td>
                                    <td className="p-1 text-right font-mono">{estimatedKg} KG</td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>

                            {/* Two Sub-Columns: Profile (Left) | Accessories (Right) */}
                            <div className="grid grid-cols-2 divide-x divide-black text-[8px] leading-[11px]">
                              {/* Sub-Col 1: Profile */}
                              <div className="p-1 space-y-0.5">
                                <div className="font-bold text-[8.5px] bg-slate-100 px-1 py-0.2">Profile</div>
                                <div><strong>Profile Color :</strong> WHITE</div>
                                <div><strong>MeshType :</strong> {hasFan ? 'No' : '(5) SS FLYMESH'}</div>
                                <div className="pt-0.5 text-slate-700 space-y-0.5 font-mono text-[7.5px]">
                                  {!hasFan && <div>Flymesh Sash : Sld Sash 42mm X 57mm</div>}
                                  {!hasFan && <div>Flymesh Sash Ri : Ri-Tp2-15mm X 29mm-1.5mm</div>}
                                  <div>Outer : Cmt Outer {hasFan ? '42mm X 36mm' : '60mm X 58mm'}</div>
                                  <div>Outer Ri : Ri-28mm X 20mm-1.5mm</div>
                                  {!hasFan && <div>Sliding Sash : Sld Sash 42mm X 57mm</div>}
                                  {!hasFan && <div>Track : Sld 3 Track 60mm X 112mm</div>}
                                  {frames.length > 1 && <div>Coupler : T Joint Coupler 18mm X 12mm</div>}
                                </div>
                              </div>

                              {/* Sub-Col 2: Accessories */}
                              <div className="p-1 space-y-0.5">
                                <div className="font-bold text-[8.5px] bg-slate-100 px-1 py-0.2">Accessories</div>
                                <div><strong>Locking :</strong> {hasFan ? '-' : 'Multi-point'}</div>
                                <div><strong>Handle color :</strong> WHITE</div>
                                <div className="pt-0.5 text-slate-700 space-y-0.5 font-mono text-[7.5px]">
                                  {!hasFan && <div>Roller : Single Wheel With Groove</div>}
                                  {!hasFan && <div>Roller : Single Wheel Without Groove</div>}
                                  {!hasFan && <div>Handle Type : S1-Espag Handle With Key</div>}
                                  {!hasFan && <div>Lockable Espag : S1-Sld 7.5mm Bs Espag</div>}
                                  {!hasFan && <div>Flymesh Handle : Ms3-Espag Handle</div>}
                                  {hasFan && <div>Exhaust Fan Cutout Provision 200mm</div>}
                                </div>
                              </div>
                            </div>

                            {/* Remarks */}
                            <div className="p-1 text-[8px] bg-slate-50/50">
                              <strong>Remarks :</strong> {itemRemarks[item.id] || '-'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* If penultimate page (last page of windows), embed Quote Total Table */}
                {isPenultimatePage && (
                  <div className="mt-4 border border-black text-[10px]">
                    <div className="bg-[#D9E1F2] px-3 py-1 font-bold text-black border-b border-black">
                      Quote Total
                    </div>
                    <table className="w-full border-collapse font-sans text-[10px]">
                      <tbody>
                        <tr className="border-b border-black">
                          <td className="p-1.5 font-bold border-r border-black w-2/3">No. of Components</td>
                          <td className="p-1.5 text-right font-mono font-bold">{totals.totalQty} Pcs</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 font-bold border-r border-black">Total Area</td>
                          <td className="p-1.5 text-right font-mono font-bold">{totals.totalAreaSqFt} Sq.Ft.</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 font-bold border-r border-black">Basic Value</td>
                          <td className="p-1.5 text-right font-mono font-bold">{fmt(totals.basicVal)} INR</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 font-bold border-r border-black">Sub Total</td>
                          <td className="p-1.5 text-right font-mono font-bold">{fmt(totals.subTotal)} INR</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 border-r border-black">Transportation Cost</td>
                          <td className="p-1.5 text-right font-mono">{fmt(transportCost)} INR</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 border-r border-black">Loading And Unloading</td>
                          <td className="p-1.5 text-right font-mono">{fmt(loadingCost)} INR</td>
                        </tr>
                        <tr className="border-b border-black bg-slate-50">
                          <td className="p-1.5 font-bold border-r border-black">Total Project Cost</td>
                          <td className="p-1.5 text-right font-mono font-bold">{fmt(totals.projectCost)} INR</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 border-r border-black">Gst @{gstRate}%</td>
                          <td className="p-1.5 text-right font-mono">{fmt(totals.gstVal)} INR</td>
                        </tr>
                        <tr className="border-b border-black bg-[#FCE4D6]">
                          <td className="p-1.5 font-black border-r border-black">Grand Total</td>
                          <td className="p-1.5 text-right font-mono font-black">{fmt(totals.grandTotal)} INR</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="p-1.5 border-r border-black">Average Price per Sq.Ft. without GST</td>
                          <td className="p-1.5 text-right font-mono">{totals.avgRateWithoutGst} INR</td>
                        </tr>
                        <tr>
                          <td className="p-1.5 border-r border-black font-semibold">Average Price per Sq.Ft.</td>
                          <td className="p-1.5 text-right font-mono font-semibold">{totals.avgRateWithGst} INR</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Page Footer */}
              <div className="w-full pt-3 border-t border-slate-200 flex items-center justify-between text-[9px] font-bold text-slate-800">
                <span>{currentPageNum} of {totalPages}</span>
                <span>powered by EvA WinOptimize Software</span>
              </div>
            </div>
          );
        })}

        {/* ============================================================= */}
        {/* FINAL PAGE: TERMS & CONDITIONS + PRE-REQUISITES + SIGNATURES */}
        {/* ============================================================= */}
        <div className="eva-page relative p-8 shadow-2xl rounded-sm flex flex-col justify-between border border-slate-300">
          <div>
            {/* Header: Company Details (Top Right) */}
            <div className="flex flex-col items-end text-right text-[10px] leading-[14px] font-sans">
              <div className="text-xs font-bold text-black">{companyName}</div>
              <div>{addressLine1}</div>
              <div>{addressLine2}</div>
              <div>Contact No. : {phone}</div>
              <div>Email : {email}</div>
              <div className="font-semibold">GSTIN : {gstin}</div>
            </div>

            {/* Horizontal Line */}
            <div className="w-full h-px bg-black my-2" />

            {/* Sub-header Bar: Quote No. / Project / Date */}
            <div className="w-full text-right text-[9.5px] font-semibold text-black mb-3">
              Quote No. : {quoteNo} / Project : {projectRef} / Date : {quoteDate}
            </div>

            {/* Terms & Conditions Section */}
            <div className="space-y-1.5 text-[9.5px] leading-[14px] text-black">
              <div className="font-bold underline text-xs pb-0.5">Terms and Conditions:-</div>

              <div className="pl-3 space-y-1">
                <div>
                  <strong>1. Payments terms: -</strong>
                  <div className="pl-4">a. 100% Advance along with order, if it is less than INR 100000.</div>
                  <div className="pl-4">b. 50% advance along with order, 50% before delivery, if it is more than INR 100000.</div>
                </div>

                <div>2. Validation of quote 30 days, total execution of project should be completed latest by 3-months.</div>
                <div>3. P.O &amp; Payments should made in the name of <strong>{companyName}</strong>.</div>

                {/* Bank Details Sub-Box */}
                <div className="my-1.5 p-2 border border-black bg-slate-50 w-full max-w-md">
                  <div className="font-bold text-[10px] mb-1">Bank Details :</div>
                  <div className="grid grid-cols-12 text-[9px]">
                    <span className="col-span-4 font-semibold">Account Name</span>
                    <span className="col-span-8">: {bankAccountName}</span>
                    <span className="col-span-4 font-semibold">Bank Name</span>
                    <span className="col-span-8">: {bankName}</span>
                    <span className="col-span-4 font-semibold">Account No.</span>
                    <span className="col-span-8 font-mono">: {bankAccountNo}</span>
                    <span className="col-span-4 font-semibold">IFSC Code</span>
                    <span className="col-span-8 font-mono">: {bankIfsc}</span>
                    <span className="col-span-4 font-semibold">Branch</span>
                    <span className="col-span-8">: {bankBranch}</span>
                  </div>
                </div>

                <div>
                  4. The prices are based on the sizes provided by the customer. The prices are valid for variation in sizes
                  up to +/- 30mm per window provided the design and style of product remains unchanged. The customer will be
                  charged on pro-rate basis for difference between the actual sizes and given sizes, if any, beyond the above
                  variation.
                </div>
                <div>5. After handovering the windows, cleaning not our scope.</div>
                <div>
                  6. Windows security tape should be remove while installing windows freely, After installation security tape
                  will be removed by us that should be chargeable per window INR 100.
                </div>
                <div>7. If any other commitments given by our sales team, before placing order please call us . Cell : {phone}</div>
                <div>8. After handovering windows, If any service require related to windows &amp; doors , that should be chargeable. Per visit - INR 350.</div>
                <div>9. Material unloading &amp; storage should be your scope.</div>
                <div>10. All disputes shall be subject jurisdiction only.</div>
              </div>

              {/* Pre-Requisites for installation of Windows */}
              <div className="pt-2">
                <div className="font-bold underline text-xs pb-0.5">Pre-Requisites for installation of Windows:-</div>
                <div className="pl-3 space-y-0.5 text-[9px] leading-[13px]">
                  <div>1. Walls should be plastered from inside and outside, with inside POP complete.</div>
                  <div>2. All jams, sills and soffits should be plastered.</div>
                  <div>3. Flooring (where doors have to be installed) should be complete.</div>
                  <div>4. Aperture should be smooth.</div>
                  <div>5. Base and top of window should be water leveled and sides should be in vertical plump.</div>
                  <div>6. Sill width should be more than the window width.</div>
                  <div>7. Opening should be accessible from inside for installation.</div>
                  <div>
                    8. Grills: Adequate care should be taken if grills have to be installed.
                    <div className="pl-4">a. For Horizontal slider Window: Grill should be provided on the outer face of slider before the installation of the window.</div>
                    <div className="pl-4">b. For Casement windows: Screw type grill is recommended after installation of casement window.</div>
                  </div>
                  <div>9. Installation should happen before the last coat of paint. At least one coat of paint should be done before installation begins.</div>
                  <div>10. Scaffoldings/ bracing should not interrupt the window openings where openings where windows are supposed to be installed.</div>
                </div>
              </div>

              {/* Acceptance Declaration */}
              <div className="pt-3 text-[9.5px] italic font-semibold text-slate-800">
                I hereby accept the estimate as per above mentioned price and specifications. I have read and understood the terms &amp; conditions and agree to them.
              </div>

              {/* Dual Signatures */}
              <div className="pt-8 flex items-center justify-between font-bold text-[10px] text-black">
                <div className="border-t border-black pt-1 w-48 text-center">Authorized Signatory</div>
                <div className="border-t border-black pt-1 w-48 text-center">Signature of Customer</div>
              </div>
            </div>
          </div>

          {/* Page 10 Footer */}
          <div className="w-full pt-3 border-t border-slate-200 flex items-center justify-between text-[9px] font-bold text-slate-800">
            <span>{totalPages} of {totalPages}</span>
            <span>powered by EvA WinOptimize Software</span>
          </div>
        </div>
      </div>
    </div>
  );
};
