CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS nexus_knowledge_chunks (
    id BIGSERIAL PRIMARY KEY,
    chunk_id VARCHAR(50) UNIQUE NOT NULL,
    carrera VARCHAR(100) DEFAULT 'Ingeniería Agroindustrial',
    fuente VARCHAR(255) NOT NULL,
    tipo_documento VARCHAR(100) NOT NULL,
    seccion VARCHAR(255),
    identificador_normativo VARCHAR(100),
    titulo VARCHAR(255) NOT NULL,
    contenido TEXT NOT NULL,
    palabras_clave TEXT[],
    tokens_estimados INT,
    embedding vector(768),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nexus_chunks_embedding
ON nexus_knowledge_chunks 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

CREATE OR REPLACE FUNCTION match_nexus_chunks (
    query_embedding vector(768),
    match_threshold float DEFAULT 0.50,
    match_count int DEFAULT 5
)
RETURNS TABLE (
    id BIGINT,
    chunk_id VARCHAR(50),
    carrera VARCHAR(100),
    fuente VARCHAR(255),
    tipo_documento VARCHAR(100),
    seccion VARCHAR(255),
    identificador_normativo VARCHAR(100),
    titulo VARCHAR(255),
    contenido TEXT,
    palabras_clave TEXT[],
    similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id,
        c.chunk_id,
        c.carrera,
        c.fuente,
        c.tipo_documento,
        c.seccion,
        c.identificador_normativo,
        c.titulo,
        c.contenido,
        c.palabras_clave,
        1 - (c.embedding <=> query_embedding) AS similarity
    FROM nexus_knowledge_chunks c
    WHERE 1 - (c.embedding <=> query_embedding) >= match_threshold
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;
