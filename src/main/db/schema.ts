// Index i upgrades the database from user_version i to i + 1. Append only.
export const migrations: string[] = [
  `
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT,
    description TEXT,
    active_character_ids TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE chapters (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('volume', 'chapter', 'scene')),
    title TEXT NOT NULL,
    summary TEXT,
    order_index INTEGER NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_chapters_tree ON chapters(project_id, parent_id, order_index);

  CREATE TABLE script_lines (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('dialogue', 'stage', 'choice', 'jump')),
    character_id TEXT,
    emotion_label TEXT,
    content TEXT NOT NULL DEFAULT '',
    stage_tag TEXT,
    options_json TEXT,
    jump_target_chapter_id TEXT,
    jump_note TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_script_lines_chapter ON script_lines(chapter_id, order_index);

  CREATE TABLE chapter_snapshots (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason IN ('auto', 'manual', 'before_restore')),
    word_count INTEGER NOT NULL,
    lines_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_snapshots_chapter ON chapter_snapshots(chapter_id, created_at);
  `,
  `
  CREATE TABLE characters (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    first_person TEXT,
    speech_style TEXT,
    profile TEXT,
    color TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_characters_project ON characters(project_id, order_index);
  `,
  `
  ALTER TABLE characters ADD COLUMN avatar TEXT;
  ALTER TABLE script_lines ADD COLUMN monologue INTEGER NOT NULL DEFAULT 0;
  `,
  `
  CREATE TABLE outlines (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
    content TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  `
]
