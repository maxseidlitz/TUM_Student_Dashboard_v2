import { bytesToVec, cosine, embed, DEFAULT_EMBED_MODEL } from "./embeddings";
import { SlideChunks } from "../repos";
import { useSettings } from "../../stores/settings";
import type { Module } from "../types";

export interface RetrievedChunk {
  content: string;
  moduleName: string | null;
  score: number;
}

/**
 * Sucht die relevantesten Folien-Ausschnitte zur Frage (lokale Cosinus-Suche).
 * Wenn die Frage klar ein Modul referenziert, wird bevorzugt darin gesucht.
 * Gibt bei fehlenden Folien oder nicht erreichbaren Embeddings [] zurück.
 */
export async function retrieveRelevant(
  query: string,
  modules: Module[],
  opts: { k?: number; minScore?: number } = {},
): Promise<RetrievedChunk[]> {
  const k = opts.k ?? 5;
  const minScore = opts.minScore ?? 0.25;

  // Referenziertes Modul erkennen (Name oder Code kommt in der Frage vor)
  const q = query.toLowerCase();
  const referenced = modules.find(
    (m) =>
      (m.name && q.includes(m.name.toLowerCase())) ||
      (m.code && q.includes(m.code.toLowerCase())),
  );

  let rows = await SlideChunks.withEmbeddings(referenced?.id ?? null);
  // Ohne Treffer im referenzierten Modul über alle Folien suchen
  if (rows.length === 0 && referenced) rows = await SlideChunks.withEmbeddings(null);
  if (rows.length === 0) return [];

  const settings = useSettings.getState();
  const baseUrl = settings.get("ollama_base_url", "http://localhost:11434");
  const model = settings.get("embed_model", DEFAULT_EMBED_MODEL);

  const [queryVec] = await embed([query], { baseUrl, model });
  if (!queryVec) return [];

  const moduleName = (id: number | null) =>
    modules.find((m) => m.id === id)?.name ?? null;

  return rows
    .filter((r) => r.embedding)
    .map((r) => ({
      content: r.content,
      moduleName: moduleName(r.module_id),
      score: cosine(queryVec, bytesToVec(r.embedding as number[])),
    }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Formatiert die Ausschnitte als Kontextblock für den Systemprompt. */
export function formatRetrieved(chunks: RetrievedChunk[]): string | null {
  if (chunks.length === 0) return null;
  return chunks
    .map((c, i) => {
      const src = c.moduleName ? ` [${c.moduleName}]` : "";
      return `(${i + 1})${src} ${c.content}`;
    })
    .join("\n\n");
}
