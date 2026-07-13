import { describe, expect, it } from "vitest";
import { chunkMarkdown, estimateTokens } from "../lib/chunk";
import { cosine, vecToBytes, bytesToVec } from "../lib/ai/embeddings";

describe("chunkMarkdown", () => {
  it("liefert für leeren Text keine Chunks", () => {
    expect(chunkMarkdown("")).toEqual([]);
    expect(chunkMarkdown("   \n\n  ")).toEqual([]);
  });

  it("hält kurze Dokumente in einem Chunk", () => {
    const chunks = chunkMarkdown("# Titel\n\nEin kurzer Absatz.");
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toContain("Ein kurzer Absatz");
  });

  it("teilt lange Dokumente in mehrere Chunks mit Überlappung", () => {
    const para = "Satz ".repeat(200); // ~1000 Zeichen
    const md = [para, para, para].join("\n\n");
    const chunks = chunkMarkdown(md, { maxTokens: 100, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(1);
    // jeder Chunk grob innerhalb der Größenvorgabe (+ Überlappung)
    for (const c of chunks) {
      expect(c.content.length).toBeLessThanOrEqual(100 * 4 + 20 * 4 + 10);
      expect(c.tokenEst).toBe(estimateTokens(c.content));
    }
  });

  it("zerteilt einen einzelnen übergroßen Absatz hart", () => {
    const huge = "x".repeat(5000);
    const chunks = chunkMarkdown(huge, { maxTokens: 100, overlapTokens: 0 });
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe("cosine + BLOB-Serde", () => {
  it("liefert 1 für identische und 0 für orthogonale Vektoren", () => {
    const a = Float32Array.from([1, 0, 0]);
    const b = Float32Array.from([0, 1, 0]);
    expect(cosine(a, a)).toBeCloseTo(1, 5);
    expect(cosine(a, b)).toBeCloseTo(0, 5);
  });

  it("behandelt den Nullvektor sicher", () => {
    expect(cosine(Float32Array.from([0, 0]), Float32Array.from([1, 1]))).toBe(0);
  });

  it("überlebt den Round-Trip Vektor → Bytes → Vektor", () => {
    const v = Float32Array.from([0.1, -0.5, 0.9, 0.0, 0.33]);
    const bytes = Array.from(vecToBytes(v));
    const back = bytesToVec(bytes);
    expect(back.length).toBe(v.length);
    for (let i = 0; i < v.length; i++) {
      expect(back[i]).toBeCloseTo(v[i], 5);
    }
  });
});
