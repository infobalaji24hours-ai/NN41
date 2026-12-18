#!/usr/bin/env python3
"""
High-Precision Vector PDF Production Report & Cost Breakup Generator for uPVC & Aluminium CAD Studio.
Built with ReportLab. Outputs 100% genuine vector text, crystal-clear tables,
cutting schedules, bill of materials, and financial summaries.
"""

import sys
import os
import io
import re
import json
import base64
from PIL import Image as PILImage

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm, inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image,
    KeepTogether,
    PageBreak,
    HRFlowable,
)
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# Register TrueType fonts with Unicode & Rupee symbol support
FONT_REGULAR = 'Helvetica'
FONT_BOLD = 'Helvetica-Bold'
FONT_ITALIC = 'Helvetica-Oblique'

try:
    font_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'fonts')
    noto_regular = os.path.join(font_dir, 'NotoSans-Regular.ttf')
    noto_bold = os.path.join(font_dir, 'NotoSans-Bold.ttf')
    if os.path.exists(noto_regular) and os.path.exists(noto_bold):
        pdfmetrics.registerFont(TTFont('NotoSans', noto_regular))
        pdfmetrics.registerFont(TTFont('NotoSans-Bold', noto_bold))
        FONT_REGULAR = 'NotoSans'
        FONT_BOLD = 'NotoSans-Bold'
        FONT_ITALIC = 'NotoSans'
    else:
        lib_regular = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
        lib_bold = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
        lib_italic = '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf'
        if os.path.exists(lib_regular) and os.path.exists(lib_bold):
            pdfmetrics.registerFont(TTFont('LiberationSans', lib_regular))
            pdfmetrics.registerFont(TTFont('LiberationSans-Bold', lib_bold))
            if os.path.exists(lib_italic):
                pdfmetrics.registerFont(TTFont('LiberationSans-Italic', lib_italic))
            FONT_REGULAR = 'LiberationSans'
            FONT_BOLD = 'LiberationSans-Bold'
            FONT_ITALIC = 'LiberationSans-Italic'
except Exception as e:
    sys.stderr.write(f"Font loading notice: {e}\n")


def clean_str(val) -> str:
    """Cleans strings for professional PDF rendering."""
    if val is None:
        return ''
    s = str(val)
    if FONT_REGULAR != 'NotoSans':
        s = s.replace('\u20b9', 'Rs. ')
        s = s.replace('&#8377;', 'Rs. ')
        s = re.sub(r'[\u0900-\u097F]+', '', s)
    s = re.sub(r'\(\s*[/\-–]?\s*\)', '', s)
    s = re.sub(r'\s{2,}', ' ', s)
    return s.strip()


class NumberedCanvas(canvas.Canvas):
    """Two-pass canvas to dynamically compute and print 'Page X of Y' on every page."""
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont(FONT_REGULAR, 7)
        self.setFillColor(colors.HexColor('#64748b'))
        
        # Bottom rule
        self.setStrokeColor(colors.HexColor('#cbd5e1'))
        self.setLineWidth(0.5)
        self.line(10 * mm, 9 * mm, 200 * mm, 9 * mm)
        
        # Footer text
        footer_text = "uPVC & Aluminium CAD Studio | Production, Cutting Schedule & Cost Breakup Report"
        self.drawString(10 * mm, 6 * mm, footer_text)
        
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(200 * mm, 6 * mm, page_str)
        self.restoreState()


def decode_base64_image(data_uri, max_width_pt=180, max_height_pt=100):
    """Safely decodes a base64 data URI and creates a ReportLab Image."""
    if not data_uri or not isinstance(data_uri, str):
        return None
    try:
        if ',' in data_uri:
            _, base64_str = data_uri.split(',', 1)
        else:
            base64_str = data_uri
        
        img_bytes = base64.b64decode(base64_str)
        pil_img = PILImage.open(io.BytesIO(img_bytes))
        orig_w, orig_h = pil_img.size
        
        if orig_w <= 0 or orig_h <= 0:
            return None
            
        ratio = min(max_width_pt / orig_w, max_height_pt / orig_h, 1.0)
        final_w = orig_w * ratio
        final_h = orig_h * ratio
        
        buf = io.BytesIO(img_bytes)
        return Image(buf, width=final_w, height=final_h)
    except Exception:
        return None


def generate_production_report_pdf(data: dict) -> bytes:
    """Compiles complete production report into high-precision vector PDF."""
    pdf_buffer = io.BytesIO()
    
    doc = SimpleDocTemplate(
        pdf_buffer,
        pagesize=A4,
        leftMargin=10 * mm,
        rightMargin=10 * mm,
        topMargin=8 * mm,
        bottomMargin=12 * mm,
    )
    
    styles = getSampleStyleSheet()
    
    style_title = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName=FONT_BOLD,
        fontSize=15,
        leading=18,
        textColor=colors.HexColor('#0f172a'),
    )
    style_sub = ParagraphStyle(
        'DocSub',
        parent=styles['Normal'],
        fontName=FONT_REGULAR,
        fontSize=8,
        leading=10,
        textColor=colors.HexColor('#475569'),
    )
    style_section_h = ParagraphStyle(
        'SectionH',
        parent=styles['Normal'],
        fontName=FONT_BOLD,
        fontSize=9,
        leading=11,
        textColor=colors.HexColor('#1e40af'),
    )
    style_th = ParagraphStyle(
        'TH',
        parent=styles['Normal'],
        fontName=FONT_BOLD,
        fontSize=7,
        leading=8.5,
        alignment=1,
        textColor=colors.HexColor('#0f172a'),
    )
    style_td = ParagraphStyle(
        'TD',
        parent=styles['Normal'],
        fontName=FONT_REGULAR,
        fontSize=6.5,
        leading=8,
        textColor=colors.HexColor('#0f172a'),
    )
    style_td_center = ParagraphStyle(
        'TDCenter',
        parent=styles['Normal'],
        fontName=FONT_REGULAR,
        fontSize=6.5,
        leading=8,
        alignment=1,
        textColor=colors.HexColor('#0f172a'),
    )
    style_td_right = ParagraphStyle(
        'TDRight',
        parent=styles['Normal'],
        fontName=FONT_REGULAR,
        fontSize=6.5,
        leading=8,
        alignment=2,
        textColor=colors.HexColor('#0f172a'),
    )
    style_td_bold = ParagraphStyle(
        'TDBold',
        parent=styles['Normal'],
        fontName=FONT_BOLD,
        fontSize=6.5,
        leading=8,
        textColor=colors.HexColor('#0f172a'),
    )

    story = []
    
    project_name = clean_str(data.get('projectName') or data.get('project', {}).get('name') or 'uPVC Project')
    project_code = clean_str(data.get('projectCode') or data.get('project', {}).get('referenceNo') or 'SHR-QT-001')
    company_name = clean_str(data.get('companyName') or 'SHRI BALAJI TRADERS')
    client_name = clean_str(data.get('clientName') or data.get('customer', {}).get('name') or 'Valued Client')
    report_date = clean_str(data.get('date') or '')
    reports = data.get('productionReports') or data.get('reports') or []
    
    # -------------------------------------------------------------
    # 1. COVER PAGE / SUMMARY
    # -------------------------------------------------------------
    header_table = Table([
        [
            Paragraph(f"<b>{company_name}</b><br/><font color='#475569' size='8'>Production & Fabrication Technical Report</font>", style_title),
            Paragraph(f"<b>Date:</b> {report_date}<br/><b>Project Code:</b> <font color='#1d4ed8'>{project_code}</font>", style_sub)
        ]
    ], colWidths=[130 * mm, 60 * mm])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 2 * mm))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor('#1e40af'), spaceBefore=0, spaceAfter=4))
    
    # Project Info Box
    info_table = Table([
        [
            Paragraph(f"<b>Project Name:</b> {project_name}", style_td),
            Paragraph(f"<b>Client:</b> {client_name}", style_td),
            Paragraph(f"<b>Total Units:</b> {len(reports)}", style_td)
        ]
    ], colWidths=[70 * mm, 70 * mm, 50 * mm])
    info_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc')),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 4 * mm))
    
    # Overview of all units
    story.append(Paragraph("<b>PROJECT UNITS SCHEDULE & DIMENSIONS:</b>", style_section_h))
    story.append(Spacer(1, 1.5 * mm))
    
    summary_cols = [10 * mm, 30 * mm, 45 * mm, 35 * mm, 45 * mm, 15 * mm, 10 * mm]
    summary_data = [
        [
            Paragraph("S.No", style_th),
            Paragraph("Design Ref", style_th),
            Paragraph("Series / Finish", style_th),
            Paragraph("Dimensions (W x H)", style_th),
            Paragraph("Glass Specification", style_th),
            Paragraph("Area (Sq.Ft)", style_th),
            Paragraph("Qty", style_th),
        ]
    ]
    
    for idx, rep in enumerate(reports):
        s_no = str(idx + 1)
        ref = clean_str(rep.get('designRef') or f"W{idx+1}")
        ser = clean_str(rep.get('series') or 'Standard 60mm')
        dim = f"{round(float(rep.get('width', 0)))} x {round(float(rep.get('height', 0)))} mm"
        glass = clean_str(rep.get('glassDescription') or 'Clear 5mm Toughened')
        area = f"{float(rep.get('areaSqFt', 0)):.2f}"
        qty = str(rep.get('quantity', 1))
        
        summary_data.append([
            Paragraph(s_no, style_td_center),
            Paragraph(f"<b>{ref}</b>", style_td),
            Paragraph(ser, style_td),
            Paragraph(dim, style_td_center),
            Paragraph(glass, style_td),
            Paragraph(area, style_td_right),
            Paragraph(qty, style_td_center),
        ])
    
    sum_tbl = Table(summary_data, colWidths=summary_cols, repeatRows=1)
    sum_tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#e2e8f0')),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('LEFTPADDING', (0, 0), (-1, -1), 3),
        ('RIGHTPADDING', (0, 0), (-1, -1), 3),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(sum_tbl)
    
    # -------------------------------------------------------------
    # 2. DETAIL SECTIONS FOR EACH FRAME (CUTTING LIST + BOM)
    # -------------------------------------------------------------
    for idx, rep in enumerate(reports):
        story.append(PageBreak())
        
        ref = clean_str(rep.get('designRef') or f"W{idx+1}")
        dim = f"{round(float(rep.get('width', 0)))} x {round(float(rep.get('height', 0)))} mm"
        qty = str(rep.get('quantity', 1))
        series = clean_str(rep.get('series') or 'Duron Standard')
        finish = clean_str(rep.get('profileFinish') or 'WHITE')
        glass = clean_str(rep.get('glassDescription') or 'Clear 5mm')
        
        # Unit Header Box
        unit_header = Table([
            [
                Paragraph(f"<b>UNIT {idx + 1}: {ref}</b> &nbsp;|&nbsp; <b>Size:</b> {dim} &nbsp;|&nbsp; <b>Qty:</b> {qty} Pcs", style_section_h),
                Paragraph(f"<b>Series:</b> {series} &nbsp;|&nbsp; <b>Finish:</b> {finish}", style_sub)
            ]
        ], colWidths=[110 * mm, 80 * mm])
        unit_header.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#eff6ff')),
            ('BOX', (0, 0), (-1, -1), 0.75, colors.HexColor('#93c5fd')),
            ('TOPPADDING', (0, 0), (-1, -1), 3),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ('LEFTPADDING', (0, 0), (-1, -1), 4),
            ('RIGHTPADDING', (0, 0), (-1, -1), 4),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        story.append(unit_header)
        story.append(Spacer(1, 2 * mm))
        
        # 1. FABRICATION CUTTING SCHEDULE
        story.append(Paragraph("<b>FABRICATION PROFILE CUTTING SCHEDULE:</b>", style_section_h))
        story.append(Spacer(1, 1 * mm))
        
        cut_cols = [22 * mm, 60 * mm, 28 * mm, 25 * mm, 18 * mm, 15 * mm, 22 * mm]
        cut_data = [
            [
                Paragraph("Section", style_th),
                Paragraph("Description", style_th),
                Paragraph("Item Code", style_th),
                Paragraph("Cut Dimension", style_th),
                Paragraph("Angle", style_th),
                Paragraph("Qty", style_th),
                Paragraph("Position", style_th),
            ]
        ]
        
        # Merge all cutting items
        cut_items = []
        for p in rep.get('profiles', []):
            cut_items.append(('Profile', p))
        for r in rep.get('reinforcements', []):
            cut_items.append(('Reinforcement', r))
        for g in rep.get('glazing', []):
            cut_items.append(('Glass', g))
            
        for sec, itm in cut_items:
            desc = clean_str(itm.get('description'))
            code = clean_str(itm.get('itemCode') or '-')
            dim_val = clean_str(itm.get('dimension') or f"{itm.get('width', '')}x{itm.get('height', '')}")
            if not dim_val or dim_val == 'x':
                dim_val = '-'
            angle = clean_str(itm.get('cutAngle') or '90°')
            q_val = str(itm.get('quantity', 1))
            pos = clean_str(itm.get('position') or '-')
            
            cut_data.append([
                Paragraph(sec, style_td_bold),
                Paragraph(desc, style_td),
                Paragraph(code, style_td_center),
                Paragraph(dim_val, style_td_center),
                Paragraph(angle, style_td_center),
                Paragraph(q_val, style_td_center),
                Paragraph(pos, style_td),
            ])
            
        cut_table = Table(cut_data, colWidths=cut_cols, repeatRows=1)
        cut_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#f1f5f9')),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
            ('TOPPADDING', (0, 0), (-1, -1), 1.5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 1.5),
            ('LEFTPADDING', (0, 0), (-1, -1), 2.5),
            ('RIGHTPADDING', (0, 0), (-1, -1), 2.5),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ]))
        story.append(cut_table)
        story.append(Spacer(1, 3 * mm))
        
        # 2. COST BREAKUP SCHEDULE (if available)
        cost_rows = rep.get('costBreakupRows', [])
        if cost_rows:
            story.append(Paragraph("<b>ITEMIZED BILL OF MATERIALS & COST BREAKUP:</b>", style_section_h))
            story.append(Spacer(1, 1 * mm))
            
            cb_cols = [32 * mm, 68 * mm, 24 * mm, 16 * mm, 16 * mm, 17 * mm, 17 * mm]
            cb_data = [
                [
                    Paragraph("Category", style_th),
                    Paragraph("Item Description", style_th),
                    Paragraph("Item Code", style_th),
                    Paragraph("Qty", style_th),
                    Paragraph("Unit", style_th),
                    Paragraph("Rate (Rs.)", style_th),
                    Paragraph("Cost (Rs.)", style_th),
                ]
            ]
            
            for row in cost_rows:
                cat = clean_str(row.get('category'))
                desc = clean_str(row.get('description'))
                code = clean_str(row.get('itemCode') or '-')
                qty_val = f"{float(row.get('qty', 0)):.2f}"
                unit = clean_str(row.get('unit') or 'Pcs')
                rate = f"{float(row.get('rate', 0)):.1f}"
                cost = f"{float(row.get('cost', 0)):.1f}"
                
                cb_data.append([
                    Paragraph(cat, style_td_bold),
                    Paragraph(desc, style_td),
                    Paragraph(code, style_td_center),
                    Paragraph(qty_val, style_td_right),
                    Paragraph(unit, style_td_center),
                    Paragraph(rate, style_td_right),
                    Paragraph(cost, style_td_right),
                ])
                
            cb_table = Table(cb_data, colWidths=cb_cols, repeatRows=1)
            cb_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#f1f5f9')),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
                ('TOPPADDING', (0, 0), (-1, -1), 1.5),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 1.5),
                ('LEFTPADDING', (0, 0), (-1, -1), 2.5),
                ('RIGHTPADDING', (0, 0), (-1, -1), 2.5),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ]))
            story.append(cb_table)
            story.append(Spacer(1, 2.5 * mm))
            
        # Cost Summary Box if present
        cost_sum = rep.get('costSummary')
        if cost_sum:
            grand_total = float(cost_sum.get('grandTotal', 0))
            raw_total = float(cost_sum.get('totalRawMaterialCost', 0))
            labour_total = float(cost_sum.get('subTotalIncludingLabour', 0)) - raw_total
            
            sum_box = Table([
                [
                    Paragraph(f"<b>Raw Materials:</b> Rs. {raw_total:,.1f}", style_td),
                    Paragraph(f"<b>Labour & Wastage:</b> Rs. {labour_total:,.1f}", style_td),
                    Paragraph(f"<b>Unit Grand Total:</b> <font color='#1e3a8a'><b>Rs. {grand_total:,.1f}</b></font>", style_td_bold),
                ]
            ], colWidths=[65 * mm, 65 * mm, 60 * mm])
            sum_box.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#fef3c7')),
                ('BOX', (0, 0), (-1, -1), 0.75, colors.HexColor('#f59e0b')),
                ('TOPPADDING', (0, 0), (-1, -1), 2.5),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
                ('LEFTPADDING', (0, 0), (-1, -1), 4),
                ('RIGHTPADDING', (0, 0), (-1, -1), 4),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ]))
            story.append(sum_box)

    # Build document
    doc.build(story, canvasmaker=NumberedCanvas)
    return pdf_buffer.getvalue()


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] != '-':
        with open(sys.argv[1], 'r', encoding='utf-8') as f:
            payload = json.load(f)
    else:
        payload = json.loads(sys.stdin.read())

    pdf_bytes = generate_production_report_pdf(payload)

    if len(sys.argv) > 2:
        with open(sys.argv[2], 'wb') as f:
            f.write(pdf_bytes)
        print(f"Production PDF generated successfully: {sys.argv[2]} ({len(pdf_bytes)} bytes)")
    else:
        sys.stdout.buffer.write(pdf_bytes)
