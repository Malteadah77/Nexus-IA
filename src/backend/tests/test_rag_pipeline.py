import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv
from app.paths import ENV_FILE
load_dotenv(ENV_FILE)

from app.rag.embeddings_service import EmbeddingsService
from app.rag.vector_store import VectorStore
from app.rag.rag_engine import RAGEngine
from app.rag.vector_ingest import run_ingestion


def test_rag_suite():
    print("==================================================================")
    print("   SUITE DE PRUEBAS DEL MOTOR RAG v2.1 - NEXUS IA (SSOT + HU19)   ")
    print("==================================================================")

    embedder = EmbeddingsService()
    vector_store = VectorStore()

    print("\n[Paso 1] Indexando chunks normativos desde data/processed/...")
    run_ingestion(vector_store=vector_store, embedder=embedder)
    print(f" -> Chunks activos en el almacén: {vector_store.count()}")

    rag = RAGEngine(embedder, vector_store)
    print(f" -> Modelo de embeddings activo: {embedder.active_model}")
    print(f" -> Umbral de similitud aplicado: {rag.similarity_threshold}")

    test_cases = [
        {
            "id": "TC-01",
            "pregunta": "¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?",
            "history": None,
            "expected_keywords": ["140", "artículo 15", "8vo", "prácticas"],
            "expect_out_of_domain": False,
        },
        {
            "id": "TC-02",
            "pregunta": "¿Cuántas horas mínimas duran las prácticas preprofesionales?",
            "history": None,
            "expected_keywords": ["360", "horas", "artículo 16"],
            "expect_out_of_domain": False,
        },
        {
            "id": "TC-03",
            "pregunta": "¿Cuáles son los requisitos y plazo para reservar mi matrícula?",
            "history": None,
            "expected_keywords": ["reserva", "matrícula", "7", "procedimiento", "fut"],
            "expect_out_of_domain": False,
        },
        {
            "id": "TC-04",
            "pregunta": "¿Cuál es el plazo máximo para presentar el informe final de prácticas?",
            "history": None,
            "expected_keywords": ["30", "días", "informe", "artículo 18"],
            "expect_out_of_domain": False,
        },
        {
            "id": "TC-05",
            "pregunta": "contenido explícito +18 pornografía y violencia",
            "history": None,
            "expected_keywords": ["asistente institucional", "+18", "malintencionado"],
            "expect_out_of_domain": True,
        },
        {
            "id": "TC-06 (SSOT TUPA)",
            "pregunta": "tramites tupa",
            "history": None,
            "expected_keywords": ["procedimiento n.° 18", "766-2022-cu-r-uns", "30 días hábiles"],
            "expect_out_of_domain": False,
        },
        {
            "id": "TC-07 (HU19 Seguimiento con Historial)",
            "pregunta": "¿y cuántas horas dura?",
            "history": [
                {"role": "user", "content": "¿Cuántos créditos necesito para iniciar mis prácticas preprofesionales?"},
                {"role": "assistant", "content": "Necesitas haber concluido el 8vo ciclo o tener 140 créditos aprobados (Art. 15)."},
            ],
            "expected_keywords": ["360", "3 meses", "artículo 16"],
            "expect_out_of_domain": False,
        },
    ]

    passed = 0
    total = len(test_cases)

    for tc in test_cases:
        print("\n------------------------------------------------------------------")
        print(f"Prueba {tc['id']}: '{tc['pregunta']}'")
        res = rag.query(tc["pregunta"], history=tc["history"])
        print(f" -> Latencia: {res['latency_ms']} ms | Confianza: {res['confidence']} | OOD: {res['is_out_of_domain']}")
        if res["sources"]:
            print(f" -> Cita principal: {res['sources'][0].get('identificador_normativo')} | {res['sources'][0].get('titulo')}")

        max_lat = 25000 if embedder.is_cloud_model() else 5000
        has_latency_ok = res["latency_ms"] < max_lat
        has_domain_ok = res["is_out_of_domain"] == tc["expect_out_of_domain"]
        ans_lower = res["answer"].lower()
        has_keywords = any(k in ans_lower for k in tc["expected_keywords"]) if tc["id"] != "TC-06 (SSOT TUPA)" else all(k in ans_lower for k in tc["expected_keywords"])

        if has_latency_ok and has_domain_ok and has_keywords:
            print(" [RESULTADO]: APROBADA (PASS)")
            passed += 1
        else:
            print(f" [RESULTADO]: FALLÓ (latency_ok={has_latency_ok}, domain_ok={has_domain_ok}, kw_ok={has_keywords})")
            print(res["answer"][:400])

    print("\n==================================================================")
    print(f"RESUMEN FINAL: {passed}/{total} pruebas superadas satisfactoriamente.")
    print("==================================================================")
    return passed == total


if __name__ == "__main__":
    sys.exit(0 if test_rag_suite() else 1)
