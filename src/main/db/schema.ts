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
  `,
  `
  ALTER TABLE chapters ADD COLUMN ending_type TEXT
    CHECK (ending_type IN ('good', 'normal', 'bad', 'true'));
  ALTER TABLE chapters ADD COLUMN ending_name TEXT;
  ALTER TABLE chapters ADD COLUMN route_name TEXT;

  CREATE TABLE variables (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('bool', 'number')),
    default_value REAL NOT NULL DEFAULT 0,
    description TEXT,
    order_index INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    UNIQUE (project_id, name)
  );
  CREATE INDEX idx_variables_project ON variables(project_id, order_index);

  -- SQLite cannot change a CHECK constraint in place; rebuild script_lines to allow 'set' lines.
  CREATE TABLE script_lines_v5 (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('dialogue', 'stage', 'choice', 'jump', 'set')),
    character_id TEXT,
    monologue INTEGER NOT NULL DEFAULT 0,
    emotion_label TEXT,
    content TEXT NOT NULL DEFAULT '',
    stage_tag TEXT,
    options_json TEXT,
    jump_target_chapter_id TEXT,
    jump_note TEXT,
    conditions_json TEXT,
    effects_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  INSERT INTO script_lines_v5 (id, chapter_id, order_index, type, character_id, monologue,
    emotion_label, content, stage_tag, options_json, jump_target_chapter_id, jump_note,
    created_at, updated_at, version)
  SELECT id, chapter_id, order_index, type, character_id, monologue,
    emotion_label, content, stage_tag, options_json, jump_target_chapter_id, jump_note,
    created_at, updated_at, version
  FROM script_lines;
  DROP TABLE script_lines;
  ALTER TABLE script_lines_v5 RENAME TO script_lines;
  CREATE INDEX idx_script_lines_chapter ON script_lines(chapter_id, order_index);
  `,
  `
  -- Volumes and chapters are one level now. A volume without chapters becomes a chapter; one that
  -- holds chapters dissolves and they take its place, carrying its name in their title.
  UPDATE chapters SET kind = 'chapter'
  WHERE kind = 'volume'
    AND NOT EXISTS (SELECT 1 FROM chapters c WHERE c.parent_id = chapters.id AND c.kind = 'chapter');

  UPDATE chapters
  SET parent_id = (SELECT parent_id FROM chapters v WHERE v.id = chapters.parent_id),
      order_index = (SELECT order_index FROM chapters v WHERE v.id = chapters.parent_id) * 1000000 + order_index,
      title = CASE chapters.kind
        WHEN 'chapter' THEN substr((SELECT title FROM chapters v WHERE v.id = chapters.parent_id) || ' · ' || title, 1, 200)
        ELSE title
      END
  WHERE parent_id IN (SELECT id FROM chapters WHERE kind = 'volume');

  DELETE FROM chapters
  WHERE kind = 'volume' AND NOT EXISTS (SELECT 1 FROM chapters c WHERE c.parent_id = chapters.id);

  -- Compacts the indices; the multiplied ones keep a hoisted node in its volume's place.
  UPDATE chapters SET order_index = r.rank FROM (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY project_id, parent_id
             ORDER BY CASE WHEN order_index < 1000000 THEN order_index * 1000000 ELSE order_index END, id
           ) - 1 AS rank
    FROM chapters
  ) AS r
  WHERE chapters.id = r.id;
  `,
  `
  ALTER TABLE chapters ADD COLUMN notes TEXT NOT NULL DEFAULT '';
  ALTER TABLE chapters ADD COLUMN purpose TEXT NOT NULL DEFAULT '';
  ALTER TABLE chapters ADD COLUMN status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'drafting', 'revision', 'completed', 'archived'));
  ALTER TABLE chapters ADD COLUMN target_words INTEGER;
  ALTER TABLE chapters ADD COLUMN story_time TEXT NOT NULL DEFAULT '';

  ALTER TABLE projects ADD COLUMN target_words INTEGER;
  ALTER TABLE projects ADD COLUMN daily_goal INTEGER;

  CREATE TABLE terms (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    aliases TEXT NOT NULL DEFAULT '[]',
    preferred_form TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    UNIQUE (project_id, name)
  );
  CREATE INDEX idx_terms_project ON terms(project_id, category, name);

  CREATE TABLE plot_threads (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open'
      CHECK (status IN ('open', 'planned', 'resolved', 'abandoned')),
    first_chapter_id TEXT,
    planned_chapter_id TEXT,
    resolved_chapter_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    character_ids TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_plot_threads_project ON plot_threads(project_id, status);

  -- The three singular chapter references above are mirrored here, so one query lists
  -- every thread touching a scene; deleting a scene drops its rows.
  CREATE TABLE plot_thread_chapters (
    id TEXT PRIMARY KEY,
    plot_thread_id TEXT NOT NULL REFERENCES plot_threads(id) ON DELETE CASCADE,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    relation TEXT NOT NULL CHECK (relation IN
      ('first_appearance', 'planned_resolution', 'actual_resolution', 'related')),
    created_at INTEGER NOT NULL,
    UNIQUE(plot_thread_id, chapter_id, relation)
  );
  CREATE INDEX idx_plot_thread_chapters_chapter ON plot_thread_chapters(chapter_id);

  CREATE TABLE writing_daily_stats (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    words INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    UNIQUE(project_id, date)
  );
  CREATE INDEX idx_writing_daily_stats_project ON writing_daily_stats(project_id, date);
  `,
  `
  -- line_id has no foreign key on purpose: a note outlives its line, so it can be attached again.
  CREATE TABLE annotations (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    line_id TEXT,
    quote TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
    link_chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_annotations_project ON annotations(project_id, status);
  CREATE INDEX idx_annotations_chapter ON annotations(chapter_id, created_at);
  `,
  `
  ALTER TABLE script_lines ADD COLUMN narration INTEGER NOT NULL DEFAULT 0;
  -- Before narration was separate from "no speaker", a speakerless dialogue line was narration.
  UPDATE script_lines SET narration = 1 WHERE type = 'dialogue' AND character_id IS NULL;
  `,
  `
  CREATE TABLE snippets (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    lines_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_snippets_project ON snippets(project_id, category, name);
  `,
  `
  CREATE TABLE script_branches (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_script_branches_project ON script_branches(project_id, updated_at);

  -- chapter_id follows the shared scene tree: deleting a scene drops its branch copies.
  CREATE TABLE script_branch_scenes (
    id TEXT PRIMARY KEY,
    branch_id TEXT NOT NULL REFERENCES script_branches(id) ON DELETE CASCADE,
    chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    base_lines_json TEXT NOT NULL,
    lines_json TEXT NOT NULL,
    base_updated_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE UNIQUE INDEX idx_branch_scene_unique
  ON script_branch_scenes(branch_id, chapter_id);
  `,
  `
  CREATE TABLE ai_providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    protocol TEXT NOT NULL CHECK (protocol IN ('openai-compatible', 'openai', 'anthropic', 'custom')),
    base_url TEXT NOT NULL,
    credential_id TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_error TEXT,
    last_tested_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE ai_models (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('remote', 'manual')),
    capabilities TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    UNIQUE(provider_id, model_id)
  );
  CREATE INDEX idx_ai_models_provider ON ai_models(provider_id, enabled);

  CREATE TABLE ai_feature_configs (
    id TEXT PRIMARY KEY,
    feature_key TEXT NOT NULL UNIQUE,
    provider_id TEXT REFERENCES ai_providers(id) ON DELETE SET NULL,
    model_id TEXT,
    parameters TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE ai_conversations (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    context_config TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_ai_conversations_project ON ai_conversations(project_id, updated_at);

  CREATE TABLE ai_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant')),
    content TEXT NOT NULL,
    metadata TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_ai_messages_conversation ON ai_messages(conversation_id, created_at);

  CREATE TABLE ai_results (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_type TEXT NOT NULL,
    target_id TEXT,
    original_content TEXT,
    generated_content TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected', 'saved-as-draft')),
    metadata TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_ai_results_project ON ai_results(project_id, created_at);
  `,
  `
  CREATE TABLE cloud_projects (
    cloud_id TEXT PRIMARY KEY,
    local_id TEXT,
    revision INTEGER NOT NULL DEFAULT 0,
    hash TEXT NOT NULL DEFAULT '',
    synced_at INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_cloud_projects_local ON cloud_projects(local_id);
  `,
  `
  -- A link goes from one glossary entry to another entry or to a character.
  CREATE TABLE term_links (
    id TEXT PRIMARY KEY,
    term_id TEXT NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
    related_term_id TEXT REFERENCES terms(id) ON DELETE CASCADE,
    character_id TEXT REFERENCES characters(id) ON DELETE CASCADE,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    CHECK ((related_term_id IS NOT NULL) + (character_id IS NOT NULL) = 1),
    CHECK (related_term_id IS NULL OR related_term_id <> term_id)
  );
  -- UNIQUE treats NULLs as distinct, so the target columns are folded to '' here.
  CREATE UNIQUE INDEX idx_term_links_unique
    ON term_links(term_id, COALESCE(related_term_id, ''), COALESCE(character_id, ''));
  CREATE INDEX idx_term_links_related ON term_links(related_term_id);
  CREATE INDEX idx_term_links_character ON term_links(character_id);
  `,
  `
  -- A local project shared with a team. The server copy is the source of truth; the row
  -- tracks which revision this copy is based on, like cloud_projects does for personal sync.
  CREATE TABLE team_projects (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL,
    server_url TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0,
    hash TEXT NOT NULL DEFAULT '',
    synced_at INTEGER NOT NULL DEFAULT 0,
    removed INTEGER NOT NULL DEFAULT 0,
    writable INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_team_projects_workspace ON team_projects(workspace_id);
  `,
  `
  -- Who wrote a line note, for projects shared with a team. created_by is the account id on
  -- the server the project was shared through; the name is a snapshot, so the note stays
  -- attributed offline and in exported files.
  ALTER TABLE annotations ADD COLUMN created_by INTEGER;
  ALTER TABLE annotations ADD COLUMN created_by_name TEXT NOT NULL DEFAULT '';
  `
]
