import { invoke } from "@tauri-apps/api/core";
import { chunkMarkdown } from "./chunk";
import { embed, vecToBytes, DEFAULT_EMBED_MODEL } from "./ai/embeddings";
import { SlideChunks, SlideDocs } from "./repos";
import { useSettings } from "../stores/settings";

export interface SlideImportProgress {
  file: string;
  step: "converting" | "embedding" | "storing" | "done";
  fileIndex: number;
  fileCount: number;
}

export interface SlideImportResult {
  documents: number;
  chunks: number;
  skipped: { file: string; reason: string }[];
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

async function convertToMarkdown(path: string): Promise<string> {
  return invoke<string>("convert_to_markdown", { path });
}

/**
 * Importiert Foliendateien in ein Modul: Text extrahieren (markitdown),
 * chunken, lokal einbetten und speichern. Fehlerhafte Dateien werden
 * übersprungen und gemeldet, statt den ganzen Import abzubrechen.
 */
export async function importSlides(
  moduleId: number,
  paths: string[],
  onProgress?: (p: SlideImportProgress) => void,
): Promise<SlideImportResult> {
  const settings = useSettings.getState();
  const baseUrl = settings.get("ollama_base_url", "http://localhost:11434");
  const model = settings.get("embed_model", DEFAULT_EMBED_MODEL);

  let documents = 0;
  let chunkTotal = 0;
  const skipped: { file: string; reason: string }[] = [];

  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    const file = baseName(path);
    const progress = (step: SlideImportProgress["step"]) =>
      onProgress?.({ file, step, fileIndex: i, fileCount: paths.length });

    try {
      progress("converting");
      const markdown = await convertToMarkdown(path);
      const chunks = chunkMarkdown(markdown);
      if (chunks.length === 0) {
        skipped.push({ file, reason: "kein Text gefunden" });
        continue;
      }

      progress("embedding");
      const vectors = await embed(
        chunks.map((c) => c.content),
        { baseUrl, model },
      );

      progress("storing");
      const docId = await SlideDocs.create({
        module_id: moduleId,
        filename: file,
        source_path: path,
        chunk_count: chunks.length,
      });
      for (let j = 0; j < chunks.length; j++) {
        const vec = vectors[j];
        await SlideChunks.create({
          document_id: docId,
          module_id: moduleId,
          ord: j,
          content: chunks[j].content,
          token_est: chunks[j].tokenEst,
          embedding: vec ? Array.from(vecToBytes(vec)) : null,
        });
      }
      documents++;
      chunkTotal += chunks.length;
      progress("done");
    } catch (e) {
      skipped.push({ file, reason: String(e) });
    }
  }

  return { documents, chunks: chunkTotal, skipped };
}
