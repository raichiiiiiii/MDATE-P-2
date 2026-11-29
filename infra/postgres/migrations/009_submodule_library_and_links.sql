BEGIN;

-- ── A. Reusable submodule templates ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS submodule_library (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                TEXT NOT NULL UNIQUE,
  exercise_type       TEXT NOT NULL
                      CHECK (exercise_type IN ('try_to_guess', 'tell_me_more', 'find_the_pair')),
  game_mode           VARCHAR(64) NOT NULL DEFAULT 'standard_qset'
                      CHECK (game_mode IN ('find_the_pair', 'challenge', 'story_telling', 'standard_qset')),
  name                JSONB NOT NULL CHECK (jsonb_typeof(name) = 'object'),
  instructions        JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(instructions) = 'object'),
  icon_name           TEXT NOT NULL,
  default_reward_pool INTEGER NOT NULL DEFAULT 0 CHECK (default_reward_pool >= 0),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (length(trim(slug)) > 0),
  CHECK (length(trim(icon_name)) > 0)
);

-- ── B. QSets owned by the library template (reusable) ───────────────────────
CREATE TABLE IF NOT EXISTS submodule_library_q_sets (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id           UUID NOT NULL REFERENCES submodule_library(id) ON DELETE CASCADE,
  title                JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(title) = 'object'),
  difficulty_index     INTEGER NOT NULL CHECK (difficulty_index >= 0),
  position             INTEGER NOT NULL CHECK (position >= 0),
  default_reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (default_reward_coins >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (library_id, position)
);

-- ── C. Library questions carried by template qsets ──────────────────────────
CREATE TABLE IF NOT EXISTS submodule_library_questions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qset_id      UUID NOT NULL REFERENCES submodule_library_q_sets(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL CHECK (position >= 0),
  content      JSONB NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (qset_id, position)
);

-- ── D. Composition: a draft module version links library templates ──────────
CREATE TABLE IF NOT EXISTS module_version_submodule_links (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_version_id UUID NOT NULL REFERENCES module_versions(id) ON DELETE CASCADE,
  library_id        UUID NOT NULL REFERENCES submodule_library(id),
  position          INTEGER NOT NULL CHECK (position >= 0),
  reward_override   INTEGER NULL CHECK (reward_override IS NULL OR reward_override >= 0),
  draft_q_sets      JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(draft_q_sets) = 'array'),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (module_version_id, position),
  UNIQUE (module_version_id, library_id)
);

CREATE INDEX IF NOT EXISTS idx_mvsl_module_version
  ON module_version_submodule_links(module_version_id);
CREATE INDEX IF NOT EXISTS idx_sl_exercise_type
  ON submodule_library(exercise_type) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_slq_library_position
  ON submodule_library_q_sets(library_id, position);

COMMIT;
