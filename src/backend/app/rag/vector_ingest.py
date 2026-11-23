import os
import json
from dotenv import load_dotenv
from app.paths import CORPUS_JSON, SEED_SQL_PATH, ENV_FILE
from app.rag.embeddings_service import EmbeddingsService
from app.rag.vector_store import VectorStore

load_dotenv(ENV_FILE)


def run_ingestion(
    source_json_path: str = None,
    output_sql_path: str = None,
    vector_store: VectorStore = None,
    embedder: EmbeddingsService = None,
):
    source_path = str(source_json_path or CORPUS_JSON)
    sql_path = str(output_sql_path or SEED_SQL_PATH)

    if not os.path.exists(source_path):
        raise FileNotFoundError(f"No se encontró el archivo de corpus: {source_path}")

    with open(source_path, "r", encoding="utf-8") as f:
        raw_chunks = json.load(f)

    print(f"Cargando {len(raw_chunks)} chunks desde {source_path}...")
    embedder = embedder or EmbeddingsService()
    vector_store = vector_store or VectorStore()

    processed_chunks = []
    sql_lines = [
        "-- NEXUS IA: SEMILLA DE CHUNKS CON EMBEDDINGS (FASE 2)",
        "-- Generado automáticamente para Supabase pgvector",
        "INSERT INTO nexus_knowledge_chunks (",
        "    chunk_id, carrera, fuente, tipo_documento, seccion,",
        "    identificador_normativo, titulo, contenido, palabras_clave,",
        "    tokens_estimados, embedding",
        ") VALUES",
    ]
    sql_value_entries = []

    contents_to_embed = [
        f"{chunk.get('titulo', '')}\n{chunk.get('contenido', '')}\n{' '.join(chunk.get('palabras_clave', []))}"
        for chunk in raw_chunks
    ]
    all_vectors = embedder.embed_batch(contents_to_embed)

    def esc(val):
        if val is None:
            return "NULL"
        return "'" + str(val).replace("'", "''") + "'"

    for chunk, vec in zip(raw_chunks, all_vectors):
        chunk_record = dict(chunk)
        chunk_record["embedding"] = vec
        processed_chunks.append(chunk_record)

        kw_array = "ARRAY[" + ", ".join([esc(k) for k in chunk.get("palabras_clave", [])]) + "]::TEXT[]"
        vec_str = "'[" + ",".join([f"{v:.6f}" for v in vec]) + "]'::vector(768)"

        entry = (
            f"(\n"
            f"    {esc(chunk.get('chunk_id'))},\n"
            f"    {esc(chunk.get('carrera', 'Ingeniería Agroindustrial'))},\n"
            f"    {esc(chunk.get('fuente'))},\n"
            f"    {esc(chunk.get('tipo_documento'))},\n"
            f"    {esc(chunk.get('seccion'))},\n"
            f"    {esc(chunk.get('identificador_normativo'))},\n"
            f"    {esc(chunk.get('titulo'))},\n"
            f"    {esc(chunk.get('contenido'))},\n"
            f"    {kw_array},\n"
            f"    {int(chunk.get('tokens_estimados', 0))},\n"
            f"    {vec_str}\n"
            f")"
        )
        sql_value_entries.append(entry)

    sql_lines.append(",\n".join(sql_value_entries))
    sql_lines.append("ON CONFLICT (chunk_id) DO UPDATE SET")
    sql_lines.append("    contenido = EXCLUDED.contenido,")
    sql_lines.append("    palabras_clave = EXCLUDED.palabras_clave,")
    sql_lines.append("    embedding = EXCLUDED.embedding;")

    os.makedirs(os.path.dirname(sql_path), exist_ok=True)
    with open(sql_path, "w", encoding="utf-8") as f:
        f.write("\n".join(sql_lines))

    inserted_count = vector_store.upsert_chunks(processed_chunks)
    print("[OK] Ingesta completada:")
    print(f" -> Chunks procesados: {len(processed_chunks)}")
    print(f" -> Chunks insertados/almacenados: {inserted_count}")
    print(f" -> Script SQL autogenerado: {sql_path}")
    return processed_chunks


if __name__ == "__main__":
    run_ingestion()
