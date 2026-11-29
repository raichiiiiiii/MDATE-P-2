BEGIN;

-- Idempotently seed submodule_library from the newest canonical submodule per
-- exact (exercise_type, name) group without creating retroactive draft links.
WITH ranked_submodules AS (
  SELECT
    s.id AS source_submodule_id,
    s.slug,
    s.exercise_type,
    s.game_mode,
    s.name,
    s.instructions,
    s.icon_name,
    ROW_NUMBER() OVER (
      PARTITION BY s.exercise_type, s.name::text
      ORDER BY (mv.status = 'published') DESC, mv.published_at DESC NULLS LAST, s.created_at DESC
    ) AS rn
  FROM submodules s
  JOIN module_versions mv ON mv.id = s.module_version_id
),
canonical_submodules AS (
  SELECT
    source_submodule_id,
    regexp_replace(lower(slug), '[^a-z0-9-]+', '-', 'g') || '-' || substr(md5(source_submodule_id::text), 1, 6) AS library_slug,
    exercise_type,
    game_mode,
    name,
    instructions,
    icon_name
  FROM ranked_submodules
  WHERE rn = 1
),
inserted_library AS (
  INSERT INTO submodule_library (
    slug,
    exercise_type,
    game_mode,
    name,
    instructions,
    icon_name,
    default_reward_pool
  )
  SELECT
    library_slug,
    exercise_type,
    game_mode,
    name,
    instructions,
    icon_name,
    0
  FROM canonical_submodules
  ON CONFLICT (slug) DO NOTHING
  RETURNING id, slug
),
resolved_library AS (
  SELECT
    cs.source_submodule_id,
    sl.id AS library_id
  FROM canonical_submodules cs
  JOIN submodule_library sl ON sl.slug = cs.library_slug
),
inserted_qsets AS (
  INSERT INTO submodule_library_q_sets (
    id,
    library_id,
    title,
    difficulty_index,
    position,
    default_reward_coins
  )
  SELECT
    qs.id,
    rl.library_id,
    qs.title,
    qs.difficulty_index,
    qs.position,
    0
  FROM resolved_library rl
  JOIN q_sets qs ON qs.submodule_id = rl.source_submodule_id
  ON CONFLICT (library_id, position) DO NOTHING
  RETURNING id
)
INSERT INTO submodule_library_questions (
  qset_id,
  position,
  content,
  reward_coins,
  is_active
)
SELECT
  slq.id,
  q.position,
  q.content,
  0,
  q.is_active
FROM submodule_library_q_sets slq
JOIN questions q ON q.q_set_id = slq.id
ON CONFLICT (qset_id, position) DO NOTHING;

COMMIT;
