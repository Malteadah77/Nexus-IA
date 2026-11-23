import os
import re
import hashlib
import unicodedata
import numpy as np
from typing import List

STOP_WORDS = {
    "de", "la", "el", "los", "las", "un", "una", "unos", "unas", "y", "o", "en", "a",
    "para", "por", "con", "sin", "sobre", "del", "al", "que", "es", "son", "se", "su",
    "sus", "como", "mi", "mis", "tu", "tus"
}

CLOUD_EMBEDDING_MODELS = ["gemini-embedding-001", "gemini-embedding-2", "text-embedding-004"]


def normalize_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    cleaned = "".join(c for c in nfkd if not unicodedata.combining(c)).lower()
    return cleaned


class EmbeddingsService:
    def __init__(self, api_key: str = None, dimension: int = 768):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "").strip()
        self.dimension = dimension
        self.client = None
        self.active_model: str = "local-hash-nfkd"

        if self.api_key:
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
                self.active_model = CLOUD_EMBEDDING_MODELS[0]
            except Exception:
                self.client = None

    def is_cloud_model(self) -> bool:
        return self.client is not None

    def embed_text(self, text: str) -> List[float]:
        if self.client:
            for model_name in CLOUD_EMBEDDING_MODELS:
                try:
                    resp = self.client.models.embed_content(
                        model=model_name,
                        contents=text,
                        config={"output_dimensionality": self.dimension}
                    )
                    if hasattr(resp, "embeddings") and resp.embeddings:
                        vec = resp.embeddings[0].values
                    elif hasattr(resp, "embedding") and resp.embedding:
                        vec = resp.embedding.values
                    else:
                        continue

                    self.active_model = model_name
                    if len(vec) == self.dimension:
                        return vec
                    if len(vec) > self.dimension:
                        return vec[:self.dimension]
                    return vec + [0.0] * (self.dimension - len(vec))
                except Exception:
                    continue
        self.active_model = "local-hash-nfkd"
        return self._local_fallback_embed(text)

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        if self.client and texts:
            for model_name in CLOUD_EMBEDDING_MODELS:
                try:
                    resp = self.client.models.embed_content(
                        model=model_name,
                        contents=texts,
                        config={"output_dimensionality": self.dimension}
                    )
                    if hasattr(resp, "embeddings") and resp.embeddings:
                        self.active_model = model_name
                        out = []
                        for emb in resp.embeddings:
                            vec = emb.values
                            if len(vec) > self.dimension:
                                out.append(vec[:self.dimension])
                            elif len(vec) < self.dimension:
                                out.append(vec + [0.0] * (self.dimension - len(vec)))
                            else:
                                out.append(vec)
                        return out
                except Exception:
                    continue
        return [self.embed_text(t) for t in texts]

    def _local_fallback_embed(self, text: str) -> List[float]:
        norm = normalize_text(text)
        raw_words = re.findall(r"[a-z0-9]+", norm)
        words = [w for w in raw_words if w not in STOP_WORDS and len(w) > 2]

        vec = np.zeros(self.dimension, dtype=np.float32)
        if not words:
            return vec.tolist()

        for word in words:
            stem = word[:5]
            h = int(hashlib.sha256(stem.encode("utf-8")).hexdigest(), 16)
            vec[h % self.dimension] += 3.0

            h_full = int(hashlib.md5(word.encode("utf-8")).hexdigest(), 16)
            vec[h_full % self.dimension] += 1.5

        for i in range(len(words) - 1):
            bigram = f"{words[i][:4]}_{words[i+1][:4]}"
            h_bg = int(hashlib.sha256(bigram.encode("utf-8")).hexdigest(), 16)
            vec[h_bg % self.dimension] += 3.0

        norm_val = np.linalg.norm(vec)
        if norm_val > 0:
            vec = vec / norm_val
        return vec.tolist()
