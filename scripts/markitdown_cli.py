#!/usr/bin/env python3
"""Schlanker CLI-Wrapper um Microsoft markitdown.

Nimmt einen Dateipfad (PDF/PPTX/…) und schreibt den extrahierten Markdown-Text
nach stdout. Wird als gebündelter Tauri-Sidecar ausgeführt.
"""
import sys


def main() -> int:
    if len(sys.argv) < 2:
        sys.stderr.write("usage: markitdown <path>\n")
        return 2
    try:
        from markitdown import MarkItDown
    except Exception as exc:  # pragma: no cover
        sys.stderr.write(f"markitdown import failed: {exc}\n")
        return 3
    try:
        result = MarkItDown().convert(sys.argv[1])
    except Exception as exc:
        sys.stderr.write(f"conversion failed: {exc}\n")
        return 1
    sys.stdout.write(result.text_content or "")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
