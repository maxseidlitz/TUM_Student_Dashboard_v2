export interface Module {
  id: number;
  name: string;
  code: string | null;
  color: string;
  link: string | null;
  notes: string | null;
}

export type EventKind = "lecture" | "exam" | "other";

export interface CalEvent {
  id: number;
  title: string;
  kind: EventKind;
  start: string; // lokale ISO-Zeit ohne Zone: YYYY-MM-DDTHH:mm:ss
  end: string;
  original_start: string | null;
  location: string | null;
  module_id: number | null;
  series_key: string | null;
  ics_uid: string | null;
  source: "manual" | "import";
  is_modified: number;
  notes: string | null;
}

export interface Exam {
  id: number;
  title: string;
  module_id: number | null;
  date: string; // lokale ISO-Zeit
  end_date: string | null;
  location: string | null;
  ects: number | null;
  grade: number | null;
  ics_uid: string | null;
  notes: string | null;
  created_at: string;
}

export type Priority = 1 | 2 | 3;

export interface Task {
  id: number;
  title: string;
  description: string | null;
  priority: Priority;
  due_date: string | null; // YYYY-MM-DD
  done: number;
  module_id: number | null;
  exam_id: number | null;
  source: string; // manual | chat | auto
  created_at: string;
  completed_at: string | null;
}

export interface StudySession {
  id: number;
  started_at: string;
  minutes: number;
  exam_id: number | null;
  task_id: number | null;
  note: string | null;
}

export interface Conversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMsg {
  id: number;
  conversation_id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface Resource {
  id: number;
  title: string;
  url: string;
  category: string | null;
}

export interface SlideDocument {
  id: number;
  module_id: number | null;
  filename: string;
  source_path: string | null;
  imported_at: string;
  chunk_count: number;
}

export interface SlideChunk {
  id: number;
  document_id: number;
  module_id: number | null;
  ord: number;
  content: string;
  token_est: number;
  embedding: number[] | null;
}
