import React, { useState, useEffect, useRef } from 'react';
import { CustomerRecord, CustomerDesignCardItem } from '../types/erp';
import { UPVCFrame, UPVCProject, CouplingConnection } from '../types/upvc';
import { recalculateFramePockets, calculateAssemblyBounds } from '../utils/upvcCalculations';
import { getCustomerDesigns } from '../utils/customerStorage';
import { CadElevationDrawing, renderCadElevationSvgString } from './CadElevationDrawing';
import {
  downloadQuotationPdf,
  printQuotationSheet,
  downloadQuotationPdfViaPython,
  downloadExactSheetAsPdf,
  generateExactSheetPdfBlob,
  type ExactPdfBlobResult,
  generateShriBalajiVectorPdf,
  type ShriBalajiVectorPayload,
  svgElementToPngDataUrl,
  svgToHighResDataUrl,
  PythonQuotationPayload,
  downloadExactExcelMatchingPdf,
} from '../utils/exportUtils';
import { NewPdfPreviewModal } from './NewPdfPreviewModal';
import {
  Download,
  Printer,
  Edit3,
  Check,
  Plus,
  Trash2,
  RotateCcw,
  Upload,
  FileSpreadsheet,
  Sliders,
  Layout,
  Eye,
  Image as ImageIcon,
  CheckCircle2,
  X,
  Copy,
  Sparkles,
  FileText,
  RefreshCw,
  Settings,
  Building2,
  CreditCard,
  ShieldCheck,
  Save,
} from 'lucide-react';
import {
  downloadImageStyleQuotationExcel,
  getSavedElevationSheetExcelColWidths,
  ElevationSheetColumnWidths,
} from '../utils/excelExportUtils';
import { ExcelColumnSettingsModal } from './ExcelColumnSettingsModal';

export interface ShriBalajiQuotationReportProps {
  customer?: CustomerRecord | { id: string; name?: string; phone?: string; brand?: string; siteAddress?: string };
  designs?: CustomerDesignCardItem[];
  defaultQuoteNo?: string;
  onClose?: () => void;
}

const EvaTechnicalQuotationReport = React.lazy(() =>
  import('./EvaTechnicalQuotationReport').then((m) => ({ default: m.EvaTechnicalQuotationReport }))
);

export interface QuotationItemRow {
  id: string;
  sNo: number | string;
  designName: string;
  glass: string;
  width: number;
  height: number;
  sqFt: number;
  projectData?: UPVCProject;
  frame?: UPVCFrame;
  frames?: UPVCFrame[];
  couplings?: CouplingConnection[];
}

export interface LogoSlotItem {
  id: string;
  name: string;
  url: string;
  isDefault?: boolean;
}

const DEFAULT_TERMS: string[] = [
  '1. Shri Balaji Traders shall not be responsible for any kind of breakage of glass after installation.',
  "2. Shri Balaji Traders shall not be responsible for the safety or security of the goods once delivered at the customer's site.",
  '3. Cleaning of window frames and glass is not included in our scope of work.',
  '4. The customer shall provide the required electricity free of cost for installation.',
  '5. The protective film should be removed immediately after installation. If the customer chooses to retain the protective film after installation, Shri Balaji Traders shall not be responsible for its removal or for any marks, stains, or damage caused due to delayed removal.',
  '6. This quotation/offer shall remain valid for 30 (Thirty) days from the date of issue.',
  '7. Cancellation of the order shall be accepted only before the commencement of production and shall be subject to written approval by Shri Balaji Traders.',
  '8. In case of cancellation, any amount paid by the customer shall be refunded after deducting 5% of the total order value towards order processing and administrative charges.',
  '9. Once production has commenced or the goods are ready for dispatch/delivery, the customer shall be liable to pay the full order value and the order cannot be cancelled.',
  '10. Any typographical, clerical, calculation, or human error in the quotation, price, quantity, specifications, taxes, or total amount shall be subject to correction before the final invoice, and the customer agrees to pay the corrected amount.',
  "11. Delivery timelines are approximate and may vary due to manufacturing schedules, transportation delays, weather conditions, or any other circumstances beyond the company's control.",
  '12. Any damage caused due to misuse, improper handling, structural movement, civil work, alteration, natural calamities, or third-party interference shall not be covered under warranty.',
];

export const MASTER_SHOP_DETAILS_KEY = 'upvc_master_shri_balaji_details';

export interface MasterShopBankTerms {
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  phone: string;
  gstin: string;
  bankAccountName: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankBranch: string;
  terms: string[];
  paymentTerms: string;
  warrantyText: string;
}

export const DEFAULT_SHOP_BANK_TERMS: MasterShopBankTerms = {
  companyName: 'SHRI BALAJI TRADERS',
  addressLine1: 'GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,',
  addressLine2: 'UTTAM NAGAR, NEW DELHI - 110059',
  phone: 'MB.:9212244464,',
  gstin: '07BGOPS6824B2Z5',
  bankAccountName: 'Shri Balaji Traders',
  bankName: 'HDFC BANK',
  bankAccountNo: '50200105544401',
  bankIfsc: 'HDFC0004334',
  bankBranch: 'RAJAPURI',
  terms: DEFAULT_TERMS,
  paymentTerms: '50% Advance After Deliver 40% Complete workout 10%',
  warrantyText: 'Hardware 5 year Profile 20 Years',
};

export function getMasterShopBankTerms(): MasterShopBankTerms {
  try {
    const raw = localStorage.getItem(MASTER_SHOP_DETAILS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SHOP_BANK_TERMS,
        ...parsed,
        terms: Array.isArray(parsed.terms) && parsed.terms.length > 0 ? parsed.terms : DEFAULT_SHOP_BANK_TERMS.terms,
      };
    }
  } catch (e) {}
  return DEFAULT_SHOP_BANK_TERMS;
}

const INITIAL_LOGO_SLOTS: LogoSlotItem[] = [
  {
    id: 'slot-1',
    name: 'श्री बालाजी ट्रेडर्स (Shree Balaji Duron)',
    url: '/logo_shree_balaji_duron_679x286.svg',
    isDefault: true,
  },
  {
    id: 'slot-2',
    name: 'लोगो 2 (Logo Slot 2)',
    url: '',
  },
  {
    id: 'slot-3',
    name: 'लोगो 3 (Logo Slot 3)',
    url: '',
  },
  {
    id: 'slot-4',
    name: 'लोगो 4 (Logo Slot 4)',
    url: '',
  },
];

/**
 * Converts any image URL, Data URL or SVG to clean PNG base64 for embedding in Excel/PDF
 */
async function rasterizeImageToPngBase64(imageUrl: string, targetWidth = 679, targetHeight = 286): Promise<string> {
  const targetUrl = imageUrl.includes('logo_shree_balaji_duron_679x286.png')
    ? '/logo_shree_balaji_duron_679x286.svg'
    : imageUrl;

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(''), 3500);

      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetWidth, targetHeight);
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            const dataUrl = canvas.toDataURL('image/png');
            resolve(dataUrl.split(',')[1] || '');
            return;
          }
        } catch {
          // ignore
        }
        resolve('');
      };

      img.onerror = () => {
        clearTimeout(timer);
        // Fallback to fetch if direct Image fails
        fetch(targetUrl)
          .then((r) => r.blob())
          .then(async (blob) => {
            if (blob.type.includes('svg') || targetUrl.endsWith('.svg')) {
              const text = await blob.text();
              const res = await svgToHighResDataUrl(text, 2.5);
              if (res?.dataUrl) {
                resolve(res.dataUrl.split(',')[1] || '');
                return;
              }
            }
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = reader.result as string;
              resolve(res.split(',')[1] || '');
            };
            reader.readAsDataURL(blob);
          })
          .catch(() => resolve(''));
      };

      img.src = targetUrl;
    } catch {
      resolve('');
    }
  });
}

/**
 * Creates realistic 3-frame coupled combination window (Fixed Left + 3T Slider + Fixed Right)
 * matching W1 - Rajmal Yadav drawing (2065mm x 1597mm)
 */
export function createFallbackCombinationWindow(): {
  frames: UPVCFrame[];
  couplings: CouplingConnection[];
  width: number;
  height: number;
} {
  const totalW = 2065;
  const totalH = 1597;
  const f1W = 305;
  const f2W = 1451;
  const f3W = 305;
  const gap = 2;

  const f1: UPVCFrame = {
    id: 'fb-w1-f1',
    name: 'F1 (Fixed Left)',
    x: 0,
    y: 0,
    width: f1W,
    height: totalH,
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    series: 'casement_60',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  f1.pockets = recalculateFramePockets(f1).map((pkt) => ({
    ...pkt,
    sashType: 'fixed',
    glassType: 'clear_6mm',
  }));

  const f2: UPVCFrame = {
    id: 'fb-w1-f2',
    name: 'F2 (3-Track Slider)',
    x: f1W + gap,
    y: 0,
    width: f2W,
    height: totalH,
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    series: 'sliding_88',
    mullions: [
      { id: 'fb-w1-mul-1', orientation: 'vertical', position: Math.round(f2W / 3) },
      { id: 'fb-w1-mul-2', orientation: 'vertical', position: Math.round((f2W * 2) / 3) },
    ],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  f2.pockets = recalculateFramePockets(f2).map((pkt, idx) => ({
    ...pkt,
    sashType: idx === 0 ? 'slider_arrow_right' : idx === 1 ? 'slider_arrow_left' : 'slider_arrow_left',
    hasMesh: idx === 2,
    glassType: 'clear_6mm',
  }));

  const f3: UPVCFrame = {
    id: 'fb-w1-f3',
    name: 'F3 (Fixed Right)',
    x: f1W + gap + f2W + gap,
    y: 0,
    width: f3W,
    height: totalH,
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    series: 'casement_60',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  f3.pockets = recalculateFramePockets(f3).map((pkt) => ({
    ...pkt,
    sashType: 'fixed',
    glassType: 'clear_6mm',
  }));

  const couplings: CouplingConnection[] = [
    {
      id: 'fb-w1-coup-1',
      sourceFrameId: f1.id,
      targetFrameId: f2.id,
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap,
      couplerWidth: gap,
      alignment: 'top',
    },
    {
      id: 'fb-w1-coup-2',
      sourceFrameId: f2.id,
      targetFrameId: f3.id,
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap,
      couplerWidth: gap,
      alignment: 'top',
    },
  ];

  return {
    frames: [f1, f2, f3],
    couplings,
    width: totalW,
    height: totalH,
  };
}

/**
 * Creates default 3-track sliding window frame if designs are empty
 */
function createFallbackWindow(width: number, height: number, refTag: string): UPVCFrame {
  const f: UPVCFrame = {
    id: `fb-frame-${refTag.toLowerCase()}`,
    name: refTag,
    width,
    height,
    x: 0,
    y: 0,
    series: 'sliding_88',
    frameProfileWidth: 45,
    mullionProfileWidth: 4,
    sashProfileWidth: 50,
    color: 'white',
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
    mullions: [
      {
        id: `m-v-${refTag}`,
        orientation: 'vertical',
        position: Math.round(width / 2),
        width: 4,
      },
    ],
    pockets: [],
  };
  f.pockets = recalculateFramePockets(f);
  if (f.pockets[0]) {
    f.pockets[0].sashType = 'slider_arrow_right';
    f.pockets[0].customLabel = 'S1';
    f.pockets[0].glassType = 'clear_6mm';
  }
  if (f.pockets[1]) {
    f.pockets[1].sashType = 'slider_arrow_left';
    f.pockets[1].customLabel = 'S2';
    f.pockets[1].hasMesh = true;
    f.pockets[1].glassType = 'clear_6mm';
  }
  return f;
}

export const ShriBalajiQuotationReport: React.FC<ShriBalajiQuotationReportProps> = ({
  customer,
  designs = [],
  defaultQuoteNo = '001',
}) => {
  const customerId = customer?.id || 'default';
  const storageKey = `upvc_balaji_quote_${customerId}`;
  const logoStorageKey = 'upvc_saved_quotation_logos_v2';

  const masterDefaults = getMasterShopBankTerms();

  // Company details initialized from permanent master defaults
  const [companyName, setCompanyName] = useState(() => masterDefaults.companyName);
  const [addressLine1, setAddressLine1] = useState(() => masterDefaults.addressLine1);
  const [addressLine2, setAddressLine2] = useState(() => masterDefaults.addressLine2);
  const [phone, setPhone] = useState(() => masterDefaults.phone);
  const [gstin, setGstin] = useState(() => masterDefaults.gstin);

  // 4 LOGO SLOTS SYSTEM (3-4 Logo Save Option)
  const [logoSlots, setLogoSlots] = useState<LogoSlotItem[]>(() => {
    try {
      const saved = localStorage.getItem(logoStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 4) {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
    return INITIAL_LOGO_SLOTS;
  });

  const [activeLogoSlotId, setActiveLogoSlotId] = useState<string>('slot-1');
  const [showLogoManagerModal, setShowLogoManagerModal] = useState<boolean>(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);

  // Active logo determination
  const activeLogo = logoSlots.find((s) => s.id === activeLogoSlotId) || logoSlots[0];
  const currentLogoUrl = (activeLogo?.url && !activeLogo.url.endsWith('logo_shree_balaji_duron_679x286.png'))
    ? activeLogo.url
    : '/logo_shree_balaji_duron_679x286.svg';

  // Metadata
  const [quoteNo, setQuoteNo] = useState(defaultQuoteNo);
  const [quoteDate, setQuoteDate] = useState(() => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  });

  // PDF File Name
  const [pdfFileName, setPdfFileName] = useState(() => {
    const custClean = (customer?.name || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `Quotation_${defaultQuoteNo}_${custClean}`;
  });

  // View Mode: 'excel_100' (Exact 100% 1px=1px Pixel Replica, 640px) vs 'responsive'
  const [viewMode, setViewMode] = useState<'excel_100' | 'responsive'>('excel_100');

  // Edit Mode toggle
  const [isEditMode, setIsEditMode] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Toggle for Commercial / Price Summary
  const [showCommercialSummary, setShowCommercialSummary] = useState<boolean>(true);

  // Column Dimensions (px):
  // Col A = 42px (5.3 in Excel)
  // Col B = 301px (42.5 in Excel)
  // Col C = 102px (13.5 in Excel — INCREASED WIDTH FOR DESIGN NAME AS REQUESTED!)
  // Col D = 95px (12.9 in Excel)
  // Col E = 100px (13.6 in Excel)
  // Total Table Width (A to E) = 640px (42 + 301 + 102 + 95 + 100)
  // Item Row Height = 240px (180 pt)
  const colWidthA = 42;
  const colWidthB = 301;
  const colWidthC = 102; // Increased from 82px to 102px for more breathing room in PDF & Table
  const colWidthD = 95;
  const colWidthE = 100;
  const totalTableWidth = colWidthA + colWidthB + colWidthC + colWidthD + colWidthE; // Exactly 640px
  const drawingHeight = 240;

  // Items table
  const [items, setItems] = useState<QuotationItemRow[]>(() => {
    let effectiveDesigns = designs;
    if (!effectiveDesigns || effectiveDesigns.length === 0) {
      try {
        const raw = customer?.id ? localStorage.getItem(`upvc_cust_designs_${customer.id}`) : null;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            effectiveDesigns = parsed;
          }
        }
      } catch (e) {}
    }

    if (!effectiveDesigns || effectiveDesigns.length === 0) {
      try {
        const targetCust = customer || { id: 'CUST-001', name: 'Rajmal Yadav' };
        const list = getCustomerDesigns(targetCust);
        if (Array.isArray(list) && list.length > 0) {
          effectiveDesigns = list;
        }
      } catch (e) {}
    }

    if (effectiveDesigns && effectiveDesigns.length > 0) {
      let listToMap = [...effectiveDesigns];
      const w1Idx = listToMap.findIndex((it) => it.tag === 'W1' || it.id?.toLowerCase().includes('w1'));
      if (w1Idx > 0) {
        const [w1Item] = listToMap.splice(w1Idx, 1);
        listToMap.unshift(w1Item);
      }

      return listToMap.map((d, idx) => {
        const isW1 = d.tag === 'W1' || d.id?.toLowerCase().includes('w1');
        let targetFrames = (d.projectData?.frames && d.projectData.frames.length > 0)
          ? d.projectData.frames
          : undefined;
        let targetCouplings = d.projectData?.couplings || [];

        // Ensure authentic W1 - Rajmal Yadav combination window (2065mm x 1597mm with 3 coupled frames)
        if (isW1 && (!targetFrames || targetFrames.length < 3)) {
          const fbW1 = createFallbackCombinationWindow();
          targetFrames = fbW1.frames;
          targetCouplings = fbW1.couplings;
        }

        const frame = targetFrames?.[0] || createFallbackWindow(d.width, d.height, d.tag || `W${idx + 1}`);

        let fWidth = d.width;
        let fHeight = d.height;
        if (targetFrames && targetFrames.length > 0) {
          const bounds = calculateAssemblyBounds(targetFrames);
          if (bounds.totalWidth > 0) fWidth = Math.round(bounds.totalWidth);
          if (bounds.totalHeight > 0) fHeight = Math.round(bounds.totalHeight);
        }

        const sqFt = Number(((fWidth * fHeight * (d.quantity || 1)) / 92903.04).toFixed(1));
        const isCoupled = Boolean(targetFrames && targetFrames.length > 1);
        const designName =
          d.designName ||
          (isCoupled
            ? '3 TRACK + FIXED'
            : d.type === 'combination_slider'
            ? '3 TRACK + FIXED'
            : d.seriesName?.includes('3-Track') || d.type?.includes('3-Track') || (frame.mullions && frame.mullions.length >= 2)
            ? '3 TRACK'
            : d.seriesName?.includes('2-Track') || d.type?.includes('2-Track')
            ? '2 TRACK'
            : d.type?.toUpperCase() || '3 TRACK');
        const glass =
          d.glassName ||
          (d.glassType?.toUpperCase().includes('DGU')
            ? 'DGU INSULATED GLASS'
            : '6 MM CLEAR TOUGHNED');

        return {
          id: d.id || `item-${idx + 1}`,
          sNo: idx + 1,
          designName,
          glass,
          width: fWidth,
          height: fHeight,
          sqFt,
          projectData: d.projectData,
          frame,
          frames: targetFrames,
          couplings: targetCouplings,
        };
      });
    }

    const fbW1 = createFallbackCombinationWindow();
    return [
      {
        id: 'balaji-item-1',
        sNo: 1,
        designName: '3 TRACK + FIXED',
        glass: '6 MM CLEAR TOUGHNED',
        width: fbW1.width,
        height: fbW1.height,
        sqFt: Number(((fbW1.width * fbW1.height) / 92903.04).toFixed(1)),
        frame: fbW1.frames[1],
        frames: fbW1.frames,
        couplings: fbW1.couplings,
      },
      {
        id: 'balaji-item-2',
        sNo: 2,
        designName: '3 TRACK',
        glass: '6 MM CLEAR TOUGHNED',
        width: 860,
        height: 1514,
        sqFt: 14.0,
        frame: createFallbackWindow(860, 1514, 'W2'),
      },
      {
        id: 'balaji-item-3',
        sNo: 3,
        designName: '3 TRACK',
        glass: '6 MM CLEAR TOUGHNED',
        width: 2061,
        height: 1495,
        sqFt: 33.2,
        frame: createFallbackWindow(2061, 1495, 'W3'),
      },
    ];
  });

  // Keep items synchronized when customer designs change or load
  useEffect(() => {
    let effectiveDesigns = designs;
    if (!effectiveDesigns || effectiveDesigns.length === 0) {
      try {
        const raw = customer?.id ? localStorage.getItem(`upvc_cust_designs_${customer.id}`) : null;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            effectiveDesigns = parsed;
          }
        }
      } catch (e) {}
    }

    if (!effectiveDesigns || effectiveDesigns.length === 0) {
      try {
        const targetCust = customer || { id: 'CUST-001', name: 'Rajmal Yadav' };
        const list = getCustomerDesigns(targetCust);
        if (Array.isArray(list) && list.length > 0) {
          effectiveDesigns = list;
        }
      } catch (e) {}
    }

    if (effectiveDesigns && effectiveDesigns.length > 0) {
      let listToMap = [...effectiveDesigns];
      const w1Idx = listToMap.findIndex((it) => it.tag === 'W1' || it.id?.toLowerCase().includes('w1'));
      if (w1Idx > 0) {
        const [w1Item] = listToMap.splice(w1Idx, 1);
        listToMap.unshift(w1Item);
      }

      setItems((prevItems) => {
        return listToMap.map((d, idx) => {
          const isW1 = d.tag === 'W1' || d.id?.toLowerCase().includes('w1');
          let targetFrames = (d.projectData?.frames && d.projectData.frames.length > 0)
            ? d.projectData.frames
            : undefined;
          let targetCouplings = d.projectData?.couplings || [];

          // Ensure authentic W1 - Rajmal Yadav combination window (2065mm x 1597mm with 3 coupled frames)
          if (isW1 && (!targetFrames || targetFrames.length < 3)) {
            const fbW1 = createFallbackCombinationWindow();
            targetFrames = fbW1.frames;
            targetCouplings = fbW1.couplings;
          }

          const frame = targetFrames?.[0] || createFallbackWindow(d.width, d.height, d.tag || `W${idx + 1}`);

          let fWidth = d.width;
          let fHeight = d.height;
          if (targetFrames && targetFrames.length > 0) {
            const bounds = calculateAssemblyBounds(targetFrames);
            if (bounds.totalWidth > 0) fWidth = Math.round(bounds.totalWidth);
            if (bounds.totalHeight > 0) fHeight = Math.round(bounds.totalHeight);
          }

          const sqFt = Number(((fWidth * fHeight * (d.quantity || 1)) / 92903.04).toFixed(1));
          const existing = prevItems.find((it) => it.id === d.id);
          const isCoupled = Boolean(targetFrames && targetFrames.length > 1);

          return {
            id: d.id || `item-${idx + 1}`,
            sNo: existing?.sNo || idx + 1,
            designName:
              existing?.designName ||
              d.designName ||
              (isCoupled
                ? '3 TRACK + FIXED'
                : d.type === 'combination_slider'
                ? '3 TRACK + FIXED'
                : d.seriesName?.includes('3-Track') || d.type?.includes('3-Track') || (frame.mullions && frame.mullions.length >= 2)
                ? '3 TRACK'
                : d.seriesName?.includes('2-Track') || d.type?.includes('2-Track')
                ? '2 TRACK'
                : d.type?.toUpperCase() || '3 TRACK'),
            glass: existing?.glass || d.glassName || (d.glassType?.toUpperCase().includes('DGU') ? 'DGU INSULATED GLASS' : '6 MM CLEAR TOUGHNED'),
            width: fWidth,
            height: fHeight,
            sqFt,
            projectData: d.projectData,
            frame,
            frames: targetFrames,
            couplings: targetCouplings,
          };
        });
      });
    }
  }, [designs, customer?.id]);

  // Financial summary
  const totalCalculatedSqFt = items.reduce((acc, curr) => acc + (curr.sqFt || 0), 0);
  const [itemTitle, setItemTitle] = useState('upvc Windows & Door');
  const [totalSqFt, setTotalSqFt] = useState<number>(() => Math.round(totalCalculatedSqFt) || 278);
  const [ratePerSqFt, setRatePerSqFt] = useState<number>(570.0);
  const [cartageAmount, setCartageAmount] = useState<number>(1800.0);
  const [manualPriceOverride, setManualPriceOverride] = useState<number | null>(null);
  const [manualTotalOverride, setManualTotalOverride] = useState<number | null>(null);

  // Derived financials
  const effectivePrice = manualPriceOverride !== null ? manualPriceOverride : Math.round(totalSqFt * ratePerSqFt);
  const effectiveTotal = manualTotalOverride !== null ? manualTotalOverride : Math.round(effectivePrice + cartageAmount);

  // Terms & Conditions (A24-A46: 12 points)
  const [terms, setTerms] = useState<string[]>(() => masterDefaults.terms);
  const [paymentTerms, setPaymentTerms] = useState<string>(() => masterDefaults.paymentTerms);
  const [warrantyText, setWarrantyText] = useState<string>(() => masterDefaults.warrantyText);

  // Bank Details (A52-A57: Calibri 14, 24px row height)
  const [bankAccountName, setBankAccountName] = useState<string>(() => masterDefaults.bankAccountName);
  const [bankName, setBankName] = useState<string>(() => masterDefaults.bankName);
  const [bankAccountNo, setBankAccountNo] = useState<string>(() => masterDefaults.bankAccountNo);
  const [bankIfsc, setBankIfsc] = useState<string>(() => masterDefaults.bankIfsc);
  const [bankBranch, setBankBranch] = useState<string>(() => masterDefaults.bankBranch);

  // Detail PDF (EvA Technical Proposal 10-page format) Modal State
  const [showDetailPdfModal, setShowDetailPdfModal] = useState<boolean>(false);

  // Master Settings Modal State (Permanent Shop, Bank & Terms Settings)
  const [showMasterSettingsModal, setShowMasterSettingsModal] = useState<boolean>(false);
  const [settingsActiveTab, setSettingsActiveTab] = useState<'shop' | 'bank' | 'terms'>('shop');

  // Form states for Settings Modal
  const [formCompanyName, setFormCompanyName] = useState<string>(masterDefaults.companyName);
  const [formAddressLine1, setFormAddressLine1] = useState<string>(masterDefaults.addressLine1);
  const [formAddressLine2, setFormAddressLine2] = useState<string>(masterDefaults.addressLine2);
  const [formPhone, setFormPhone] = useState<string>(masterDefaults.phone);
  const [formGstin, setFormGstin] = useState<string>(masterDefaults.gstin);

  const [formBankAccountName, setFormBankAccountName] = useState<string>(masterDefaults.bankAccountName);
  const [formBankName, setFormBankName] = useState<string>(masterDefaults.bankName);
  const [formBankAccountNo, setFormBankAccountNo] = useState<string>(masterDefaults.bankAccountNo);
  const [formBankIfsc, setFormBankIfsc] = useState<string>(masterDefaults.bankIfsc);
  const [formBankBranch, setFormBankBranch] = useState<string>(masterDefaults.bankBranch);

  const [formTerms, setFormTerms] = useState<string[]>(() => [...masterDefaults.terms]);
  const [formPaymentTerms, setFormPaymentTerms] = useState<string>(masterDefaults.paymentTerms);
  const [formWarrantyText, setFormWarrantyText] = useState<string>(masterDefaults.warrantyText);

  const handleOpenMasterSettings = (tab: 'shop' | 'bank' | 'terms' = 'shop') => {
    setSettingsActiveTab(tab);
    setFormCompanyName(companyName);
    setFormAddressLine1(addressLine1);
    setFormAddressLine2(addressLine2);
    setFormPhone(phone);
    setFormGstin(gstin);
    setFormBankAccountName(bankAccountName);
    setFormBankName(bankName);
    setFormBankAccountNo(bankAccountNo);
    setFormBankIfsc(bankIfsc);
    setFormBankBranch(bankBranch);
    setFormTerms([...terms]);
    setFormPaymentTerms(paymentTerms);
    setFormWarrantyText(warrantyText);
    setShowMasterSettingsModal(true);
  };

  const handleSaveMasterSettingsPermanently = () => {
    const updatedMaster: MasterShopBankTerms = {
      companyName: formCompanyName.trim() || DEFAULT_SHOP_BANK_TERMS.companyName,
      addressLine1: formAddressLine1.trim() || DEFAULT_SHOP_BANK_TERMS.addressLine1,
      addressLine2: formAddressLine2.trim() || DEFAULT_SHOP_BANK_TERMS.addressLine2,
      phone: formPhone.trim() || DEFAULT_SHOP_BANK_TERMS.phone,
      gstin: formGstin.trim() || DEFAULT_SHOP_BANK_TERMS.gstin,
      bankAccountName: formBankAccountName.trim() || DEFAULT_SHOP_BANK_TERMS.bankAccountName,
      bankName: formBankName.trim() || DEFAULT_SHOP_BANK_TERMS.bankName,
      bankAccountNo: formBankAccountNo.trim() || DEFAULT_SHOP_BANK_TERMS.bankAccountNo,
      bankIfsc: formBankIfsc.trim() || DEFAULT_SHOP_BANK_TERMS.bankIfsc,
      bankBranch: formBankBranch.trim() || DEFAULT_SHOP_BANK_TERMS.bankBranch,
      terms: formTerms.filter((t) => t.trim().length > 0),
      paymentTerms: formPaymentTerms.trim() || DEFAULT_SHOP_BANK_TERMS.paymentTerms,
      warrantyText: formWarrantyText.trim() || DEFAULT_SHOP_BANK_TERMS.warrantyText,
    };

    try {
      localStorage.setItem(MASTER_SHOP_DETAILS_KEY, JSON.stringify(updatedMaster));
    } catch (e) {
      console.warn('Could not save to localStorage', e);
    }

    setCompanyName(updatedMaster.companyName);
    setAddressLine1(updatedMaster.addressLine1);
    setAddressLine2(updatedMaster.addressLine2);
    setPhone(updatedMaster.phone);
    setGstin(updatedMaster.gstin);
    setBankAccountName(updatedMaster.bankAccountName);
    setBankName(updatedMaster.bankName);
    setBankAccountNo(updatedMaster.bankAccountNo);
    setBankIfsc(updatedMaster.bankIfsc);
    setBankBranch(updatedMaster.bankBranch);
    setTerms(updatedMaster.terms);
    setPaymentTerms(updatedMaster.paymentTerms);
    setWarrantyText(updatedMaster.warrantyText);

    try {
      const existing = localStorage.getItem(storageKey);
      const parsed = existing ? JSON.parse(existing) : {};
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...parsed,
          companyName: updatedMaster.companyName,
          addressLine1: updatedMaster.addressLine1,
          addressLine2: updatedMaster.addressLine2,
          phone: updatedMaster.phone,
          gstin: updatedMaster.gstin,
          bankAccountName: updatedMaster.bankAccountName,
          bankName: updatedMaster.bankName,
          bankAccountNo: updatedMaster.bankAccountNo,
          bankIfsc: updatedMaster.bankIfsc,
          bankBranch: updatedMaster.bankBranch,
          terms: updatedMaster.terms,
          paymentTerms: updatedMaster.paymentTerms,
          warrantyText: updatedMaster.warrantyText,
        })
      );
    } catch (e) {}

    setShowMasterSettingsModal(false);
    setPrintNotification('✅ शॉप डिटेल, बैंक डिटेल्स और नियम व शर्तें हमेशा के लिए स्थायी रूप से सेव हो गई हैं!');
    setTimeout(() => setPrintNotification(null), 5000);
  };

  const handleResetMasterSettings = () => {
    if (window.confirm('क्या आप शॉप डिटेल, बैंक डिटेल्स व नियम-शर्तों को फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करना चाहते हैं?')) {
      localStorage.removeItem(MASTER_SHOP_DETAILS_KEY);
      setFormCompanyName(DEFAULT_SHOP_BANK_TERMS.companyName);
      setFormAddressLine1(DEFAULT_SHOP_BANK_TERMS.addressLine1);
      setFormAddressLine2(DEFAULT_SHOP_BANK_TERMS.addressLine2);
      setFormPhone(DEFAULT_SHOP_BANK_TERMS.phone);
      setFormGstin(DEFAULT_SHOP_BANK_TERMS.gstin);
      setFormBankAccountName(DEFAULT_SHOP_BANK_TERMS.bankAccountName);
      setFormBankName(DEFAULT_SHOP_BANK_TERMS.bankName);
      setFormBankAccountNo(DEFAULT_SHOP_BANK_TERMS.bankAccountNo);
      setFormBankIfsc(DEFAULT_SHOP_BANK_TERMS.bankIfsc);
      setFormBankBranch(DEFAULT_SHOP_BANK_TERMS.bankBranch);
      setFormTerms([...DEFAULT_SHOP_BANK_TERMS.terms]);
      setFormPaymentTerms(DEFAULT_SHOP_BANK_TERMS.paymentTerms);
      setFormWarrantyText(DEFAULT_SHOP_BANK_TERMS.warrantyText);

      setCompanyName(DEFAULT_SHOP_BANK_TERMS.companyName);
      setAddressLine1(DEFAULT_SHOP_BANK_TERMS.addressLine1);
      setAddressLine2(DEFAULT_SHOP_BANK_TERMS.addressLine2);
      setPhone(DEFAULT_SHOP_BANK_TERMS.phone);
      setGstin(DEFAULT_SHOP_BANK_TERMS.gstin);
      setBankAccountName(DEFAULT_SHOP_BANK_TERMS.bankAccountName);
      setBankName(DEFAULT_SHOP_BANK_TERMS.bankName);
      setBankAccountNo(DEFAULT_SHOP_BANK_TERMS.bankAccountNo);
      setBankIfsc(DEFAULT_SHOP_BANK_TERMS.bankIfsc);
      setBankBranch(DEFAULT_SHOP_BANK_TERMS.bankBranch);
      setTerms(DEFAULT_SHOP_BANK_TERMS.terms);
      setPaymentTerms(DEFAULT_SHOP_BANK_TERMS.paymentTerms);
      setWarrantyText(DEFAULT_SHOP_BANK_TERMS.warrantyText);

      setShowMasterSettingsModal(false);
      setPrintNotification('🔄 फ़ैक्ट्री डिफ़ॉल्ट मान पुनः स्थापित हो गए हैं!');
      setTimeout(() => setPrintNotification(null), 4000);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const slotFileInputRef = useRef<HTMLInputElement>(null);

  // Load saved state
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.companyName) setCompanyName(parsed.companyName);
        if (parsed.addressLine1) setAddressLine1(parsed.addressLine1);
        if (parsed.addressLine2) setAddressLine2(parsed.addressLine2);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.gstin) setGstin(parsed.gstin);
        if (parsed.quoteNo) setQuoteNo(parsed.quoteNo);
        if (parsed.quoteDate) setQuoteDate(parsed.quoteDate);
        if (parsed.pdfFileName) setPdfFileName(parsed.pdfFileName);
        if (parsed.itemTitle) setItemTitle(parsed.itemTitle);
        if (parsed.totalSqFt !== undefined) setTotalSqFt(parsed.totalSqFt);
        if (parsed.ratePerSqFt !== undefined) setRatePerSqFt(parsed.ratePerSqFt);
        if (parsed.cartageAmount !== undefined) setCartageAmount(parsed.cartageAmount);
        if (parsed.terms) setTerms(parsed.terms);
        if (parsed.paymentTerms) setPaymentTerms(parsed.paymentTerms);
        if (parsed.warrantyText) setWarrantyText(parsed.warrantyText);
        if (parsed.activeLogoSlotId) setActiveLogoSlotId(parsed.activeLogoSlotId);
        if (parsed.bankAccountName) setBankAccountName(parsed.bankAccountName);
        if (parsed.bankName) setBankName(parsed.bankName);
        if (parsed.bankAccountNo) setBankAccountNo(parsed.bankAccountNo);
        if (parsed.bankIfsc) setBankIfsc(parsed.bankIfsc);
        if (parsed.bankBranch) setBankBranch(parsed.bankBranch);
        if (parsed.showCommercialSummary !== undefined) setShowCommercialSummary(parsed.showCommercialSummary);
        if (parsed.viewMode) setViewMode(parsed.viewMode);
      }
    } catch (e) {
      console.warn('Could not restore saved quotation state', e);
    }
  }, [storageKey]);

  // Save state
  useEffect(() => {
    try {
      const stateToSave = {
        companyName,
        addressLine1,
        addressLine2,
        phone,
        gstin,
        quoteNo,
        quoteDate,
        pdfFileName,
        itemTitle,
        totalSqFt,
        ratePerSqFt,
        cartageAmount,
        terms,
        paymentTerms,
        warrantyText,
        activeLogoSlotId,
        bankAccountName,
        bankName,
        bankAccountNo,
        bankIfsc,
        bankBranch,
        showCommercialSummary,
        viewMode,
      };
      localStorage.setItem(storageKey, JSON.stringify(stateToSave));
    } catch (e) {
      console.warn('Could not save quotation state', e);
    }
  }, [
    companyName,
    addressLine1,
    addressLine2,
    phone,
    gstin,
    quoteNo,
    quoteDate,
    pdfFileName,
    itemTitle,
    totalSqFt,
    ratePerSqFt,
    cartageAmount,
    terms,
    paymentTerms,
    warrantyText,
    activeLogoSlotId,
    bankAccountName,
    bankName,
    bankAccountNo,
    bankIfsc,
    bankBranch,
    showCommercialSummary,
    viewMode,
    storageKey,
  ]);

  // Save logo slots persistently
  const saveLogoSlots = (newSlots: LogoSlotItem[]) => {
    setLogoSlots(newSlots);
    try {
      localStorage.setItem(logoStorageKey, JSON.stringify(newSlots));
    } catch (e) {
      console.warn('Could not save logo slots to localStorage', e);
    }
  };

  // Add new row
  const handleAddItem = () => {
    const nextIdx = items.length + 1;
    const newItem: QuotationItemRow = {
      id: `balaji-item-${Date.now()}`,
      sNo: nextIdx,
      designName: '3 TRACK',
      glass: '6 MM CLEAR TOUGHNED',
      width: 1200,
      height: 1500,
      sqFt: 19.4,
      frame: createFallbackWindow(1200, 1500, `W${nextIdx}`),
    };
    setItems([...items, newItem]);
  };

  // Delete row
  const handleDeleteItem = (id: string) => {
    if (items.length <= 1) {
      alert('कम से कम एक विंडो का होना अनिवार्य है।');
      return;
    }
    setItems(items.filter((it) => it.id !== id));
  };

  // Update item field
  const handleUpdateItem = (id: string, field: keyof QuotationItemRow, val: any) => {
    setItems(
      items.map((it) => {
        if (it.id !== id) return it;
        const updated = { ...it, [field]: val };
        if (field === 'width' || field === 'height') {
          const w = field === 'width' ? Number(val) : it.width;
          const h = field === 'height' ? Number(val) : it.height;
          updated.sqFt = Number(((w * h) / 92903.04).toFixed(1));
          if (updated.frame) {
            const newF = { ...updated.frame, width: w, height: h };
            if (newF.mullions && newF.mullions[0]) {
              newF.mullions[0].position = Math.round(w / 2);
            }
            newF.pockets = recalculateFramePockets(newF);
            updated.frame = newF;
          }
        }
        return updated;
      })
    );
  };

  // Upload logo for a specific slot
  const handleSlotLogoUpload = (slotId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const updated = logoSlots.map((s) => (s.id === slotId ? { ...s, url: dataUrl } : s));
        saveLogoSlots(updated);
        setActiveLogoSlotId(slotId);
      };
      reader.readAsDataURL(file);
    }
  };

  // Trigger file upload for slot
  const triggerSlotUpload = (slotId: string) => {
    setEditingSlotId(slotId);
    slotFileInputRef.current?.click();
  };

  // Print quotation sheet
  const [isPrinting, setIsPrinting] = useState(false);
  const [printNotification, setPrintNotification] = useState<string | null>(null);

  // Copy text modal state & help tip
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copyModalFormat, setCopyModalFormat] = useState<'all' | 'bank' | 'terms'>('all');
  const [showHelpTip, setShowHelpTip] = useState(true);

  // Generate formatted text for copy
  const getFullQuotationText = () => {
    const lines = [
      '==============================',
      'SHRI BALAJI TRADERS',
      'GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,',
      'UTTAM NAGAR, NEW DELHI - 110059',
      'MB.: 9212244464 | GSTIN: 07BGOPS6824B2Z5',
      '==============================',
      `Quot No. : ${quoteNo}`,
      `Date     : ${quoteDate}`,
      '------------------------------',
      'ITEMS / WINDOW DETAILS:',
    ];

    items.forEach((it, idx) => {
      lines.push(`${idx + 1}. ${it.designName} | Glass: ${it.glass} | ${it.width} x ${it.height} mm (${it.sqFt} Sq.Ft.)`);
    });

    lines.push('------------------------------');
    lines.push('PRICE DETAILS:');
    lines.push(`• Total Sq.Ft.        : ${totalSqFt}`);
    lines.push(`• Per Sq.Ft Rate      : ₹${ratePerSqFt.toFixed(2)}`);
    lines.push(`• Windows & Door Amt  : ₹${effectivePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    lines.push(`• Cartage Amount      : ₹${cartageAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    lines.push(`• TOTAL AMOUNT        : ₹${effectiveTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    lines.push('------------------------------');
    lines.push('TERMS & CONDITIONS:');
    terms.forEach((t) => lines.push(`• ${t}`));
    lines.push(`• ${paymentTerms}`);
    lines.push('• WARRANTY :-');
    lines.push(`• ${warrantyText}`);
    lines.push('------------------------------');
    lines.push('BANK DETAILS:');
    lines.push(`Account Name : ${bankAccountName}`);
    lines.push(`Bank Name    : ${bankName}`);
    lines.push(`Account No.  : ${bankAccountNo}`);
    lines.push(`IFSC Code    : ${bankIfsc}`);
    lines.push(`Branch       : ${bankBranch}`);
    lines.push('==============================');
    return lines.join('\n');
  };

  const getBankDetailsText = () => {
    return [
      'SHRI BALAJI TRADERS - BANK DETAILS',
      '----------------------------------',
      `Account Name : ${bankAccountName}`,
      `Bank Name    : ${bankName}`,
      `Account No.  : ${bankAccountNo}`,
      `IFSC Code    : ${bankIfsc}`,
      `Branch       : ${bankBranch}`,
    ].join('\n');
  };

  const getTermsText = () => {
    return [
      'TERMS & CONDITIONS - SHRI BALAJI TRADERS',
      '----------------------------------------',
      ...terms.map((t) => `• ${t}`),
      `• ${paymentTerms}`,
      '• WARRANTY :-',
      `• ${warrantyText}`,
    ].join('\n');
  };

  const handleCopyText = async (textToCopy: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        // Fallback for older browsers
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setPrintNotification(`📋 ${label} सफलतापूर्वक क्लिपबोर्ड में कॉपी हो गया!`);
      setTimeout(() => setPrintNotification(null), 4000);
    } catch (err) {
      console.error('Copy failed:', err);
      alert('टेक्स्ट कॉपी करने में समस्या आई। कृपया स्क्रीन से सीधे सिलेक्ट करके कॉपी करें।');
    }
  };

  const [isExportingPythonPdf, setIsExportingPythonPdf] = useState(false);

  // Helper to build full Python Quotation payload with rasterized CAD drawings and data
  const buildPythonQuotationPayload = async (): Promise<PythonQuotationPayload> => {
    const rowsPayload: PythonQuotationPayload['rows'] = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let drawingBase64 = '';

      // 1. Direct CAD Elevation Drawing from Frame & Coupled Frames
      const targetFrames = (it.frames && it.frames.length > 0)
        ? it.frames
        : it.frame
        ? [it.frame]
        : [];
      const targetCouplings = it.couplings || it.projectData?.couplings || [];

      if (targetFrames.length > 0) {
        try {
          const svgMarkup = renderCadElevationSvgString({
            frame: targetFrames[0],
            frames: targetFrames,
            couplings: targetCouplings,
            showDimensions: true,
            showLabels: false,
            showHandles: true,
            showArrows: true,
            isExport: true,
            excelLegibilityMode: true,
          });
          if (svgMarkup && svgMarkup.length > 50) {
            const res = await svgToHighResDataUrl(svgMarkup, 3.0);
            if (res?.dataUrl) {
              drawingBase64 = res.dataUrl;
            }
          }
        } catch (cadErr) {
          console.warn('Direct CAD SVG generation failed for item', it.id, cadErr);
        }
      }

      // 2. DOM fallback: ONLY look inside column B (tds[1]), never in tds[0] (which contains the delete Trash2 button)!
      if (!drawingBase64) {
        try {
          const rowEl = document.querySelector(`tr[data-item-id="${it.id}"]`) ||
                        document.querySelectorAll('#shri-balaji-quotation-sheet tbody tr')[i];
          if (rowEl) {
            const tds = rowEl.querySelectorAll('td');
            const drawingTd = tds.length >= 2 ? tds[1] : null;
            const svgEl = drawingTd?.querySelector('svg');
            if (svgEl) {
              drawingBase64 = await svgElementToPngDataUrl(svgEl);
            }
          }
        } catch (e) {
          console.warn('Could not extract SVG drawing for item', it.id, e);
        }
      }

      rowsPayload.push({
        srNo: it.sNo,
        drawingName: it.designName,
        glassName: it.glass,
        qty: 1,
        dimensions: `${it.width} x ${it.height} mm`,
        drawingImageBase64: drawingBase64,
        customValues: {
          area: String(it.sqFt),
          rate: String(ratePerSqFt),
          amount: Math.round(it.sqFt * ratePerSqFt).toLocaleString('en-IN'),
        },
      });
    }

    let activeLogoBase64 = '';
    try {
      if (currentLogoUrl) {
        activeLogoBase64 = await rasterizeImageToPngBase64(currentLogoUrl, 679, 286);
        if (activeLogoBase64 && !activeLogoBase64.startsWith('data:')) {
          activeLogoBase64 = `data:image/png;base64,${activeLogoBase64}`;
        }
      }
    } catch {
      // ignore
    }

    return {
      company: {
        companyName,
        address: [addressLine1, addressLine2].filter(Boolean).join(' '),
        phone,
        gstin,
        logoUrl: activeLogoBase64 || currentLogoUrl,
      },
      client: {
        name: customer?.name || 'Valued Client',
        refNo: quoteNo,
        date: quoteDate,
        validUntil: '30 Days',
        phone: customer?.phone || '',
        address: customer?.siteAddress || '',
      },
      rows: rowsPayload,
      summary: {
        baseItemLabel: itemTitle,
        totalArea: String(totalSqFt),
        rate: String(ratePerSqFt),
        basePrice: effectivePrice.toLocaleString('en-IN'),
        charges: cartageAmount > 0 ? [{ label: 'Cartage / Delivery Charges', amount: cartageAmount.toLocaleString('en-IN') }] : [],
        totalAmount: effectiveTotal.toLocaleString('en-IN'),
      },
      bank: {
        bankName,
        accountName: bankAccountName,
        accountNo: bankAccountNo,
        ifsc: bankIfsc,
        branch: bankBranch,
      },
      terms: terms,
      guaranteeTerms: [paymentTerms, warrantyText],
    };
  };

  // Dedicated High-Fidelity PDF Generator (Exact On-Screen Replica)
  const handleDownloadPythonPdf = async () => {
    await handleDownloadPdf();
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    setPrintNotification('A4 प्रिंट तैयार हो रहा है... प्रिंटर मेन्यू में "Save as PDF" चुनकर 100% कॉपी करने योग्य टेक्स्ट PDF प्राप्त करें।');
    try {
      await printQuotationSheet('shri-balaji-quotation-sheet');
    } catch (err) {
      console.error('Print failed:', err);
    } finally {
      setIsPrinting(false);
      setTimeout(() => setPrintNotification(null), 4000);
    }
  };

  // Direct client-side PDF fallback (Exact on-screen replica)
  const handleDownloadPdfDirect = async () => {
    const baseClean = pdfFileName.trim() ? pdfFileName.trim() : `Quotation_${quoteNo}`;
    const cleanName = baseClean.endsWith('.pdf') ? baseClean : `${baseClean}.pdf`;
    return await downloadExactSheetAsPdf('shri-balaji-quotation-sheet', cleanName);
  };

  // Main Download PDF (generates 100% Real Vector PDF matching Excel specifications)
  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setPrintNotification('एक्सेल फॉर्मेट के अनुसार 100% रियल वेक्टर PDF तैयार हो रहा है...');
    try {
      let activeLogoBase64 = '';
      try {
        activeLogoBase64 = await rasterizeImageToPngBase64(currentLogoUrl, 679, 286);
      } catch (logoErr) {
        console.warn('Could not rasterize logo for PDF:', logoErr);
      }

      const cleanCustomer = (customer?.name || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
      const cleanQuot = (quoteNo || '001').replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `Quotation_${cleanQuot}_${cleanCustomer}.pdf`;

      const ok = await downloadExactExcelMatchingPdf({
        companyName,
        addressLine1,
        addressLine2,
        phone,
        gstin,
        logoBase64: activeLogoBase64,
        quoteNo,
        quoteDate,
        customerName: customer?.name || 'Customer',
        customerPhone: customer?.phone || '',
        siteAddress: customer?.siteAddress || '',
        items: items.map((it) => ({
          sNo: it.sNo,
          designName: it.designName,
          glass: it.glass,
          width: it.width,
          height: it.height,
          sqFt: it.sqFt,
          frame: it.frame,
          frames: it.frames,
          couplings: it.couplings,
        })),
        financialSummary: showCommercialSummary
          ? {
              itemTitle,
              totalSqFt,
              ratePerSqFt,
              price: effectivePrice,
              cartageAmount,
              totalAmount: effectiveTotal,
            }
          : undefined,
        terms,
        paymentTerms,
        warrantyText,
        bankDetails: {
          accountName: bankAccountName,
          bankName,
          accountNo: bankAccountNo,
          ifsc: bankIfsc,
          branch: bankBranch,
        },
        filename,
      });

      if (ok) {
        setPrintNotification('✅ 100% Real Vector PDF (एक्सेल जैसा) सफलतापूर्वक डाउनलोड हो गया!');
        setTimeout(() => setPrintNotification(null), 4000);
      } else {
        alert('पीडीएफ बनाने में त्रुटि हुई, कृपया पुनः प्रयास करें।');
      }
    } catch (err) {
      console.error('Error generating exact PDF:', err);
      alert('पीडीएफ तैयार करने में त्रुटि हुई।');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // PDF New State & Handlers (एक्सेल व स्क्रीन फॉर्मेट से डायरेक्ट नया PDF प्रिव्यू व प्रिंट)
  const [isGeneratingNewPdf, setIsGeneratingNewPdf] = useState(false);
  const [newPdfResult, setNewPdfResult] = useState<ExactPdfBlobResult | null>(null);
  const [showNewPdfModal, setShowNewPdfModal] = useState(false);

  const handleOpenNewPdfPreview = async () => {
    setIsGeneratingNewPdf(true);
    setPrintNotification('एक्सेल शीट से नया PDF (A4 Ready) तैयार हो रहा है...');
    try {
      await new Promise((resolve) => setTimeout(resolve, 120));
      const baseClean = pdfFileName.trim() ? pdfFileName.trim() : `Quotation_${quoteNo}`;
      const cleanName = baseClean.endsWith('.pdf') ? baseClean : `${baseClean}.pdf`;
      const res = await generateExactSheetPdfBlob('shri-balaji-quotation-sheet', cleanName);
      if (res) {
        setNewPdfResult(res);
        setShowNewPdfModal(true);
        setPrintNotification('✅ नया PDF सफलतापूर्वक तैयार हो गया!');
        setTimeout(() => setPrintNotification(null), 3000);
      } else {
        alert('नया PDF तैयार करने में त्रुटि हुई, कृपया पुनः प्रयास करें।');
      }
    } catch (err) {
      console.error('Error generating new PDF:', err);
      alert('नया PDF तैयार करने में त्रुटि हुई।');
    } finally {
      setIsGeneratingNewPdf(false);
    }
  };

  // Excel download modal state
  const [showExcelColModal, setShowExcelColModal] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Download exact Excel sheet matching user prompt
  const handleDownloadExcel = async (overrideWidths?: ElevationSheetColumnWidths) => {
    setIsExportingExcel(true);
    setPrintNotification('एक्सेल फ़ाइल तैयार हो रही है (लोगो शामिल किया जा रहा है)...');
    try {
      // Rasterize active logo into clean PNG Base64 so it GUARANTEES appearance in Excel
      let activeLogoBase64 = '';
      try {
        activeLogoBase64 = await rasterizeImageToPngBase64(currentLogoUrl, 679, 286);
      } catch (logoErr) {
        console.warn('Could not rasterize logo for Excel:', logoErr);
      }

      const baseClean = pdfFileName.trim() ? pdfFileName.trim() : `Quotation_${quoteNo}`;
      const cleanName = baseClean.endsWith('.xlsx') ? baseClean : `${baseClean}_Shri_Balaji_Excel.xlsx`;

      await downloadImageStyleQuotationExcel({
        companyName,
        addressLine1,
        addressLine2,
        phone,
        gstin,
        logoBase64: activeLogoBase64,
        quoteNo,
        quoteDate,
        customerName: customer?.name || 'Customer',
        customerPhone: customer?.phone || '',
        siteAddress: customer?.siteAddress || '',
        items: items.map((it) => ({
          sNo: it.sNo,
          designName: it.designName,
          glass: it.glass,
          width: it.width,
          height: it.height,
          sqFt: it.sqFt,
          frame: it.frame,
          frames: it.frames,
          couplings: it.couplings,
        })),
        financialSummary: showCommercialSummary
          ? {
              itemTitle,
              totalSqFt,
              ratePerSqFt,
              price: effectivePrice,
              cartageAmount,
              totalAmount: effectiveTotal,
            }
          : undefined,
        terms,
        paymentTerms,
        warrantyText,
        bankDetails: {
          accountName: bankAccountName,
          bankName,
          accountNo: bankAccountNo,
          ifsc: bankIfsc,
          branch: bankBranch,
        },
        filename: cleanName,
        columnWidths: overrideWidths || getSavedElevationSheetExcelColWidths(),
      });
      setPrintNotification('लोगो सहित एक्सेल शीट (100% Zoom 1px=1px Format) डाउनलोड हो गई है!');
      setTimeout(() => setPrintNotification(null), 4500);
    } catch (err) {
      console.error('Failed to export Elevation Sheet Excel:', err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Reset to default
  const handleReset = () => {
    if (window.confirm('क्या आप सभी फ़ील्ड्स को प्रारंभिक डिफ़ॉल्ट मानों पर रीसेट करना चाहते हैं?')) {
      setCompanyName('SHRI BALAJI TRADERS');
      setAddressLine1('GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,');
      setAddressLine2('UTTAM NAGAR, NEW DELHI - 110059');
      setPhone('MB.:9212244464,');
      setGstin('07BGOPS6824B2Z5');
      setQuoteNo(defaultQuoteNo);
      setRatePerSqFt(570.0);
      setCartageAmount(1800.0);
      setTotalSqFt(278);
      setTerms(DEFAULT_TERMS);
      setPaymentTerms('50% Advance After Deliver 40% Complete workout 10%');
      setWarrantyText('Hardware 5 year Profile 20 Years');
      setBankAccountName('Shri Balaji Traders');
      setBankName('HDFC BANK');
      setBankAccountNo('50200105544401');
      setBankIfsc('HDFC0004334');
      setBankBranch('RAJAPURI');
      setActiveLogoSlotId('slot-1');
      setManualPriceOverride(null);
      setManualTotalOverride(null);
      setShowCommercialSummary(true);
      setViewMode('excel_100');
      localStorage.removeItem(storageKey);
    }
  };

  const showFormInputs = isEditMode && !isExportingPdf && !isPrinting;

  // Font family styles matching specifications
  const fontCalibri = "'Calibri', 'Segoe UI', Candara, -apple-system, sans-serif";
  const fontTrebuchet = "'Trebuchet MS', 'Lucida Grande', sans-serif";
  const fontTimes = "'Times New Roman', Times, serif";

  return (
    <div className="w-full space-y-4">
      {/* ========================================================================= */}
      {/* TOP CONTROLS & PDF FILENAME BAR */}
      {/* ========================================================================= */}
      <div className="no-print bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        {/* Left: Document Heading */}
        <div className="flex-1 max-w-lg">
          <div className="text-[12px] font-black text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
            <span>कोटेशन रिपोर्ट व प्रिंट व्यूअर (Quotation Report & Print)</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
            क्रमांक: {quoteNo} | दिनांक: {quoteDate}
          </div>
        </div>

        {/* Center: View Mode Toggle (100% Excel 1px=1px vs Responsive) */}
        <div className="flex items-center bg-slate-800 p-1 rounded-lg border border-slate-700 gap-1">
          <button
            type="button"
            onClick={() => setViewMode('excel_100')}
            className={`px-3 py-1.5 rounded-md text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'excel_100'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
            title="Exact Excel Sheet View at 100% Zoom (1px = 1px, 640px Table)"
          >
            <Layout className="w-3.5 h-3.5" />
            <span>100% Excel View (640px)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('responsive')}
            className={`px-3 py-1.5 rounded-md text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'responsive'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
            title="Responsive Full-Width View"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Responsive View</span>
          </button>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 3-4 Logo Manager Button */}
          <button
            type="button"
            onClick={() => setShowLogoManagerModal(true)}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md ring-1 ring-indigo-400/40"
            title="3-4 लोगो सेव करें व बदलें (4 Logo Slots Manager)"
          >
            <ImageIcon className="w-3.5 h-3.5 text-indigo-200" />
            <span>4 लोगो स्लॉट्स ({logoSlots.filter((s) => s.url).length}/4)</span>
          </button>

          {/* Edit Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsEditMode(!isEditMode)}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
              isEditMode
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white font-black'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title="Toggle inline editing"
          >
            {isEditMode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Editing ON</span>
              </>
            ) : (
              <>
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Mode</span>
              </>
            )}
          </button>

          {/* Add Window Row Button */}
          {isEditMode && (
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              title="Add another window item to quotation"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Window</span>
            </button>
          )}

          {/* Toggle Commercial Summary */}
          {isEditMode && (
            <button
              type="button"
              onClick={() => setShowCommercialSummary(!showCommercialSummary)}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                showCommercialSummary
                  ? 'bg-slate-800 text-emerald-400 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="Toggle Price Summary row visibility"
            >
              <span>{showCommercialSummary ? 'Price Table: ON' : 'Price Table: OFF'}</span>
            </button>
          )}

          {/* Reset Template */}
          <button
            type="button"
            onClick={handleReset}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition cursor-pointer"
            title="Reset to default template"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Print Button */}
          <button
            type="button"
            onClick={handlePrint}
            disabled={isPrinting}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md"
            title="कोटेशन प्रिंट करें (Print Quotation)"
          >
            <Printer className="w-4 h-4 text-white" />
            <span>{isPrinting ? 'Printing...' : 'Print (प्रिंट)'}</span>
          </button>

          {/* Copy Text Button */}
          <button
            type="button"
            onClick={() => setShowCopyModal(true)}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md ring-1 ring-indigo-400/40"
            title="कोटेशन टेक्स्ट, बैंक डिटेल्स व नियम 1-क्लिक में कॉपी करें"
          >
            <Copy className="w-3.5 h-3.5 text-indigo-200" />
            <span>कॉपी टेक्स्ट (Copy Text)</span>
          </button>

          {/* Master Shop, Bank & Terms Settings Button */}
          <button
            type="button"
            onClick={() => handleOpenMasterSettings('shop')}
            className="px-4 py-2 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-700 text-slate-950 font-black rounded-lg text-xs flex items-center gap-2 transition cursor-pointer shadow-lg ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-900"
            title="दुकान विवरण, बैंक डिटेल्स और नियम-शर्तें हमेशा के लिए स्थायी सेव करें (Master Permanent Settings)"
          >
            <Settings className="w-4 h-4 text-slate-950" />
            <span className="tracking-wide">⚙️ स्थायी सेटिंग (शॉप, बैंक, नियम)</span>
          </button>

          {/* Excel Column Widths Setting Button */}
          <button
            type="button"
            onClick={() => setShowExcelColModal(true)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md"
            title="Configure column space and widths for Excel export"
          >
            <Sliders className="w-3.5 h-3.5 text-sky-400" />
            <span>कॉलम जगह सेटिंग</span>
          </button>

          {/* Download Image-Style Excel Button */}
          <button
            type="button"
            onClick={() => handleDownloadExcel()}
            disabled={isExportingExcel}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-black flex items-center gap-2 transition cursor-pointer shadow-md ring-2 ring-emerald-400/40"
            title="Download Excel spreadsheet matching exact specifications with logo included"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
            <span>
              {isExportingExcel ? 'Creating...' : 'Download Excel (इमेज जैसा एक्सेल)'}
            </span>
          </button>

          {/* 📄 Download PDF Button (Real Vector PDF matching Excel layout) */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-lg text-xs font-black flex items-center gap-2 transition cursor-pointer shadow-md ring-2 ring-rose-400"
            title="Download official quotation as PDF matching Excel layout (रियल वेक्टर टेक्स्ट PDF)"
          >
            {isExportingPdf ? (
              <RefreshCw className="w-4 h-4 animate-spin text-white" />
            ) : (
              <FileText className="w-4 h-4 text-white" />
            )}
            <span>{isExportingPdf ? 'Creating PDF...' : 'Download PDF'}</span>
          </button>

          {/* 📑 DETAIL PDF Button (Multi-page comprehensive technical proposal matching user PDF) */}
          <button
            type="button"
            onClick={() => setShowDetailPdfModal(true)}
            className="px-4 py-2 bg-gradient-to-r from-orange-600 via-amber-600 to-orange-700 hover:from-orange-700 hover:to-orange-800 text-white rounded-lg text-xs font-black flex items-center gap-2 transition cursor-pointer shadow-lg ring-2 ring-amber-400"
            title="विस्तृत 10-पेज तकनीकी कोटेशन (Cover Letter, CAD Elevation, Computed Values, Specs, Pre-requisite Conditions) खोलें"
          >
            <FileText className="w-4 h-4 text-amber-200" />
            <span>📑 DETAIL PDF</span>
          </button>
        </div>
      </div>

      {/* 3-4 LOGO MANAGER MODAL */}
      {showLogoManagerModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl text-white">
            <div className="p-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-indigo-400" />
                <h3 className="font-black text-sm text-white">4 लोगो स्लॉट मैनेजर (Save & Switch Up to 4 Logos)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLogoManagerModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <p className="text-xs text-slate-300">
                यहाँ आप अपनी कंपनी, शाखा या ब्रांड के लिए <strong>3 से 4 अलग-अलग लोगो</strong> सहेज सकते हैं। जो लोगो सक्रिय (Active) होगा, वही कोटेशन शीट, पीडीएफ और एक्सेल फाइल में दिखाई देगा।
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {logoSlots.map((slot, idx) => {
                  const isActive = slot.id === activeLogoSlotId;
                  const hasLogo = Boolean(slot.url);

                  return (
                    <div
                      key={slot.id}
                      className={`p-3.5 rounded-xl border transition ${
                        isActive
                          ? 'bg-indigo-950/40 border-indigo-500 shadow-md ring-2 ring-indigo-500/30'
                          : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-black uppercase text-indigo-400">
                          स्लॉट {idx + 1} {slot.isDefault ? '(डिफ़ॉल्ट)' : ''}
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-slate-950 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            सक्रिय (ACTIVE)
                          </span>
                        )}
                      </div>

                      {/* Slot Title Input */}
                      <input
                        type="text"
                        value={slot.name}
                        onChange={(e) => {
                          const updated = logoSlots.map((s) =>
                            s.id === slot.id ? { ...s, name: e.target.value } : s
                          );
                          saveLogoSlots(updated);
                        }}
                        placeholder={`Logo Slot ${idx + 1}`}
                        className="w-full text-xs font-bold bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 mb-2.5 text-white focus:outline-hidden focus:border-indigo-500"
                      />

                      {/* Logo Preview Box */}
                      <div className="w-full h-24 bg-white rounded-lg border border-slate-300 flex items-center justify-center p-1.5 overflow-hidden relative group">
                        {hasLogo ? (
                          <img
                            src={slot.url}
                            alt={slot.name}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              if (slot.isDefault) {
                                (e.target as HTMLImageElement).src = '/logo_shree_balaji_duron_679x286.svg';
                              }
                            }}
                          />
                        ) : (
                          <div className="text-center text-slate-400 text-xs flex flex-col items-center gap-1">
                            <ImageIcon className="w-6 h-6 text-slate-300" />
                            <span>कोई लोगो नहीं है</span>
                          </div>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!slot.url && !slot.isDefault) {
                              triggerSlotUpload(slot.id);
                            } else {
                              setActiveLogoSlotId(slot.id);
                            }
                          }}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1 ${
                            isActive
                              ? 'bg-emerald-600 text-white cursor-default'
                              : 'bg-slate-700 hover:bg-slate-600 text-white'
                          }`}
                        >
                          {isActive ? 'सक्रिय है' : 'यह लोगो चुनें'}
                        </button>

                        <button
                          type="button"
                          onClick={() => triggerSlotUpload(slot.id)}
                          className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1"
                          title="इस स्लॉट में नया लोगो अपलोड करें"
                        >
                          <Upload className="w-3 h-3" />
                          <span>बदलें</span>
                        </button>

                        {!slot.isDefault && hasLogo && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = logoSlots.map((s) =>
                                s.id === slot.id ? { ...s, url: '' } : s
                              );
                              saveLogoSlots(updated);
                              if (activeLogoSlotId === slot.id) {
                                setActiveLogoSlotId('slot-1');
                              }
                            }}
                            className="p-1.5 bg-red-950/50 hover:bg-red-900 border border-red-800 text-red-200 rounded-lg text-xs transition cursor-pointer"
                            title="हटाएं"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-4 bg-slate-800/80 border-t border-slate-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowLogoManagerModal(false)}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition cursor-pointer"
              >
                हो गया (Done)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden file input for slot uploads */}
      <input
        type="file"
        ref={slotFileInputRef}
        onChange={(e) => {
          if (editingSlotId) {
            handleSlotLogoUpload(editingSlotId, e);
          }
        }}
        accept="image/*"
        className="hidden"
      />

      {/* Excel Column Space & Width Configuration Modal */}
      <ExcelColumnSettingsModal
        isOpen={showExcelColModal}
        onClose={() => setShowExcelColModal(false)}
        initialFormat="elevation_sheet"
        onDownloadElevationSheet={(colWidths) => {
          handleDownloadExcel(colWidths);
          setShowExcelColModal(false);
        }}
        isDownloading={isExportingExcel}
      />

      {/* COPY QUOTATION TEXT MODAL */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl text-white">
            <div className="p-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Copy className="w-5 h-5 text-indigo-400" />
                <h3 className="font-black text-sm text-white">कोटेशन टेक्स्ट कॉपी करें (Copy Quotation Text)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Info Note */}
              <div className="p-3 bg-blue-950/60 border border-blue-800/60 rounded-xl text-xs text-blue-200">
                <p className="font-bold text-blue-100 mb-1">
                  💡 कोटेशन टेक्स्ट कॉपी (WhatsApp / Email):
                </p>
                <p className="leading-relaxed">
                  नीचे दिए गए विकल्पों से टेक्स्ट 1-क्लिक में क्लिपबोर्ड पर कॉपी करें और आसानी से ग्राहक या पार्टी को भेजें:
                </p>
              </div>

              {/* Format Switcher Tabs */}
              <div className="flex gap-2 p-1 bg-slate-800 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => setCopyModalFormat('all')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                    copyModalFormat === 'all'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  पूरा कोटेशन (All)
                </button>
                <button
                  type="button"
                  onClick={() => setCopyModalFormat('bank')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                    copyModalFormat === 'bank'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  केवल बैंक डिटेल्स (Bank)
                </button>
                <button
                  type="button"
                  onClick={() => setCopyModalFormat('terms')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                    copyModalFormat === 'terms'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  नियम व शर्तें (Terms)
                </button>
              </div>

              {/* Preview Box */}
              <div>
                <label className="text-[11px] font-bold text-slate-400 mb-1 block">
                  टेक्स्ट प्रिव्यू (Text Preview - यहाँ से भी सिलेक्ट कर सकते हैं):
                </label>
                <textarea
                  readOnly
                  value={
                    copyModalFormat === 'all'
                      ? getFullQuotationText()
                      : copyModalFormat === 'bank'
                      ? getBankDetailsText()
                      : getTermsText()
                  }
                  rows={10}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-emerald-300 focus:outline-hidden resize-none leading-relaxed select-all"
                />
              </div>

              {/* Instant Copy Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyText(getFullQuotationText(), 'पूरा कोटेशन समरी')}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>पूरा कोटेशन कॉपी</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyText(getBankDetailsText(), 'बैंक डिटेल्स')}
                  className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>बैंक डिटेल्स कॉपी</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyText(getTermsText(), 'नियम व शर्तें')}
                  className="py-2.5 px-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>नियम व शर्तें कॉपी</span>
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-800/80 border-t border-slate-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="px-5 py-2 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl text-xs transition cursor-pointer"
              >
                बंद करें (Close)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Print / PDF Notification Toast */}
      {printNotification && (
        <div className="no-print p-3 bg-blue-950/90 border border-blue-500 rounded-xl text-blue-200 text-xs font-bold flex items-center justify-between shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="text-base">🖨️</span>
            <span>{printNotification}</span>
          </div>
          <button
            type="button"
            onClick={() => setPrintNotification(null)}
            className="text-blue-300 hover:text-white text-xs font-bold px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Hidden file input for logo */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleSlotLogoUpload(activeLogoSlotId, e)}
        accept="image/*"
        className="hidden"
      />

      {/* ========================================================================= */}
      {/* ⚙️ PERMANENT MASTER SETTINGS MODAL: SHOP DETAILS, BANK DETAILS & TERMS */}
      {/* ========================================================================= */}
      {showMasterSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl text-white flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950/40 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white">
                    शॉप डिटेल, बैंक डिटेल्स व नियम स्थायी सेटिंग
                  </h3>
                  <p className="text-[11px] text-amber-200">
                    यहाँ सेव किए गए बदलाव हमेशा के लिए सुरक्षित रहेंगे और हर नए कोटेशन में अपने आप दिखेंगे।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMasterSettingsModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-800 bg-slate-950/60 px-4 pt-2 gap-2">
              <button
                type="button"
                onClick={() => setSettingsActiveTab('shop')}
                className={`px-4 py-2 text-xs font-black rounded-t-xl transition cursor-pointer flex items-center gap-1.5 ${
                  settingsActiveTab === 'shop'
                    ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>1. शॉप / दुकान विवरण</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsActiveTab('bank')}
                className={`px-4 py-2 text-xs font-black rounded-t-xl transition cursor-pointer flex items-center gap-1.5 ${
                  settingsActiveTab === 'bank'
                    ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>2. बैंक डिटेल्स</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsActiveTab('terms')}
                className={`px-4 py-2 text-xs font-black rounded-t-xl transition cursor-pointer flex items-center gap-1.5 ${
                  settingsActiveTab === 'terms'
                    ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>3. नियम, शर्तें व वारंटी</span>
              </button>
            </div>

            {/* Content Area */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* TAB 1: SHOP DETAILS */}
              {settingsActiveTab === 'shop' && (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-950/30 border border-amber-800/40 rounded-xl text-xs text-amber-200">
                    🏢 <strong>दुकान / कंपनी हेडर जानकारी:</strong> यह नाम, पता, फोन व जीएसटी नंबर कोटेशन के ऊपरी भाग (Header) और एक्सेल/पीडीएफ में हमेशा के लिए दिखाई देगा।
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      कंपनी / दुकान का नाम (Company / Shop Name):
                    </label>
                    <input
                      type="text"
                      value={formCompanyName}
                      onChange={(e) => setFormCompanyName(e.target.value)}
                      placeholder="उदा. SHRI BALAJI TRADERS"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-300 uppercase focus:outline-hidden focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        पता पंक्ति 1 (Address Line 1):
                      </label>
                      <input
                        type="text"
                        value={formAddressLine1}
                        onChange={(e) => setFormAddressLine1(e.target.value)}
                        placeholder="उदा. GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase focus:outline-hidden focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        पता पंक्ति 2 (Address Line 2):
                      </label>
                      <input
                        type="text"
                        value={formAddressLine2}
                        onChange={(e) => setFormAddressLine2(e.target.value)}
                        placeholder="उदा. UTTAM NAGAR, NEW DELHI - 110059"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase focus:outline-hidden focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        मोबाइल / फोन नंबर (Mobile / Phone):
                      </label>
                      <input
                        type="text"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        placeholder="उदा. MB.:9212244464,"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-400 focus:outline-hidden focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        GSTIN नंबर (GST Number):
                      </label>
                      <input
                        type="text"
                        value={formGstin}
                        onChange={(e) => setFormGstin(e.target.value)}
                        placeholder="उदा. 07BGOPS6824B2Z5"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white uppercase focus:outline-hidden focus:border-amber-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BANK DETAILS */}
              {settingsActiveTab === 'bank' && (
                <div className="space-y-4">
                  <div className="p-3 bg-blue-950/30 border border-blue-800/40 rounded-xl text-xs text-blue-200">
                    🏦 <strong>स्थायी बैंक खाता विवरण:</strong> यह बैंक जानकारी कोटेशन के नीचे (Footer), पीडीएफ और एक्सेल में पेमेंट के लिए प्रदर्शित होती है।
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        खाताधारक का नाम (Account Holder Name):
                      </label>
                      <input
                        type="text"
                        value={formBankAccountName}
                        onChange={(e) => setFormBankAccountName(e.target.value)}
                        placeholder="उदा. SHRI BALAJI TRADERS"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white uppercase focus:outline-hidden focus:border-blue-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        बैंक का नाम (Bank Name):
                      </label>
                      <input
                        type="text"
                        value={formBankName}
                        onChange={(e) => setFormBankName(e.target.value)}
                        placeholder="उदा. HDFC BANK"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-amber-300 uppercase focus:outline-hidden focus:border-blue-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        खाता संख्या (Account Number):
                      </label>
                      <input
                        type="text"
                        value={formBankAccountNo}
                        onChange={(e) => setFormBankAccountNo(e.target.value)}
                        placeholder="उदा. 50200057288602"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-400 focus:outline-hidden focus:border-blue-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        IFSC कोड (IFSC Code):
                      </label>
                      <input
                        type="text"
                        value={formBankIfsc}
                        onChange={(e) => setFormBankIfsc(e.target.value)}
                        placeholder="उदा. HDFC0004334"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white uppercase focus:outline-hidden focus:border-blue-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        शाखा (Branch Name):
                      </label>
                      <input
                        type="text"
                        value={formBankBranch}
                        onChange={(e) => setFormBankBranch(e.target.value)}
                        placeholder="उदा. RAJAPURI"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white uppercase focus:outline-hidden focus:border-blue-400"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: TERMS & CONDITIONS */}
              {settingsActiveTab === 'terms' && (
                <div className="space-y-4">
                  <div className="p-3 bg-purple-950/30 border border-purple-800/40 rounded-xl text-xs text-purple-200 flex items-center justify-between">
                    <div>
                      📜 <strong>नियम व शर्तें (Terms & Conditions) एवं वारंटी:</strong> नीचे दिए गए सभी नियमों को आप हमेशा के लिए बदल सकते हैं या नए नियम जोड़ सकते हैं।
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormTerms([...DEFAULT_SHOP_BANK_TERMS.terms])}
                      className="px-2 py-1 bg-purple-800/60 hover:bg-purple-700 text-purple-200 text-[10px] rounded font-bold transition cursor-pointer shrink-0 ml-2"
                      title="12 मूल नियमों को पुनः लोड करें"
                    >
                      डिफ़ॉल्ट नियम लाएं
                    </button>
                  </div>

                  {/* Terms list */}
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {formTerms.map((term, tIdx) => (
                      <div key={tIdx} className="flex items-start gap-2 bg-slate-950 p-2 rounded-xl border border-slate-800">
                        <span className="text-xs font-bold text-amber-400 pt-1 shrink-0">
                          {tIdx + 1}.
                        </span>
                        <textarea
                          value={term}
                          onChange={(e) => {
                            const updated = [...formTerms];
                            updated[tIdx] = e.target.value;
                            setFormTerms(updated);
                          }}
                          rows={2}
                          className="flex-1 bg-transparent border-0 text-xs text-white focus:outline-hidden resize-none leading-relaxed"
                        />
                        <button
                          type="button"
                          onClick={() => setFormTerms(formTerms.filter((_, idx) => idx !== tIdx))}
                          className="text-red-400 hover:text-red-300 p-1 cursor-pointer shrink-0"
                          title="यह नियम हटाएं"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFormTerms([...formTerms, `${formTerms.length + 1}. नया नियम यहाँ लिखें`])}
                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 border border-dashed border-amber-500/40 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ नया नियम जोड़ें (Add Another Term)</span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        भुगतान नियम (Payment Terms):
                      </label>
                      <input
                        type="text"
                        value={formPaymentTerms}
                        onChange={(e) => setFormPaymentTerms(e.target.value)}
                        placeholder="15. 50% Advance After Deliver 40% Complete workout 10%"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-hidden focus:border-purple-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        वारंटी नियम (Warranty Terms):
                      </label>
                      <input
                        type="text"
                        value={formWarrantyText}
                        onChange={(e) => setFormWarrantyText(e.target.value)}
                        placeholder="Hardware 5 year Profile 20 Years"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-emerald-400 focus:outline-hidden focus:border-purple-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-800/80 border-t border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetMasterSettings}
                className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करें (Reset Defaults)</span>
              </button>

              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setShowMasterSettingsModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  रद्द करें (Cancel)
                </button>
                <button
                  type="button"
                  onClick={handleSaveMasterSettingsPermanently}
                  className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-lg transition cursor-pointer ring-2 ring-emerald-400/40"
                >
                  <Save className="w-4 h-4" />
                  <span>💾 हमेशा के लिए स्थायी सेव करें (Save Permanently)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL PDF MODAL (10-Page Technical Proposal matching user PDF) */}
      {showDetailPdfModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-6xl max-h-[96vh] overflow-y-auto shadow-2xl text-white p-3 sm:p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-sm text-white">
                  DETAIL PDF — विस्तृत तकनीकी कोटेशन (10-Page Technical Proposal)
                </h3>
                <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded border border-amber-500/40">
                  User PDF Format
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailPdfModal(false)}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <X className="w-4 h-4" />
                <span>वापस जाएँ (Back to Quotation)</span>
              </button>
            </div>
            <React.Suspense fallback={<div className="p-12 text-center text-slate-300 font-bold">DETAIL PDF लोड हो रहा है...</div>}>
              <EvaTechnicalQuotationReport
                customer={customer}
                designs={designs}
                defaultQuoteNo={quoteNo}
                onClose={() => setShowDetailPdfModal(false)}
              />
            </React.Suspense>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PRINTABLE QUOTATION SHEET CONTAINER (A4 FORMAT, MATCHING EXCEL 100% ZOOM) */}
      {/* ========================================================================= */}
      <div className="w-full overflow-x-auto pb-8 flex justify-start lg:justify-center bg-slate-200 p-2 sm:p-6 rounded-2xl border border-slate-300">
        <div
          id="shri-balaji-quotation-sheet"
          className={`custom-quotation-sheet report-sheet bg-white text-black shadow-xl mx-auto select-text transition print:shadow-none print:m-0 print:p-0 ${
            viewMode === 'excel_100'
              ? 'w-[794px] min-w-[794px]'
              : 'w-full max-w-[794px]'
          }`}
          style={{
            fontFamily: fontCalibri,
            color: '#000000',
            backgroundColor: '#ffffff',
            minHeight: '1123px', // Exact A4 portrait height at 96 DPI (297mm)
            paddingLeft: '30px', // exact 0.31 inch = 30px left margin
            paddingRight: '0px', // exact 0 margin on right
            paddingTop: '72px',  // exact 0.75 inch = 72px top margin
            paddingBottom: '72px', // exact 0.75 inch = 72px bottom margin
            boxSizing: 'border-box',
          }}
        >
          {/* Inner Content Area: Exactly 640px Table Width or full width if responsive */}
          <div
            className={viewMode === 'excel_100' ? 'w-[640px]' : 'w-full'}
            style={{ boxSizing: 'border-box' }}
          >
            {/* Quick 4 Logo Slot Switcher Bar (Visible above logo on screen) */}
            <div className="no-print mb-2 flex items-center justify-between text-xs bg-slate-100 p-1.5 rounded-lg border border-slate-200">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[11px] text-slate-700">सक्रिय लोगो (Logo Slot):</span>
                {logoSlots.map((slot, sIdx) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      if (!slot.url && !slot.isDefault) {
                        triggerSlotUpload(slot.id);
                      } else {
                        setActiveLogoSlotId(slot.id);
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-black transition cursor-pointer ${
                      slot.id === activeLogoSlotId
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : slot.url
                        ? 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                        : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                    }`}
                    title={slot.name}
                  >
                    स्लॉट {sIdx + 1} {slot.id === activeLogoSlotId ? '✓' : ''}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowLogoManagerModal(true)}
                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
              >
                <ImageIcon className="w-3 h-3" />
                <span>4 लोगो बदलें/मैनेज करें</span>
              </button>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* HEADER: LOGO (ROWS 1-7, 296x125 px, x=0, y=3) & TOP RIGHT D1:D5 */}
            {/* ------------------------------------------------------------- */}
            <div
              className="relative w-full"
              style={{
                height: '133px', // Rows 1-7 = 7 * 19px = 133px
                marginBottom: '19px', // Row 8 spacer
              }}
            >
              {/* Logo: Size 296 × 125 px, placed at x=0, y=3 px */}
              <div
                className="absolute left-0 top-[3px] group/logo"
                style={{
                  width: '296px',
                  height: '125px',
                  boxSizing: 'border-box',
                }}
              >
                <img
                  src={currentLogoUrl}
                  alt={activeLogo.name || 'Company Logo'}
                  style={{
                    width: '296px',
                    height: '125px',
                    objectFit: 'contain',
                    objectPosition: 'left top',
                  }}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo_shree_balaji_duron_679x286.svg';
                  }}
                />

                {/* Quick overlay buttons in edit mode */}
                {isEditMode && (
                  <div className="no-print absolute -bottom-2 left-0 flex items-center gap-1 opacity-80 hover:opacity-100 transition">
                    <button
                      type="button"
                      onClick={() => setShowLogoManagerModal(true)}
                      className="text-[10px] bg-slate-900/90 text-white px-2 py-0.5 rounded shadow cursor-pointer flex items-center gap-1"
                    >
                      <ImageIcon className="w-2.5 h-2.5 text-indigo-300" />
                      <span>4 लोगो स्लॉट</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerSlotUpload(activeLogoSlotId)}
                      className="text-[10px] bg-indigo-900/90 text-white px-2 py-0.5 rounded shadow cursor-pointer flex items-center gap-1"
                    >
                      <Upload className="w-2.5 h-2.5" />
                      <span>यह बदलें</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Top Right: Starting at Column D (x = A(42) + B(301) + C(102) = 445 px, rows 1-5, Calibri 11) */}
              <div
                className="absolute text-left"
                style={{
                  left: '445px',
                  top: '0px',
                  width: viewMode === 'excel_100' ? '195px' : 'calc(100% - 445px)',
                  fontFamily: fontCalibri,
                  fontSize: '11pt',
                  lineHeight: '19px',
                }}
              >
                {/* Master shop settings quick button */}
                {isEditMode && (
                  <div className="no-print -mt-6 mb-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpenMasterSettings('shop')}
                      className="text-[9px] text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-400 px-2 py-0.5 rounded font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                      title="दुकान/शॉप विवरण हमेशा के लिए स्थायी रूप से बदलें"
                    >
                      <Settings className="w-2.5 h-2.5 text-amber-800" />
                      <span>⚙️ स्थायी शॉप सेटिंग</span>
                    </button>
                  </div>
                )}

                {/* Row 1 (y=0 to 19): SHRI BALAJI TRADERS */}
                <div style={{ height: '19px', overflow: 'hidden' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full font-bold uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0"
                    />
                  ) : (
                    <span className="font-bold uppercase text-black">{companyName}</span>
                  )}
                </div>

                {/* Row 2 (y=19 to 38): GROUND FLOOR, K-39, RAJAPURI MAIN ROAD, */}
                <div style={{ height: '19px', overflow: 'hidden' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      className="w-full uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0 text-slate-800"
                    />
                  ) : (
                    <span className="uppercase text-slate-900 whitespace-nowrap">{addressLine1}</span>
                  )}
                </div>

                {/* Row 3 (y=38 to 57): UTTAM NAGAR, NEW DELHI - 110059 */}
                <div style={{ height: '19px', overflow: 'hidden' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      className="w-full uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0 text-slate-800"
                    />
                  ) : (
                    <span className="uppercase text-slate-900 whitespace-nowrap">{addressLine2}</span>
                  )}
                </div>

                {/* Row 4 (y=57 to 76): MB.:9212244464, */}
                <div style={{ height: '19px', overflow: 'hidden' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full font-bold uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0 text-slate-900"
                    />
                  ) : (
                    <span className="font-bold uppercase text-slate-900">{phone}</span>
                  )}
                </div>

                {/* Row 5 (y=76 to 95): 07BGOPS6824B2Z5 */}
                <div style={{ height: '19px', overflow: 'hidden' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value)}
                      className="w-full uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0 text-slate-800"
                    />
                  ) : (
                    <span className="uppercase text-slate-900 font-medium">{gstin}</span>
                  )}
                </div>

                {showFormInputs && (
                  <button
                    type="button"
                    onClick={() => handleOpenMasterSettings('shop')}
                    className="no-print mt-1 text-[10px] text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-400 px-2 py-0.5 rounded font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                    title="शॉप डिटेल हमेशा के लिए स्थायी रूप से बदलें"
                  >
                    <Settings className="w-3 h-3 text-amber-800" />
                    <span>⚙️ स्थायी शॉप सेटिंग</span>
                  </button>
                )}
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* ROW 9: QUOTATION NUMBER (COL A) & DATE (COL D & E) */}
            {/* ------------------------------------------------------------- */}
            <div
              className="flex items-center justify-between w-full"
              style={{
                height: '19px',
                lineHeight: '19px',
                fontFamily: fontCalibri,
                fontSize: '11pt',
                marginBottom: '38px', // Rows 10 and 11 spacers (2 * 19px = 38px)
              }}
            >
              {/* Left Column A: "Quot No. : 001" */}
              <div className="flex items-center gap-1.5" style={{ width: '240px' }}>
                <span className="text-black">Quot No. :</span>
                {showFormInputs ? (
                  <input
                    type="text"
                    value={quoteNo}
                    onChange={(e) => setQuoteNo(e.target.value)}
                    className="w-24 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] p-0 m-0"
                    placeholder="001"
                  />
                ) : (
                  <span>{quoteNo}</span>
                )}
              </div>

              {/* Right Column D & E: “Date :” (right align in Col D, 95px) / today's date (left align in Col E, 100px) */}
              <div className="flex items-center">
                <span style={{ width: `${colWidthD}px`, textAlign: 'right', paddingRight: '4px' }}>Date :</span>
                <div style={{ width: `${colWidthE}px`, textAlign: 'left' }}>
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={quoteDate}
                      onChange={(e) => setQuoteDate(e.target.value)}
                      className="w-24 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] p-0 m-0"
                      placeholder="DD-MM-YYYY"
                    />
                  ) : (
                    <span>{quoteDate}</span>
                  )}
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* ITEM TABLE (ROW 12 HEADING, ROW 13+ ITEMS) */}
            {/* Columns: A=42px, B=301px, C=102px (DESIGN NAME widened), D=95px, E=100px */}
            {/* Total: 640px. Thin black border on all cells (1px solid black) */}
            {/* ------------------------------------------------------------- */}
            <div className="w-full">
              <table
                className="w-full border-collapse"
                style={{
                  borderCollapse: 'collapse',
                  border: '1px solid #000000',
                  width: viewMode === 'excel_100' ? `${totalTableWidth}px` : '100%',
                }}
              >
                {/* Table Colgroup for strict pixel lock in 100% mode */}
                {viewMode === 'excel_100' && (
                  <colgroup>
                    <col style={{ width: `${colWidthA}px` }} />
                    <col style={{ width: `${colWidthB}px` }} />
                    <col style={{ width: `${colWidthC}px` }} />
                    <col style={{ width: `${colWidthD}px` }} />
                    <col style={{ width: `${colWidthE}px` }} />
                  </colgroup>
                )}

                {/* ROW 12: HEADING ROW (Height: 19px) */}
                <thead>
                  <tr
                    style={{
                      height: '19px',
                      borderBottom: '1px solid #000000',
                    }}
                  >
                    {/* A12: S.NO. (Trebuchet MS 9.5 Bold, center, border) */}
                    <th
                      style={{
                        width: viewMode === 'excel_100' ? `${colWidthA}px` : '42px',
                        fontFamily: fontTrebuchet,
                        fontSize: '9.5pt',
                        fontWeight: 'bold',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        borderRight: '1px solid #000000',
                        borderBottom: '1px solid #000000',
                        padding: '0 2px',
                      }}
                    >
                      S.NO.
                    </th>

                    {/* B12: DISCRIPTION (Trebuchet MS 9.5 Bold, center, border) */}
                    <th
                      style={{
                        width: viewMode === 'excel_100' ? `${colWidthB}px` : 'auto',
                        fontFamily: fontTrebuchet,
                        fontSize: '9.5pt',
                        fontWeight: 'bold',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        borderRight: '1px solid #000000',
                        borderBottom: '1px solid #000000',
                        padding: '0 2px',
                      }}
                    >
                      DISCRIPTION
                    </th>

                    {/* C12: DESIGN NAME (Trebuchet MS 9.5 Bold, center, border - Widened to 102px for PDF/View!) */}
                    <th
                      style={{
                        width: viewMode === 'excel_100' ? `${colWidthC}px` : '102px',
                        fontFamily: fontTrebuchet,
                        fontSize: '9.5pt',
                        fontWeight: 'bold',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        borderRight: '1px solid #000000',
                        borderBottom: '1px solid #000000',
                        padding: '0 4px',
                      }}
                    >
                      DESIGN NAME
                    </th>

                    {/* D12 & E12: GLASS (Calibri 11 Bold, center, border, Colspan 2 = 195px) */}
                    <th
                      colSpan={2}
                      style={{
                        width: viewMode === 'excel_100' ? `${colWidthD + colWidthE}px` : '195px',
                        fontFamily: fontCalibri,
                        fontSize: '11pt',
                        fontWeight: 'bold',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        borderBottom: '1px solid #000000',
                        padding: '0 2px',
                      }}
                    >
                      GLASS
                    </th>
                  </tr>
                </thead>

                {/* ROW 13+: ITEM ROWS (Height: 240px, thin border on all cells) */}
                <tbody>
                  {items.map((item) => {
                    return (
                      <tr
                        key={item.id}
                        className="page-break-inside-avoid relative group/row"
                        style={{
                          height: `${drawingHeight}px`,
                          borderBottom: '1px solid #000000',
                        }}
                      >
                        {/* A13: Serial No. (center, Times New Roman 10) */}
                        <td
                          style={{
                            width: viewMode === 'excel_100' ? `${colWidthA}px` : '42px',
                            height: `${drawingHeight}px`,
                            fontFamily: fontTimes,
                            fontSize: '10pt',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            borderRight: '1px solid #000000',
                            borderBottom: '1px solid #000000',
                            padding: '2px',
                            boxSizing: 'border-box',
                          }}
                        >
                          <span className="hidden print:block pdf-export-show">{item.sNo}</span>
                          <div className="print:hidden pdf-export-hide">
                            {showFormInputs ? (
                              <input
                                type="text"
                                value={item.sNo}
                                onChange={(e) => handleUpdateItem(item.id, 'sNo', e.target.value)}
                                className="w-8 text-center bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden font-serif text-[10pt]"
                              />
                            ) : (
                              <span>{item.sNo}</span>
                            )}
                          </div>

                          {/* Delete row button in edit mode */}
                          {showFormInputs && items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              className="no-print block mx-auto mt-2 text-red-500 hover:text-red-700 cursor-pointer p-1"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>

                        {/* B13: Product image box (301 × 240 px, Times New Roman 10, top/center) */}
                        <td
                          style={{
                            width: viewMode === 'excel_100' ? `${colWidthB}px` : 'auto',
                            height: `${drawingHeight}px`,
                            fontFamily: fontTimes,
                            fontSize: '10pt',
                            verticalAlign: 'middle',
                            textAlign: 'center',
                            borderRight: '1px solid #000000',
                            borderBottom: '1px solid #000000',
                            padding: '2px',
                            boxSizing: 'border-box',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            className="w-full h-full flex flex-col items-center justify-center"
                            style={{
                              width: viewMode === 'excel_100' ? `${colWidthB - 4}px` : '100%',
                              height: `${drawingHeight - 4}px`,
                            }}
                          >
                            {(() => {
                              const targetFrames = (item.frames && item.frames.length > 0)
                                ? item.frames
                                : item.frame
                                ? [item.frame]
                                : [];
                              const targetCouplings = item.couplings || item.projectData?.couplings || [];

                              if (targetFrames.length > 0) {
                                return (
                                  <div className="w-full h-full flex items-center justify-center p-1 bg-white">
                                    <CadElevationDrawing
                                      frame={targetFrames[0]}
                                      frames={targetFrames}
                                      couplings={targetCouplings}
                                      width="100%"
                                      height={drawingHeight - 10}
                                      showDimensions={true}
                                      showLabels={false}
                                      showHandles={true}
                                      showArrows={true}
                                      excelLegibilityMode={true}
                                      allowEnlarge={true}
                                    />
                                  </div>
                                );
                              }

                              return <div className="text-slate-400 text-xs italic">Product Photo</div>;
                            })()}

                            {/* Dimension edit bar in edit mode */}
                            {showFormInputs && (
                              <div className="no-print mt-1 flex items-center justify-center gap-1 text-[9px] text-slate-600 bg-slate-50 px-1 py-0.5 rounded border border-slate-200">
                                <span>W:</span>
                                <input
                                  type="number"
                                  value={item.width}
                                  onChange={(e) =>
                                    handleUpdateItem(item.id, 'width', Number(e.target.value))
                                  }
                                  className="w-11 px-1 border border-slate-300 rounded font-mono text-center text-[9px]"
                                />
                                <span>H:</span>
                                <input
                                  type="number"
                                  value={item.height}
                                  onChange={(e) =>
                                    handleUpdateItem(item.id, 'height', Number(e.target.value))
                                  }
                                  className="w-11 px-1 border border-slate-300 rounded font-mono text-center text-[9px]"
                                />
                                <span className="text-[8px] text-slate-500 font-mono">mm</span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* C13: DESIGN NAME (Times New Roman 10, center, wrap — 102px generous width for PDF!) */}
                        <td
                          style={{
                            width: viewMode === 'excel_100' ? `${colWidthC}px` : '102px',
                            height: `${drawingHeight}px`,
                            fontFamily: fontTimes,
                            fontSize: '10pt',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            borderRight: '1px solid #000000',
                            borderBottom: '1px solid #000000',
                            padding: '4px',
                            boxSizing: 'border-box',
                            whiteSpace: 'normal',
                            wordBreak: 'break-word',
                          }}
                        >
                          <span className="hidden print:block pdf-export-show uppercase font-serif font-normal text-[10.5pt]">
                            {item.designName}
                          </span>
                          <div className="print:hidden pdf-export-hide">
                            {showFormInputs ? (
                              <textarea
                                value={item.designName}
                                onChange={(e) => handleUpdateItem(item.id, 'designName', e.target.value)}
                                rows={2}
                                className="w-full text-center uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden resize-none font-serif text-[10pt] font-normal"
                                placeholder="3 TRACK"
                              />
                            ) : (
                              <span className="uppercase font-serif font-normal">{item.designName}</span>
                            )}
                          </div>
                        </td>

                        {/* D13 & E13: GLASS e.g. "6 MM CLEAR TOUGHNED" (Calibri 11, center, wrap, Colspan 2 = 195px) */}
                        <td
                          colSpan={2}
                          style={{
                            width: viewMode === 'excel_100' ? `${colWidthD + colWidthE}px` : '195px',
                            height: `${drawingHeight}px`,
                            fontFamily: fontCalibri,
                            fontSize: '11pt',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            borderBottom: '1px solid #000000',
                            padding: '4px',
                            boxSizing: 'border-box',
                            whiteSpace: 'normal',
                            wordBreak: 'break-word',
                          }}
                        >
                          <span className="hidden print:block pdf-export-show uppercase font-semibold">
                            {item.glass}
                          </span>
                          <div className="print:hidden pdf-export-hide">
                            {showFormInputs ? (
                              <textarea
                                value={item.glass}
                                onChange={(e) => handleUpdateItem(item.id, 'glass', e.target.value)}
                                rows={2}
                                className="w-full text-center uppercase bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden resize-none text-[11pt]"
                                placeholder="6 MM CLEAR TOUGHNED"
                              />
                            ) : (
                              <span className="uppercase">{item.glass}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* ROWS 17-20: PRICE TABLE (EXACTLY AS USER'S EXCEL SPEC) */}
            {/* C17, D17, E17: Sq.Ft. / Per Sq.Ft Amt / PRICE (Calibri 11, center, border) */}
            {/* B18, C18, D18, E18: upvc Windows & Door, 278, 570, =D18*C18 (Calibri 11) */}
            {/* B19, E19: CARTAGE AMOUNT, 1800 (Calibri 11) */}
            {/* B20, E20: TOTAL AMOUNT, =SUM(E18:E19) (Calibri 11) */}
            {/* E column format: ₹ #,##0.00, D column format: ₹ left align */}
            {/* ------------------------------------------------------------- */}
            {showCommercialSummary && (
              <div
                className="w-full mt-4 page-break-inside-avoid"
                style={{
                  width: viewMode === 'excel_100' ? `${totalTableWidth}px` : '100%',
                }}
              >
                <table
                  className="w-full border-collapse"
                  style={{
                    borderCollapse: 'collapse',
                    width: viewMode === 'excel_100' ? `${totalTableWidth}px` : '100%',
                    fontFamily: fontCalibri,
                    fontSize: '11pt',
                  }}
                >
                  {viewMode === 'excel_100' && (
                    <colgroup>
                      <col style={{ width: `${colWidthA}px` }} />
                      <col style={{ width: `${colWidthB}px` }} />
                      <col style={{ width: `${colWidthC}px` }} />
                      <col style={{ width: `${colWidthD}px` }} />
                      <col style={{ width: `${colWidthE}px` }} />
                    </colgroup>
                  )}
                  <tbody>
                    {/* ROW 17: Price Table Heading (Height: 19px) */}
                    <tr style={{ height: '19px' }}>
                      {/* Col A: empty spacer */}
                      <td style={{ width: `${colWidthA}px`, border: 'none' }} />

                      {/* Col B: empty cell with border */}
                      <td
                        style={{
                          width: viewMode === 'excel_100' ? `${colWidthB}px` : 'auto',
                          border: '1px solid #000000',
                          backgroundColor: '#f8fafc',
                        }}
                      />

                      {/* Col C17: Sq.Ft. (Calibri 11, center, thin border) */}
                      <td
                        style={{
                          width: `${colWidthC}px`,
                          border: '1px solid #000000',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#8EA9DB',
                          color: '#000000',
                          padding: '2px 4px',
                          fontWeight: '500',
                        }}
                      >
                        Sq.Ft.
                      </td>

                      {/* Col D17: Per Sq.Ft Amt (Calibri 11, center, thin border) */}
                      <td
                        style={{
                          width: `${colWidthD}px`,
                          border: '1px solid #000000',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#8EA9DB',
                          color: '#000000',
                          padding: '2px 4px',
                          fontWeight: '500',
                        }}
                      >
                        Per Sq.Ft Amt
                      </td>

                      {/* Col E17: PRICE (Calibri 11, center, thin border) */}
                      <td
                        style={{
                          width: `${colWidthE}px`,
                          border: '1px solid #000000',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#8EA9DB',
                          color: '#000000',
                          padding: '2px 4px',
                          fontWeight: '500',
                        }}
                      >
                        PRICE
                      </td>
                    </tr>

                    {/* ROW 18: upvc Windows & Door, 278, 570, =D18*C18 */}
                    <tr style={{ height: '19px' }}>
                      <td style={{ border: 'none' }} />

                      {/* B18: upvc Windows & Door */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          padding: '2px 6px',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#F8CBAD',
                          color: '#000000',
                        }}
                      >
                        {showFormInputs ? (
                          <input
                            type="text"
                            value={itemTitle}
                            onChange={(e) => setItemTitle(e.target.value)}
                            className="w-full bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] p-0 m-0"
                          />
                        ) : (
                          <span>{itemTitle}</span>
                        )}
                      </td>

                      {/* C18: totalSqFt (278) */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          padding: '2px 4px',
                        }}
                      >
                        {showFormInputs ? (
                          <input
                            type="number"
                            value={totalSqFt}
                            onChange={(e) => setTotalSqFt(Number(e.target.value))}
                            className="w-full text-center bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] p-0 m-0 font-mono"
                          />
                        ) : (
                          <span>{totalSqFt}</span>
                        )}
                      </td>

                      {/* D18: ratePerSqFt (570) - format ₹ left align */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          textAlign: 'left',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          padding: '2px 6px',
                        }}
                      >
                        {showFormInputs ? (
                          <div className="flex items-center gap-0.5">
                            <span>₹</span>
                            <input
                              type="number"
                              value={ratePerSqFt}
                              onChange={(e) => setRatePerSqFt(Number(e.target.value))}
                              className="w-full text-left bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] p-0 m-0 font-mono"
                            />
                          </div>
                        ) : (
                          <span>₹ {ratePerSqFt.toFixed(2)}</span>
                        )}
                      </td>

                      {/* E18: price = =D18*C18 - format ₹ #,##0.00 right align */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          textAlign: 'right',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          padding: '2px 6px',
                        }}
                      >
                        {showFormInputs ? (
                          <input
                            type="number"
                            value={effectivePrice}
                            onChange={(e) => setManualPriceOverride(Number(e.target.value))}
                            className="w-full text-right bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] p-0 m-0 font-mono"
                          />
                        ) : (
                          <span>
                            ₹ {effectivePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>
                    </tr>

                    {/* ROW 19: CARTAGE AMOUNT, 1800 */}
                    <tr style={{ height: '19px' }}>
                      <td style={{ border: 'none' }} />

                      {/* B19: CARTAGE AMOUNT */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          padding: '2px 6px',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#F8CBAD',
                          color: '#000000',
                        }}
                      >
                        CARTAGE AMOUNT
                      </td>

                      {/* C19: blank */}
                      <td style={{ border: '1px solid #000000', backgroundColor: '#ffffff' }} />

                      {/* D19: blank */}
                      <td style={{ border: '1px solid #000000', backgroundColor: '#ffffff' }} />

                      {/* E19: cartageAmount - format ₹ #,##0.00 right align */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          textAlign: 'right',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          padding: '2px 6px',
                        }}
                      >
                        {showFormInputs ? (
                          <input
                            type="number"
                            value={cartageAmount}
                            onChange={(e) => setCartageAmount(Number(e.target.value))}
                            className="w-full text-right bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] p-0 m-0 font-mono"
                          />
                        ) : (
                          <span>
                            ₹ {cartageAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>
                    </tr>

                    {/* ROW 20: TOTAL AMOUNT, =SUM(E18:E19) */}
                    <tr style={{ height: '19px' }}>
                      <td style={{ border: 'none' }} />

                      {/* B20: TOTAL AMOUNT */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          padding: '2px 6px',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          fontWeight: 'bold',
                          backgroundColor: '#F8CBAD',
                          color: '#000000',
                        }}
                      >
                        TOTAL AMOUNT
                      </td>

                      {/* C20: blank */}
                      <td style={{ border: '1px solid #000000', backgroundColor: '#ffffff' }} />

                      {/* D20: blank */}
                      <td style={{ border: '1px solid #000000', backgroundColor: '#ffffff' }} />

                      {/* E20: totalAmount - format ₹ #,##0.00 right align, bold */}
                      <td
                        style={{
                          border: '1px solid #000000',
                          textAlign: 'right',
                          verticalAlign: 'middle',
                          fontFamily: fontCalibri,
                          fontSize: '11pt',
                          fontWeight: 'bold',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          padding: '2px 6px',
                        }}
                      >
                        {showFormInputs ? (
                          <input
                            type="number"
                            value={effectiveTotal}
                            onChange={(e) => setManualTotalOverride(Number(e.target.value))}
                            className="w-full text-right bg-transparent border-b border-dashed border-slate-400 focus:outline-hidden text-[11pt] font-bold p-0 m-0 font-mono"
                          />
                        ) : (
                          <span>
                            ₹ {effectiveTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* BELOW TABLE: TERMS & CONDITIONS (CALIBRI 11, MUST WRAP WITHIN 640px) */}
            {/* Text breaking into the next line so it never extends off-page! */}
            {/* ------------------------------------------------------------- */}
            <div
              className="mt-6 space-y-1 page-break-inside-avoid"
              style={{
                fontFamily: fontCalibri,
                fontSize: '11pt',
                lineHeight: '19px',
                width: viewMode === 'excel_100' ? `${totalTableWidth}px` : '100%',
                maxWidth: `${totalTableWidth}px`,
                boxSizing: 'border-box',
                overflowWrap: 'break-word',
                wordBreak: 'break-word',
              }}
            >
              {/* Heading: "Terms & Conditions" */}
              <div className="flex items-center justify-between pb-1">
                <h3 className="font-bold underline text-[11pt] text-black m-0">Terms & Conditions</h3>
                <div className="flex items-center gap-2">
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={() => handleOpenMasterSettings('terms')}
                      className="no-print text-[10px] text-purple-800 bg-purple-100 hover:bg-purple-200 border border-purple-400 px-2 py-0.5 rounded font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                      title="नियम व शर्तें हमेशा के लिए स्थायी रूप से बदलें"
                    >
                      <Settings className="w-3 h-3 text-purple-800" />
                      <span>⚙️ स्थायी नियम सेटिंग</span>
                    </button>
                  )}
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={() => setTerms([...terms, `${terms.length + 1}. New term clause text.`])}
                      className="no-print text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>नियम जोड़ें</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 12 Numbered Points (Calibri 11, each point strictly wrapping within 640px) */}
              <div className="space-y-1 text-black" style={{ width: '100%', maxWidth: '100%' }}>
                {terms.map((termText, idx) => (
                  <div
                    key={idx}
                    className="group/term w-full"
                    style={{
                      width: '100%',
                      maxWidth: `${totalTableWidth}px`,
                      boxSizing: 'border-box',
                    }}
                  >
                    {showFormInputs ? (
                      <div className="w-full flex items-start gap-1">
                        <textarea
                          value={termText}
                          onChange={(e) => {
                            const updated = [...terms];
                            updated[idx] = e.target.value;
                            setTerms(updated);
                          }}
                          rows={termText.length > 80 ? 2 : 1}
                          className="w-full bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] p-0 m-0 resize-none font-sans overflow-hidden text-black"
                          style={{
                            fontFamily: fontCalibri,
                            wordBreak: 'break-word',
                            overflowWrap: 'break-word',
                            whiteSpace: 'pre-wrap',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setTerms(terms.filter((_, i) => i !== idx))}
                          className="no-print text-red-400 hover:text-red-600 opacity-0 group-hover/term:opacity-100 transition p-0.5 cursor-pointer shrink-0"
                          title="Delete term"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <p
                        className="text-[11pt] leading-[19px] text-black m-0"
                        style={{
                          width: '100%',
                          maxWidth: `${totalTableWidth}px`,
                          wordBreak: 'break-word',
                          overflowWrap: 'break-word',
                          whiteSpace: 'normal',
                        }}
                      >
                        {termText}
                      </p>
                    )}
                  </div>
                ))}

                {/* Bold Line 1: Payment Terms */}
                {/* "15. 50% Advance After Deliver 40% Complete workout 10%" */}
                <div
                  className="pt-1 font-bold text-black text-[11pt] leading-[19px]"
                  style={{
                    width: '100%',
                    maxWidth: `${totalTableWidth}px`,
                    wordBreak: 'break-word',
                    overflowWrap: 'break-word',
                    whiteSpace: 'normal',
                  }}
                >
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      className="w-full font-bold bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] text-black"
                      style={{ fontFamily: fontCalibri }}
                    />
                  ) : (
                    <span>{paymentTerms.startsWith('15.') ? paymentTerms : `15. ${paymentTerms}`}</span>
                  )}
                </div>

                {/* Bold Line 2: "WARRANTY :-" */}
                <div className="pt-1 font-bold text-black text-[11pt] leading-[19px]">
                  WARRANTY :-
                </div>

                {/* Bold Line 3: "Hardware 5 year Profile 20 Years" */}
                <div
                  className="font-bold text-black text-[11pt] leading-[19px]"
                  style={{
                    width: '100%',
                    maxWidth: `${totalTableWidth}px`,
                    wordBreak: 'break-word',
                    overflowWrap: 'break-word',
                    whiteSpace: 'normal',
                  }}
                >
                  {showFormInputs ? (
                    <input
                      type="text"
                      value={warrantyText}
                      onChange={(e) => setWarrantyText(e.target.value)}
                      className="w-full font-bold bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[11pt] leading-[19px] text-black"
                      style={{ fontFamily: fontCalibri }}
                    />
                  ) : (
                    <span>{warrantyText}</span>
                  )}
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* BANK DETAILS: CALIBRI 14 (HEADING BOLD, ROW HEIGHT 24px) */}
            {/* ------------------------------------------------------------- */}
            <div
              className="mt-6 space-y-1 page-break-inside-avoid"
              style={{
                fontFamily: fontCalibri,
                fontSize: '14pt',
                width: viewMode === 'excel_100' ? `${totalTableWidth}px` : '100%',
                maxWidth: `${totalTableWidth}px`,
                boxSizing: 'border-box',
              }}
            >
              {/* Heading: "Bank Details:" (Calibri 14 Bold, height 24px) */}
              <div
                className="flex items-center justify-between"
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontWeight: 'bold',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                <span>Bank Details:</span>
                {isEditMode && (
                  <button
                    type="button"
                    onClick={() => handleOpenMasterSettings('bank')}
                    className="no-print text-[10px] text-blue-800 bg-blue-100 hover:bg-blue-200 border border-blue-400 px-2 py-0.5 rounded font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                    title="बैंक डिटेल्स हमेशा के लिए स्थायी रूप से बदलें"
                  >
                    <Settings className="w-3 h-3 text-blue-800" />
                    <span>⚙️ स्थायी बैंक सेटिंग</span>
                  </button>
                )}
              </div>

              {/* Line 1: Account Name : Shri Balaji Traders */}
              <div
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                {showFormInputs ? (
                  <div className="flex items-center gap-1">
                    <span>Account Name :</span>
                    <input
                      type="text"
                      value={bankAccountName}
                      onChange={(e) => setBankAccountName(e.target.value)}
                      className="flex-1 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[14pt] p-0 m-0"
                    />
                  </div>
                ) : (
                  <span>Account Name : {bankAccountName}</span>
                )}
              </div>

              {/* Line 2: Bank Name : HDFC BANK */}
              <div
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                {showFormInputs ? (
                  <div className="flex items-center gap-1">
                    <span>Bank Name :</span>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="flex-1 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[14pt] p-0 m-0"
                    />
                  </div>
                ) : (
                  <span>Bank Name : {bankName}</span>
                )}
              </div>

              {/* Line 3: Account No. : 50200105544401 */}
              <div
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                {showFormInputs ? (
                  <div className="flex items-center gap-1">
                    <span>Account No. :</span>
                    <input
                      type="text"
                      value={bankAccountNo}
                      onChange={(e) => setBankAccountNo(e.target.value)}
                      className="flex-1 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[14pt] p-0 m-0 font-mono"
                    />
                  </div>
                ) : (
                  <span>Account No. : {bankAccountNo}</span>
                )}
              </div>

              {/* Line 4: IFSC Code : HDFC0004334 */}
              <div
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                {showFormInputs ? (
                  <div className="flex items-center gap-1">
                    <span>IFSC Code :</span>
                    <input
                      type="text"
                      value={bankIfsc}
                      onChange={(e) => setBankIfsc(e.target.value)}
                      className="flex-1 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[14pt] p-0 m-0 font-mono"
                    />
                  </div>
                ) : (
                  <span>IFSC Code : {bankIfsc}</span>
                )}
              </div>

              {/* Line 5: Branch : RAJAPURI */}
              <div
                style={{
                  height: '24px',
                  lineHeight: '24px',
                  fontSize: '14pt',
                  color: '#000000',
                }}
              >
                {showFormInputs ? (
                  <div className="flex items-center gap-1">
                    <span>Branch :</span>
                    <input
                      type="text"
                      value={bankBranch}
                      onChange={(e) => setBankBranch(e.target.value)}
                      className="flex-1 bg-transparent border-b border-dashed border-slate-300 focus:outline-hidden text-[14pt] p-0 m-0"
                    />
                  </div>
                ) : (
                  <span>Branch : {bankBranch}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
