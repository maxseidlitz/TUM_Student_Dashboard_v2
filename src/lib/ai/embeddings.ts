import { invoke } from "@tauri-apps/api/core";
import { ensureOllamaRunning } from "./providers";

export const DEFAULT_EMBED_MODEL = "all-minilm:l6-v2";

/**
 * Erzeugt Embeddings über die lokale Ollama-Instanz. Folieninhalte bleiben so
 * immer auf dem Gerät – unabhängig vom gewählten Chat-Anbieter. Ollama wird bei
 * Bedarf automatisch gestartet.
 */
export async function embed(
  texts: string[],
  opts: { baseUrl: string; model: string },
): Promise<Float32Array[]> {
  if (texts.length === 0) return [];
  await ensureOllamaRunning(opts.baseUrl);
  const raw = await invoke<number[][]>("embed_texts", {
    baseUrl: opts.baseUrl,
    model: opts.model,
    texts,
  });
  return raw.map((v) => Float32Array.from(v));
}

/** Cosinus-Ähnlichkeit zweier gleich langer Vektoren (0 bei Nullvektor). */
export function cosine(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Float32-Vektor → kompakte Bytes für die Speicherung als SQLite-BLOB. */
export function vecToBytes(v: Float32Array): Uint8Array {
  return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
}

/**
 * SQLite-BLOB → Float32Array. tauri-plugin-sql liefert BLOBs als number[]
 * (Byte-Array); daraus rekonstruieren wir den Vektor.
 */
export function bytesToVec(bytes: number[] | Uint8Array): Float32Array {
  const u8 = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  // Auf 4-Byte-Grenze ausgerichtet kopieren, um Alignment-Probleme zu vermeiden
  const copy = new Uint8Array(u8.length);
  copy.set(u8);
  return new Float32Array(copy.buffer, 0, Math.floor(copy.byteLength / 4));
}
