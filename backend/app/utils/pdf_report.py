"""
Digital forensic PDF report generation using ReportLab.

Builds a professional, multi-section incident report entirely from the
`report_data` dict assembled in app/routes/reports.py -- which is itself
built from real case/evidence/analysis records in the database. Nothing
in this module invents figures: every value printed here is read straight
out of report_data, and any missing/optional section is rendered as an
honest "not available" note rather than a fabricated placeholder.
"""
from datetime import datetime, timezone

from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak,
)

from app.core.config import settings

SEVERITY_COLORS = {
    "CRITICAL": colors.HexColor("#dc2626"),
    "HIGH": colors.HexColor("#ea580c"),
    "MEDIUM": colors.HexColor("#ca8a04"),
    "LOW": colors.HexColor("#16a34a"),
}

BRAND_DARK = colors.HexColor("#0f172a")
BRAND_ACCENT = colors.HexColor("#1e3a8a")
GRID_GREY = colors.HexColor("#94a3b8")
HEADER_BG = colors.HexColor("#e2e8f0")


def _fmt_date(iso_str):
    if not iso_str:
        return "-"
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        return dt.strftime("%Y-%m-%d %H:%M UTC")
    except Exception:
        return str(iso_str)


def _fmt_bytes(n):
    if not n:
        return "0 bytes"
    if n < 1024:
        return f"{n} bytes"
    if n < 1024 * 1024:
        return f"{n/1024:.1f} KB"
    return f"{n/1_000_000:.2f} MB"


class _NumberedCanvas(pdfcanvas.Canvas):
    """Adds a 'Page X of Y' footer (needs a two-pass render, standard
    ReportLab pattern, since the total page count isn't known until the
    whole story has been laid out)."""

    def __init__(self, *args, **kwargs):
        self._report_meta = kwargs.pop("report_meta", {})
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_footer(total)
            super().showPage()
        super().save()

    def _draw_footer(self, total_pages):
        meta = self._report_meta
        self.setFont("Helvetica", 7.5)
        self.setFillColor(colors.HexColor("#64748b"))
        y = 0.4 * inch
        self.drawString(0.6 * inch, y, "AI Cyber Forensics")
        self.drawCentredString(
            letter[0] / 2, y,
            f"Case {meta.get('case_id', '-')} · Report {meta.get('report_id', '-')}",
        )
        self.drawRightString(letter[0] - 0.6 * inch, y, f"Page {self._pageNumber} of {total_pages}")
        self.setFont("Helvetica-Bold", 7.5)
        self.setFillColor(colors.HexColor("#b91c1c"))
        self.drawCentredString(letter[0] / 2, y + 12, "CONFIDENTIAL — DIGITAL FORENSIC INVESTIGATION")


def _styles():
    styles = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("TitleX", parent=styles["Title"], textColor=BRAND_DARK, fontSize=22, spaceAfter=2),
        "subtitle": ParagraphStyle("SubtitleX", parent=styles["Title"], textColor=BRAND_ACCENT, fontSize=13, spaceAfter=6),
        "h2": ParagraphStyle("H2", parent=styles["Heading2"], textColor=BRAND_ACCENT, spaceBefore=16, spaceAfter=8, fontSize=13),
        "h3": ParagraphStyle("H3", parent=styles["Heading3"], textColor=BRAND_DARK, spaceBefore=8, spaceAfter=4, fontSize=11),
        "normal": styles["Normal"],
        "small": ParagraphStyle("small", parent=styles["Normal"], fontSize=8.5, textColor=colors.HexColor("#475569")),
        "mono": ParagraphStyle("Mono", parent=styles["Normal"], fontName="Courier", fontSize=7.5),
        "center": ParagraphStyle("center", parent=styles["Normal"], alignment=TA_CENTER),
    }


def _kv_table(rows, col_widths=(1.9 * inch, 4.1 * inch), mono_rows=None):
    mono_rows = mono_rows or []
    t = Table(rows, colWidths=list(col_widths))
    style = [
        ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
        ("BACKGROUND", (0, 0), (0, -1), HEADER_BG),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    for r in mono_rows:
        style.append(("FONTNAME", (1, r), (1, r), "Courier"))
        style.append(("FONTSIZE", (1, r), (1, r), 7))
    t.setStyle(TableStyle(style))
    return t


def build_forensic_report_pdf(report_data: dict, output_path: str) -> str:
    S = _styles()
    meta = {"case_id": report_data["case_id"], "report_id": report_data["report_id"]}

    doc = SimpleDocTemplate(
        output_path, pagesize=letter,
        topMargin=0.7 * inch, bottomMargin=0.75 * inch,
        leftMargin=0.6 * inch, rightMargin=0.6 * inch,
    )
    story = []

    # ---------------- Page 1: Cover ----------------
    story.append(Paragraph("AI CYBER FORENSICS", S["title"]))
    story.append(Paragraph("Digital Forensic Investigation Report", S["subtitle"]))
    story.append(Spacer(1, 0.25 * inch))
    story.append(_kv_table([
        ["Case ID", report_data["case_id"]],
        ["Case Name", report_data.get("case_name") or "-"],
        ["Report ID", report_data["report_id"]],
        ["Generated Date", _fmt_date(report_data["generated_date"])],
        ["Investigator", report_data.get("investigator") or "-"],
        ["Generated By", report_data.get("generated_by") or "-"],
    ]))
    story.append(Spacer(1, 0.15 * inch))
    demo_note = "DEMO MODE — models trained on synthetic data" if settings.DEMO_MODE else "Production analysis"
    story.append(Paragraph(f"<i>{demo_note}</i>", S["small"]))
    story.append(PageBreak())

    # ---------------- Section 1: Executive Summary ----------------
    exec_s = report_data["executive_summary"]
    story.append(Paragraph("1. Executive Summary", S["h2"]))
    if exec_s["attack_detected"]:
        sev_color = SEVERITY_COLORS.get(exec_s["severity"], colors.black)
        story.append(Paragraph(
            f"This investigation's highest-severity evidence was classified as "
            f"<b>{exec_s['attack_detected']}</b> with <b>{exec_s['confidence']:.1f}%</b> classifier confidence. "
            f"Overall case severity is <b><font color='{sev_color.hexval()}'>{exec_s['severity']}</font></b>, "
            f"with a recommended priority of <b>{exec_s['priority']}</b>. "
            f"Investigation status: <b>{exec_s['investigation_status']}</b>.",
            S["normal"],
        ))
    else:
        story.append(Paragraph(
            "No AI analysis has been completed on this case's evidence yet. This report reflects "
            "evidence collection and integrity status only.", S["normal"],
        ))

    # ---------------- Section 2: Case Information ----------------
    ci = report_data["case_information"]
    story.append(Paragraph("2. Case Information", S["h2"]))
    story.append(_kv_table([
        ["Case ID", ci["case_id"]],
        ["Case Name", ci.get("case_name") or "-"],
        ["Investigator", ci.get("investigator") or "-"],
        ["Created Date", _fmt_date(ci.get("created_at"))],
        ["Updated Date", _fmt_date(ci.get("updated_at"))],
        ["Status", ci.get("status") or "-"],
        ["Number of Evidence Items", str(ci["evidence_count"])],
    ]))

    # ---------------- Section 3: Evidence Details ----------------
    story.append(Paragraph("3. Evidence Details", S["h2"]))
    ev_list = report_data["evidence_details"]
    if not ev_list:
        story.append(Paragraph("No evidence has been uploaded to this case.", S["normal"]))
    else:
        rows = [["Evidence ID", "File Name", "Type", "Size", "SHA-256", "Integrity"]]
        for e in ev_list:
            rows.append([
                e["evidence_id"], e["file_name"], e["evidence_type"],
                _fmt_bytes(e["file_size_bytes"]),
                Paragraph(e["sha256"], S["mono"]),
                e["integrity_status"],
            ])
        t = Table(rows, colWidths=[0.85 * inch, 1.3 * inch, 0.8 * inch, 0.65 * inch, 1.95 * inch, 0.85 * inch], repeatRows=1)
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_ACCENT),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(t)

    # ---------------- Section 4: Evidence Integrity Verification ----------------
    story.append(Paragraph("4. Evidence Integrity Verification", S["h2"]))
    integ = report_data["evidence_integrity"]
    if not integ:
        story.append(Paragraph("No evidence to verify.", S["normal"]))
    else:
        for item in integ:
            result = item["verification_result"]
            color = {"VERIFIED": colors.HexColor("#16a34a"), "TAMPERED": colors.HexColor("#dc2626"),
                     "MISSING": colors.HexColor("#64748b")}.get(result, colors.black)
            story.append(Paragraph(f"<b>{item['file_name']}</b>", S["h3"]))
            story.append(_kv_table([
                ["Original SHA-256", Paragraph(item["original_sha256"], S["mono"])],
                ["Current SHA-256", Paragraph(item["current_sha256"] or "(file missing)", S["mono"])],
                ["Verification Result", Paragraph(f"<font color='{color.hexval()}'><b>{result}</b></font>", S["normal"])],
            ], mono_rows=[]))
            story.append(Spacer(1, 0.05 * inch))

    story.append(PageBreak())

    # ---------------- Section 5: AI Analysis ----------------
    ai = report_data["ai_analysis"]
    story.append(Paragraph("5. AI Analysis", S["h2"]))
    if ai["attack_type"]:
        story.append(_kv_table([
            ["Attack Classification", ai["attack_type"]],
            ["Confidence", f"{ai['confidence']:.1f}%"],
            ["Anomaly Detection", ai["anomaly_result"]],
            ["Anomaly Score", f"{ai['anomaly_score']:.1f}/100"],
            ["Severity", ai["severity"]],
            ["Priority", ai["priority"]],
        ]))
    else:
        story.append(Paragraph("No AI analysis results are available for this case.", S["normal"]))

    # ---------------- Section 6: Attack Classification ----------------
    ac = report_data["attack_classification"]
    story.append(Paragraph("6. Attack Classification", S["h2"]))
    if ac["primary_attack"]:
        story.append(Paragraph(
            f"Primary Attack: <b>{ac['primary_attack']}</b> — Confidence: <b>{ac['confidence']:.1f}%</b>", S["normal"]
        ))
        story.append(Spacer(1, 0.08 * inch))
        if ac["alternative_predictions"]:
            rows = [["Attack Type", "Probability"]]
            for cls, pct in ac["alternative_predictions"].items():
                rows.append([cls, f"{pct:.1f}%"])
            t = Table(rows, colWidths=[3 * inch, 2 * inch])
            t.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
                ("BACKGROUND", (0, 0), (-1, 0), BRAND_ACCENT),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ]))
            story.append(t)
    else:
        story.append(Paragraph("No classification results are available for this case.", S["normal"]))

    # ---------------- Section 7: Severity Analysis ----------------
    sa = report_data["severity_analysis"]
    story.append(Paragraph("7. Severity Analysis", S["h2"]))
    if sa["severity"]:
        sev_color = SEVERITY_COLORS.get(sa["severity"], colors.black)
        story.append(Paragraph(
            f"Severity: <b><font color='{sev_color.hexval()}'>{sa['severity']}</font></b> "
            f"&nbsp;&nbsp; Recommended Priority: <b>{sa['priority']}</b>", S["normal"]
        ))
        if sa.get("recommended_action"):
            story.append(Paragraph(f"<i>{sa['recommended_action']}</i>", S["small"]))
        if sa["reasons"]:
            story.append(Paragraph("How this severity was determined (rule-based, fully transparent scoring):", S["h3"]))
            for r in sa["reasons"]:
                story.append(Paragraph(f"&bull; {r}", S["small"]))
    else:
        story.append(Paragraph("No severity result is available for this case.", S["normal"]))

    story.append(PageBreak())

    # ---------------- Section 8: Evidence Priority ----------------
    story.append(Paragraph("8. Evidence Priority Ranking", S["h2"]))
    ranking = report_data["evidence_ranking"]
    if ranking:
        rows = [["Rank", "Evidence", "Importance", "Severity"]]
        for r in ranking:
            rows.append([f"#{r['rank']}", r["file_name"], f"{r['importance_score']}%", r["severity"]])
        t = Table(rows, colWidths=[0.6 * inch, 2.3 * inch, 1.1 * inch, 1 * inch])
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_ACCENT),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ]))
        story.append(t)
    else:
        story.append(Paragraph("No ranked evidence is available for this case.", S["normal"]))

    # ---------------- Section 9: Explainable AI ----------------
    story.append(Paragraph("9. Explainable AI", S["h2"]))
    xai = report_data["explainable_ai"]
    if xai and xai.get("success") and xai.get("top_features"):
        story.append(Paragraph(f"Why was this classified as {xai['predicted_class']}? ({xai['method']})", S["h3"]))
        rows = [["Feature", "Impact %", "Direction"]]
        for f in xai["top_features"][:6]:
            rows.append([f["feature"].replace("_", " "), f"{f['impact_percent']}%", f["direction"]])
        t = Table(rows, colWidths=[2.6 * inch, 1.2 * inch, 1.7 * inch])
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_ACCENT),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ]))
        story.append(t)
    elif xai and not xai.get("success"):
        story.append(Paragraph(
            f"SHAP explanation could not be computed for this prediction ({xai.get('error', 'unknown error')}). "
            "No feature contributions are shown to avoid presenting fabricated values.", S["normal"]
        ))
    else:
        story.append(Paragraph("No explainability results are available for this case.", S["normal"]))

    # ---------------- Section 10: Incident Timeline ----------------
    story.append(Paragraph("10. Incident Timeline", S["h2"]))
    timeline = report_data["incident_timeline"]
    if timeline:
        rows = [["Timestamp", "Event", "Description"]]
        for t_ in timeline:
            rows.append([
                _fmt_date(t_.get("timestamp")) if t_.get("timestamp") else "(order only)",
                t_["event"], t_.get("detail", ""),
            ])
        t = Table(rows, colWidths=[1.3 * inch, 1.7 * inch, 2.5 * inch], repeatRows=1)
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, GRID_GREY),
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_ACCENT),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        story.append(t)
    else:
        story.append(Paragraph("No timeline events were reconstructed for this case.", S["normal"]))

    story.append(PageBreak())

    # ---------------- Section 11: Investigator Notes ----------------
    story.append(Paragraph("11. Investigator Notes", S["h2"]))
    notes = report_data.get("investigator_notes")
    story.append(Paragraph(notes if notes else "<i>No investigator notes were recorded for this case.</i>", S["normal"]))

    # ---------------- Section 12: Recommendations ----------------
    story.append(Paragraph("12. Recommendations", S["h2"]))
    for rec in report_data.get("recommendations", []):
        story.append(Paragraph(f"&bull; {rec}", S["normal"]))

    doc.build(
        story,
        canvasmaker=lambda *a, **kw: _NumberedCanvas(*a, report_meta=meta, **kw),
    )
    return output_path
