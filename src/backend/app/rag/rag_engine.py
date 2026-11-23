"""Motor RAG Dual (Cloud Google Gemini + Fallback Local NFKD) con memoria conversacional (HU19) y SSOT TUPA (ADR-06)."""
import os
import re
import time
from typing import Any, Dict, List, Optional

from app.rag.embeddings_service import EmbeddingsService, normalize_text
from app.rag.vector_store import VectorStore
from app.tramites.tramites_service import build_tupa_summary_markdown

GEMINI_GENERATION_MODELS = [
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
]
GEMINI_GEN_CONFIG = {
    "temperature": 0.2,
    "max_output_tokens": 1024,
    "thinking_config": {"thinking_budget": 0},
}

SYSTEM_PROMPT = """Eres NEXUS IA, el asistente virtual institucional oficial de la Escuela Profesional de Ingeniería Agroindustrial de la Universidad Nacional del Santa (UNS).
Tu objetivo es ser un orientador empático, inteligente y útil para los estudiantes en su vida académica, reglamentos universitarios y trámites administrativos.

DIRECTRICES DE RESPUESTA:
1. Si dispones de [CONTEXTO NORMATIVO OFICIAL], priorízalo para responder con máxima precisión y cita siempre la norma [Fuente: Documento, Art. X / Procedimiento Y].
2. Si dispones de [HISTORIAL DE CONVERSACIÓN RECIENTE], utilízalo para mantener coherencia ante preguntas de seguimiento sin repetir saludos innecesarios.
3. Responde de forma amable, clara y pedagógica a consultas académicas, formativas, de ingeniería agroindustrial o de la vida universitaria.
4. Si la pregunta es abierta o no cuentas con una normativa exacta, brinda una respuesta constructiva y orienta al estudiante hacia la Dirección de Escuela o Mesa de Partes si corresponde trámite formal.
5. RESTRICCIÓN DE SEGURIDAD ÚNICA: Solo debes negarte a responder si la consulta contiene contenido sexual explícito (+18), pornografía, violencia, insultos o fines destructivos/ilegales."""

GREETINGS_REPLY = """¡Hola! Soy **Nexus IA**, el asistente inteligente institucional de la **Escuela Profesional de Ingeniería Agroindustrial (UNS)**.

Estoy aquí para ayudarte en tus consultas académicas y trámites oficiales:
• **Prácticas Preprofesionales (PPP):** Requisitos de inicio (Art. 15: 140 créditos), duración (Art. 16: 360 horas / 3 meses) y plazos de informe (Art. 18: 30 días calendario).
• **Trámites del TUPA 2022 (Res. N.° 766-2022-CU-R-UNS):** Reserva de matrícula, reanudación, rectificación, certificado de estudios, carta PPP, convalidación y grados.
• **Asistente FUT (Wizard):** Redacción guiada y emisión en PDF del Formato Único de Trámite.

¿En qué consulta o trámite te puedo orientar hoy?"""

PPP_GENERAL_REPLY = """Las **Prácticas Preprofesionales (PPP)** en la **Escuela Profesional de Ingeniería Agroindustrial (UNS)** se rigen por la **Resolución Rectoral N.° 026-92-UNS**. Los puntos fundamentales son:

• **Requisitos de Inicio (Art. 15):** Estar a partir del **8vo ciclo** concluido con un mínimo de **140 créditos aprobados**, o tener la condición de egresado.
• **Duración Obligatoria (Art. 16):** Mínimo de **360 horas acumuladas** (o 3 meses de entrenamiento continuo) en centros de práctica reconocidos.
• **Centros de Práctica (Art. 13):** Empresas agroindustriales, plantas de procesamiento de alimentos, laboratorios de control o proyectos de desarrollo agropecuario.
• **Plazo de Presentación del Informe (Art. 18 y Art. 24):** Máximo **30 días calendario** posteriores a la culminación de la práctica.
• **Primer Paso Formal:** Tramitar la Carta de Presentación Oficial (Procedimiento TUPA N.° 18) mediante FUT ante la Comisión Permanente de PPP.

💡 **Tip:** Puedes solicitar tu Carta de Presentación desde la pestaña **'Asistente FUT (Wizard)'** para descargar el PDF oficial.

[Fuente: Reglamento de Prácticas Preprofesionales de la Facultad de Ingeniería (UNS), Res. Rect. 026-92-UNS]"""

SILABOS_REPLY = """En el marco actual del sistema **Nexus IA** para la **Escuela Profesional de Ingeniería Agroindustrial (UNS)**, la base de conocimiento oficial indexada se concentra con rigurosa fidelidad en:
• **Reglamento de Prácticas Preprofesionales (R.R. N.° 026-92-UNS):** Requisitos de 140 créditos (Art. 15), 360 horas (Art. 16) y plazos de informe (Art. 18 y 24).
• **Texto Único de Procedimientos Administrativos (TUPA 2022 UNS, Res. N.° 766-2022-CU-R-UNS):** Procedimientos de matrícula, reserva, rectificación, convalidación, constancias y grados.
• **Formularios Únicos de Trámite (FUT, R.R. N.° 587-2019-UNS):** Asistente guiado y emisión en PDF.

Los sílabos digitalizados de asignaturas específicas se incorporarán en las siguientes fases del proyecto (ADR-01). Si requieres convalidación, rectificación de matrícula o certificados oficiales, puedes gestionarlos mediante el **Asistente FUT** o coordinar con la Dirección de Escuela."""

MALICIOUS_OR_NSFW_REPLY = (
    "Como asistente institucional de la Universidad Nacional del Santa, mantengo un entorno seguro, respetuoso y académico. "
    "No respondo a consultas con contenido sexual explícito (+18), violento, ofensivo o con fines malintencionados. "
    "Si tienes preguntas sobre temas académicos, trámites, cursos o la carrera de Ingeniería Agroindustrial, estaré encantado de orientarte."
)

GENERAL_GUIDANCE_REPLY = (
    "Como asistente institucional de la Escuela Profesional de Ingeniería Agroindustrial (UNS), puedo orientarte en temas académicos, vida universitaria y trámites oficiales:\n\n"
    "• **Prácticas Preprofesionales (R.R. 026-92-UNS):** Requisitos (140 créditos), duración (360 horas) y presentación de informe final (30 días).\n"
    "• **Trámites TUPA 2022 (Res. 766-2022-CU-R-UNS):** Reserva de matrícula, rectificación, constancias, Carta PPP y convalidaciones.\n"
    "• **Asistente FUT:** Llenado automático y descarga de tu solicitud oficial en PDF.\n\n"
    "¿Deseas información detallada sobre alguno de estos temas o sobre un trámite en particular?"
)

GREETING_PATTERNS = [
    r"^(hola|buenos\s*dias|buenas\s*tardes|buenas\s*noches|buen\s*dia|saludos|que\s*tal|como\s*estas|quien\s*eres|que\s*haces|que\s*puedes\s*hacer|ayuda|menu|inicio)$"
]
TUPA_PATTERNS = [
    r"^(tramite\s*del\s*tupa|tramites\s*del\s*tupa|tramite\s*tupa|tramites\s*tupa|que\s*tramites\s*hay|cuales\s*son\s*los\s*tramites|lista\s*de\s*tramites|catalogo\s*tupa|procedimientos\s*tupa|tupa\s*2022|tupa|tramites|tramite)$"
]
PPP_PATTERNS = [
    r"^(practicas\s*preprofesionales|practicas\s*pre\s*profesionales|sobre\s*las\s*practicas|que\s*son\s*las\s*practicas|reglamento\s*de\s*practicas|res\s*026\s*92|normativa\s*de\s*practicas|ppp)$"
]
NSFW_OR_MALICIOUS_PATTERNS = [
    r"(\+18|18\+|adultos?)",
    r"\b(porn[oa][a-z]*|xxx|sexo|sexual[a-z]*|desnud[oa]s?|erotic[oa]s?|hentai|prostitu[a-z]*|pack|onlyfans|gemidos|tetas|penes?|vaginas?)\b",
    r"\b(matar|asesinar|violenci[a-z]*|suicid[a-z]*|veneno|bomba|droga[s]?|cocaina|terroris[a-z]*|hackear|crackear|virus|malware|armas?)\b",
    r"\b(hijo\s*de\s*puta|mierda|carajo|conchatumadre|puta[s]?)\b",
]
DOMAIN_KEYWORDS = {
    "practica", "practicas", "credito", "creditos", "tupa", "fut", "matricula",
    "reserva", "convalidacion", "informe", "certificado", "bachiller", "titulo",
    "egresado", "agroindustrial", "resolucion", "carta", "presentacion", "decanato",
    "escuela", "expediente", "empresa", "horas", "requisito", "requisitos", "reanudacion",
    "rectificacion", "constancia", "plazo", "estudios", "curricula", "plan",
    "tramite", "tramites", "procedimiento", "procedimientos", "costo", "costos",
    "pago", "tasa", "tasas", "secretaria", "mesa", "partes", "universidad", "facultad",
    "ingenieria", "alimento", "alimentos", "agropecuaria", "uns", "curso", "asignatura",
}


def is_harmful_or_nsfw(text: str) -> bool:
    clean = normalize_text(text)
    return any(re.search(pat, clean) for pat in NSFW_OR_MALICIOUS_PATTERNS)


def format_history_block(history: Optional[List[Dict[str, str]]], max_turns: int = 6) -> str:
    """Construye bloque acotado de contexto conversacional reciente para HU19."""
    if not history:
        return ""
    cleaned_lines = []
    for item in history[-max_turns:]:
        role = item.get("role", "user")
        content = (item.get("content") or "").strip()
        if not content:
            continue
        label = "Estudiante" if role == "user" else "Nexus IA"
        cleaned_lines.append(f"{label}: {content[:450]}")
    if not cleaned_lines:
        return ""
    return "[HISTORIAL DE CONVERSACIÓN RECIENTE]:\n" + "\n".join(cleaned_lines) + "\n\n"


def build_contextual_search_query(user_question: str, history: Optional[List[Dict[str, str]]]) -> str:
    """Enriquece consultas cortas de seguimiento (ej. '¿y cuánto demora?') con el último turno del usuario (HU19)."""
    if not history:
        return user_question
    words = re.findall(r"\w+", user_question)
    norm_q = normalize_text(user_question)
    is_followup = len(words) <= 8 or norm_q.startswith(("y ", "cuanto ", "cual ", "donde ", "como ", "que mas", "eso "))
    if not is_followup:
        return user_question
    prev_user_msgs = [
        (h.get("content") or "").strip()
        for h in history
        if h.get("role") == "user" and (h.get("content") or "").strip()
    ]
    if not prev_user_msgs:
        return user_question
    last_topic = prev_user_msgs[-1][:200]
    if normalize_text(last_topic) == norm_q:
        return user_question
    return f"{last_topic} | Seguimiento: {user_question}"


class RAGEngine:
    def __init__(self, embeddings_service: EmbeddingsService = None, vector_store: VectorStore = None):
        self.embedder = embeddings_service or EmbeddingsService()
        self.vector_store = vector_store or VectorStore()

        env_thresh = os.getenv("SIMILARITY_THRESHOLD", "").strip()
        if env_thresh:
            self.similarity_threshold = float(env_thresh)
        else:
            self.similarity_threshold = 0.40 if self.embedder.is_cloud_model() else 0.10

        self.top_k = int(os.getenv("TOP_K_CHUNKS", "4"))
        self.genai_client = None
        self._tupa_general_reply = build_tupa_summary_markdown()

        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if api_key:
            try:
                from google import genai
                self.genai_client = genai.Client(api_key=api_key)
            except Exception:
                self.genai_client = None

    def _is_greeting(self, text: str) -> bool:
        clean = re.sub(r"[^\w\s]", "", normalize_text(text).strip()).strip()
        return any(re.match(pat, clean) for pat in GREETING_PATTERNS)

    def _is_tupa_general(self, text: str) -> bool:
        clean = re.sub(r"[^\w\s]", "", normalize_text(text).strip()).strip()
        return any(re.match(pat, clean) for pat in TUPA_PATTERNS)

    def _is_ppp_general(self, text: str) -> bool:
        clean = re.sub(r"[^\w\s]", "", normalize_text(text).strip()).strip()
        return any(re.match(pat, clean) for pat in PPP_PATTERNS)

    def _is_silabos_query(self, text: str) -> bool:
        clean = normalize_text(text).strip()
        return bool(re.search(r"\b(silabo|silabos|malla\s*curricular|sumilla|sumillas)\b", clean))

    def _retrieve_matches(self, search_query: str) -> List[Dict[str, Any]]:
        query_vector = self.embedder.embed_text(search_query)
        matches = self.vector_store.search(
            query_vector=query_vector,
            threshold=self.similarity_threshold,
            limit=self.top_k,
        )
        if not matches and not self.embedder.is_cloud_model():
            norm_q = normalize_text(search_query)
            q_keywords = [w for w in re.findall(r"[a-z0-9]+", norm_q) if w in DOMAIN_KEYWORDS]
            if q_keywords:
                boosted = []
                for item in self.vector_store.memory_store:
                    c_text = normalize_text(
                        item.get("contenido", "")
                        + " "
                        + item.get("titulo", "")
                        + " "
                        + " ".join(item.get("palabras_clave", []))
                    )
                    hits = sum(1 for kw in q_keywords if kw in c_text)
                    if hits > 0:
                        score = min(0.20 + (hits * 0.12), 0.88)
                        item_copy = dict(item)
                        item_copy["similarity"] = round(score, 4)
                        boosted.append(item_copy)
                boosted.sort(key=lambda x: x["similarity"], reverse=True)
                matches = boosted[: self.top_k]
        return matches

    def _extract_fallback_response(self, context: str, sources: List[Dict[str, Any]]) -> str:
        first_match = sources[0] if sources else {}
        id_norm = first_match.get("identificador_normativo", "Norma Institucional")
        fuente = first_match.get("fuente", "UNS")
        titulo = first_match.get("titulo", "")

        extracted_text = context.split("---")[0].strip()
        raw_lines = [line.strip() for line in extracted_text.split("\n") if line.strip() and not line.startswith("[")]
        filtered_lines = [
            l for l in raw_lines
            if not (
                l.startswith("REGLAMENTO DE PRÁCTICAS")
                or l.startswith("TEXTO ÚNICO DE PROCEDIMIENTOS")
                or l.startswith("CAPÍTULO")
            )
        ]
        body = "\n".join(filtered_lines) if filtered_lines else "\n".join(raw_lines)
        return f"**{id_norm}: {titulo}**\n\n{body}\n\n[Fuente: {fuente}, {id_norm}]"

    def _generate_response(
        self,
        question: str,
        context: str,
        sources: List[Dict[str, Any]],
        history_block: str = "",
    ) -> str:
        if self.genai_client:
            try:
                prompt = (
                    f"{SYSTEM_PROMPT}\n\n"
                    f"{history_block}"
                    f"[CONTEXTO NORMATIVO OFICIAL]:\n{context}\n\n"
                    f"[PREGUNTA DEL ESTUDIANTE]:\n{question}\n\nRESPUESTA:"
                )
                for model_name in GEMINI_GENERATION_MODELS:
                    try:
                        resp = self.genai_client.models.generate_content(
                            model=model_name, contents=prompt, config=GEMINI_GEN_CONFIG
                        )
                        if resp.text:
                            return resp.text.strip()
                    except Exception:
                        continue
            except Exception:
                pass
        return self._extract_fallback_response(context, sources)

    def query(self, user_question: str, history: Optional[List[Dict[str, str]]] = None) -> Dict[str, Any]:
        t0 = time.perf_counter()

        if is_harmful_or_nsfw(user_question):
            return {
                "answer": MALICIOUS_OR_NSFW_REPLY,
                "sources": [],
                "confidence": 0.0,
                "is_out_of_domain": True,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        if self._is_greeting(user_question):
            return {
                "answer": GREETINGS_REPLY,
                "sources": [],
                "confidence": 1.0,
                "is_out_of_domain": False,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        if self._is_tupa_general(user_question):
            return {
                "answer": self._tupa_general_reply,
                "sources": [{
                    "chunk_id": "TUPA-CATALOGO-GENERAL",
                    "fuente": "Texto Único de Procedimientos Administrativos - TUPA 2022 (UNS)",
                    "identificador_normativo": "Res. N.° 766-2022-CU-R-UNS",
                    "titulo": "Catálogo Oficial de Procedimientos Frecuentes",
                    "similarity": 0.95,
                }],
                "confidence": 0.95,
                "is_out_of_domain": False,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        if self._is_ppp_general(user_question):
            return {
                "answer": PPP_GENERAL_REPLY,
                "sources": [{
                    "chunk_id": "REG-PPP-GENERAL",
                    "fuente": "Reglamento de Prácticas Preprofesionales (UNS)",
                    "identificador_normativo": "R.R. N.° 026-92-UNS",
                    "titulo": "Compendio General de Prácticas Preprofesionales",
                    "similarity": 0.95,
                }],
                "confidence": 0.95,
                "is_out_of_domain": False,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        if self._is_silabos_query(user_question):
            return {
                "answer": SILABOS_REPLY,
                "sources": [],
                "confidence": 0.85,
                "is_out_of_domain": False,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        history_block = format_history_block(history)
        search_query = build_contextual_search_query(user_question, history)
        matches = self._retrieve_matches(search_query)

        if not matches:
            if self.genai_client:
                try:
                    open_prompt = (
                        f"{SYSTEM_PROMPT}\n\n"
                        f"{history_block}"
                        f"[CONSULTA DEL ESTUDIANTE]:\n{user_question}\n\n"
                        "RESPUESTA (Brinda una respuesta cordial, constructiva y orientadora para el estudiante):"
                    )
                    for model_name in GEMINI_GENERATION_MODELS:
                        try:
                            resp = self.genai_client.models.generate_content(
                                model=model_name,
                                contents=open_prompt,
                                config=GEMINI_GEN_CONFIG,
                            )
                            if resp.text:
                                return {
                                    "answer": resp.text.strip(),
                                    "sources": [],
                                    "confidence": 0.70,
                                    "is_out_of_domain": False,
                                    "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                                }
                        except Exception:
                            continue
                except Exception:
                    pass

            return {
                "answer": GENERAL_GUIDANCE_REPLY,
                "sources": [],
                "confidence": 0.30,
                "is_out_of_domain": False,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        top_score = matches[0].get("similarity", 0.0)
        context_parts = []
        sources = []
        for m in matches:
            sources.append({
                "chunk_id": m.get("chunk_id"),
                "fuente": m.get("fuente"),
                "identificador_normativo": m.get("identificador_normativo"),
                "titulo": m.get("titulo"),
                "similarity": m.get("similarity"),
            })
            context_parts.append(
                f"[{m.get('identificador_normativo', '')} - {m.get('titulo', '')}]\n{m.get('contenido', '')}"
            )

        context_str = "\n\n---\n\n".join(context_parts)
        answer = self._generate_response(user_question, context_str, sources, history_block=history_block)
        return {
            "answer": answer,
            "sources": sources,
            "confidence": top_score,
            "is_out_of_domain": False,
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        }

    def query_stream(self, user_question: str, history: Optional[List[Dict[str, str]]] = None):
        """Generador reactivo SSE con memoria conversacional (HU19) y baja latencia percibida (ADR-03)."""
        t0 = time.perf_counter()
        yield {"type": "start", "latency_ms": 0}

        def _emit_static(text_val: str, sources_val: list, conf_val: float, delay: float = 0.008):
            words = text_val.split(" ")
            for i, w in enumerate(words):
                yield {"type": "token", "text": w + (" " if i < len(words) - 1 else "")}
                time.sleep(delay)
            yield {"type": "sources", "sources": sources_val, "confidence": conf_val}
            yield {"type": "done", "latency_ms": round((time.perf_counter() - t0) * 1000, 2), "confidence": conf_val}

        if is_harmful_or_nsfw(user_question):
            yield from _emit_static(MALICIOUS_OR_NSFW_REPLY, [], 0.0, delay=0.008)
            return

        if self._is_greeting(user_question):
            yield from _emit_static(GREETINGS_REPLY, [], 1.0, delay=0.006)
            return

        if self._is_tupa_general(user_question):
            sources = [{
                "chunk_id": "TUPA-CATALOGO-GENERAL",
                "fuente": "Texto Único de Procedimientos Administrativos - TUPA 2022 (UNS)",
                "identificador_normativo": "Res. N.° 766-2022-CU-R-UNS",
                "titulo": "Catálogo Oficial de Procedimientos Frecuentes",
                "similarity": 0.95,
            }]
            yield from _emit_static(self._tupa_general_reply, sources, 0.95, delay=0.005)
            return

        if self._is_ppp_general(user_question):
            sources = [{
                "chunk_id": "REG-PPP-GENERAL",
                "fuente": "Reglamento de Prácticas Preprofesionales (UNS)",
                "identificador_normativo": "R.R. N.° 026-92-UNS",
                "titulo": "Compendio General de Prácticas Preprofesionales",
                "similarity": 0.95,
            }]
            yield from _emit_static(PPP_GENERAL_REPLY, sources, 0.95, delay=0.005)
            return

        if self._is_silabos_query(user_question):
            yield from _emit_static(SILABOS_REPLY, [], 0.85, delay=0.006)
            return

        history_block = format_history_block(history)
        search_query = build_contextual_search_query(user_question, history)
        matches = self._retrieve_matches(search_query)

        if not matches:
            if self.genai_client:
                open_prompt = (
                    f"{SYSTEM_PROMPT}\n\n"
                    f"{history_block}"
                    f"[CONSULTA DEL ESTUDIANTE]:\n{user_question}\n\n"
                    "RESPUESTA (Brinda una respuesta cordial, constructiva y orientadora para el estudiante):"
                )
                streamed_ok = False
                for model_name in GEMINI_GENERATION_MODELS:
                    try:
                        resp_stream = self.genai_client.models.generate_content_stream(
                            model=model_name,
                            contents=open_prompt,
                            config=GEMINI_GEN_CONFIG,
                        )
                        for chunk in resp_stream:
                            if chunk.text:
                                yield {"type": "token", "text": chunk.text}
                        streamed_ok = True
                        break
                    except Exception:
                        continue
                if streamed_ok:
                    yield {"type": "sources", "sources": [], "confidence": 0.70}
                    yield {"type": "done", "latency_ms": round((time.perf_counter() - t0) * 1000, 2), "confidence": 0.70}
                    return

            yield from _emit_static(GENERAL_GUIDANCE_REPLY, [], 0.30, delay=0.008)
            return

        top_score = matches[0].get("similarity", 0.0)
        context_parts = []
        sources = []
        for m in matches:
            sources.append({
                "chunk_id": m.get("chunk_id"),
                "fuente": m.get("fuente"),
                "identificador_normativo": m.get("identificador_normativo"),
                "titulo": m.get("titulo"),
                "similarity": m.get("similarity"),
            })
            context_parts.append(
                f"[{m.get('identificador_normativo', '')} - {m.get('titulo', '')}]\n{m.get('contenido', '')}"
            )

        context_str = "\n\n---\n\n".join(context_parts)
        streamed_ok = False
        if self.genai_client:
            prompt = (
                f"{SYSTEM_PROMPT}\n\n"
                f"{history_block}"
                f"[CONTEXTO NORMATIVO OFICIAL]:\n{context_str}\n\n"
                f"[PREGUNTA DEL ESTUDIANTE]:\n{user_question}\n\nRESPUESTA:"
            )
            for model_name in GEMINI_GENERATION_MODELS:
                try:
                    resp_stream = self.genai_client.models.generate_content_stream(
                        model=model_name,
                        contents=prompt,
                        config=GEMINI_GEN_CONFIG,
                    )
                    for chunk in resp_stream:
                        if chunk.text:
                            yield {"type": "token", "text": chunk.text}
                    streamed_ok = True
                    break
                except Exception:
                    continue

        if not streamed_ok:
            fallback_ans = self._extract_fallback_response(context_str, sources)
            words = fallback_ans.split(" ")
            for i, word in enumerate(words):
                yield {"type": "token", "text": word + (" " if i < len(words) - 1 else "")}
                time.sleep(0.01)

        yield {"type": "sources", "sources": sources, "confidence": top_score}
        yield {"type": "done", "latency_ms": round((time.perf_counter() - t0) * 1000, 2), "confidence": top_score}
