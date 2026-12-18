import ExcelJS from 'exceljs';
import { UPVCProject, UPVCFrame } from '../types/upvc';
import {
  calculateAssemblyBounds,
  DEFAULT_COLORS,
  generateCuttingSchedule,
  calculateBOM,
} from './upvcCalculations';
import { downloadBlob, svgElementToPngDataUrl } from './exportUtils';
import { getGlassDisplayName } from './glassUtils';
import { renderCadElevationSvgString } from '../components/CadElevationDrawing';
import { calculateHandlePlacement } from './handlePlacement';

export interface ExcelExportRow {
  srNo: number | string;
  drawingName: string;
  dimensions?: string;
  glassName?: string;
  series?: string;
  color?: string;
  qty: number;
  area?: string;
  rate?: string;
  amount?: string;
  drawingImageBase64?: string;
  frame?: UPVCFrame;
  frames?: UPVCFrame[];
  couplings?: any[];
}

export interface ExcelQuotationOptions {
  project: UPVCProject;
  companyProfile?: {
    name?: string;
    companyName?: string;
    tagline?: string;
    address?: string;
    phone?: string;
    phone2?: string;
    email?: string;
    gstin?: string;
    logoUrl?: string;
    bankName?: string;
    accountName?: string;
    accountNo?: string;
    ifsc?: string;
    branch?: string;
    upiId?: string;
  };
  clientName?: string;
  refNo?: string;
  quoteDate?: string;
  validUntil?: string;
  siteAddress?: string;
  clientPhone?: string;
  clientEmail?: string;
  rows?: ExcelExportRow[];
  summary?: {
    baseItemLabel?: string;
    totalArea?: string;
    rate?: string;
    basePrice?: string;
    charges?: Array<{ label: string; amount: string }>;
    totalAmountLabel?: string;
    totalAmount?: string;
    advanceAmountLabel?: string;
    advanceAmount?: string;
    balanceLabel?: string;
    balanceAmount?: string;
  };
  terms?: string[];
  guaranteeTerms?: string[];
  filename?: string;
  columnWidths?: Partial<ExcelColumnWidths>;
  customColumns?: Array<{ id: string; name: string; width?: number }>;
}

export interface ExcelColumnWidths {
  sr: number;        // Sr No (Col A)
  cad: number;       // CAD Drawing (Col B)
  name: number;      // Window/Door Name & Type (Col C)
  dim: number;       // Dimensions W × H mm (Col D)
  series: number;    // Series & Color (Col E)
  glass: number;     // Glass Spec (Col F)
  qty: number;       // Qty (Col G)
  area: number;      // Area Sq.Ft (Col H)
  rate: number;      // Rate Rs./Sq.Ft (Col I)
  amount: number;    // Total Amount Rs. (Col J)
  [colKey: string]: number | undefined;
}

export const DEFAULT_EXCEL_COLUMN_WIDTHS: ExcelColumnWidths = {
  sr: 8,
  cad: 36,
  name: 30,
  dim: 22,
  series: 22,
  glass: 24,
  qty: 10,
  area: 15,
  rate: 16,
  amount: 20,
};

export const EXCEL_COLUMN_STORAGE_KEY = 'upvc_excel_column_widths';

export function getSavedExcelColumnWidths(): ExcelColumnWidths {
  try {
    const raw = localStorage.getItem(EXCEL_COLUMN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_EXCEL_COLUMN_WIDTHS,
        ...parsed,
      };
    }
  } catch (e) {
    console.warn('Failed to parse saved excel column widths:', e);
  }
  return { ...DEFAULT_EXCEL_COLUMN_WIDTHS };
}

export function saveExcelColumnWidths(widths: Partial<ExcelColumnWidths>): ExcelColumnWidths {
  try {
    const current = getSavedExcelColumnWidths();
    const updated = { ...current, ...widths };
    localStorage.setItem(EXCEL_COLUMN_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.warn('Failed to save excel column widths:', e);
    return { ...DEFAULT_EXCEL_COLUMN_WIDTHS, ...widths };
  }
}

export interface ElevationSheetColumnWidths {
  sNo: number;         // Col A: 42px (5.3 in Excel)
  discription: number; // Col B: 321px (45.1 in Excel)
  designName: number;  // Col C: 82px (11.0 in Excel)
  glass: number;       // Col D: 95px (12.9 in Excel)
  priceCol?: number;   // Col E: 100px (13.6 in Excel)
  rowHeight: number;   // CAD drawing row height in pt (180 pt = 240px)
}

export const DEFAULT_ELEVATION_SHEET_COLUMN_WIDTHS: ElevationSheetColumnWidths = {
  sNo: 5.3,         // Col A: 42px
  discription: 42.5, // Col B: 301px
  designName: 13.5,  // Col C: 102px (increased width for DESIGN NAME in PDF/Excel)
  glass: 12.9,       // Col D: 95px
  priceCol: 13.6,    // Col E: 100px
  rowHeight: 180,
};

export const ELEVATION_SHEET_STORAGE_KEY = 'upvc_elevation_sheet_excel_col_widths';

export function getSavedElevationSheetExcelColWidths(): ElevationSheetColumnWidths {
  try {
    const saved = localStorage.getItem(ELEVATION_SHEET_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...DEFAULT_ELEVATION_SHEET_COLUMN_WIDTHS,
        ...parsed,
      };
    }
  } catch (e) {
    console.warn('Failed to parse saved elevation sheet excel column widths:', e);
  }
  return { ...DEFAULT_ELEVATION_SHEET_COLUMN_WIDTHS };
}

export function saveElevationSheetExcelColWidths(
  widths: Partial<ElevationSheetColumnWidths>
): ElevationSheetColumnWidths {
  try {
    const current = getSavedElevationSheetExcelColWidths();
    const updated = { ...current, ...widths };
    localStorage.setItem(ELEVATION_SHEET_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.warn('Failed to save elevation sheet excel column widths:', e);
    return { ...DEFAULT_ELEVATION_SHEET_COLUMN_WIDTHS, ...widths };
  }
}

export interface ImageStyleQuotationExcelOptions {
  companyName?: string;
  addressLine1?: string;
  addressLine2?: string;
  phone?: string;
  gstin?: string;
  logoBase64?: string;
  quoteNo?: string;
  quoteDate?: string;
  customerName?: string;
  customerPhone?: string;
  siteAddress?: string;
  items: Array<{
    sNo: number | string;
    designName: string;
    glass: string;
    width?: number;
    height?: number;
    sqFt?: number;
    frame?: UPVCFrame;
    frames?: UPVCFrame[];
    couplings?: any[];
    cadSvgOrDataUrl?: string;
  }>;
  financialSummary?: {
    itemTitle?: string;
    totalSqFt?: number;
    ratePerSqFt?: number;
    price?: number;
    cartageAmount?: number;
    totalAmount?: number;
    extraLines?: Array<{ label: string; price: string | number }>;
  };
  terms?: string[];
  paymentTerms?: string;
  warrantyText?: string;
  bankDetails?: {
    accountName?: string;
    bankName?: string;
    accountNo?: string;
    ifsc?: string;
    branch?: string;
  };
  filename?: string;
  columnWidths?: Partial<ElevationSheetColumnWidths>;
}

/**
 * Generates an SVG string of a single UPVC frame with outer dimensions and pocket glass zones.
 */
export function generateSingleFrameCadSvgString(frame: UPVCFrame): string {
  try {
    const rendered = renderCadElevationSvgString({
      frames: [frame],
      couplings: [],
      showDimensions: true,
      showLabels: true,
      showHandles: true,
      showArrows: true,
      isExport: true,
      excelLegibilityMode: true,
    });
    if (rendered && rendered.length > 100) {
      return rendered;
    }
  } catch (err) {
    console.warn('renderCadElevationSvgString failed in generateSingleFrameCadSvgString:', err);
  }

  const pad = 60;
  const minX = frame.x - pad;
  const minY = frame.y - pad;
  const totalW = frame.width + pad * 2;
  const totalH = frame.height + pad * 2;
  const fpw = frame.frameProfileWidth || 60;
  const mpw = frame.mullionProfileWidth || 74;
  const colorObj = DEFAULT_COLORS.find((c) => c.id === frame.color) || DEFAULT_COLORS[0];
  const frameColor = colorObj.hex;

  // Mullions
  const mullionsSvg = (frame.mullions || [])
    .map((m) => {
      const isVert = m.orientation === 'vertical';
      const mW = isVert ? (m.width || mpw) : frame.width - 2 * fpw;
      const mH = isVert ? frame.height - 2 * fpw : (m.width || mpw);
      const mX = isVert ? frame.x + m.position - (m.width || mpw) / 2 : frame.x + fpw;
      const mY = isVert ? frame.y + fpw : frame.y + m.position - (m.width || mpw) / 2;
      return `<rect x="${mX}" y="${mY}" width="${mW}" height="${mH}" fill="${frameColor}" stroke="#0f172a" stroke-width="2" />`;
    })
    .join('\n');

  // Pockets
  const pocketsSvg = (frame.pockets || [])
    .map((p, pIdx) => {
      const pX = frame.x + p.x;
      const pY = frame.y + p.y;
      const centerY = pY + p.height / 2;
      const centerX = pX + p.width / 2;
      const hp = calculateHandlePlacement(frame, p, pIdx);
      const apexY = hp.y;

      let sashSymbol = '';
      if (p.sashType === 'casement_left') {
        sashSymbol = `<polygon points="${pX + p.width - 8},${pY + 8} ${pX + 8},${apexY} ${pX + p.width - 8},${pY + p.height - 8}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" />`;
      } else if (p.sashType === 'casement_right') {
        sashSymbol = `<polygon points="${pX + 8},${pY + 8} ${pX + p.width - 8},${apexY} ${pX + 8},${pY + p.height - 8}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" />`;
      } else if (p.sashType === 'top_hung') {
        sashSymbol = `<polygon points="${pX + 8},${pY + 8} ${centerX},${pY + p.height - 8} ${pX + p.width - 8},${pY + 8}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" />`;
      } else if (p.sashType === 'bottom_hung') {
        sashSymbol = `<polygon points="${pX + 8},${pY + p.height - 8} ${centerX},${pY + 8} ${pX + p.width - 8},${pY + p.height - 8}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="6 4" />`;
      } else if (p.sashType?.startsWith('slider') || p.sashType?.includes('sliding')) {
        sashSymbol = `
          <line x1="${centerX}" y1="${pY}" x2="${centerX}" y2="${pY + p.height}" stroke="#0284c7" stroke-width="2" />
          <path d="M ${pX + p.width * 0.25} ${centerY} L ${pX + p.width * 0.4} ${centerY} M ${pX + p.width * 0.35} ${centerY - 5} L ${pX + p.width * 0.4} ${centerY} L ${pX + p.width * 0.35} ${centerY + 5}" stroke="#0284c7" stroke-width="2" fill="none" />
          <path d="M ${pX + p.width * 0.75} ${centerY} L ${pX + p.width * 0.6} ${centerY} M ${pX + p.width * 0.65} ${centerY - 5} L ${pX + p.width * 0.6} ${centerY} L ${pX + p.width * 0.65} ${centerY + 5}" stroke="#0284c7" stroke-width="2" fill="none" />
        `;
      } else if (p.sashType === 'louver' || p.sashType === 'ac_provision') {
        const blades = [];
        for (let ly = pY + 12; ly < pY + p.height - 8; ly += 14) {
          blades.push(`<line x1="${pX + 6}" y1="${ly}" x2="${pX + p.width - 6}" y2="${ly}" stroke="#64748b" stroke-width="2" />`);
        }
        sashSymbol = blades.join('\n');
      }

      const isAcOrFan =
        p.sashType === 'ac_provision' ||
        p.sashType === 'window_ac' ||
        p.sashType === 'exhaust_fan' ||
        p.sashType === 'fan_provision';
      const pocketFill = isAcOrFan ? '#fef3c7' : '#e0f2fe';

      // Georgian Bar Grid in Excel CAD Drawing
      const gPatt = p.georgianBar?.pattern || p.gridPattern;
      let georgianGridSvg = '';
      if (gPatt && gPatt !== 'none') {
        const barColor = p.georgianBar?.color === 'white' ? '#cbd5e1' : p.georgianBar?.color === 'black' ? '#18181b' : '#d97706';
        const barW = 2.5;
        if (gPatt === 'georgian_2x2') {
          georgianGridSvg = `
            <line x1="${centerX}" y1="${pY}" x2="${centerX}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${centerY}" x2="${pX + p.width}" y2="${centerY}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        } else if (gPatt === 'georgian_2x3') {
          georgianGridSvg = `
            <line x1="${centerX}" y1="${pY}" x2="${centerX}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + p.height / 3}" x2="${pX + p.width}" y2="${pY + p.height / 3}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + (2 * p.height) / 3}" x2="${pX + p.width}" y2="${pY + (2 * p.height) / 3}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        } else if (gPatt === 'georgian_3x2') {
          georgianGridSvg = `
            <line x1="${pX + p.width / 3}" y1="${pY}" x2="${pX + p.width / 3}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX + (2 * p.width) / 3}" y1="${pY}" x2="${pX + (2 * p.width) / 3}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${centerY}" x2="${pX + p.width}" y2="${centerY}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        } else if (gPatt === 'georgian_3x3') {
          georgianGridSvg = `
            <line x1="${pX + p.width / 3}" y1="${pY}" x2="${pX + p.width / 3}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX + (2 * p.width) / 3}" y1="${pY}" x2="${pX + (2 * p.width) / 3}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + p.height / 3}" x2="${pX + p.width}" y2="${pY + p.height / 3}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + (2 * p.height) / 3}" x2="${pX + p.width}" y2="${pY + (2 * p.height) / 3}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        } else if (gPatt === 'georgian_prairie' || gPatt === 'georgian_colonial') {
          const mX = Math.round(p.width * 0.16);
          const mY = Math.round(p.height * 0.16);
          georgianGridSvg = `
            <rect x="${pX + mX}" y="${pY + mY}" width="${p.width - 2 * mX}" height="${p.height - 2 * mY}" fill="none" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX + mX}" y1="${pY}" x2="${pX + mX}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX + p.width - mX}" y1="${pY}" x2="${pX + p.width - mX}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + mY}" x2="${pX + p.width}" y2="${pY + mY}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX}" y1="${pY + p.height - mY}" x2="${pX + p.width}" y2="${pY + p.height - mY}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        } else if (gPatt === 'georgian_diamond') {
          georgianGridSvg = `
            <line x1="${pX}" y1="${pY}" x2="${pX + p.width}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
            <line x1="${pX + p.width}" y1="${pY}" x2="${pX}" y2="${pY + p.height}" stroke="${barColor}" stroke-width="${barW}" />
          `;
        }
      }

      return `
        <g id="pocket-${p.id}">
          <rect x="${pX}" y="${pY}" width="${p.width}" height="${p.height}" fill="${pocketFill}" stroke="#334155" stroke-width="1.5" opacity="0.95" />
          ${georgianGridSvg}
          ${sashSymbol}
          <text x="${centerX}" y="${centerY - 8}" font-size="12" font-family="sans-serif" font-weight="bold" fill="#0f172a" text-anchor="middle">${(p.sashType || 'Fixed').toUpperCase().replace(/_/g, ' ')}</text>
          <text x="${centerX}" y="${centerY + 14}" font-size="10" font-family="sans-serif" fill="#475569" text-anchor="middle">${Math.round(p.width)} × ${Math.round(p.height)} mm</text>
        </g>
      `;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${totalW} ${totalH}" width="100%" height="100%">
  <defs>
    <style>
      text { font-family: 'Segoe UI', Arial, sans-serif; }
    </style>
  </defs>
  <rect x="${minX}" y="${minY}" width="${totalW}" height="${totalH}" fill="#ffffff" />
  <g id="frame-${frame.id}">
    <rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" fill="${frameColor}" stroke="#0f172a" stroke-width="4" rx="2" />
    <rect x="${frame.x + fpw}" y="${frame.y + fpw}" width="${frame.width - 2 * fpw}" height="${frame.height - 2 * fpw}" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5" />
    ${pocketsSvg}
    ${mullionsSvg}
    <!-- Width Callout -->
    <g transform="translate(${frame.x + frame.width / 2}, ${frame.y - 20})">
      <rect x="-45" y="-12" width="90" height="24" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5" />
      <text x="0" y="4" font-size="12" font-weight="900" font-family="sans-serif" fill="#0f172a" text-anchor="middle">${Math.round(frame.width)} mm</text>
    </g>
    <!-- Height Callout (Horizontal) -->
    <g transform="translate(${frame.x - 48}, ${frame.y + frame.height / 2})">
      <rect x="-45" y="-12" width="90" height="24" rx="5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5" />
      <text x="0" y="4" font-size="12" font-weight="900" font-family="sans-serif" fill="#0f172a" text-anchor="middle">${Math.round(frame.height)} mm</text>
    </g>
  </g>
</svg>`;
}

/**
 * Converts SVG markup into high-res (2400px+ / 300 DPI) PNG base64 string using in-browser Canvas.
 * Automatically injects width/height attributes and vector precision styles so numbers and
 * dimension lines stay razor-sharp even when embedded or zoomed in Excel.
 */
export async function svgStringToPngBase64(svgString: string, targetWidth = 2400, targetHeight = 1600): Promise<string> {
  return new Promise((resolve) => {
    try {
      // 1. Determine viewBox and preserve aspect ratio
      let vbW = targetWidth;
      let vbH = targetHeight;
      const vbMatch = svgString.match(/viewBox=["']\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*["']/i);
      if (vbMatch) {
        vbW = Math.abs(parseFloat(vbMatch[3])) || targetWidth;
        vbH = Math.abs(parseFloat(vbMatch[4])) || targetHeight;
      }

      const aspect = vbW / Math.max(1, vbH);
      let renderW = targetWidth;
      let renderH = Math.round(renderW / aspect);
      if (aspect < 0.7) {
        renderH = targetWidth;
        renderW = Math.round(renderH * aspect);
      }
      renderW = Math.max(1600, Math.min(3600, renderW));
      renderH = Math.max(1200, Math.min(3600, renderH));

      // Inject explicit width and height on root <svg> so browser rasterizes at full resolution
      let enhancedSvg = svgString.replace(
        /<svg\b([^>]*)/i,
        (_match, attrs) => {
          const cleanAttrs = attrs
            .replace(/\bwidth=["'][^"']*["']/gi, '')
            .replace(/\bheight=["'][^"']*["']/gi, '');
          return `<svg width="${renderW}" height="${renderH}" ${cleanAttrs}`;
        }
      );

      // Inject crisp vector styling for maximum legibility in Excel
      const styleInjection = `
        <style>
          text {
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
            font-weight: 900 !important;
            text-rendering: geometricPrecision !important;
            shape-rendering: geometricPrecision !important;
          }
        </style>
      `;
      if (enhancedSvg.includes('<defs>')) {
        enhancedSvg = enhancedSvg.replace('<defs>', `<defs>${styleInjection}`);
      } else {
        enhancedSvg = enhancedSvg.replace(/<svg\b([^>]*)>/i, `<svg$1><defs>${styleInjection}</defs>`);
      }

      const blob = new Blob([enhancedSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();

      const timer = setTimeout(() => {
        URL.revokeObjectURL(url);
        resolve('');
      }, 3500);

      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = renderW;
          canvas.height = renderH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, renderW, renderH);
            ctx.drawImage(img, 0, 0, renderW, renderH);
            const dataUrl = canvas.toDataURL('image/png');
            URL.revokeObjectURL(url);
            resolve(dataUrl);
            return;
          }
        } catch {
          // ignore
        }
        URL.revokeObjectURL(url);
        resolve('');
      };

      img.onerror = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        resolve('');
      };

      img.src = url;
    } catch {
      resolve('');
    }
  });
}

/**
 * Generates an industrial-grade, multi-tab Excel Workbook (.xlsx) with embedded CAD drawings,
 * complete with quotation breakdown, cutting schedule, and hardware BOM.
 */
export async function generateQuotationExcelWithCad(options: ExcelQuotationOptions): Promise<Blob> {
  const {
    project,
    companyProfile = {},
    clientName = 'Valued Client',
    refNo = 'QT-2026-001',
    quoteDate = new Date().toLocaleDateString('en-GB'),
    validUntil = '15 Days from Date',
    siteAddress = '',
    clientPhone = '',
    clientEmail = '',
    rows: providedRows,
    summary: providedSummary,
    terms,
    guaranteeTerms,
  } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyProfile.name || companyProfile.companyName || 'UPVC CAD Master';
  workbook.lastModifiedBy = 'UPVC CAD Designer';
  workbook.created = new Date();
  workbook.modified = new Date();

  // ---------------------------------------------------------------------------------
  // SHEET 1: Quotation & CAD Drawings (खिड़की/दरवाजा CAD ड्रॉइंग एवं कोटेशन)
  // ---------------------------------------------------------------------------------
  const wsQuote = workbook.addWorksheet('Quotation & CAD Drawings', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: false, scale: 100 },
    views: [{ showGridLines: true }],
  });

  const colWidths: ExcelColumnWidths = {
    ...getSavedExcelColumnWidths(),
    ...(options.columnWidths || {}),
  };

  // Column definitions configured dynamically by user settings
  wsQuote.columns = [
    { key: 'sr', width: Number(colWidths.sr) || 8 },         // Col A: Sr No
    { key: 'cad', width: Number(colWidths.cad) || 36 },      // Col B: CAD Drawing (Wide for embedded image!)
    { key: 'name', width: Number(colWidths.name) || 30 },     // Col C: Drawing Name / Type
    { key: 'dim', width: Number(colWidths.dim) || 22 },       // Col D: Dimensions (W x H mm)
    { key: 'series', width: Number(colWidths.series) || 22 }, // Col E: Series & Color
    { key: 'glass', width: Number(colWidths.glass) || 24 },   // Col F: Glass Specification
    { key: 'qty', width: Number(colWidths.qty) || 10 },       // Col G: Qty
    { key: 'area', width: Number(colWidths.area) || 15 },     // Col H: Area (Sq.Ft)
    { key: 'rate', width: Number(colWidths.rate) || 16 },     // Col I: Rate (Rs./Sq.Ft)
    { key: 'amount', width: Number(colWidths.amount) || 20 }, // Col J: Total Amount (Rs.)
  ];

  // 1. Company Header Banner (Row 1)
  const compTitle = companyProfile.name || companyProfile.companyName || 'REMIX uPVC WINDOWS & DOORS';
  const tagline = companyProfile.tagline || 'Fabrication, Thermal & Acoustic Glazing Solutions';
  
  wsQuote.mergeCells('A1:J1');
  const titleRow = wsQuote.getCell('A1');
  titleRow.value = `${compTitle.toUpperCase()} — ${tagline}`;
  titleRow.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' }, // Dark slate
  };
  titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
  wsQuote.getRow(1).height = 32;

  // 2. Company Address & Contact Details (Row 2)
  const contactInfo = [
    companyProfile.address ? `Address: ${companyProfile.address}` : '',
    companyProfile.phone ? `Mob: ${companyProfile.phone}` : '',
    companyProfile.email ? `Email: ${companyProfile.email}` : '',
    companyProfile.gstin ? `GSTIN: ${companyProfile.gstin}` : '',
  ].filter(Boolean).join('  |  ');

  wsQuote.mergeCells('A2:J2');
  const contactRow = wsQuote.getCell('A2');
  contactRow.value = contactInfo || 'Premium German & Indian Standard Multi-Chamber uPVC Window/Door Systems';
  contactRow.font = { name: 'Arial', size: 9, bold: false, color: { argb: 'FF334155' } };
  contactRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  };
  contactRow.alignment = { horizontal: 'center', vertical: 'middle' };
  wsQuote.getRow(2).height = 20;

  // 3. Client & Quotation Metadata Box (Rows 4-6)
  wsQuote.getRow(3).height = 8; // Spacer

  // Left card: Client
  wsQuote.mergeCells('A4:E4');
  wsQuote.getCell('A4').value = `CLIENT / BILLING DETAILS: ${clientName.toUpperCase()}`;
  wsQuote.getCell('A4').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
  wsQuote.getCell('A4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

  wsQuote.mergeCells('A5:E5');
  wsQuote.getCell('A5').value = `Site Address: ${siteAddress || 'As per delivery schedule'}`;
  wsQuote.getCell('A5').font = { name: 'Arial', size: 9, color: { argb: 'FF475569' } };

  wsQuote.mergeCells('A6:E6');
  wsQuote.getCell('A6').value = `Phone: ${clientPhone || '-'}   |   Email: ${clientEmail || '-'}`;
  wsQuote.getCell('A6').font = { name: 'Arial', size: 9, color: { argb: 'FF475569' } };

  // Right card: Quote Details
  wsQuote.mergeCells('F4:J4');
  wsQuote.getCell('F4').value = `QUOTATION ESTIMATE & CAD SCHEDULE`;
  wsQuote.getCell('F4').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  wsQuote.getCell('F4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }; // Blue
  wsQuote.getCell('F4').alignment = { horizontal: 'center' };

  wsQuote.mergeCells('F5:J5');
  wsQuote.getCell('F5').value = `Quote Ref: ${refNo}   |   Date: ${quoteDate}   |   Valid: ${validUntil}`;
  wsQuote.getCell('F5').font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF0F172A' } };
  wsQuote.getCell('F5').alignment = { horizontal: 'center' };

  wsQuote.mergeCells('F6:J6');
  wsQuote.getCell('F6').value = `Project: ${project.name || 'UPVC Architectural Project'}   |   Total Assemblies: ${project.frames?.length || 1}`;
  wsQuote.getCell('F6').font = { name: 'Arial', size: 9, color: { argb: 'FF475569' } };
  wsQuote.getCell('F6').alignment = { horizontal: 'center' };

  wsQuote.getRow(7).height = 10; // Spacer

  // 4. Quotation Table Headers (Row 8)
  const headerRowIdx = 8;
  const tableHeaders = [
    'Sr.',
    'CAD Elevation Drawing\n(खिड़की CAD चित्र)',
    'Window / Door Description',
    'Dimensions\n(W × H mm)',
    'Profile Series & Color',
    'Glass Specification',
    'Qty',
    'Area\n(Sq.Ft)',
    'Rate\n(Rs./Sq.Ft)',
    'Total Amount\n(Rs.)',
  ];

  const headerRow = wsQuote.getRow(headerRowIdx);
  headerRow.values = tableHeaders;
  headerRow.height = 30;

  headerRow.eachCell((cell, colNum) => {
    cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: colNum >= 8 ? 'FF1E40AF' : 'FF1E293B' }, // Darker blue for commercial columns
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF475569' } },
    };
  });

  // Prepare data rows
  const frames = project.frames || [];
  let rowsToExport: ExcelExportRow[] = [];

  if (providedRows && providedRows.length > 0) {
    rowsToExport = providedRows;
  } else {
    // Generate from project frames
    rowsToExport = frames.map((f, idx) => {
      const areaSqFt = ((f.width * f.height) / (304.8 * 304.8)).toFixed(2);
      const colorObj = DEFAULT_COLORS.find((c) => c.id === f.color) || DEFAULT_COLORS[0];
      const rate = 570;
      const amt = Math.round(parseFloat(areaSqFt) * rate);

      const firstPocket = f.pockets?.[0];
      const glassSpec = getGlassDisplayName(
        firstPocket?.glassType,
        firstPocket?.glassName || f.glassName
      );

      return {
        srNo: idx + 1,
        drawingName: f.name || `Frame ${idx + 1}`,
        dimensions: `${Math.round(f.width)} × ${Math.round(f.height)} mm`,
        series: `${f.series || '60mm Series'} / ${colorObj.name}`,
        glassName: glassSpec,
        qty: 1,
        area: areaSqFt,
        rate: String(rate),
        amount: amt.toLocaleString('en-IN'),
        frame: f,
      };
    });
  }

  // Populate Quotation Rows with Embedded CAD Images
  let currentRowIdx = 9;

  for (const r of rowsToExport) {
    const row = wsQuote.getRow(currentRowIdx);
    row.height = 100; // Tall row to accommodate clear CAD drawing!

    row.values = [
      r.srNo,
      '', // Col B: Left blank for embedded image overlay
      r.drawingName,
      r.dimensions || '-',
      r.series || '60mm uPVC / White',
      r.glassName || '5mm Clear Toughened',
      r.qty,
      parseFloat(String(r.area || '0').replace(/,/g, '')),
      parseFloat(String(r.rate || '0').replace(/,/g, '')),
      parseFloat(String(r.amount || '0').replace(/,/g, '')),
    ];

    // Alignments and borders
    row.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.font = { name: 'Arial', size: 9, bold: colNum === 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 || colNum === 7 ? 'center' : colNum >= 8 ? 'right' : colNum === 4 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };

      // Number formats
      if (colNum === 8) cell.numFmt = '#,##0.00';
      if (colNum === 9 || colNum === 10) cell.numFmt = '₹#,##0';
    });

    // Obtain or generate CAD Drawing PNG Base64
    let base64Png = r.drawingImageBase64;
    const targetFrames = (r.frames && r.frames.length > 0)
      ? r.frames
      : r.frame
      ? [r.frame]
      : [];
    if (!base64Png && targetFrames.length > 0) {
      try {
        const svgStr = renderCadElevationSvgString({
          frames: targetFrames,
          couplings: r.couplings || [],
          showDimensions: true,
          showLabels: true,
          showHandles: true,
          showArrows: true,
          isExport: true,
          excelLegibilityMode: true,
        });
        base64Png = await svgStringToPngBase64(svgStr, 2400, 1600);
      } catch {
        // ignore
      }
    }

    // Embed CAD Image into Column B of current row
    if (base64Png && base64Png.includes('base64,')) {
      try {
        const cleanBase64 = base64Png.split('base64,')[1];
        const imageId = workbook.addImage({
          base64: cleanBase64,
          extension: 'png',
        });

        const cadColW = Number(colWidths.cad) || 36;
        const imgW = Math.max(140, Math.min(Math.round(cadColW * 5.6), 380));
        const imgH = 110;
        wsQuote.addImage(imageId, {
          tl: { col: 1.04, row: currentRowIdx - 1 + 0.05 },
          ext: { width: imgW, height: imgH },
          editAs: 'oneCell',
        });
      } catch (err) {
        console.warn('Could not embed CAD image into Excel cell:', err);
      }
    } else {
      // Fallback text in CAD cell if image could not be loaded
      wsQuote.getCell(`B${currentRowIdx}`).value = `[CAD Elevation]\n${r.dimensions || ''}`;
      wsQuote.getCell(`B${currentRowIdx}`).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }

    currentRowIdx++;
  }

  // 5. Commercial Summary Section (Bottom Table)
  const summaryRowStart = currentRowIdx + 1;

  // Base Subtotal Row
  const totalSqFt = providedSummary?.totalArea || rowsToExport.reduce((sum, r) => sum + (parseFloat(String(r.area).replace(/,/g, '')) || 0), 0).toFixed(2);
  const totalAmt = providedSummary?.totalAmount || rowsToExport.reduce((sum, r) => sum + (parseFloat(String(r.amount).replace(/,/g, '')) || 0), 0).toLocaleString('en-IN');

  wsQuote.mergeCells(`A${summaryRowStart}:G${summaryRowStart}`);
  const sumHeader = wsQuote.getCell(`A${summaryRowStart}`);
  sumHeader.value = providedSummary?.baseItemLabel || 'TOTAL uPVC WINDOWS & DOORS BASE ESTIMATE';
  sumHeader.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  sumHeader.alignment = { horizontal: 'right', vertical: 'middle' };
  sumHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

  wsQuote.getCell(`H${summaryRowStart}`).value = parseFloat(totalSqFt);
  wsQuote.getCell(`H${summaryRowStart}`).font = { name: 'Arial', size: 10, bold: true };
  wsQuote.getCell(`H${summaryRowStart}`).numFmt = '#,##0.00';
  wsQuote.getCell(`H${summaryRowStart}`).alignment = { horizontal: 'right', vertical: 'middle' };

  wsQuote.getCell(`I${summaryRowStart}`).value = '-';
  wsQuote.getCell(`I${summaryRowStart}`).alignment = { horizontal: 'center', vertical: 'middle' };

  wsQuote.getCell(`J${summaryRowStart}`).value = parseFloat(String(totalAmt).replace(/,/g, ''));
  wsQuote.getCell(`J${summaryRowStart}`).font = { name: 'Arial', size: 10, bold: true };
  wsQuote.getCell(`J${summaryRowStart}`).numFmt = '₹#,##0';
  wsQuote.getCell(`J${summaryRowStart}`).alignment = { horizontal: 'right', vertical: 'middle' };
  wsQuote.getRow(summaryRowStart).height = 24;

  let lastSummaryRow = summaryRowStart;

  // Additional Charges (Freight, Installation, Hardware upgrades, etc.)
  if (providedSummary?.charges && providedSummary.charges.length > 0) {
    for (const chg of providedSummary.charges) {
      lastSummaryRow++;
      wsQuote.mergeCells(`A${lastSummaryRow}:I${lastSummaryRow}`);
      const chgLbl = wsQuote.getCell(`A${lastSummaryRow}`);
      chgLbl.value = `+ ${chg.label}`;
      chgLbl.font = { name: 'Arial', size: 9, bold: false, color: { argb: 'FF475569' } };
      chgLbl.alignment = { horizontal: 'right', vertical: 'middle' };

      const chgVal = wsQuote.getCell(`J${lastSummaryRow}`);
      chgVal.value = parseFloat(chg.amount.replace(/,/g, ''));
      chgVal.font = { name: 'Arial', size: 9, bold: false };
      chgVal.numFmt = '₹#,##0';
      chgVal.alignment = { horizontal: 'right', vertical: 'middle' };
      wsQuote.getRow(lastSummaryRow).height = 20;
    }
  }

  // Final Grand Total Highlighted Row
  lastSummaryRow++;
  wsQuote.mergeCells(`A${lastSummaryRow}:I${lastSummaryRow}`);
  const grandTotLbl = wsQuote.getCell(`A${lastSummaryRow}`);
  grandTotLbl.value = (providedSummary?.totalAmountLabel || 'GRAND TOTAL (NET PAYABLE)').toUpperCase();
  grandTotLbl.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  grandTotLbl.alignment = { horizontal: 'right', vertical: 'middle' };
  grandTotLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }; // Clean slate fill

  const grandTotVal = wsQuote.getCell(`J${lastSummaryRow}`);
  grandTotVal.value = parseFloat(String(totalAmt).replace(/,/g, ''));
  grandTotVal.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  grandTotVal.numFmt = '₹#,##0';
  grandTotVal.alignment = { horizontal: 'right', vertical: 'middle' };
  grandTotVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  wsQuote.getRow(lastSummaryRow).height = 28;

  // Advance and Balance Due (if specified)
  if (providedSummary?.advanceAmount && parseFloat(providedSummary.advanceAmount.replace(/,/g, '')) > 0) {
    lastSummaryRow++;
    wsQuote.mergeCells(`A${lastSummaryRow}:I${lastSummaryRow}`);
    wsQuote.getCell(`A${lastSummaryRow}`).value = providedSummary.advanceAmountLabel || 'ADVANCE RECEIVED:';
    wsQuote.getCell(`A${lastSummaryRow}`).font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF15803D' } };
    wsQuote.getCell(`A${lastSummaryRow}`).alignment = { horizontal: 'right', vertical: 'middle' };

    wsQuote.getCell(`J${lastSummaryRow}`).value = parseFloat(providedSummary.advanceAmount.replace(/,/g, ''));
    wsQuote.getCell(`J${lastSummaryRow}`).font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF15803D' } };
    wsQuote.getCell(`J${lastSummaryRow}`).numFmt = '₹#,##0';
    wsQuote.getCell(`J${lastSummaryRow}`).alignment = { horizontal: 'right', vertical: 'middle' };

    lastSummaryRow++;
    wsQuote.mergeCells(`A${lastSummaryRow}:I${lastSummaryRow}`);
    wsQuote.getCell(`A${lastSummaryRow}`).value = providedSummary.balanceLabel || 'BALANCE PAYABLE AT SITE:';
    wsQuote.getCell(`A${lastSummaryRow}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
    wsQuote.getCell(`A${lastSummaryRow}`).alignment = { horizontal: 'right', vertical: 'middle' };

    wsQuote.getCell(`J${lastSummaryRow}`).value = parseFloat(String(providedSummary.balanceAmount || '0').replace(/,/g, ''));
    wsQuote.getCell(`J${lastSummaryRow}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
    wsQuote.getCell(`J${lastSummaryRow}`).numFmt = '₹#,##0';
    wsQuote.getCell(`J${lastSummaryRow}`).alignment = { horizontal: 'right', vertical: 'middle' };
  }

  // 6. Bank Details & Terms & Conditions (Footer Rows)
  lastSummaryRow += 2;
  wsQuote.mergeCells(`A${lastSummaryRow}:D${lastSummaryRow}`);
  wsQuote.getCell(`A${lastSummaryRow}`).value = 'BANK DETAILS FOR RTGS / NEFT / UPI PAYMENT:';
  wsQuote.getCell(`A${lastSummaryRow}`).font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
  wsQuote.getCell(`A${lastSummaryRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

  wsQuote.mergeCells(`F${lastSummaryRow}:J${lastSummaryRow}`);
  wsQuote.getCell(`F${lastSummaryRow}`).value = 'TERMS & WARRANTY GUARANTEE:';
  wsQuote.getCell(`F${lastSummaryRow}`).font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
  wsQuote.getCell(`F${lastSummaryRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

  const bankLines = [
    `Bank Name: ${companyProfile.bankName || 'HDFC Bank Ltd.'}`,
    `A/C Name: ${companyProfile.accountName || compTitle}`,
    `A/C No: ${companyProfile.accountNo || '50200012345678'}`,
    `IFSC Code: ${companyProfile.ifsc || 'HDFC0001234'}   |   UPI ID: ${companyProfile.upiId || 'remix@upi'}`,
  ];

  const defaultTerms = terms || [
    '1. 50% Advance with Purchase Order, 40% before dispatch, 10% on installation.',
    '2. Delivery schedule: 10-15 business days from measurement confirmation.',
    '3. 10 Years Warranty on uPVC Profiles against discoloration, cracking & warping.',
    '4. 1 Year comprehensive guarantee on all moving rollers, locks, hinges & hardware.',
  ];

  for (let i = 0; i < 4; i++) {
    const rIdx = lastSummaryRow + 1 + i;
    wsQuote.mergeCells(`A${rIdx}:D${rIdx}`);
    wsQuote.getCell(`A${rIdx}`).value = bankLines[i] || '';
    wsQuote.getCell(`A${rIdx}`).font = { name: 'Arial', size: 8.5, color: { argb: 'FF334155' } };

    wsQuote.mergeCells(`F${rIdx}:J${rIdx}`);
    wsQuote.getCell(`F${rIdx}`).value = defaultTerms[i] || '';
    wsQuote.getCell(`F${rIdx}`).font = { name: 'Arial', size: 8.5, color: { argb: 'FF334155' } };
    wsQuote.getRow(rIdx).height = 18;
  }

  // ---------------------------------------------------------------------------------
  // SHEET 2: Cutting List & Saw Schedule (प्रोफ़ाइल कटिंग लिस्ट)
  // ---------------------------------------------------------------------------------
  const wsCutting = workbook.addWorksheet('Cutting List & Saw Schedule', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: false, scale: 100 },
    views: [{ showGridLines: true }],
  });

  wsCutting.columns = [
    { header: 'Mark / Tag', key: 'tag', width: 14 },
    { header: 'Frame Name', key: 'frameName', width: 24 },
    { header: 'Component Type', key: 'type', width: 18 },
    { header: 'Profile Specification', key: 'prof', width: 32 },
    { header: 'Cut Length (mm)', key: 'len', width: 16 },
    { header: 'Cut Angle L', key: 'angL', width: 14 },
    { header: 'Cut Angle R', key: 'angR', width: 14 },
    { header: 'Steel Reinf (mm)', key: 'steel', width: 18 },
    { header: 'Qty', key: 'qty', width: 10 },
    { header: 'Fabrication Notes', key: 'notes', width: 28 },
  ];

  // Header styling
  const cutHeader = wsCutting.getRow(1);
  cutHeader.height = 26;
  cutHeader.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const cuttingItems = generateCuttingSchedule(project.frames || [], project.couplings || []);
  cuttingItems.forEach((item) => {
    const row = wsCutting.addRow({
      tag: item.tag,
      frameName: item.frameName,
      type: item.itemType,
      prof: item.profileName,
      len: item.length,
      angL: `${item.cutAngleLeft}°`,
      angR: `${item.cutAngleRight}°`,
      steel: item.itemType === 'Outer Frame' ? Math.max(0, item.length - 100) : item.itemType === 'Mullion' ? Math.max(0, item.length - 20) : '-',
      qty: item.quantity,
      notes: item.notes || 'Factory 3mm weld allowance included',
    });

    row.eachCell((cell, colNum) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 || colNum === 6 || colNum === 7 || colNum === 9 ? 'center' : colNum === 5 || colNum === 8 ? 'right' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  // ---------------------------------------------------------------------------------
  // SHEET 3: Glass & Hardware BOM (ग्लास एवं हार्डवेयर लिस्ट)
  // ---------------------------------------------------------------------------------
  const wsBOM = workbook.addWorksheet('Glass & Hardware BOM', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: false, scale: 100 },
    views: [{ showGridLines: true }],
  });

  wsBOM.columns = [
    { header: 'Category', key: 'cat', width: 18 },
    { header: 'Item Name & Description', key: 'name', width: 36 },
    { header: 'Specification / Dimensions', key: 'spec', width: 28 },
    { header: 'Quantity', key: 'qty', width: 12 },
    { header: 'Unit', key: 'unit', width: 12 },
    { header: 'Unit Rate (INR)', key: 'rate', width: 16 },
    { header: 'Total Amount (INR)', key: 'amt', width: 18 },
  ];

  const bomHeader = wsBOM.getRow(1);
  bomHeader.height = 26;
  bomHeader.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const bomResult = calculateBOM(project.frames || [], project.couplings || [], project.pricingConfig);
  (bomResult.items || []).forEach((bi) => {
    const row = wsBOM.addRow({
      cat: bi.category,
      name: bi.name,
      spec: bi.description,
      qty: bi.quantity,
      unit: bi.unit,
      rate: bi.unitRate,
      amt: bi.totalAmount,
    });

    row.eachCell((cell, colNum) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 || colNum === 5 ? 'center' : colNum === 4 || colNum >= 6 ? 'right' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colNum === 6 || colNum === 7) cell.numFmt = '₹#,##0';
    });
  });

  // Write workbook to buffer and return Blob
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * Direct browser trigger to download the Excel workbook with CAD drawings
 */
export async function downloadQuotationExcelWithCad(options: ExcelQuotationOptions): Promise<boolean> {
  try {
    const blob = await generateQuotationExcelWithCad(options);
    const clientSanitized = (options.clientName || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = options.filename || `Quotation_${clientSanitized}_with_CAD_Drawings.xlsx`;
    downloadBlob(filename, blob);
    return true;
  } catch (err) {
    console.error('Error generating Excel with CAD drawings:', err);
    return false;
  }
}

/**
 * Base64 PNG fallback for Shree Balaji Traders Duron Logo (679x286 px)
 */
export const SHREE_BALAJI_LOGO_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAqcAAAEeCAYAAAC3yLwkAAAHX0lEQVR4nO3dMW7UUBhG0YgNUNJkBayABbIpCmq2RAdCIhKK0GSSeOa/z+8c6etcPHdXsmU//AIAgIiH6QMAAMATcQoAQIY4BQAgQ5wCAJAhTgEAyBCnAABkiFMAADLEKQAAGeIUAIAMcQoAQIY4BQAgQ5wCAJAhTgEAyBCnAABkiFMAADLEKQAAGeIUAIAMcQoAQIY4BQAgQ5wCAJAhTgEAyBCnAABkiFMAADLEKQAAGeIUAIAMcQoAQIY4BQAgQ5wCAJAhTgEAyBCnAABkiFMAADLEKQAAGeIUAICMLeP02+PjXQcAwHXEqTgFAMgQp+IUACBDnIpTAIAMcSpOAQAyxKk4BQDIEKfiFAAgQ5yKUwCAjC3j9FqiEwDgvsTpBeIUAOC+toxTj/UBAJrEqTgFAMgQp+IUACBDnIpTAIAMcSpOAQAyxKk4BQDIEKfiFAAgQ5yKUwCADHF6ISaPvg4AgMvEqTgFAMgQp+IUACBDnIpTAIAMcSpOAQAyxKk4BQDIEKfiFAAgQ5yKUwCADHEqTgEAMsSpOAUAyNgyTgEAaBKnAABkiFMAADLEKQAAGeIUAIAMcQoAQIY4BQAgQ5wCAJAhTgEAyBCnAABkiFMAADLEKQAAGeIUAIAMcfoKH77+mD4CAMCpidMr/QnTpwEAcBvi9AX/RunzAQBwLHF6waUwFagAAMcTp/9xTZSKVACA44nTZ94SpgIVAOAY4vSv90SpSAUAOIY4PThMBSoAwNttHae3iFKRCgDwdtvG6T3CVKACALzOdnF6zygVqQAAr7NVnE6GqUAFAHjZFnE6HaQiFQDgOqeP0+kIFagAANc7bZxOh6dIBQB4vVPG6XRsClQAgLc5VZxOB6ZIBQB4n9PE6XRUClQAgPdbPk6nQ1KkAgAcZ+k4nY5HgQoAcKwl43Q6GEUqAMBtLBen05EoUAEAbmeZOJ0Ow9IAAM5qiTidjsHiAADOKB2n0wG4wgAAziQbp9PRt9IAAM4iF6fTobfyAABWl4rT6bg7wwAAVpaI0+mgO+MAAFY0HqfTEXfmAQCsZixOp8NtpwEArGIkTqdjbccBAKzgrnE6HWgmUgGAtrvF6XSUmUAFAPpuHqfTIWYiFQBYx03jdDq+TKACAGu5SZxOB5eJVABgTYfH6XRkmUAFANYlTk2cAgAZ4tTEKQCQMf77UgAAeCJOAQDIEKcAAGSk4nTiXcov33/eZLX7BABYgTgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkCFOxSkAQIY4FacAABniVJwCAGSIU3EKAJAhTsUpAECGOBWnAAAZ4lScAgBkiFNxCgCQIU7FKQBAhjgVpwAAGeJUnAIAZIhTcQoAkJGKUwAA9iZOAQDIEKcAAGSIUwAAMu4Spx8/fbbQAACqxOmGAwCoEqcbDgCgSpxuOACAKnG64QAAqsTphgMAqBKnGw4AoEqcbjgAgCof4QcAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAECGOAUAIEOcAgCQIU4BAMgQpwAAZIhTAAAyxCkAABniFACADHEKAEDGb7YLfR7v/OcDAAAAAElFTkSuQmCC';

/**
 * Generates an Excel quotation spreadsheet matching the exact layout of the user's reference image
 * and the Claude-extracted Excel specification for Shri Balaji Traders at 100% zoom (1 px = 1 px):
 * - Column widths: A=5.3 (42px), B=46.5 (331px), C=12.9 (95px), D=13.6 (100px), E=11.1 (83px)
 * - Row heights: default 14.4 pt (19px), heading 14.4 pt (19px), item row 180 pt (240px), bank details 18 pt (24px)
 * - Logo: 296x125 px placed at x=0, y=3 px (rows 1-7, extending into Col B)
 * - Top Right: starting at Col C (x=373px, rows 1-5, Calibri 11)
 * - Row 9: Quot No. : 001 (Col A), Date : (Col C right align) + date (Col D left align)
 * - Row 12: Heading (Trebuchet MS 9.5 Bold on A-C, Calibri 11 Bold on D, thin black borders)
 * - Row 13+: Item rows (Times New Roman 10 on A & C, CAD drawing on B, Calibri 11 on D, thin borders)
 * - Terms & Conditions (12 clauses, Calibri 11), Payment terms & Warranty (Calibri 11 Bold)
 * - Bank Details: Calibri 14 (heading Bold, rows 18 pt / 24px)
 */
export async function generateImageStyleQuotationExcel(
  options: ImageStyleQuotationExcelOptions
): Promise<Blob> {
  const {
    companyName = 'SHRI BALAJI TRADERS',
    addressLine1 = 'GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,',
    addressLine2 = 'UTTAM NAGAR, NEW DELHI - 110059',
    phone = 'MB.:9212244464,',
    gstin = '07BGOPS6824B2Z5',
    logoBase64,
    quoteNo = '001',
    quoteDate = new Date().toLocaleDateString('en-GB'),
    items = [],
    financialSummary,
    terms,
    paymentTerms = '50% Advance After Deliver 40% Complete workout 10%',
    warrantyText = 'Hardware 5 year Profile 20 Years',
    bankDetails = {
      accountName: 'Shri Balaji Traders',
      bankName: 'HDFC BANK',
      accountNo: '50200105544401',
      ifsc: 'HDFC0004334',
      branch: 'RAJAPURI',
    },
  } = options;

  const colWidths: ElevationSheetColumnWidths = {
    ...getSavedElevationSheetExcelColWidths(),
    ...(options.columnWidths || {}),
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyName;
  workbook.lastModifiedBy = 'Shri Balaji Traders Quotation System';
  workbook.created = new Date();
  workbook.modified = new Date();

  const ws = workbook.addWorksheet('Quotation', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: false,
      scale: 100, // No Scaling (100% normal print size)
      margins: {
        left: 0.31,   // 0.31 inch (30px) as specified
        right: 0.05,
        top: 0.75,    // 0.75 inch (72px) as specified
        bottom: 0.75, // 0.75 inch (72px) as specified
        header: 0.31,
        footer: 0.31,
      },
    },
    views: [{ showGridLines: true }],
  });

  // Exact Column widths matching user's Excel specifications:
  // Col A: 42px (5.3)
  // Col B: 301px (42.5)
  // Col C: 102px (13.5 - increased width for DESIGN NAME)
  // Col D: 95px (12.9)
  // Col E: 100px (13.6)
  // Col F: 83px (11.1)
  ws.columns = [
    { key: 'colA', width: Number(colWidths.sNo) || 5.3 },          // Col A: 42px (5.3)
    { key: 'colB', width: Number(colWidths.discription) || 42.5 }, // Col B: 301px (42.5)
    { key: 'colC', width: Number(colWidths.designName) || 13.5 },  // Col C: 102px (13.5)
    { key: 'colD', width: Number(colWidths.glass) || 12.9 },       // Col D: 95px (12.9)
    { key: 'colE', width: Number(colWidths.priceCol) || 13.6 },    // Col E: 100px (13.6)
    { key: 'colF', width: 11.1 },                                  // Col F: 83px (11.1)
  ];

  // Set default row height for Rows 1 to 11 to 14.4 pt (19px)
  for (let r = 1; r <= 11; r++) {
    ws.getRow(r).height = 14.4;
  }

  // 1. EMBED LOGO: Size: 296 × 125 px, placed at x=0, y=0 px (rows 1-7, extending into Col B)
  try {
    let cleanLogoBase64 = (logoBase64 || '').replace(/^data:image\/[a-z]+;base64,/i, '').trim();

    if (!cleanLogoBase64 && typeof window !== 'undefined') {
      try {
        const resp = await fetch('/logo_shree_balaji_duron_679x286.png');
        if (resp.ok) {
          const blob = await resp.blob();
          const reader = new FileReader();
          const dataUrl = await new Promise<string>((res) => {
            reader.onloadend = () => res(reader.result as string);
            reader.readAsDataURL(blob);
          });
          cleanLogoBase64 = (dataUrl || '').replace(/^data:image\/[a-z]+;base64,/i, '').trim();
        }
      } catch (fetchErr) {
        console.warn('Logo fetch error:', fetchErr);
      }
    }

    if (!cleanLogoBase64) {
      cleanLogoBase64 = SHREE_BALAJI_LOGO_BASE64.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
    }

    if (cleanLogoBase64 && cleanLogoBase64.length > 20) {
      const logoImgId = workbook.addImage({
        base64: cleanLogoBase64,
        extension: 'png',
      });

      ws.addImage(logoImgId, {
        tl: { col: 0, row: 0 },
        ext: { width: 296, height: 125 },
        editAs: 'oneCell',
      });
    }
  } catch (err) {
    console.warn('Could not embed logo in Excel:', err);
  }

  // 2. TOP RIGHT COMPANY DETAILS: Starting at Column D (x=445px), rows 1-5, Calibri 11
  const companyLines = [
    companyName.toUpperCase(),
    addressLine1,
    addressLine2,
    phone,
    gstin,
  ];

  companyLines.forEach((lineText, idx) => {
    const rowNum = idx + 1;
    const cell = ws.getCell(`D${rowNum}`);
    cell.value = lineText;
    cell.font = { name: 'Calibri', size: 11, bold: idx === 0, color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
  });

  // 3. ROW 9: Left "Quot No. : 001" (Col A); "Date : " right-aligned in Col D + today's date left-aligned in Col E
  const cellQuotNo = ws.getCell('A9');
  cellQuotNo.value = `Quot No. : ${quoteNo}`;
  cellQuotNo.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
  cellQuotNo.alignment = { horizontal: 'left', vertical: 'middle' };

  const cellDateLabel = ws.getCell('D9');
  cellDateLabel.value = 'Date : ';
  cellDateLabel.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
  cellDateLabel.alignment = { horizontal: 'right', vertical: 'middle' };

  const cellDateVal = ws.getCell('E9');
  cellDateVal.value = quoteDate;
  cellDateVal.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
  cellDateVal.alignment = { horizontal: 'left', vertical: 'middle' };

  // 4. ROW 12: TABLE HEADING (14.4 pt / 19px, thin border on all cells)
  // Col A: S.NO. (Trebuchet MS 9.5 Bold, center, border)
  // Col B: DISCRIPTION (Trebuchet MS 9.5 Bold, center, border)
  // Col C: DESIGN (Trebuchet MS 9.5 Bold, center, border)
  // Col D: GLASS (Calibri 11 Bold, center, border)
  const headingRow = ws.getRow(12);
  headingRow.height = 14.4;

  const headings = [
    { col: 'A', text: 'S.NO.', font: 'Trebuchet MS', size: 9.5, bold: true },
    { col: 'B', text: 'DISCRIPTION', font: 'Trebuchet MS', size: 9.5, bold: true },
    { col: 'C', text: 'DESIGN NAME', font: 'Trebuchet MS', size: 9.5, bold: true },
  ];

  headings.forEach(({ col, text, font, size, bold }) => {
    const c = ws.getCell(`${col}12`);
    c.value = text;
    c.font = { name: font, size, bold, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };
  });

  // GLASS spans Col D & E (95px + 100px = 195px)
  ws.mergeCells('D12:E12');
  const cellGlassHead = ws.getCell('D12');
  cellGlassHead.value = 'GLASS';
  cellGlassHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
  cellGlassHead.alignment = { horizontal: 'center', vertical: 'middle' };
  [ws.getCell('D12'), ws.getCell('E12')].forEach((cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };
  });

  // 5. ROW 13+: ITEM ROWS (180 pt / 240px high, thin black border on all cells)
  // A = serial no. (center, Times New Roman 10)
  // B = product photo box 321x240 px
  // C = design name e.g. "3 TRACK" (center, wrap, Times New Roman 10)
  // D:E = glass e.g. "6 MM CLEAR TOUGHNED" (center, wrap, Calibri 11)
  let currentRow = 13;
  const targetItemRowHeight = Number(colWidths.rowHeight) || 180;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const r = ws.getRow(currentRow);
    r.height = targetItemRowHeight;

    // Col A
    const cellA = ws.getCell(`A${currentRow}`);
    cellA.value = item.sNo || i + 1;
    cellA.font = { name: 'Times New Roman', size: 10, bold: false, color: { argb: 'FF000000' } };
    cellA.alignment = { horizontal: 'center', vertical: 'middle' };

    // Col B
    const cellB = ws.getCell(`B${currentRow}`);
    cellB.value = '';
    cellB.alignment = { horizontal: 'center', vertical: 'middle' };

    // Col C
    const cellC = ws.getCell(`C${currentRow}`);
    cellC.value = item.designName.toUpperCase();
    cellC.font = { name: 'Times New Roman', size: 10, bold: false, color: { argb: 'FF000000' } };
    cellC.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    // Col D:E (Merged)
    ws.mergeCells(`D${currentRow}:E${currentRow}`);
    const cellD = ws.getCell(`D${currentRow}`);
    cellD.value = item.glass.toUpperCase();
    cellD.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
    cellD.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    // Thin black border on all cells A, B, C, D, E
    [cellA, cellB, cellC, cellD, ws.getCell(`E${currentRow}`)].forEach((cell) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };
    });

    // Embed CAD Drawing Elevation into Col B (321 × 240 px box)
    const targetFrames = (item.frames && item.frames.length > 0)
      ? item.frames
      : item.frame
      ? [item.frame]
      : [];
    if (targetFrames.length > 0) {
      try {
        const svgString = renderCadElevationSvgString({
          frames: targetFrames,
          couplings: item.couplings || [],
          showDimensions: true,
          showLabels: true,
          showHandles: true,
          showArrows: true,
          isExport: true,
          excelLegibilityMode: true,
        });

        const pngBase64 = await svgStringToPngBase64(svgString, 1800, 1200);
        if (pngBase64) {
          const imgId = workbook.addImage({
            base64: pngBase64,
            extension: 'png',
          });

          // Exact box 321 × 240 px
          ws.addImage(imgId, {
            tl: { col: 1.02, row: currentRow - 1 + 0.05 },
            ext: { width: 310, height: 230 },
            editAs: 'oneCell',
          });
        }
      } catch (err) {
        console.warn(`Could not embed CAD elevation for item ${item.sNo}:`, err);
      }
    }

    currentRow++;
  }

  // Spacer rows before Price Table if needed (e.g. up to row 16)
  while (currentRow < 17) {
    ws.getRow(currentRow).height = 14.4;
    currentRow++;
  }

  // 6. PRICE TABLE (EXACTLY AS IN USER'S EXCEL IMAGE 2)
  // Row 17 (Heading row):
  // C17: "Sq.Ft.", D17: "Per Sq.Ft Amt", E17: "PRICE" (Fill #8EA9DB, Center, Thin border)
  const priceHeadRow = ws.getRow(currentRow);
  priceHeadRow.height = 14.4;

  const priceHeadings = [
    { col: 'C', text: 'Sq.Ft.' },
    { col: 'D', text: 'Per Sq.Ft Amt' },
    { col: 'E', text: 'PRICE' },
  ];

  priceHeadings.forEach(({ col, text }) => {
    const c = ws.getCell(`${col}${currentRow}`);
    c.value = text;
    c.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF8EA9DB' }, // Blue header as in Excel screenshot
    };
    c.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };
  });
  currentRow++;

  // Financial values
  const fin = financialSummary || {};
  const defaultTotalSqFt = items.reduce((acc, curr) => acc + (curr.sqFt || 0), 0);
  const itemTitle = fin.itemTitle || 'upvc Windows & Door';
  const totalSqFt = fin.totalSqFt !== undefined ? fin.totalSqFt : Math.round(defaultTotalSqFt) || 278;
  const ratePerSqFt = fin.ratePerSqFt !== undefined ? fin.ratePerSqFt : 570;
  const price = fin.price !== undefined ? fin.price : Math.round(totalSqFt * ratePerSqFt);
  const cartageAmount = fin.cartageAmount !== undefined ? fin.cartageAmount : 1800;
  const totalAmount = fin.totalAmount !== undefined ? fin.totalAmount : Math.round(price + cartageAmount);

  const peachFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8CBAD' }, // Peach fill as in Excel screenshot
  };

  const yellowFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFFFF' }, // Clean white fill (yellow removed)
  };

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  // Row 18: B="upvc Windows & Door", C=278, D=₹ 570.00, E=₹ 1,58,460.00
  const row18 = ws.getRow(currentRow);
  row18.height = 14.4;

  const cellB18 = ws.getCell(`B${currentRow}`);
  cellB18.value = itemTitle;
  cellB18.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellB18.alignment = { horizontal: 'left', vertical: 'middle' };
  cellB18.fill = peachFill;
  cellB18.border = thinBorder;

  const cellC18 = ws.getCell(`C${currentRow}`);
  cellC18.value = totalSqFt;
  cellC18.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellC18.alignment = { horizontal: 'center', vertical: 'middle' };
  cellC18.fill = yellowFill;
  cellC18.border = thinBorder;

  const cellD18 = ws.getCell(`D${currentRow}`);
  cellD18.value = ratePerSqFt;
  cellD18.numFmt = '"₹ " #,##0.00';
  cellD18.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellD18.alignment = { horizontal: 'left', vertical: 'middle' };
  cellD18.fill = yellowFill;
  cellD18.border = thinBorder;

  const cellE18 = ws.getCell(`E${currentRow}`);
  cellE18.value = price;
  cellE18.numFmt = '"₹ " #,##0.00';
  cellE18.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellE18.alignment = { horizontal: 'right', vertical: 'middle' };
  cellE18.fill = yellowFill;
  cellE18.border = thinBorder;

  currentRow++;

  // Row 19: B="CARTAGE AMOUNT", C="", D="", E=₹ 1,800.00
  const row19 = ws.getRow(currentRow);
  row19.height = 14.4;

  const cellB19 = ws.getCell(`B${currentRow}`);
  cellB19.value = 'CARTAGE AMOUNT';
  cellB19.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellB19.alignment = { horizontal: 'left', vertical: 'middle' };
  cellB19.fill = peachFill;
  cellB19.border = thinBorder;

  const cellC19 = ws.getCell(`C${currentRow}`);
  cellC19.value = '';
  cellC19.fill = yellowFill;
  cellC19.border = thinBorder;

  const cellD19 = ws.getCell(`D${currentRow}`);
  cellD19.value = '';
  cellD19.fill = yellowFill;
  cellD19.border = thinBorder;

  const cellE19 = ws.getCell(`E${currentRow}`);
  cellE19.value = cartageAmount;
  cellE19.numFmt = '"₹ " #,##0.00';
  cellE19.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellE19.alignment = { horizontal: 'right', vertical: 'middle' };
  cellE19.fill = yellowFill;
  cellE19.border = thinBorder;

  currentRow++;

  // Row 20: B="TOTAL AMOUNT", C="", D="", E=₹ 1,60,260.00
  const row20 = ws.getRow(currentRow);
  row20.height = 14.4;

  const cellB20 = ws.getCell(`B${currentRow}`);
  cellB20.value = 'TOTAL AMOUNT';
  cellB20.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellB20.alignment = { horizontal: 'left', vertical: 'middle' };
  cellB20.fill = peachFill;
  cellB20.border = thinBorder;

  const cellC20 = ws.getCell(`C${currentRow}`);
  cellC20.value = '';
  cellC20.fill = yellowFill;
  cellC20.border = thinBorder;

  const cellD20 = ws.getCell(`D${currentRow}`);
  cellD20.value = '';
  cellD20.fill = yellowFill;
  cellD20.border = thinBorder;

  const cellE20 = ws.getCell(`E${currentRow}`);
  cellE20.value = totalAmount;
  cellE20.numFmt = '"₹ " #,##0.00';
  cellE20.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
  cellE20.alignment = { horizontal: 'right', vertical: 'middle' };
  cellE20.fill = yellowFill;
  cellE20.border = thinBorder;

  currentRow++;

  // Spacer rows before Terms & Conditions (Row 21 to 23)
  while (currentRow < 24) {
    ws.getRow(currentRow).height = 14.4;
    currentRow++;
  }

  // 7. TERMS & CONDITIONS (Row 24 onwards, wrapped cleanly across A:E so text wraps to next line without overflowing!)
  const defaultTerms12 = [
    'Shri Balaji Traders shall not be responsible for any kind of breakage of glass after installation.',
    "Shri Balaji Traders shall not be responsible for the safety or security of the goods once delivered at the customer's site.",
    'Cleaning of window frames and glass is not included in our scope of work.',
    'The customer shall provide the required electricity free of cost for installation.',
    'The protective film should be removed immediately after installation. If the customer chooses to retain the protective film after installation, Shri Balaji Traders shall not be responsible for its removal or for any marks, stains, or damage caused due to delayed removal.',
    'This quotation/offer shall remain valid for 30 (Thirty) days from the date of issue.',
    'Cancellation of the order shall be accepted only before the commencement of production and shall be subject to written approval by Shri Balaji Traders.',
    'In case of cancellation, any amount paid by the customer shall be refunded after deducting 5% of the total order value towards order processing and administrative charges.',
    'Once production has commenced or the goods are ready for dispatch/delivery, the customer shall be liable to pay the full order value and the order cannot be cancelled.',
    'Any typographical, clerical, calculation, or human error in the quotation, price, quantity, specifications, taxes, or total amount shall be subject to correction before the final invoice, and the customer agrees to pay the corrected amount.',
    "Delivery timelines are approximate and may vary due to manufacturing schedules, transportation delays, weather conditions, or any other circumstances beyond the company's control.",
    'Any damage caused due to misuse, improper handling, structural movement, civil work, alteration, natural calamities, or third-party interference shall not be covered under warranty.',
  ];

  const termsToUse = terms && terms.length > 0 ? terms : defaultTerms12;

  // Row 24: "Terms & Conditions"
  const cellTermHead = ws.getCell(`A${currentRow}`);
  cellTermHead.value = 'Terms & Conditions';
  cellTermHead.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
  cellTermHead.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(currentRow).height = 14.4;
  currentRow++;

  // Row 25+: 12 Numbered Points (Merged A:E with wrapText: true so long lines wrap to the next line within 640px!)
  termsToUse.forEach((t, idx) => {
    const termText = t.match(/^\d+[\.\)]/) ? t : `${idx + 1}.${t}`;
    ws.mergeCells(`A${currentRow}:E${currentRow}`);
    const termCell = ws.getCell(`A${currentRow}`);
    termCell.value = termText;
    termCell.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
    termCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    // Adjust row height for long text wrapping across 640px table width so text breaks to next line cleanly
    const linesNeeded = Math.max(1, Math.ceil(termText.length / 80));
    ws.getRow(currentRow).height = Math.max(14.4, linesNeeded * 14.4);
    currentRow++;
  });

  // 8. PAYMENT TERMS & WARRANTY: Calibri 11 Bold
  // "15. 50% Advance After Deliver 40% Complete workout 10%"
  ws.mergeCells(`A${currentRow}:E${currentRow}`);
  const cellPay = ws.getCell(`A${currentRow}`);
  cellPay.value = paymentTerms.startsWith('15.') ? paymentTerms : `15. ${paymentTerms}`;
  cellPay.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
  cellPay.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(currentRow).height = 14.4;
  currentRow++;

  // "WARRANTY :-"
  const cellWarHead = ws.getCell(`A${currentRow}`);
  cellWarHead.value = 'WARRANTY :-';
  cellWarHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
  cellWarHead.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(currentRow).height = 14.4;
  currentRow++;

  // "Hardware 5 year Profile 20 Years"
  ws.mergeCells(`A${currentRow}:E${currentRow}`);
  const cellWarVal = ws.getCell(`A${currentRow}`);
  cellWarVal.value = warrantyText;
  cellWarVal.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
  cellWarVal.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(currentRow).height = 14.4;
  currentRow++;

  // Spacer before Bank Details (Rows 50-51)
  ws.getRow(currentRow).height = 14.4;
  currentRow++;

  // 9. BANK DETAILS: Calibri 14 (heading Bold, row height 18 pt / 24px)
  // Bank Details:
  // Account Name : Shri Balaji Traders
  // Bank Name : HDFC BANK
  // Account No. : 50200105544401
  // IFSC Code : HDFC0004334
  // Branch : RAJAPURI
  const bankHeaderCell = ws.getCell(`A${currentRow}`);
  bankHeaderCell.value = 'Bank Details:';
  bankHeaderCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF000000' } };
  bankHeaderCell.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(currentRow).height = 18; // 24px
  currentRow++;

  const bankLines = [
    `Account Name : ${bankDetails.accountName || 'Shri Balaji Traders'}`,
    `Bank Name : ${bankDetails.bankName || 'HDFC BANK'}`,
    `Account No. : ${bankDetails.accountNo || '50200105544401'}`,
    `IFSC Code : ${bankDetails.ifsc || 'HDFC0004334'}`,
    `Branch : ${bankDetails.branch || 'RAJAPURI'}`,
  ];

  bankLines.forEach((bText) => {
    ws.mergeCells(`A${currentRow}:E${currentRow}`);
    const bCell = ws.getCell(`A${currentRow}`);
    bCell.value = bText;
    bCell.font = { name: 'Calibri', size: 14, bold: false, color: { argb: 'FF000000' } };
    bCell.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(currentRow).height = 18; // 24px
    currentRow++;
  });

  // Write workbook to buffer and return Blob
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * Direct browser trigger to download the Image-Style / Elevation Sheet Excel workbook
 */
export async function downloadImageStyleQuotationExcel(
  options: ImageStyleQuotationExcelOptions
): Promise<boolean> {
  try {
    const blob = await generateImageStyleQuotationExcel(options);
    const clientSanitized = (options.customerName || options.companyName || 'Quotation').replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    );
    const filename = options.filename || `Quotation_${options.quoteNo || '001'}_${clientSanitized}_Elevation_Sheet.xlsx`;
    downloadBlob(filename, blob);
    return true;
  } catch (err) {
    console.error('Error generating Elevation Sheet Excel:', err);
    return false;
  }
}
