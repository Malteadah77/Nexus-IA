import io
from datetime import datetime
from typing import Any, Dict
from xml.sax.saxutils import escape as xml_escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

UNS_BURGUNDY = colors.HexColor("#943735")
UNS_DARK_BURGUNDY = colors.HexColor("#742827")
UNS_LIGHT_BURGUNDY = colors.HexColor("#F2DCDB")
TEXT_COLOR = colors.HexColor("#1E293B")
MUTED_COLOR = colors.HexColor("#64748B")
BORDER_COLOR = colors.HexColor("#CBD5E1")


def _esc(val: Any, default: str = "") -> str:
    if val is None:
        return xml_escape(default)
    return xml_escape(str(val))


def generate_fut_pdf(data: Dict[str, Any], output_path: str = None) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer if output_path is None else output_path,
        pagesize=A4,
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=36,
    )

    styles = getSampleStyleSheet()

    title_univ_style = ParagraphStyle(
        "UnivTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=14,
        textColor=UNS_BURGUNDY,
        alignment=1,
    )

    subtitle_style = ParagraphStyle(
        "Subtitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=11,
        textColor=TEXT_COLOR,
        alignment=1,
    )

    fut_header_style = ParagraphStyle(
        "FutHeader",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=13,
        textColor=colors.white,
        alignment=1,
    )

    section_title_style = ParagraphStyle(
        "SectionTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=11,
        textColor=UNS_BURGUNDY,
    )

    field_label_style = ParagraphStyle(
        "FieldLabel",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=10,
        textColor=TEXT_COLOR,
    )

    field_value_style = ParagraphStyle(
        "FieldValue",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=10,
        textColor=TEXT_COLOR,
    )

    body_style = ParagraphStyle(
        "BodyCustom",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11.5,
        textColor=TEXT_COLOR,
        alignment=4,
    )

    story = []

    exp_id = _esc(data.get("expediente_id"), "EXP-2026-AGRO-001")
    fecha_reg = _esc(data.get("fecha_registro"), datetime.now().strftime("%d/%m/%Y %H:%M"))

    header_table_data = [
        [
            Paragraph("UNIVERSIDAD NACIONAL DEL SANTA", title_univ_style),
            Paragraph(
                f"<b>EXPEDIENTE N.°</b><br/><b><font color='#943735'>{exp_id}</font></b>",
                ParagraphStyle("Exp", fontName="Helvetica", fontSize=8, alignment=1),
            ),
        ],
        [
            Paragraph(
                "FACULTAD DE INGENIERÍA — ESCUELA PROFESIONAL DE INGENIERÍA AGROINDUSTRIAL<br/>"
                "<font size=7 color='#64748B'>Licenciada por SUNEDU — Resolución de Consejo Directivo N.° 048-2019-SUNEDU/CD</font>",
                subtitle_style,
            ),
            Paragraph(
                f"<font size=7 color='#64748B'>Fecha de Registro:</font><br/><b>{fecha_reg}</b>",
                ParagraphStyle("Date", fontName="Helvetica", fontSize=7.5, alignment=1),
            ),
        ],
    ]

    t_header = Table(header_table_data, colWidths=[410, 112])
    t_header.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("LINEBELOW", (0, 1), (-1, 1), 1, UNS_BURGUNDY),
    ]))
    story.append(t_header)
    story.append(Spacer(1, 6))

    fut_banner = Table(
        [[Paragraph("FORMATO ÚNICO DE TRÁMITE INSTITUCIONAL (FUT — TUPA 2022)", fut_header_style)]],
        colWidths=[522],
    )
    fut_banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), UNS_BURGUNDY),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
    ]))
    story.append(fut_banner)
    story.append(Spacer(1, 6))

    autoridad = _esc(data.get("autoridad_destinatario"), "Señor Decano de la Facultad de Ingeniería").upper()
    destinatario_data = [
        [
            Paragraph("<b>I. DESTINATARIO DE LA PETICIÓN:</b>", section_title_style),
            Paragraph(
                f"<b>{autoridad}</b>",
                ParagraphStyle("Dest", fontName="Helvetica-Bold", fontSize=8.5, textColor=UNS_DARK_BURGUNDY),
            ),
        ]
    ]
    t_dest = Table(destinatario_data, colWidths=[180, 342])
    t_dest.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(t_dest)
    story.append(Spacer(1, 6))

    nombres = _esc(data.get("nombres_apellidos"), "Murriel Zarzosa, Kenneth Alessandro")
    codigo = _esc(data.get("codigo_matricula"), "0202314040")
    dni = _esc(data.get("dni"), "76843958")
    correo = _esc(data.get("correo_institucional"), "estudiante@uns.edu.pe")
    ciclo = _esc(data.get("ciclo"), "VIII Ciclo")
    telefono = _esc(data.get("telefono"), "943-123456")
    direccion = _esc(data.get("direccion"), "Urb. Bellamar Mz. E Lt. 12, Nuevo Chimbote")

    solicitante_data = [
        [
            Paragraph("<b>II. DATOS DEL ESTUDIANTE / SOLICITANTE:</b>", section_title_style),
            Paragraph("", field_value_style),
            Paragraph("", field_value_style),
            Paragraph("", field_value_style),
        ],
        [
            Paragraph("Apellidos y Nombres:", field_label_style),
            Paragraph(f"<b>{nombres}</b>", field_value_style),
            Paragraph("Código Matrícula:", field_label_style),
            Paragraph(f"<b>{codigo}</b>", field_value_style),
        ],
        [
            Paragraph("DNI / Doc. Identidad:", field_label_style),
            Paragraph(f"{dni}", field_value_style),
            Paragraph("Ciclo Actual:", field_label_style),
            Paragraph(f"{ciclo}", field_value_style),
        ],
        [
            Paragraph("Escuela Profesional:", field_label_style),
            Paragraph("Ingeniería Agroindustrial", field_value_style),
            Paragraph("Facultad:", field_label_style),
            Paragraph("Facultad de Ingeniería", field_value_style),
        ],
        [
            Paragraph("Correo Institucional:", field_label_style),
            Paragraph(f"{correo}", field_value_style),
            Paragraph("Teléfono / Celular:", field_label_style),
            Paragraph(f"{telefono}", field_value_style),
        ],
        [
            Paragraph("Dirección Domiciliaria:", field_label_style),
            Paragraph(f"{direccion}", field_value_style),
            Paragraph("", field_label_style),
            Paragraph("", field_value_style),
        ],
    ]

    t_solicitante = Table(solicitante_data, colWidths=[110, 190, 95, 127])
    t_solicitante.setStyle(TableStyle([
        ("SPAN", (0, 0), (3, 0)),
        ("SPAN", (1, 5), (3, 5)),
        ("BACKGROUND", (0, 0), (3, 0), colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("INNERGRID", (0, 1), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(t_solicitante)
    story.append(Spacer(1, 6))

    num_tupa = _esc(data.get("tupa_procedimiento_num") or data.get("numero_tupa"), "18")
    nom_tramite = _esc(data.get("tramite_nombre"), "Carta de Presentación para Prácticas Preprofesionales (PPP)")
    tasa = _esc(data.get("tasa_tupa"), "Según TUPA vigente")
    plazo = _esc(data.get("plazo_resolucion"), "3 días hábiles")
    petitorio = _esc(data.get("fundamentacion"), "")

    petitorio_data = [
        [
            Paragraph("<b>III. PROCEDIMIENTO SOLICITADO Y PETITORIO FUNDAMENTADO:</b>", section_title_style),
            Paragraph("", field_value_style),
        ],
        [
            Paragraph(f"<b>Trámite TUPA N.° {num_tupa}:</b>", field_label_style),
            Paragraph(f"<b>{nom_tramite}</b> (Plazo Máximo: {plazo} — Tasa: {tasa})", field_value_style),
        ],
        [
            Paragraph("<b>Fundamentación de la Solicitud:</b>", field_label_style),
            Paragraph(petitorio, body_style),
        ],
    ]

    empresa = data.get("empresa_receptora")
    ruc_empresa = data.get("ruc_empresa")
    creditos_decl = (
        data.get("creditos_declarados")
        if data.get("creditos_declarados") is not None
        else data.get("creditos_aprobados")
    )

    if empresa or ruc_empresa:
        representante = _esc(data.get("representante_empresa"), "Gerencia General / Planta")
        emp_text = f"<b>{_esc(empresa, 'Centro de Prácticas')}</b>"
        if ruc_empresa:
            emp_text += f" — <b>RUC:</b> {_esc(ruc_empresa)}"
        emp_text += f" — Atención: <i>{representante}</i>"
        petitorio_data.append([
            Paragraph("<b>Anexo PPP — Entidad Receptora:</b>", field_label_style),
            Paragraph(emp_text, field_value_style),
        ])

    if creditos_decl is not None:
        petitorio_data.append([
            Paragraph("<b>Créditos Aprobados Declarados:</b>", field_label_style),
            Paragraph(
                f"<b>{_esc(creditos_decl)} créditos aprobados</b> "
                f"(Verificación normativa Art. 15, R.R. N.° 026-92-UNS)",
                field_value_style,
            ),
        ])

    t_petitorio = Table(petitorio_data, colWidths=[130, 392])
    t_petitorio.setStyle(TableStyle([
        ("SPAN", (0, 0), (1, 0)),
        ("BACKGROUND", (0, 0), (1, 0), colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("INNERGRID", (0, 1), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(t_petitorio)
    story.append(Spacer(1, 6))

    requisitos = data.get("requisitos_adjuntos", [])
    req_bullets = (
        "<br/>".join([f"• [ X ] {_esc(r)}" for r in requisitos])
        if requisitos
        else "• [ X ] Requisitos según procedimiento TUPA."
    )

    adjuntos_data = [
        [Paragraph("<b>IV. DOCUMENTOS ADJUNTOS CONFORME AL TUPA 2022:</b>", section_title_style)],
        [
            Paragraph(
                req_bullets,
                ParagraphStyle("Req", fontName="Helvetica", fontSize=7.5, leading=10, textColor=TEXT_COLOR),
            )
        ],
    ]
    t_adjuntos = Table(adjuntos_data, colWidths=[522])
    t_adjuntos.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(t_adjuntos)
    story.append(Spacer(1, 8))

    lugar_fecha = f"Nuevo Chimbote, {datetime.now().strftime('%d/%m/%Y')}"
    declaracion_texto = (
        "<b>DECLARACIÓN JURADA:</b> Declaro bajo juramento que los datos y documentos consignados "
        "en el presente Formato Único de Trámite son verídicos, sometiéndome a las disposiciones legales "
        "y disciplinarias de la Ley Universitaria N.° 30220 y el Estatuto de la Universidad Nacional del Santa."
    )

    firmas_data = [
        [
            Paragraph(
                declaracion_texto,
                ParagraphStyle("Decl", fontName="Helvetica", fontSize=7, leading=9, textColor=MUTED_COLOR),
            ),
            Paragraph("", field_value_style),
        ],
        [
            Paragraph(
                f"<br/><br/><b>LUGAR Y FECHA:</b><br/>{lugar_fecha}",
                ParagraphStyle("Lugar", fontName="Helvetica", fontSize=7.5),
            ),
            Paragraph(
                "<br/><br/>________________________________________<br/>"
                "<b>FIRMA DEL SOLICITANTE</b><br/>"
                f"<font size=6.5>DNI: {dni} — Cód: {codigo}</font>",
                ParagraphStyle("Firma", fontName="Helvetica", fontSize=7.5, alignment=1),
            ),
        ],
        [
            Paragraph(
                "<font size=6 color='#64748B'>Generado por Nexus IA v3.0 — Sistema Web de Orientación y Trámites Agroindustrial UNS</font>",
                ParagraphStyle("FooterNexus", fontName="Helvetica", fontSize=6.5, textColor=MUTED_COLOR),
            ),
            Paragraph(
                "<font size=6 color='#64748B'>Sello y Firma de Recepción Mesa de Partes UNS</font>",
                ParagraphStyle("Sello", fontName="Helvetica", fontSize=6.5, alignment=1),
            ),
        ],
    ]

    t_firmas = Table(firmas_data, colWidths=[310, 212])
    t_firmas.setStyle(TableStyle([
        ("SPAN", (0, 0), (1, 0)),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
    ]))
    story.append(t_firmas)

    doc.build(story)

    if output_path is None:
        return buffer.getvalue()
    return None
