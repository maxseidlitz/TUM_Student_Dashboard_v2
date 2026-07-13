/**
 * Sehr kleiner Markdown-Renderer für Chat-Antworten
 * (Absätze, Listen, fett/kursiv, Code). Escaped zuerst alles HTML.
 */

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|\s)\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
}

function renderBlock(block: string): string {
  const lines = block.split("\n");

  // Überschriften werden schlicht fett dargestellt
  if (lines.length === 1 && /^#{1,6}\s+/.test(lines[0])) {
    return `<p><strong>${inline(lines[0].replace(/^#{1,6}\s+/, ""))}</strong></p>`;
  }

  const isUl = lines.every((l) => /^\s*[-*]\s+/.test(l));
  if (isUl) {
    return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`).join("")}</ul>`;
  }
  const isOl = lines.every((l) => /^\s*\d+[.)]\s+/.test(l));
  if (isOl) {
    return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
  }

  return `<p>${lines.map(inline).join("<br/>")}</p>`;
}

export function mdToHtml(src: string): string {
  const parts = src.split(/```(\w*)\n?/);
  // split-Ergebnis: [text, lang, code, text, lang, code, …]
  let html = "";
  for (let i = 0; i < parts.length; i += 3) {
    const text = parts[i] ?? "";
    html += text
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map(renderBlock)
      .join("");
    const code = parts[i + 2];
    if (code != null) {
      html += `<pre><code>${esc(code.replace(/\n$/, ""))}</code></pre>`;
    }
  }
  return html;
}
