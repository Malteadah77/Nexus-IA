import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.tramites.tramites_service import TramitesService, TramiteCreateRequest
from app.rag.feedback_service import FeedbackService, ChatFeedbackRequest


class TestFase4TramitesYFeedback(unittest.TestCase):
    def setUp(self):
        self.temp_file = str(Path(__file__).parent / "test_temp_store.json")
        self.temp_fb = str(Path(__file__).parent / "test_temp_feedback.json")
        for f in (self.temp_file, self.temp_fb):
            if os.path.exists(f):
                os.remove(f)
        self.service = TramitesService(data_file=self.temp_file)
        self.fb_service = FeedbackService(data_file=self.temp_fb)

    def tearDown(self):
        for f in (self.temp_file, self.temp_fb):
            if os.path.exists(f):
                try:
                    os.remove(f)
                except Exception:
                    pass

    def test_catalogo_ssot_tupa_completo(self):
        catalogo = self.service.listar_catalogo()
        self.assertGreaterEqual(len(catalogo), 11)
        p18 = self.service.obtener_procedimiento(18)
        self.assertIsNotNone(p18)
        self.assertEqual(p18["nombre"], "Carta de Presentación para Prácticas Preprofesionales (PPP)")
        self.assertTrue(p18["requiere_empresa"])
        # Verificar corrección SSOT de Bachiller (30 días) y Título (45 días)
        p19 = self.service.obtener_procedimiento(19)
        self.assertEqual(p19["plazo_dias_habiles"], 30)
        p20 = self.service.obtener_procedimiento(20)
        self.assertEqual(p20["plazo_dias_habiles"], 45)

    def test_creacion_tramite_con_expediente(self):
        req = TramiteCreateRequest(
            numero_tupa=18,
            nombres_apellidos="Murriel Zarzosa, Kenneth Alessandro",
            codigo_matricula="0202114001",
            dni="73458921",
            correo_institucional="kmurrielz@uns.edu.pe",
            ciclo="VIII Ciclo",
            empresa_receptora="Danper Trujillo S.A.C.",
            representante_empresa="Ing. Carlos Mendoza (Jefe de Producción)",
        )
        tramite = self.service.crear_tramite(req)
        self.assertIn("EXP-2026-AGRO-", tramite["expediente_id"])
        self.assertEqual(tramite["estado_actual"], "BORRADOR")
        self.assertEqual(len(tramite["historial_estados"]), 1)

    def test_flujo_estados_linea_tiempo(self):
        req = TramiteCreateRequest(
            numero_tupa=13,
            nombres_apellidos="Kenneth Murriel",
            codigo_matricula="0202114001",
            correo_institucional="kmurrielz@uns.edu.pe",
        )
        t = self.service.crear_tramite(req)
        exp_id = t["expediente_id"]
        t = self.service.actualizar_estado(exp_id, "ENVIADO_MESA_PARTES", "Ingreso en Mesa de Partes Virtual")
        self.assertEqual(t["estado_actual"], "ENVIADO_MESA_PARTES")
        t = self.service.actualizar_estado(exp_id, "EN_EVALUACION", "En revisión por Decanato")
        self.assertEqual(t["estado_actual"], "EN_EVALUACION")
        t = self.service.actualizar_estado(exp_id, "APROBADO", "Resolución Decanal emitida")
        self.assertEqual(t["estado_actual"], "APROBADO")
        self.assertEqual(len(t["historial_estados"]), 4)

    def test_generacion_pdf_oficial(self):
        req = TramiteCreateRequest(
            numero_tupa=16,
            nombres_apellidos="Kenneth Murriel",
            codigo_matricula="0202114001",
            correo_institucional="kmurrielz@uns.edu.pe",
        )
        t = self.service.crear_tramite(req)
        pdf_bytes = self.service.generar_pdf_tramite(t["expediente_id"])
        self.assertIsNotNone(pdf_bytes)
        self.assertTrue(pdf_bytes.startswith(b"%PDF"))
        self.assertGreater(len(pdf_bytes), 2000)

    def test_feedback_hu20_atomico(self):
        saved = self.fb_service.record_feedback(
            ChatFeedbackRequest(
                message_id="msg-1001",
                rating="up",
                question="¿Cuántos créditos necesito para PPP?",
                answer_preview="Necesitas 140 créditos (Art. 15).",
            )
        )
        self.assertEqual(saved["rating"], "up")
        stats = self.fb_service.get_stats()
        self.assertEqual(stats["total"], 1)
        self.assertEqual(stats["util"], 1)
        # Update same message_id to down -> should upsert without duplicating
        self.fb_service.record_feedback(ChatFeedbackRequest(message_id="msg-1001", rating="down"))
        stats2 = self.fb_service.get_stats()
        self.assertEqual(stats2["total"], 1)
        self.assertEqual(stats2["no_util"], 1)


if __name__ == "__main__":
    unittest.main()
