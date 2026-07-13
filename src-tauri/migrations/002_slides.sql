-- Folien-Dokumente pro Modul (aus PDF/PPTX per markitdown zu Text gewandelt).
CREATE TABLE IF NOT EXISTS slide_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id INTEGER REFERENCES modules(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  source_path TEXT,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  chunk_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_slide_documents_module ON slide_documents(module_id);

-- Einzelne Textabschnitte mit lokal erzeugtem Embedding (Float32-Vektor als BLOB).
CREATE TABLE IF NOT EXISTS slide_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL REFERENCES slide_documents(id) ON DELETE CASCADE,
  module_id INTEGER REFERENCES modules(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  content TEXT NOT NULL,
  token_est INTEGER NOT NULL DEFAULT 0,
  embedding BLOB
);
CREATE INDEX IF NOT EXISTS idx_slide_chunks_document ON slide_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_slide_chunks_module ON slide_chunks(module_id);
