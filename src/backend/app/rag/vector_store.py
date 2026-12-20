import os
import logging
import numpy as np
from typing import List, Dict, Any

logger = logging.getLogger("nexus.vector_store")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(levelname)s] [%(name)s] %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)


class VectorStore:
    def __init__(self, supabase_url: str = None, supabase_key: str = None):
        self.url = (supabase_url or os.getenv("SUPABASE_URL", "")).strip()
        self.key = (
            supabase_key
            or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
            or os.getenv("SUPABASE_KEY", "")
        ).strip()
        self.supabase = None
        self.memory_store: List[Dict[str, Any]] = []

        if self.url and self.key:
            try:
                from supabase import create_client
                self.supabase = create_client(self.url, self.key)
                logger.info("Conectado exitosamente al servicio Supabase (pgvector).")
            except Exception as e:
                logger.warning(f"No se pudo inicializar cliente Supabase: {e}. Modo memoria activado.")
                self.supabase = None

    def is_connected_to_cloud(self) -> bool:
        return self.supabase is not None

    def upsert_chunks(self, records: List[Dict[str, Any]]) -> int:
        cloud_inserted = None
        if self.supabase:
            try:
                data = [{
                    "chunk_id": r["chunk_id"],
                    "carrera": r.get("carrera", "Ingeniería Agroindustrial"),
                    "fuente": r["fuente"],
                    "tipo_documento": r["tipo_documento"],
                    "seccion": r.get("seccion", ""),
                    "identificador_normativo": r.get("identificador_normativo", ""),
                    "titulo": r["titulo"],
                    "contenido": r["contenido"],
                    "palabras_clave": r.get("palabras_clave", []),
                    "tokens_estimados": int(r.get("tokens_estimados", 0)),
                    "embedding": r["embedding"],
                } for r in records]
                res = self.supabase.table("nexus_knowledge_chunks").upsert(data, on_conflict="chunk_id").execute()
                logger.info(f"Upsert exitoso en Supabase: {len(records)} chunks indexados.")
                cloud_inserted = len(res.data) if res.data else len(records)
            except Exception as e:
                logger.warning(f"Error persistiendo chunks en Supabase pgvector ({e}). Fallback a memoria local.")

        # Mantener siempre caché en memoria sincronizada para fallback y consultas offline rápidas
        existing_ids = {item["chunk_id"] for item in self.memory_store}
        for r in records:
            if r["chunk_id"] in existing_ids:
                self.memory_store = [x if x["chunk_id"] != r["chunk_id"] else r for x in self.memory_store]
            else:
                self.memory_store.append(r)
                existing_ids.add(r["chunk_id"])

        return cloud_inserted if cloud_inserted is not None else len(records)

    def search(self, query_vector: List[float], threshold: float = 0.50, limit: int = 4) -> List[Dict[str, Any]]:
        if self.supabase:
            try:
                params = {
                    "query_embedding": query_vector,
                    "match_threshold": threshold,
                    "match_count": limit,
                }
                res = self.supabase.rpc("match_nexus_chunks", params).execute()
                if res.data:
                    return res.data
            except Exception as e:
                logger.warning(f"Error consultando RPC match_nexus_chunks en Supabase: {e}. Usando memoria local.")

        if not self.memory_store:
            return []

        q_vec = np.array(query_vector, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return []

        results = []
        for item in self.memory_store:
            emb = item.get("embedding")
            if not emb:
                continue
            d_vec = np.array(emb, dtype=np.float32)
            d_norm = np.linalg.norm(d_vec)
            if d_norm == 0:
                continue
            sim = float(np.dot(q_vec, d_vec) / (q_norm * d_norm))
            if sim >= threshold:
                item_copy = dict(item)
                item_copy["similarity"] = round(sim, 4)
                results.append(item_copy)

        results.sort(key=lambda x: x["similarity"], reverse=True)
        return results[:limit]

    def list_chunks(self, limit: int = 200) -> List[Dict[str, Any]]:
        """Lista los chunks indexados (sin el vector embedding) desde Supabase o memoria local (HU14)."""
        if self.supabase:
            try:
                res = (
                    self.supabase.table("nexus_knowledge_chunks")
                    .select(
                        "chunk_id,carrera,fuente,tipo_documento,seccion,"
                        "identificador_normativo,titulo,contenido,palabras_clave,"
                        "tokens_estimados,created_at"
                    )
                    .order("chunk_id")
                    .limit(limit)
                    .execute()
                )
                if res.data:
                    return res.data
            except Exception as e:
                logger.warning(f"Error listando chunks en Supabase: {e}. Usando memoria local.")

        output = []
        for item in self.memory_store[:limit]:
            clean = {k: v for k, v in item.items() if k != "embedding"}
            output.append(clean)
        return output

    def get_sources_summary(self) -> List[Dict[str, Any]]:
        """Agrupa los chunks activos por fuente documental normativa (HU14)."""
        chunks = self.list_chunks(limit=500)
        grouped: Dict[str, Dict[str, Any]] = {}
        for ch in chunks:
            fuente = ch.get("fuente", "Fuente Normativa UNS")
            entry = grouped.setdefault(
                fuente,
                {
                    "fuente": fuente,
                    "tipo_documento": ch.get("tipo_documento", "Normativa"),
                    "carrera": ch.get("carrera", "Ingeniería Agroindustrial"),
                    "chunks_count": 0,
                    "count": 0,
                    "tokens_totales": 0,
                    "identificadores": [],
                },
            )
            entry["chunks_count"] += 1
            entry["count"] += 1
            entry["tokens_totales"] += int(ch.get("tokens_estimados") or 0)
            id_norm = (ch.get("identificador_normativo") or "").strip()
            if id_norm and id_norm not in entry["identificadores"] and len(entry["identificadores"]) < 12:
                entry["identificadores"].append(id_norm)

        summary = list(grouped.values())
        summary.sort(key=lambda x: x["chunks_count"], reverse=True)
        return summary

    def count(self) -> int:
        if self.supabase:
            try:
                res = self.supabase.table("nexus_knowledge_chunks").select("id", count="exact").execute()
                if res.count is not None and res.count > 0:
                    return res.count
            except Exception as e:
                logger.warning(f"Error obteniendo count en Supabase: {e}. Usando conteo de memoria.")
        return len(self.memory_store)
