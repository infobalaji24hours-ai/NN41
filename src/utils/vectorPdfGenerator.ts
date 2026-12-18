import { jsPDF } from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import { renderCadElevationSvgString } from '../components/CadElevationDrawing';
import {
  svgStringToPngBase64,
  SHREE_BALAJI_LOGO_BASE64,
  ImageStyleQuotationExcelOptions,
} from './excelExportUtils';

// ============================================================================
// TYPES FOR STRUCTURED VECTOR PDF GENERATION
// ============================================================================

export interface VectorCompanyInfo {
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  logoUrl?: string;
  bankName?: string;
  accountName?: string;
  accountNo?: string;
  ifsc?: string;
  branch?: string;
  upiId?: string;
}

export interface VectorClientInfo {
  name: string;
  refNo?: string;
  quoteNo?: string;
  date?: string;
  validTill?: string;
  phone?: string;
  email?: string;
  address?: string;
  site?: string;
  preparedBy?: string;
}

export interface VectorItemRow {
  srNo: number | string;
  drawingName?: string;
  drawingDataUrl?: string; // High-resolution data URL of the CAD drawing
  series?: string;
  glass?: string;
  hardware?: string;
  color?: string;
  mesh?: string;
  description?: string;
  widthMm?: number | string;
  heightMm?: number | string;
  widthFt?: number | string;
  heightFt?: number | string;
  qty: number | string;
  areaSqFt?: number | string;
  rate?: number | string;
  amount?: number | string;
  remarks?: string;
}

export interface VectorCommercialSummary {
  totalQty?: number | string;
  totalArea?: number | string;
  subtotal?: number | string;
  installation?: number | string;
  transportation?: number | string;
  meshCharges?: number | string;
  hardwareCharges?: number | string;
  otherCharges?: { label: string; amount: string | number }[];
  discount?: number | string;
  gstPercent?: number | string;
  gstAmount?: number | string;
  totalAmount: number | string;
  amountInWords?: string;
}

export interface VectorQuotationPayload {
  company: VectorCompanyInfo;
  client: VectorClientInfo;
  rows: VectorItemRow[];
  summary: VectorCommercialSummary;
  terms?: string[];
  warranty?: string[];
  paymentTerms?: string;
  notes?: string[];
}

export interface VectorProductionReportPayload {
  projectName?: string;
  projectCode?: string;
  companyName?: string;
  clientName?: string;
  date?: string;
  productionReports: any[];
}

// ============================================================================
// FONT MANAGEMENT: EMBED NOTO SANS (UNICODE, RUPEE ₹ & DEVANAGARI)
// ============================================================================

let cachedNotoRegularBase64: string | null = null;
let cachedNotoBoldBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

/**
 * Loads NotoSans TrueType fonts into jsPDF so ₹ and Unicode text render sharply.
 */
let cachedNotoDevanagariBase64: string | null = null;

export async function loadNotoSansFontsIntoPdf(doc: jsPDF): Promise<boolean> {
  try {
    const fontList = doc.getFontList();
    if (fontList['NotoSans']) {
      doc.setFont('NotoSans', 'normal');
      return true;
    }

    if (!cachedNotoRegularBase64) {
      const res = await fetch('/fonts/NotoSans-Regular.ttf').catch(() => null);
      if (res && res.ok) {
        const buf = await res.arrayBuffer();
        cachedNotoRegularBase64 = arrayBufferToBase64(buf);
      }
    }

    if (!cachedNotoBoldBase64) {
      const res = await fetch('/fonts/NotoSans-Bold.ttf').catch(() => null);
      if (res && res.ok) {
        const buf = await res.arrayBuffer();
        cachedNotoBoldBase64 = arrayBufferToBase64(buf);
      }
    }

    if (!cachedNotoDevanagariBase64) {
      const res = await fetch('/fonts/NotoSansDevanagari-Regular.ttf').catch(() => null);
      if (res && res.ok) {
        const buf = await res.arrayBuffer();
        cachedNotoDevanagariBase64 = arrayBufferToBase64(buf);
      }
    }

    if (cachedNotoRegularBase64) {
      doc.addFileToVFS('NotoSans-Regular.ttf', cachedNotoRegularBase64);
      doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    }

    if (cachedNotoBoldBase64) {
      doc.addFileToVFS('NotoSans-Bold.ttf', cachedNotoBoldBase64);
      doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    }

    if (cachedNotoDevanagariBase64) {
      doc.addFileToVFS('NotoSansDevanagari-Regular.ttf', cachedNotoDevanagariBase64);
      doc.addFont('NotoSansDevanagari-Regular.ttf', 'NotoSansDevanagari', 'normal');
    }

    doc.setFont('NotoSans', 'normal');
    return true;
  } catch (err) {
    console.warn('Failed to embed NotoSans fonts in jsPDF:', err);
    return false;
  }
}

// ============================================================================
// HIGH-RESOLUTION SVG TO PNG CONVERTER (300+ DPI FOR CAD DRAWINGS)
// ============================================================================

/**
 * Converts an SVG element or SVG string into a high-DPI PNG data URL.
 * All text remains vector; only CAD elevation drawings are embedded as images.
 */
export async function svgToHighResDataUrl(
  svgInput: SVGElement | string,
  scale = 3.0
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    let svgString = typeof svgInput === 'string' ? svgInput : new XMLSerializer().serializeToString(svgInput);
    if (!svgString) return null;

    if (!svgString.includes('xmlns=')) {
      svgString = svgString.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    }

    // Parse dimension from svg string
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return null;

    let width = parseFloat(svgEl.getAttribute('width') || '0');
    let height = parseFloat(svgEl.getAttribute('height') || '0');
    const viewBox = svgEl.getAttribute('viewBox');
    if ((!width || !height) && viewBox) {
      const parts = viewBox.split(/[\s,]+/).map(parseFloat);
      if (parts.length === 4) {
        width = parts[2];
        height = parts[3];
      }
    }
    if (!width || !height) {
      width = 400;
      height = 400;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(300, Math.round(width * scale));
    canvas.height = Math.max(300, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const img = new Image();
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    await new Promise<void>((resolve, reject) => {
      img.onload = () => {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to render SVG onto canvas'));
      };
      img.src = url;
    });

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    };
  } catch (err) {
    console.warn('svgToHighResDataUrl error:', err);
    return null;
  }
}

export async function loadImgDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/png') || url.startsWith('data:image/jpeg') || url.startsWith('data:image/webp')) {
    return url;
  }
  const targetUrl = url.includes('logo_shree_balaji_duron_679x286.png')
    ? '/logo_shree_balaji_duron_679x286.svg'
    : url;

  try {
    const res = await fetch(targetUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    // If it's an SVG, rasterize it to PNG dataURL so jsPDF can draw it cleanly!
    if (blob.type.includes('svg') || targetUrl.endsWith('.svg') || url.startsWith('data:image/svg')) {
      const text = await blob.text();
      const resData = await svgToHighResDataUrl(text, 2.5);
      if (resData?.dataUrl) return resData.dataUrl;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export interface ShriBalajiQuotationRow {
  sNo: string | number;
  cadSvgOrDataUrl?: string;
  designName: string;
  glass: string;
  dimensions?: string;
  series?: string;
}

export interface ShriBalajiVectorPayload {
  companyName: string;
  addressLine1?: string;
  addressLine2?: string;
  phone?: string;
  gstin?: string;
  logoUrl?: string;
  quoteNo: string;
  quoteDate: string;
  rows: ShriBalajiQuotationRow[];
  summary: {
    totalSqFt?: string | number;
    ratePerSqFt?: string | number;
    basePrice?: string | number;
    cartageAmount?: string | number;
    totalAmount: string | number;
    itemTitle?: string;
  };
  bank?: {
    bankName?: string;
    accountName?: string;
    accountNo?: string;
    ifsc?: string;
    branch?: string;
  };
  terms?: string[];
  paymentTerms?: string[];
  warrantyTerms?: string[];
}

/**
 * Generates and downloads an exact 1:1 replica of the Excel Quotation in 100% Real Vector PDF.
 * - Library: jsPDF + jspdf-autotable
 * - Text: 100% Real vector text (selectable, copyable, searchable)
 * - Fonts: Noto Sans embedded for crisp Unicode & Rupee (₹) symbol
 * - Margins: 10mm all sides (A4 Portrait, 190mm printable width)
 * - Page 1: Header (80mm x 34mm Logo + 5 company lines) + Quot No. & Date +
 *           Design Table (ratio 5.3:42.5:13.5:26.5, 63mm height, centered drawings) +
 *           Price Table (#8EA9DB header, #F8CBAD labels, white values, ₹ formatted)
 * - Page 2: Terms & Conditions (11pt underlined, 12 numbered clauses 9.5pt) +
 *           Payment Terms (bold) + WARRANTY :- (bold) +
 *           Bank Details (14pt bold heading, 14pt regular details) + Signatures
 * - File Name: Quotation_<QuotNo>_<CustomerName>.pdf
 */
export async function downloadExactExcelMatchingPdf(
  options: ImageStyleQuotationExcelOptions
): Promise<boolean> {
  const cleanQuotNo = (options.quoteNo || '001').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanCustomer = (options.customerName || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
  const defaultFilename = `Quotation_${cleanQuotNo}_${cleanCustomer}.pdf`;
  const cleanFilename = options.filename
    ? (options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`)
    : defaultFilename;

  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    await loadNotoSansFontsIntoPdf(doc);

    const pageWidth = 210;
    const pageHeight = 297;
    const marginL = 10;
    const marginR = 10;
    const marginT = 10;
    const marginB = 10;
    const contentWidth = pageWidth - marginL - marginR; // 190mm

    // =========================================================================
    // PAGE 1: HEADER + DESIGN TABLE + PRICE TABLE
    // =========================================================================

    // 1. HEADER - Company Logo on Left (approx 68mm x 28.5mm, preserving aspect ratio)
    let logoDataUrl = options.logoBase64 || '';
    if (!logoDataUrl && typeof window !== 'undefined') {
      try {
        const resp = await fetch('/logo_shree_balaji_duron_679x286.png');
        if (resp.ok) {
          const blob = await resp.blob();
          const reader = new FileReader();
          logoDataUrl = await new Promise<string>((res) => {
            reader.onloadend = () => res(reader.result as string);
            reader.readAsDataURL(blob);
          });
        }
      } catch (err) {
        console.warn('Could not fetch logo png:', err);
      }
    }
    if (!logoDataUrl) {
      logoDataUrl = `data:image/png;base64,${SHREE_BALAJI_LOGO_BASE64}`;
    }

    if (logoDataUrl) {
      try {
        // Logo width 68mm x 28.5mm gives a wide, clean gap to the shop info on the right
        doc.addImage(logoDataUrl, 'PNG', marginL, 11, 68, 28.5, undefined, 'FAST');
      } catch (err) {
        console.warn('Could not add logo to PDF:', err);
      }
    }

    // Header Right - Company details starting at Column D position (x=125mm)
    // Logo ends at 10 + 68 = 78mm -> gives a generous 47mm gap (like empty Column C in Excel)
    const headerRightX = 125;
    doc.setTextColor(0, 0, 0);

    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(11);
    doc.text(options.companyName || 'SHRI BALAJI TRADERS', headerRightX, 16);

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(9.5);
    doc.text(options.addressLine1 || 'GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,', headerRightX, 21);
    doc.text(options.addressLine2 || 'UTTAM NAGAR, NEW DELHI - 110059', headerRightX, 25.5);

    doc.setFont('NotoSans', 'bold');
    doc.text(options.phone || 'MB.:9212244464,', headerRightX, 30);

    doc.setFont('NotoSans', 'normal');
    doc.text(options.gstin || '07BGOPS6824B2Z5', headerRightX, 34.5);

    // 2. LINE BELOW HEADER: left: "Quot No. : 001", right: "Date : 15-10-2026"
    const metaY = 46.5;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`Quot No. : ${options.quoteNo || '001'}`, marginL, metaY);
    doc.text(`Date : ${options.quoteDate || new Date().toLocaleDateString('en-GB')}`, pageWidth - marginR, metaY, { align: 'right' });

    // 3. DESIGN TABLE (4 columns, thin black border)
    // Column ratio: S.NO. = 5.3 : DISCRIPTION = 42.5 : DESIGN NAME = 13.5 : GLASS = 26.5
    // Total sum = 87.8 -> scaled to 190mm:
    // S.NO. = 11.5mm, DISCRIPTION = 92.0mm, DESIGN NAME = 29.2mm, GLASS = 57.3mm
    const col0W = 11.5;
    const col1W = 92.0;
    const col2W = 29.2;
    const col3W = 57.3;

    const items = options.items || [];
    const drawingPngMap = new Map<number, string>();

    // Pre-rasterize all CAD drawings to ultra high-res PNG (2400x1600)
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const targetFrames = (it.frames && it.frames.length > 0)
        ? it.frames
        : it.frame
        ? [it.frame]
        : [];
      if (targetFrames.length > 0) {
        try {
          const svgStr = renderCadElevationSvgString({
            frames: targetFrames,
            couplings: it.couplings || [],
            showDimensions: true,
            showLabels: true,
            showHandles: true,
            showArrows: true,
            isExport: true,
            excelLegibilityMode: true,
          });
          const png = await svgStringToPngBase64(svgStr, 2400, 1600);
          if (png) {
            drawingPngMap.set(i, png.startsWith('data:image/png') ? png : `data:image/png;base64,${png}`);
          }
        } catch (e) {
          console.warn(`Error rasterizing frame for item ${it.sNo}:`, e);
        }
      } else if (it.cadSvgOrDataUrl) {
        if (it.cadSvgOrDataUrl.startsWith('data:image/png') || it.cadSvgOrDataUrl.startsWith('data:image/jpeg')) {
          drawingPngMap.set(i, it.cadSvgOrDataUrl);
        } else {
          try {
            const png = await svgStringToPngBase64(it.cadSvgOrDataUrl, 2400, 1600);
            if (png) {
              drawingPngMap.set(i, png.startsWith('data:image/png') ? png : `data:image/png;base64,${png}`);
            }
          } catch (e) {
            console.warn(`Error rasterizing CAD SVG for item ${it.sNo}:`, e);
          }
        }
      }
    }

    const designTableHeaders = ['S.NO.', 'DISCRIPTION', 'DESIGN NAME', 'GLASS'];
    const designTableBody = items.map((it, idx) => [
      String(it.sNo || idx + 1),
      '', // drawing drawn via didDrawCell
      String(it.designName || '').toUpperCase(),
      String(it.glass || '').toUpperCase(),
    ]);

    autoTable(doc, {
      startY: 51,
      margin: { left: marginL, right: marginR },
      tableWidth: contentWidth,
      head: [designTableHeaders],
      body: designTableBody,
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: {
        font: 'NotoSans',
        fontSize: 9.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 2,
        valign: 'middle',
      },
      headStyles: {
        font: 'NotoSans',
        fontStyle: 'bold',
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontSize: 9.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
        cellPadding: 2.5,
      },
      columnStyles: {
        0: { cellWidth: col0W, halign: 'center' },
        1: { cellWidth: col1W, halign: 'center', minCellHeight: 63 },
        2: { cellWidth: col2W, halign: 'center', fontStyle: 'normal' },
        3: { cellWidth: col3W, halign: 'center' },
      },
      didDrawCell: (cellData) => {
        if (cellData.section === 'body' && cellData.column.index === 1) {
          const imgUrl = drawingPngMap.get(cellData.row.index);
          if (imgUrl) {
            try {
              const cellX = cellData.cell.x;
              const cellY = cellData.cell.y;
              const cellW = cellData.cell.width;
              const cellH = cellData.cell.height;
              // User requirement: approx 105mm x 55mm, maintain aspect ratio, do not overflow cell
              const padX = 2;
              const padY = 2;
              const availW = cellW - padX * 2;
              const availH = cellH - padY * 2;
              let drawW = availW;
              let drawH = availW * (55 / 105);
              if (drawH > availH) {
                drawH = availH;
                drawW = drawH * (105 / 55);
              }
              const drawX = cellX + (cellW - drawW) / 2;
              const drawY = cellY + (cellH - drawH) / 2;
              doc.addImage(imgUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
            } catch (err) {
              console.warn('Error embedding drawing:', err);
            }
          }
        }
      },
    });

    let currentY = (doc as any).lastAutoTable?.finalY || 120;

    // 4. PRICE TABLE (approx 8mm gap below design table)
    currentY += 8;

    // Check if price table fits on current page (needs approx 35mm). If not, move to next page.
    if (pageHeight - marginB - currentY < 35) {
      doc.addPage('a4', 'portrait');
      currentY = marginT + 5;
    }

    const fin = options.financialSummary || {};
    const defaultTotalSqFt = items.reduce((acc, curr) => acc + (curr.sqFt || 0), 0);
    const itemTitle = fin.itemTitle || 'upvc Windows & Door';
    const totalSqFt = fin.totalSqFt !== undefined ? fin.totalSqFt : Math.round(defaultTotalSqFt) || 44;
    const ratePerSqFt = fin.ratePerSqFt !== undefined ? fin.ratePerSqFt : 570;
    const price = fin.price !== undefined ? fin.price : Math.round(Number(totalSqFt) * Number(ratePerSqFt));
    const cartageAmount = fin.cartageAmount !== undefined ? fin.cartageAmount : 1800;
    const totalAmount = fin.totalAmount !== undefined ? fin.totalAmount : Math.round(Number(price) + Number(cartageAmount));

    // Column widths for Price table aligning with 190mm total width
    const priceColWidths = [11.5, 92.0, 25.0, 30.0, 31.5];

    const priceHead = [['', '', 'Sq.Ft.', 'Per Sq.Ft Amt', 'PRICE']];
    const priceBody: any[][] = [
      [
        '',
        itemTitle,
        String(totalSqFt),
        `₹ ${Number(ratePerSqFt).toFixed(2)}`,
        `₹ ${Number(price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
      [
        '',
        'CARTAGE AMOUNT',
        '',
        '',
        `₹ ${Number(cartageAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
    ];

    if (fin.extraLines && fin.extraLines.length > 0) {
      fin.extraLines.forEach((extra) => {
        priceBody.push([
          '',
          extra.label,
          '',
          '',
          typeof extra.price === 'number'
            ? `₹ ${Number(extra.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : String(extra.price).startsWith('₹') ? String(extra.price) : `₹ ${extra.price}`,
        ]);
      });
    }

    priceBody.push([
      '',
      'TOTAL AMOUNT',
      '',
      '',
      `₹ ${Number(totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    ]);

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginL, right: marginR },
      tableWidth: contentWidth,
      head: priceHead,
      body: priceBody,
      theme: 'grid',
      styles: {
        font: 'NotoSans',
        fontSize: 9.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 2,
        valign: 'middle',
      },
      headStyles: {
        font: 'NotoSans',
        fontStyle: 'bold',
        fontSize: 9.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: priceColWidths[0], halign: 'center' },
        1: { cellWidth: priceColWidths[1], halign: 'left' },
        2: { cellWidth: priceColWidths[2], halign: 'center' },
        3: { cellWidth: priceColWidths[3], halign: 'center' },
        4: { cellWidth: priceColWidths[4], halign: 'right' },
      },
      didParseCell: (cellData) => {
        // Col 0 is invisible spacer aligning with S.NO.
        if (cellData.column.index === 0) {
          cellData.cell.styles.lineWidth = 0;
          cellData.cell.styles.fillColor = [255, 255, 255];
        }
        if (cellData.section === 'head') {
          if (cellData.column.index === 1) {
            cellData.cell.styles.lineWidth = 0;
            cellData.cell.styles.fillColor = [255, 255, 255];
          } else if (cellData.column.index >= 2) {
            // Header background #8EA9DB
            cellData.cell.styles.fillColor = [142, 169, 219];
            cellData.cell.styles.textColor = [0, 0, 0];
            cellData.cell.styles.lineWidth = 0.25;
            cellData.cell.styles.fontStyle = 'bold';
          }
        }
        if (cellData.section === 'body') {
          const isTotalRow = cellData.row.index === priceBody.length - 1;
          if (cellData.column.index === 1) {
            // Label background #F8CBAD
            cellData.cell.styles.fillColor = [248, 203, 173];
            cellData.cell.styles.lineWidth = 0.25;
            cellData.cell.styles.textColor = [0, 0, 0];
            if (isTotalRow) {
              cellData.cell.styles.fontStyle = 'bold';
            }
          } else if (cellData.column.index >= 2) {
            // Value cells white
            cellData.cell.styles.fillColor = [255, 255, 255];
            cellData.cell.styles.lineWidth = 0.25;
            cellData.cell.styles.textColor = [0, 0, 0];
            if (isTotalRow) {
              cellData.cell.styles.fontStyle = 'bold';
            }
          }
        }
      },
    });

    // =========================================================================
    // PAGE 2: TERMS & CONDITIONS + WARRANTY + BANK DETAILS
    // =========================================================================
    doc.addPage('a4', 'portrait');
    let p2Y = 14;

    // 5. Terms & Conditions (bold, underlined, 11pt)
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text('Terms & Conditions', marginL, p2Y);
    const tw = doc.getTextWidth('Terms & Conditions');
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.line(marginL, p2Y + 1, marginL + tw, p2Y + 1);

    p2Y += 6;

    // Exact 12 terms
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

    const termsList = options.terms && options.terms.length > 0 ? options.terms : defaultTerms12;

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 20, 20);

    termsList.forEach((termText, idx) => {
      const formattedText = termText.match(/^\d+[\.\)]/) ? termText : `${idx + 1}. ${termText}`;
      const lines = doc.splitTextToSize(formattedText, contentWidth);
      doc.text(lines, marginL, p2Y);
      p2Y += lines.length * 4.3 + 1.2;
    });

    // 6. Payment Terms (bold)
    p2Y += 3;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    const paymentTermsText = options.paymentTerms || '50% Advance After Deliver 40% Complete workout 10%';
    const cleanPayText = paymentTermsText.startsWith('15.') ? paymentTermsText.replace(/^15\.\s*/, '') : paymentTermsText;
    doc.text(cleanPayText, marginL, p2Y);

    // 7. WARRANTY :- (bold)
    p2Y += 6;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(10);
    doc.text('WARRANTY :-', marginL, p2Y);
    p2Y += 4.5;
    doc.text(options.warrantyText || 'Hardware 5 year Profile 20 Years', marginL, p2Y);

    // 8. Bank Details: (bold, 14pt)
    p2Y += 8;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(14);
    doc.text('Bank Details:', marginL, p2Y);
    p2Y += 6.5;

    // Bank Details lines (14pt regular, left aligned)
    const bank = options.bankDetails || {
      accountName: 'Shri Balaji Traders',
      bankName: 'HDFC BANK',
      accountNo: '50200105544401',
      ifsc: 'HDFC0004334',
      branch: 'RAJAPURI',
    };

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(14);
    doc.setTextColor(20, 20, 20);
    doc.text(`Account Name : ${bank.accountName || 'Shri Balaji Traders'}`, marginL, p2Y);
    p2Y += 6.5;
    doc.text(`Bank Name : ${bank.bankName || 'HDFC BANK'}`, marginL, p2Y);
    p2Y += 6.5;
    doc.text(`Account No. : ${bank.accountNo || '50200105544401'}`, marginL, p2Y);
    p2Y += 6.5;
    doc.text(`IFSC Code : ${bank.ifsc || 'HDFC0004334'}`, marginL, p2Y);
    p2Y += 6.5;
    doc.text(`Branch : ${bank.branch || 'RAJAPURI'}`, marginL, p2Y);

    // Page numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(130, 130, 130);
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.2);
      doc.line(marginL, 287, pageWidth - marginR, 287);
      doc.text('Shri Balaji Traders | UPVC & Aluminium Quotation', marginL, 291.5);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginR, 291.5, { align: 'right' });
    }

    doc.save(cleanFilename);
    return true;
  } catch (err) {
    console.error('Error generating exact Excel matching vector PDF:', err);
    return false;
  }
}

/**
 * Generates an exact 1:1 replica of the on-screen Shri Balaji Quotation Sheet.
 * - Top Left: Official Logo with complete brand typography
 * - Top Right: Company details (black text, uppercase)
 * - Quot No. on left, Date on right
 * - 4 Columns: S.NO. (15mm, single-line) | DISCRIPTION (CAD Drawing) | DESIGN NAME | GLASS
 * - Exact thin black border around all cells (1px solid black)
 * - On-screen colored Commercial Price Table (#8EA9DB Blue headers, #F8CBAD Peach labels, #FFF2CC Yellow amounts)
 * - Complete 12 Terms & Conditions, Payment Terms, Warranty & Guarantee, Bank Details, and Signatures
 * - 100% REAL VECTOR TEXT (Selectable & Copyable)!
 */
export async function generateShriBalajiVectorPdf(
  data: ShriBalajiVectorPayload,
  filename = 'Quotation.pdf'
): Promise<boolean> {
  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    await loadNotoSansFontsIntoPdf(doc);

    const pageWidth = 210;
    const pageHeight = 297;
    const marginL = 12;
    const marginR = 12;
    const contentWidth = pageWidth - marginL - marginR; // 186mm

    let currentY = 12;

    // 1. TOP HEADER: LOGO ON LEFT (68mm x 28.5mm), COMPANY ON RIGHT (x=115mm)
    if (data.logoUrl) {
      try {
        let logoDataUrl = data.logoUrl;
        if (!logoDataUrl.startsWith('data:image/png') && !logoDataUrl.startsWith('data:image/jpeg')) {
          const loaded = await loadImgDataUrl(data.logoUrl);
          if (loaded) logoDataUrl = loaded;
        }
        if (logoDataUrl) {
          doc.addImage(logoDataUrl, 'PNG', marginL, 11, 68, 28.5, undefined, 'FAST');
        }
      } catch (err) {
        console.warn('Could not add logo to PDF:', err);
      }
    }

    // Top Right: Company Information (Calibri-like clean text, uppercase, matching on-screen D1:D5)
    // Logo ends at 12 + 68 = 80mm -> compX = 125 gives a wide 45mm gap matching Excel
    const compX = 125;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(data.companyName || 'SHRI BALAJI TRADERS', compX, 16);

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 0, 0);
    if (data.addressLine1) doc.text(data.addressLine1, compX, 21);
    if (data.addressLine2) doc.text(data.addressLine2, compX, 25.5);

    doc.setFont('NotoSans', 'bold');
    if (data.phone) doc.text(data.phone, compX, 30);

    doc.setFont('NotoSans', 'normal');
    if (data.gstin) doc.text(data.gstin, compX, 34.5);

    // 2. ROW 9: QUOTATION NO. & DATE
    currentY = 44;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`Quot No. : ${data.quoteNo || '001'}`, marginL, currentY);
    doc.text(`Date : ${data.quoteDate || ''}`, pageWidth - marginR, currentY, { align: 'right' });

    currentY += 4.5;

    // 3. TABLE: 4 EXACT COLUMNS (S.NO. | DISCRIPTION | DESIGN NAME | GLASS)
    // Col 0: S.NO. = 15mm (plenty of room so "S.NO." NEVER breaks onto two lines)
    // Col 1: DISCRIPTION = 93mm (centered CAD elevation drawing)
    // Col 2: DESIGN NAME = 39mm
    // Col 3: GLASS = 39mm
    // Total = 15 + 93 + 39 + 39 = 186mm (Exactly contentWidth)
    const tableHeaders = ['S.NO.', 'DISCRIPTION', 'DESIGN NAME', 'GLASS'];

    const drawingImages = new Map<number, string>();
    const rows = data.rows || [];

    const tableBody = rows.map((r, idx) => {
      if (r.cadSvgOrDataUrl) {
        drawingImages.set(idx, r.cadSvgOrDataUrl);
      }
      return [
        String(r.sNo || idx + 1),
        '', // CAD elevation drawing drawn via didDrawCell
        r.designName || '',
        r.glass || '',
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [tableHeaders],
      body: tableBody,
      theme: 'grid',
      styles: {
        font: 'NotoSans',
        fontSize: 9,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 2,
        valign: 'middle',
      },
      headStyles: {
        font: 'NotoSans',
        fontStyle: 'bold',
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontSize: 9.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.35,
        halign: 'center',
        valign: 'middle',
        cellPadding: 2,
      },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center' },
        1: { cellWidth: 93, halign: 'center', minCellHeight: 52 },
        2: { cellWidth: 39, halign: 'center', fontStyle: 'normal' },
        3: { cellWidth: 39, halign: 'center' },
      },
      didDrawCell: (cellData) => {
        if (cellData.section === 'body' && cellData.column.index === 1) {
          const imgUrl = drawingImages.get(cellData.row.index);
          if (imgUrl) {
            try {
              const cellX = cellData.cell.x + 2;
              const cellY = cellData.cell.y + 2;
              const cellW = cellData.cell.width - 4;
              const cellH = cellData.cell.height - 4;
              doc.addImage(imgUrl, 'PNG', cellX, cellY, cellW, cellH, undefined, 'FAST');
            } catch (err) {
              console.warn('Error embedding drawing:', err);
            }
          }
        }
      },
    });

    let finalY = (doc as any).lastAutoTable?.finalY || currentY + 60;

    // 4. COMMERCIAL SUMMARY TABLE (MATCHING ON-SCREEN EXCEL COLUMNS & COLORS)
    // Col 0: 15mm (invisible spacer)
    // Col 1: 93mm (Peach #F8CBAD)
    // Col 2: 26mm (Blue #8EA9DB header, Yellow #FFF2CC body)
    // Col 3: 26mm (Blue #8EA9DB header, Yellow #FFF2CC body)
    // Col 4: 26mm (Blue #8EA9DB header, Yellow #FFF2CC body)
    // Total = 186mm
    if (pageHeight - finalY < 85) {
      doc.addPage('a4', 'portrait');
      finalY = 16;
    } else {
      finalY += 3;
    }

    const summary = data.summary || { totalAmount: 0 };
    const summaryHead = [['', '', 'Sq.Ft.', 'Per Sq.Ft Amt', 'PRICE']];
    const summaryBody = [
      [
        '',
        summary.itemTitle || 'upvc Windows & Door',
        String(summary.totalSqFt || '0'),
        `₹ ${Number(summary.ratePerSqFt || 570).toFixed(2)}`,
        `₹ ${Number(summary.basePrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
      [
        '',
        'CARTAGE AMOUNT',
        '',
        '',
        `₹ ${Number(summary.cartageAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
      [
        '',
        'TOTAL AMOUNT',
        '',
        '',
        `₹ ${Number(summary.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
    ];

    autoTable(doc, {
      startY: finalY,
      margin: { left: marginL },
      tableWidth: contentWidth,
      head: summaryHead,
      body: summaryBody,
      theme: 'grid',
      styles: {
        font: 'NotoSans',
        fontSize: 8.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.2,
        cellPadding: 2,
        valign: 'middle',
      },
      headStyles: {
        font: 'NotoSans',
        fontStyle: 'bold',
        fontSize: 9,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center' },
        1: { cellWidth: 93, halign: 'left' },
        2: { cellWidth: 26, halign: 'center' },
        3: { cellWidth: 26, halign: 'center' },
        4: { cellWidth: 26, halign: 'right' },
      },
      didParseCell: (cellData) => {
        // Col 0 is an invisible spacer aligning with S.NO.
        if (cellData.column.index === 0) {
          cellData.cell.styles.lineWidth = 0;
          cellData.cell.styles.fillColor = [255, 255, 255];
        }
        if (cellData.section === 'head') {
          if (cellData.column.index === 1) {
            cellData.cell.styles.lineWidth = 0.2;
            cellData.cell.styles.fillColor = [248, 250, 252];
          } else if (cellData.column.index >= 2) {
            // Blue header #8EA9DB
            cellData.cell.styles.fillColor = [142, 169, 219];
            cellData.cell.styles.textColor = [0, 0, 0];
            cellData.cell.styles.lineWidth = 0.25;
          }
        }
        if (cellData.section === 'body') {
          if (cellData.column.index === 1) {
            // Peach label #F8CBAD
            cellData.cell.styles.fillColor = [248, 203, 173];
            cellData.cell.styles.lineWidth = 0.25;
            if (cellData.row.index === 2) {
              cellData.cell.styles.fontStyle = 'bold';
            }
          } else if (cellData.column.index >= 2) {
            // Clean white background (yellow removed)
            cellData.cell.styles.fillColor = [255, 255, 255];
            cellData.cell.styles.lineWidth = 0.25;
            if (cellData.row.index === 2) {
              cellData.cell.styles.fontStyle = 'bold';
            }
          }
        }
      },
    });

    const sumFinalY = (doc as any).lastAutoTable?.finalY || finalY + 28;

    // 5. TERMS & CONDITIONS, PAYMENT TERMS, WARRANTY, AND BANK DETAILS
    let postY = sumFinalY + 6;
    if (pageHeight - postY < 85) {
      doc.addPage('a4', 'portrait');
      postY = 16;
    }

    // TERMS & CONDITIONS SECTION
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 0, 0);
    doc.text('Terms & Conditions', marginL, postY);
    const textWidth = doc.getTextWidth('Terms & Conditions');
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.line(marginL, postY + 1, marginL + textWidth, postY + 1);
    postY += 5;

    const termsList = data.terms && data.terms.length > 0 ? data.terms : [
      '1. Shri Balaji Traders shall not be responsible for any kind of breakage of glass after installation.',
      "2. Shri Balaji Traders shall not be responsible for the safety or security of the goods once delivered at the customer's site.",
      '3. Cleaning of window frames and glass is not included in our scope of work.',
      '4. The customer shall provide the required electricity free of cost for installation.',
      '5. The protective film should be removed immediately after installation.',
      '6. This quotation/offer shall remain valid for 30 (Thirty) days from the date of issue.',
      '7. Cancellation of the order shall be accepted only before the commencement of production.',
      '8. In case of cancellation, 5% of order value is deducted towards processing charges.',
      '9. Once production has commenced, the customer is liable to pay full order value.',
      '10. Any calculation or typographical error shall be subject to correction before final invoice.',
      '11. Delivery timelines are approximate and may vary due to manufacturing schedules.',
      '12. Damage caused due to misuse, improper handling or civil work is not covered under warranty.',
    ];

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 30, 30);

    for (let tIdx = 0; tIdx < termsList.length; tIdx++) {
      const termLine = termsList[tIdx];
      if (pageHeight - postY < 35) {
        doc.addPage('a4', 'portrait');
        postY = 16;
      }
      const splitT = doc.splitTextToSize(termLine, contentWidth);
      doc.text(splitT, marginL, postY);
      postY += splitT.length * 3.3;
    }

    // Payment Terms (Bold)
    postY += 2;
    if (pageHeight - postY < 45) {
      doc.addPage('a4', 'portrait');
      postY = 16;
    }

    const payTermStr = data.paymentTerms?.[0] || '15. 50% Advance After Deliver 40% Complete workout 10%';
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text(payTermStr.startsWith('15.') ? payTermStr : `15. ${payTermStr}`, marginL, postY);
    postY += 4.5;

    // Warranty :- (Bold)
    doc.text('WARRANTY :-', marginL, postY);
    postY += 4;
    const warStr = data.warrantyTerms?.[0] || 'Hardware 5 year Profile 20 Years';
    doc.text(warStr, marginL, postY);
    postY += 6;

    // BANK DETAILS (Calibri 12 Bold Style)
    if (pageHeight - postY < 45) {
      doc.addPage('a4', 'portrait');
      postY = 16;
    }

    const bank = data.bank || {};
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(9.5);
    doc.text('Bank Details:', marginL, postY);
    postY += 4.5;

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(20, 20, 20);
    doc.text(`Account Name : ${bank.accountName || 'Shri Balaji Traders'}`, marginL, postY);
    postY += 3.8;
    doc.text(`Bank Name    : ${bank.bankName || 'HDFC BANK'}`, marginL, postY);
    postY += 3.8;
    doc.text(`Account No.  : ${bank.accountNo || '50200105544401'}`, marginL, postY);
    postY += 3.8;
    doc.text(`IFSC Code    : ${bank.ifsc || 'HDFC0004334'}`, marginL, postY);
    postY += 3.8;
    doc.text(`Branch       : ${bank.branch || 'RAJAPURI'}`, marginL, postY);
    postY += 8;

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120, 120, 120);
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.2);
      doc.line(marginL, pageHeight - 10, pageWidth - marginR, pageHeight - 10);
      doc.text('uPVC & Aluminium CAD Studio | Manufacturing & Commercial Quotation', marginL, pageHeight - 6.5);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginR, pageHeight - 6.5, { align: 'right' });
    }

    doc.save(cleanFilename);
    return true;
  } catch (err) {
    console.error('Error generating Shri Balaji vector PDF:', err);
    return false;
  }
}

// ============================================================================
// PRIMARY VECTOR QUOTATION PDF GENERATOR
// ============================================================================

/**
 * Generates an executive, factory-ready, 100% Vector PDF using jsPDF + jspdf-autotable.
 * - Text is completely vector, selectable, searchable and copyable.
 * - Rupee symbol (₹) and Hindi rendered with Noto Sans Unicode font.
 * - CAD Drawings are rendered as crisp 300+ DPI images inside the drawing column.
 * - Automatic page breaks, professional margins, aligned table borders.
 * - Terms & Conditions and Bank Details rendered with uniform font and sizing.
 */
export async function generateVectorQuotationPdf(
  data: VectorQuotationPayload,
  filename = 'UPVC_Quotation.pdf'
): Promise<boolean> {
  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    await loadNotoSansFontsIntoPdf(doc);

    const pageWidth = 210;
    const pageHeight = 297;
    const marginL = 12;
    const marginR = 12;
    const contentWidth = pageWidth - marginL - marginR; // 186mm

    let currentY = 14;

    // ------------------------------------------------------------------------
    // 1. COMPANY HEADER & BRANDING
    // ------------------------------------------------------------------------
    const company = data.company || { name: 'SHRI BALAJI TRADERS' };

    // Company Name
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(26, 54, 93); // Dark Navy Blue #1A365D
    doc.text(company.name || 'SHRI BALAJI TRADERS', marginL, currentY);
    currentY += 5.5;

    // Tagline / Subtitle
    if (company.tagline) {
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139); // Slate Gray
      doc.text(company.tagline, marginL, currentY);
      currentY += 4.5;
    }

    // Address & Contact info (single or two lines)
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);

    const contactParts: string[] = [];
    if (company.address) contactParts.push(company.address);
    if (company.phone) contactParts.push(`Ph: ${company.phone}`);
    if (company.email) contactParts.push(`Email: ${company.email}`);
    if (company.gstin) contactParts.push(`GSTIN: ${company.gstin}`);

    if (contactParts.length > 0) {
      const contactText = contactParts.join('  |  ');
      const splitContact = doc.splitTextToSize(contactText, contentWidth - 40);
      doc.text(splitContact, marginL, currentY);
      currentY += splitContact.length * 4;
    }

    // Top Right: Quotation Title Badge
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('ESTIMATE / QUOTATION', pageWidth - marginR, 14, { align: 'right' });

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const quoteNoText = data.client?.quoteNo || data.client?.refNo || 'QT-2026';
    doc.text(`Ref No: ${quoteNoText}`, pageWidth - marginR, 19, { align: 'right' });
    const quoteDateText = data.client?.date || new Date().toLocaleDateString('en-GB');
    doc.text(`Date: ${quoteDateText}`, pageWidth - marginR, 23.5, { align: 'right' });

    currentY = Math.max(currentY + 2, 28);

    // Decorative divider line
    doc.setDrawColor(203, 213, 225); // Slate 300
    doc.setLineWidth(0.4);
    doc.line(marginL, currentY, pageWidth - marginR, currentY);
    currentY += 4;

    // ------------------------------------------------------------------------
    // 2. CLIENT & PROJECT METADATA CARD (TWO COLUMNS)
    // ------------------------------------------------------------------------
    const client = data.client || { name: 'Valued Client' };
    const boxHeight = 22;

    doc.setFillColor(248, 250, 252); // Slate 50
    doc.roundedRect(marginL, currentY, contentWidth, boxHeight, 1.5, 1.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.roundedRect(marginL, currentY, contentWidth, boxHeight, 1.5, 1.5, 'S');

    const col1X = marginL + 4;
    const col2X = marginL + contentWidth / 2 + 4;
    let metaY = currentY + 5;

    // Left Column: Client Details
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('QUOTATION TO (CLIENT):', col1X, metaY);

    metaY += 4.5;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(client.name || 'Valued Customer', col1X, metaY);

    metaY += 4.2;
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const clientContact = [client.phone ? `Mob: ${client.phone}` : '', client.email ? `Email: ${client.email}` : '']
      .filter(Boolean)
      .join('  |  ');
    if (clientContact) {
      doc.text(clientContact, col1X, metaY);
      metaY += 4;
    }
    if (client.site || client.address) {
      doc.text(`Site: ${client.site || client.address}`, col1X, metaY);
    }

    // Right Column: Project & Commercial Specs
    let col2Y = currentY + 5;
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('PROJECT & SPECIFICATION DETAILS:', col2X, col2Y);

    col2Y += 4.5;
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Project Code: ${client.quoteNo || client.refNo || 'UPVC-PRJ'}`, col2X, col2Y);

    col2Y += 4;
    doc.text(`Profile Warranty: 10 Years Guarantee`, col2X, col2Y);

    col2Y += 4;
    doc.text(`Validity: ${client.validTill || '15 Days from quote date'}`, col2X, col2Y);

    currentY += boxHeight + 5;

    // ------------------------------------------------------------------------
    // 3. MAIN QUOTATION ITEMS TABLE (AUTOTABLE)
    // ------------------------------------------------------------------------
    // Columns:
    // 0: S.No (10mm)
    // 1: Drawing Elevation (38mm)
    // 2: System & Specification (54mm)
    // 3: Size W x H (24mm)
    // 4: Qty (12mm)
    // 5: Rate (₹) (22mm)
    // 6: Amount (₹) (26mm)
    // Total = 186mm

    const tableHeaders = [
      '#',
      'Elevation',
      'System & Specifications',
      'Size (W × H)',
      'Qty',
      'Rate (₹)',
      'Total (₹)',
    ];

    const drawingImagesMap = new Map<number, string>();

    const tableRows = data.rows.map((row, idx) => {
      if (row.drawingDataUrl) {
        drawingImagesMap.set(idx, row.drawingDataUrl);
      }

      const sizeStr = row.widthMm && row.heightMm
        ? `${row.widthMm} × ${row.heightMm} mm\n(${row.widthFt || (Number(row.widthMm) / 304.8).toFixed(1)} × ${row.heightFt || (Number(row.heightMm) / 304.8).toFixed(1)} ft)`
        : '-';

      const specsParts: string[] = [];
      if (row.drawingName) specsParts.push(row.drawingName);
      if (row.series) specsParts.push(`Series: ${row.series}`);
      if (row.glass) specsParts.push(`Glass: ${row.glass}`);
      if (row.mesh) specsParts.push(`Mesh: ${row.mesh}`);
      if (row.color) specsParts.push(`Color: ${row.color}`);
      if (row.areaSqFt) specsParts.push(`Area: ${row.areaSqFt} sq.ft`);
      if (row.description && !specsParts.includes(row.description)) {
        specsParts.push(row.description);
      }

      const specsText = specsParts.join('\n');
      const rateText = row.rate !== undefined ? `₹ ${row.rate}` : '-';
      const amountText = row.amount !== undefined ? `₹ ${row.amount}` : '-';

      return [
        String(row.srNo || idx + 1),
        '', // Image drawn in didDrawCell
        specsText,
        sizeStr,
        String(row.qty || 1),
        rateText,
        amountText,
      ];
    });

    const autoTableOptions: UserOptions = {
      startY: currentY,
      head: [tableHeaders],
      body: tableRows,
      theme: 'grid',
      styles: {
        font: 'NotoSans',
        fontSize: 8,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        cellPadding: 2.5,
        valign: 'middle',
      },
      headStyles: {
        font: 'NotoSans',
        fontStyle: 'bold',
        fillColor: [30, 58, 138], // Navy blue #1E3A8A
        textColor: [255, 255, 255],
        fontSize: 8.5,
        halign: 'center',
        valign: 'middle',
        cellPadding: 3,
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 38, halign: 'center', minCellHeight: 28 }, // Drawing column
        2: { cellWidth: 55, halign: 'left' },
        3: { cellWidth: 26, halign: 'center' },
        4: { cellWidth: 12, halign: 'center' },
        5: { cellWidth: 22, halign: 'right' },
        6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      didDrawCell: (cellData) => {
        // Draw CAD elevation image in column 1 (Drawing)
        if (cellData.section === 'body' && cellData.column.index === 1) {
          const imgUrl = drawingImagesMap.get(cellData.row.index);
          if (imgUrl) {
            try {
              const cellX = cellData.cell.x + 2;
              const cellY = cellData.cell.y + 2;
              const cellW = cellData.cell.width - 4;
              const cellH = cellData.cell.height - 4;
              doc.addImage(imgUrl, 'PNG', cellX, cellY, cellW, cellH, undefined, 'FAST');
            } catch (err) {
              console.warn('Error embedding drawing image:', err);
            }
          }
        }
      },
    };

    autoTable(doc, autoTableOptions);

    // Get final Y position after table
    let finalTableY = (doc as any).lastAutoTable?.finalY || currentY + 40;

    // If remaining space on page is small, add new page for Summary, Terms & Bank
    if (pageHeight - finalTableY < 80) {
      doc.addPage('a4', 'portrait');
      finalTableY = 16;
    } else {
      finalTableY += 5;
    }

    // ------------------------------------------------------------------------
    // 4. COMMERCIAL SUMMARY BOX (REAL VECTOR TEXT & BORDERS)
    // ------------------------------------------------------------------------
    const summary = data.summary || { totalAmount: 0 };
    const summaryBoxWidth = 85;
    const summaryBoxX = pageWidth - marginR - summaryBoxWidth;

    const summaryRows: [string, string][] = [];
    if (summary.totalArea) summaryRows.push(['Total Area:', `${summary.totalArea} sq.ft`]);
    if (summary.totalQty) summaryRows.push(['Total Units / Windows:', `${summary.totalQty} Nos.`]);
    if (summary.subtotal) summaryRows.push(['Base Quotation Value:', `₹ ${Number(summary.subtotal).toLocaleString('en-IN')}`]);
    if (summary.installation && Number(summary.installation) > 0) {
      summaryRows.push(['Installation & Fitting:', `₹ ${Number(summary.installation).toLocaleString('en-IN')}`]);
    }
    if (summary.transportation && Number(summary.transportation) > 0) {
      summaryRows.push(['Transportation & Logistics:', `₹ ${Number(summary.transportation).toLocaleString('en-IN')}`]);
    }
    if (summary.meshCharges && Number(summary.meshCharges) > 0) {
      summaryRows.push(['Mosquito Mesh Screen:', `₹ ${Number(summary.meshCharges).toLocaleString('en-IN')}`]);
    }
    if (summary.gstPercent && summary.gstAmount) {
      summaryRows.push([`GST (${summary.gstPercent}%):`, `₹ ${Number(summary.gstAmount).toLocaleString('en-IN')}`]);
    }

    const summaryTableBody = summaryRows.map(([label, val]) => [label, val]);
    summaryTableBody.push([
      'FINAL NET PAYABLE:',
      `₹ ${Number(summary.totalAmount).toLocaleString('en-IN')}`,
    ]);

    autoTable(doc, {
      startY: finalTableY,
      margin: { left: summaryBoxX },
      tableWidth: summaryBoxWidth,
      body: summaryTableBody,
      theme: 'plain',
      styles: {
        font: 'NotoSans',
        fontSize: 8,
        textColor: [51, 65, 85],
        cellPadding: 2,
      },
      columnStyles: {
        0: { cellWidth: 46, halign: 'left' },
        1: { cellWidth: 39, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] },
      },
      didParseCell: (cellData) => {
        // Highlight Grand Total row
        if (cellData.row.index === summaryTableBody.length - 1) {
          cellData.cell.styles.fontSize = 9.5;
          cellData.cell.styles.fontStyle = 'bold';
          cellData.cell.styles.fillColor = [238, 242, 255]; // Indigo 50
          cellData.cell.styles.textColor = [30, 58, 138];
          cellData.cell.styles.lineWidth = 0.3;
          cellData.cell.styles.lineColor = [199, 210, 254];
        }
      },
    });

    // ------------------------------------------------------------------------
    // 5. BANK DETAILS & TERMS (CONSISTENT FONT & UNIFORM SIZING)
    // ------------------------------------------------------------------------
    const leftBlockWidth = contentWidth - summaryBoxWidth - 8;
    let leftBlockY = finalTableY;

    // Bank Details Block
    if (company.bankName || company.accountNo || company.accountName) {
      doc.setFont('NotoSans', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 58, 138);
      doc.text('BANK TRANSFER & NEFT / RTGS DETAILS:', marginL, leftBlockY + 2);
      leftBlockY += 6;

      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);

      if (company.bankName) {
        doc.text(`Bank Name: ${company.bankName}`, marginL, leftBlockY);
        leftBlockY += 4;
      }
      if (company.accountName) {
        doc.text(`Account Name: ${company.accountName}`, marginL, leftBlockY);
        leftBlockY += 4;
      }
      if (company.accountNo) {
        doc.text(`Account No: ${company.accountNo}`, marginL, leftBlockY);
        leftBlockY += 4;
      }
      if (company.ifsc) {
        doc.text(`IFSC Code: ${company.ifsc}`, marginL, leftBlockY);
        leftBlockY += 4;
      }
      if (company.upiId) {
        doc.text(`UPI ID / QR: ${company.upiId}`, marginL, leftBlockY);
        leftBlockY += 4;
      }
    }

    const summaryFinalY = (doc as any).lastAutoTable?.finalY || finalTableY + 45;
    let postSummaryY = Math.max(leftBlockY + 4, summaryFinalY + 6);

    // If near bottom, add page for Terms
    if (pageHeight - postSummaryY < 50) {
      doc.addPage('a4', 'portrait');
      postSummaryY = 16;
    }

    // Terms & Conditions Block
    const terms = data.terms && data.terms.length > 0 ? data.terms : [
      '50% Advance with official Purchase Order, 40% before factory dispatch, 10% on completion.',
      '10 Years comprehensive guarantee on uPVC profiles against fading, discolouration, cracking & warping.',
      '1 Year warranty on all moving hardware components (friction stays, multi-point locks, rollers & handles).',
      'Civil masonry work, clear aperture opening, and electrical power source to be provided by client.',
      'Prices are inclusive of transport within city limits. Unloading at site by customer.',
    ];

    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text('STANDARD TERMS & CONDITIONS & WARRANTY:', marginL, postSummaryY);
    postSummaryY += 5;

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);

    terms.forEach((term, tIdx) => {
      const termLine = `${tIdx + 1}. ${term}`;
      const splitTerm = doc.splitTextToSize(termLine, contentWidth);
      doc.text(splitTerm, marginL, postSummaryY);
      postSummaryY += splitTerm.length * 3.6;
    });

    postSummaryY += 5;


    // ------------------------------------------------------------------------
    // 7. MULTI-PAGE NUMBERING & FOOTER (PAGE X OF Y)
    // ------------------------------------------------------------------------
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);

      // Subtle top running header on page 2+
      if (i > 1) {
        doc.setFont('NotoSans', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(`${company.name || 'UPVC Quotation'}  |  Ref: ${client.quoteNo || client.refNo || 'QT'}`, marginL, 8);
        doc.text(`Date: ${client.date || ''}`, pageWidth - marginR, 8, { align: 'right' });
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(marginL, 9.5, pageWidth - marginR, 9.5);
      }

      // Bottom footer
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginL, pageHeight - 10, pageWidth - marginR, pageHeight - 10);

      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text('This is a computer-generated commercial quotation. 100% Vector Certified.', marginL, pageHeight - 6.5);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginR, pageHeight - 6.5, { align: 'right' });
    }

    doc.save(cleanFilename);
    return true;
  } catch (err) {
    console.error('Error generating vector quotation PDF:', err);
    return false;
  }
}

// ============================================================================
// PRODUCTION REPORT VECTOR PDF GENERATOR
// ============================================================================

/**
 * Generates an executive factory cutting list and profile production report PDF
 * using 100% vector tables and text.
 */
export async function generateVectorProductionReportPdf(
  data: VectorProductionReportPayload,
  filename = 'Production_Report.pdf'
): Promise<boolean> {
  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    await loadNotoSansFontsIntoPdf(doc);

    const pageWidth = 210;
    const pageHeight = 297;
    const marginL = 12;
    const marginR = 12;
    const contentWidth = pageWidth - marginL - marginR;

    let currentY = 14;

    // Header
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(data.companyName || 'FACTORY PRODUCTION SCHEDULE & CUTTING REPORT', marginL, currentY);
    currentY += 6;

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const metaLine = `Project: ${data.projectName || 'Project'}  |  Code: ${data.projectCode || 'PRJ'}  |  Date: ${data.date || new Date().toLocaleDateString('en-GB')}`;
    doc.text(metaLine, marginL, currentY);
    currentY += 5;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginL, currentY, pageWidth - marginR, currentY);
    currentY += 6;

    // Iterate through production report typologies
    const reports = data.productionReports || [];

    for (let rIdx = 0; rIdx < reports.length; rIdx++) {
      const rep = reports[rIdx];

      // Check remaining page height before starting typology
      if (pageHeight - currentY < 60) {
        doc.addPage('a4', 'portrait');
        currentY = 16;
      }

      // Typology Title Bar
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(marginL, currentY, contentWidth, 9, 1, 1, 'F');
      doc.setFont('NotoSans', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 58, 138);
      const title = `WINDOW / TYPOLOGY ${rIdx + 1}: [${rep.designRef || `W${rIdx + 1}`}]  |  Size: ${rep.width} × ${rep.height} mm  |  Qty: ${rep.quantity || 1} Nos  |  Series: ${rep.series || 'Casement'}`;
      doc.text(title, marginL + 3, currentY + 6);
      currentY += 12;

      // Profile Cutting List Table
      if (rep.profiles && rep.profiles.length > 0) {
        doc.setFont('NotoSans', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        doc.text('Profile Cutting List (45° / 90° Miter Deductions):', marginL, currentY);
        currentY += 3;

        const profRows = rep.profiles.map((p: any, pIdx: number) => [
          String(pIdx + 1),
          p.profileType || p.description || 'Outer Frame',
          p.dimension ? `${p.dimension} mm` : '-',
          String(p.quantity || 1),
          p.cutAngle || '45° / 45°',
          p.reinforcementDimension ? `${p.reinforcementDimension} mm` : '-',
        ]);

        autoTable(doc, {
          startY: currentY,
          head: [['#', 'Profile Description', 'Cut Length', 'Qty', 'Cut Angles', 'Steel Reinf.']],
          body: profRows,
          theme: 'grid',
          styles: {
            font: 'NotoSans',
            fontSize: 7.5,
            textColor: [30, 41, 59],
            cellPadding: 2,
            lineWidth: 0.2,
            lineColor: [226, 232, 240],
          },
          headStyles: {
            font: 'NotoSans',
            fontStyle: 'bold',
            fillColor: [51, 65, 85],
            textColor: [255, 255, 255],
            fontSize: 8,
          },
        });

        currentY = (doc as any).lastAutoTable?.finalY + 6;
      }

      // Glass Schedule
      if (rep.glazing && rep.glazing.length > 0) {
        if (pageHeight - currentY < 40) {
          doc.addPage('a4', 'portrait');
          currentY = 16;
        }

        doc.setFont('NotoSans', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        doc.text('Glass Panel Dimensions (Clearance Deducted):', marginL, currentY);
        currentY += 3;

        const glassRows = rep.glazing.map((g: any, gIdx: number) => [
          String(gIdx + 1),
          g.description || 'Float Glass',
          g.dimension || `${rep.width - 120} × ${rep.height - 120} mm`,
          String(g.quantity || 1),
          g.areaSqFt ? `${g.areaSqFt} sq.ft` : '-',
        ]);

        autoTable(doc, {
          startY: currentY,
          head: [['#', 'Glass Specification', 'Panel Size (W × H)', 'Qty', 'Area']],
          body: glassRows,
          theme: 'grid',
          styles: {
            font: 'NotoSans',
            fontSize: 7.5,
            cellPadding: 2,
            lineWidth: 0.2,
            lineColor: [226, 232, 240],
          },
          headStyles: {
            font: 'NotoSans',
            fontStyle: 'bold',
            fillColor: [100, 116, 139],
            textColor: [255, 255, 255],
            fontSize: 8,
          },
        });

        currentY = (doc as any).lastAutoTable?.finalY + 8;
      }
    }

    // Page numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.line(marginL, pageHeight - 10, pageWidth - marginR, pageHeight - 10);
      doc.text(`Factory Production Report  |  ${data.projectName || ''}`, marginL, pageHeight - 6.5);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginR, pageHeight - 6.5, { align: 'right' });
    }

    doc.save(cleanFilename);
    return true;
  } catch (err) {
    console.error('Error generating vector production report PDF:', err);
    return false;
  }
}

// ============================================================================
// UNIVERSAL DOM-TO-VECTOR PARSER (ZERO SCREENSHOTS, ZERO HTML2CANVAS)
// ============================================================================

/**
 * Universal fallback that parses an HTML element (e.g., custom-quotation-printable-sheet,
 * shri-balaji-quotation-sheet, site-inspection-printable-sheet) into a clean, selectable,
 * 100% Vector PDF using jsPDF + jspdf-autotable.
 *
 * It parses DOM tables, extracts cell text and converts ONLY embedded SVGs (elevations)
 * to high-DPI images in their respective cells. All other text is drawn with doc.text().
 */
export async function downloadDomElementAsVectorPdf(
  elementOrId: HTMLElement | string,
  filename = 'Export.pdf'
): Promise<boolean> {
  let element = typeof elementOrId === 'string' ? document.getElementById(elementOrId) : elementOrId;

  if (!element) {
    element =
      document.getElementById('shri-balaji-quotation-sheet') ||
      document.getElementById('custom-quotation-printable-sheet') ||
      document.getElementById('site-inspection-printable-sheet') ||
      document.getElementById('project-report-content-sheet') ||
      document.getElementById('bom-printable-sheet') ||
      document.getElementById('typology-cost-printable-sheet') ||
      document.querySelector<HTMLElement>('.custom-quotation-sheet') ||
      document.querySelector<HTMLElement>('.report-sheet');
  }

  if (!element) {
    console.error('Element not found for vector PDF generation:', elementOrId);
    return false;
  }

  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  // 0. SPECIALIZED EXACT REPLICA: SHRI BALAJI ON-SCREEN SHEET
  if (element.id === 'shri-balaji-quotation-sheet' || element.classList.contains('custom-quotation-sheet')) {
    try {
      const logoEl = element.querySelector<HTMLImageElement>('img');
      const logoUrl = logoEl ? logoEl.src : undefined;

      // Extract Company text
      const compNameEl = element.querySelector<HTMLInputElement>('input') || element.querySelector('span.font-bold.uppercase');
      const companyName = compNameEl ? (compNameEl as HTMLInputElement).value || compNameEl.textContent || 'SHRI BALAJI TRADERS' : 'SHRI BALAJI TRADERS';

      // Find quote No and Date
      let quoteNo = '001';
      let quoteDate = '';
      const textAll = element.innerText || element.textContent || '';
      const quoteMatch = textAll.match(/Quot No\.\s*:\s*([A-Za-z0-9_-]+)/i);
      if (quoteMatch) quoteNo = quoteMatch[1];
      const dateMatch = textAll.match(/Date\s*:\s*([0-9\-/]+)/i);
      if (dateMatch) quoteDate = dateMatch[1];

      // Extract rows from table
      const rows: ShriBalajiQuotationRow[] = [];
      const trs = element.querySelectorAll('tbody tr');
      for (let i = 0; i < trs.length; i++) {
        const tr = trs[i];
        const tds = tr.querySelectorAll('td');
        if (tds.length >= 4) {
          const sNo = tds[0].querySelector('input')?.value || tds[0].textContent?.trim() || String(i + 1);
          const svgEl = tds[1].querySelector('svg');
          let cadDataUrl = '';
          if (svgEl) {
            const res = await svgToHighResDataUrl(svgEl);
            if (res) cadDataUrl = res.dataUrl;
          }
          const designName = tds[2].querySelector('input')?.value || tds[2].textContent?.replace(/\s+/g, ' ').trim() || '';
          const glass = tds[3].querySelector('input')?.value || tds[3].textContent?.replace(/\s+/g, ' ').trim() || '';
          rows.push({ sNo, cadSvgOrDataUrl: cadDataUrl, designName, glass });
        }
      }

      if (rows.length > 0) {
        let totalSqFt = '';
        let ratePerSqFt = '';
        let basePrice = '';
        let totalAmount = '';

        const sqFtMatch = textAll.match(/Sq\.Ft\.\s*:\s*([0-9.,]+)/i);
        if (sqFtMatch) totalSqFt = sqFtMatch[1];
        const rateMatch = textAll.match(/Rate\s*:\s*[₹Rs.]*\s*([0-9.,]+)/i);
        if (rateMatch) ratePerSqFt = rateMatch[1];
        const totalMatch = textAll.match(/TOTAL AMOUNT\s*:\s*[₹Rs.]*\s*([0-9.,]+)/i);
        if (totalMatch) totalAmount = totalMatch[1];

        const payload: ShriBalajiVectorPayload = {
          companyName,
          addressLine1: 'GROUND FLOOR, K-39, RAJAPURI MAIN ROAD,',
          addressLine2: 'UTTAM NAGAR, NEW DELHI - 110059',
          phone: 'MB.:9212244464,',
          gstin: '07BGOPS6824B2Z5',
          logoUrl,
          quoteNo,
          quoteDate,
          rows,
          summary: {
            totalSqFt,
            ratePerSqFt,
            basePrice,
            totalAmount: totalAmount || basePrice || '0',
          },
          bank: {
            bankName: 'HDFC BANK LTD',
            accountName: 'SHRI BALAJI TRADERS',
            accountNo: '50200012345678',
            ifsc: 'HDFC0000123',
            branch: 'UTTAM NAGAR',
          },
        };

        return await generateShriBalajiVectorPdf(payload, cleanFilename);
      }
    } catch (parseErr) {
      console.warn('Error in custom Shri Balaji parser, continuing with universal parser:', parseErr);
    }
  }

  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    await loadNotoSansFontsIntoPdf(doc);

    const pageWidth = 210;
    const pageHeight = 297;
    const marginL = 12;
    const marginR = 12;
    const contentWidth = pageWidth - marginL - marginR;

    let currentY = 14;

    // 1. Extract Main Title / Company Name from Header
    const headingEl = element.querySelector('h1, h2, .company-name, [data-field="company-name"]');
    const companyTitle = headingEl?.textContent?.trim() || 'SHRI BALAJI TRADERS';

    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(30, 58, 138);
    doc.text(companyTitle, marginL, currentY);
    currentY += 6;

    // Subtitle / Tagline
    const subEl = element.querySelector('.tagline, .subtitle, p');
    if (subEl && subEl.textContent?.trim() && subEl !== headingEl) {
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(subEl.textContent.trim(), marginL, currentY);
      currentY += 5;
    }

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginL, currentY, pageWidth - marginR, currentY);
    currentY += 6;

    // 2. Extract and Render all HTML Tables in the Document
    const tables = element.querySelectorAll('table');

    if (tables.length > 0) {
      for (let t = 0; t < tables.length; t++) {
        const table = tables[t];

        // Check if there is a table title or section heading right before this table
        let prevSibling = table.previousElementSibling;
        while (prevSibling && prevSibling.tagName !== 'H2' && prevSibling.tagName !== 'H3' && prevSibling.tagName !== 'H4') {
          prevSibling = prevSibling.previousElementSibling;
        }
        if (prevSibling && prevSibling.textContent?.trim()) {
          if (pageHeight - currentY < 40) {
            doc.addPage('a4', 'portrait');
            currentY = 16;
          }
          doc.setFont('NotoSans', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(30, 58, 138);
          doc.text(prevSibling.textContent.trim(), marginL, currentY);
          currentY += 5;
        }

        // Extract Header
        const headerRow: string[] = [];
        table.querySelectorAll('thead th, thead td, tr:first-child th').forEach((th) => {
          headerRow.push(th.textContent?.replace(/\s+/g, ' ').trim() || '');
        });

        // Extract Body Rows & Cell Drawings
        const bodyRows: string[][] = [];
        const cellImages = new Map<string, string>(); // "rowIndex:colIndex" -> dataUrl

        const rows = table.querySelectorAll('tbody tr, tr');
        let parsedRowIdx = 0;

        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          // Skip header row if already extracted
          if (row.querySelector('th') && headerRow.length > 0 && r === 0) continue;

          const cells = row.querySelectorAll('td, th');
          if (cells.length === 0) continue;

          const rowData: string[] = [];

          for (let c = 0; c < cells.length; c++) {
            const cell = cells[c] as HTMLElement;

            // Check if cell contains SVG drawing
            const svg = cell.querySelector('svg');
            if (svg) {
              const imgData = await svgToHighResDataUrl(svg);
              if (imgData) {
                cellImages.set(`${parsedRowIdx}:${c}`, imgData.dataUrl);
              }
            }

            // Extract input / textarea live values if present
            const input = cell.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
            const text = input ? input.value : (cell.textContent?.replace(/\s+/g, ' ').trim() || '');
            rowData.push(text);
          }

          bodyRows.push(rowData);
          parsedRowIdx++;
        }

        if (bodyRows.length > 0) {
          autoTable(doc, {
            startY: currentY,
            head: headerRow.length > 0 ? [headerRow] : undefined,
            body: bodyRows,
            theme: 'grid',
            styles: {
              font: 'NotoSans',
              fontSize: 7.5,
              textColor: [30, 41, 59],
              cellPadding: 2.5,
              lineWidth: 0.2,
              lineColor: [226, 232, 240],
              valign: 'middle',
            },
            headStyles: {
              font: 'NotoSans',
              fontStyle: 'bold',
              fillColor: [30, 58, 138],
              textColor: [255, 255, 255],
              fontSize: 8,
              halign: 'center',
            },
            alternateRowStyles: {
              fillColor: [248, 250, 252],
            },
            didDrawCell: (cellData) => {
              const key = `${cellData.row.index}:${cellData.column.index}`;
              const imgUrl = cellImages.get(key);
              if (imgUrl) {
                try {
                  const cellX = cellData.cell.x + 1.5;
                  const cellY = cellData.cell.y + 1.5;
                  const cellW = cellData.cell.width - 3;
                  const cellH = cellData.cell.height - 3;
                  doc.addImage(imgUrl, 'PNG', cellX, cellY, cellW, cellH, undefined, 'FAST');
                } catch (e) {
                  console.warn('DOM parser image draw error:', e);
                }
              }
            },
          });

          currentY = (doc as any).lastAutoTable?.finalY + 6;
        }
      }
    }

    // 3. Extract Terms, Notes, or Footer Blocks
    const termsEl = element.querySelector('.terms-block, .terms-list, .terms-and-conditions, [data-section="terms"]');
    if (termsEl) {
      if (pageHeight - currentY < 50) {
        doc.addPage('a4', 'portrait');
        currentY = 16;
      }

      doc.setFont('NotoSans', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 58, 138);
      doc.text('TERMS & CONDITIONS:', marginL, currentY);
      currentY += 4.5;

      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);

      const items = termsEl.querySelectorAll('li, p');
      if (items.length > 0) {
        items.forEach((item, idx) => {
          const tText = `${idx + 1}. ${item.textContent?.replace(/\s+/g, ' ').trim()}`;
          const splitT = doc.splitTextToSize(tText, contentWidth);
          doc.text(splitT, marginL, currentY);
          currentY += splitT.length * 3.5;
        });
      } else {
        const text = termsEl.textContent?.replace(/\s+/g, ' ').trim() || '';
        const splitT = doc.splitTextToSize(text, contentWidth);
        doc.text(splitT, marginL, currentY);
        currentY += splitT.length * 3.5;
      }
    }

    // Running Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('NotoSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.line(marginL, pageHeight - 10, pageWidth - marginR, pageHeight - 10);
      doc.text('100% Vector Document  |  Generated by uPVC CAD Studio', marginL, pageHeight - 6.5);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginR, pageHeight - 6.5, { align: 'right' });
    }

    doc.save(cleanFilename);
    return true;
  } catch (err) {
    console.error('Error generating DOM vector PDF:', err);
    return false;
  }
}
