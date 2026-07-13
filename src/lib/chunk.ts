export interface Chunk {
  content: string;
  tokenEst: number;
}

/** Grobe Token-Schätzung (~4 Zeichen/Token) – reicht für Chunk-Größen. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Zerlegt Markdown in überlappende Chunks für die Vektorsuche. Es wird primär
 * an Absätzen/Überschriften getrennt; zu lange Absätze werden hart geteilt,
 * zwischen den Chunks liegt eine kleine Überlappung für den Kontext.
 */
export function chunkMarkdown(
  markdown: string,
  opts: { maxTokens?: number; overlapTokens?: number } = {},
): Chunk[] {
  const maxTokens = opts.maxTokens ?? 800;
  const overlapTokens = opts.overlapTokens ?? 100;
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;

  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  // In Blöcke nach Leerzeilen zerlegen; überlange Blöcke hart nachteilen.
  const rawBlocks = normalized.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const blocks: string[] = [];
  for (const b of rawBlocks) {
    if (b.length <= maxChars) {
      blocks.push(b);
    } else {
      for (let i = 0; i < b.length; i += maxChars) {
        blocks.push(b.slice(i, i + maxChars));
      }
    }
  }

  const chunks: Chunk[] = [];
  let buf = "";
  const flush = () => {
    const content = buf.trim();
    if (content) chunks.push({ content, tokenEst: estimateTokens(content) });
    buf = "";
  };

  for (const block of blocks) {
    if (buf && (buf.length + 2 + block.length) > maxChars) {
      flush();
      // Überlappung: Ende des vorigen Chunks als Kontext voranstellen
      if (overlapChars > 0 && chunks.length > 0) {
        const prev = chunks[chunks.length - 1].content;
        buf = prev.slice(Math.max(0, prev.length - overlapChars)) + "\n\n";
      }
    }
    buf += (buf ? "\n\n" : "") + block;
  }
  flush();

  return chunks;
}
