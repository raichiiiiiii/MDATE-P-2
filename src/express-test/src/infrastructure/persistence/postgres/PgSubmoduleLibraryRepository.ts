import type { Pool, QueryResultRow } from "pg";
import {
  ComposerConflictError,
  ComposerNotFoundError,
  gameModeForExerciseType,
  type ComposerExerciseType,
  type CreateLibraryQSetInput,
  type CreateLibraryTemplateInput,
  type LibraryQSetSummary,
  type LibraryQuestionSpec,
  type SubmoduleLibraryDetails,
  type SubmoduleLibraryRepository,
  type SubmoduleLibrarySummary,
} from "../../../domain/training/ModuleComposer.js";
import type { LocalizedText } from "../../../domain/training/TrainingContentRepository.js";
import type { GameModeId } from "../../../domain/training/TrainingGameMode.js";

type LibraryRow = QueryResultRow & {
  id: string;
  slug: string;
  exerciseType: ComposerExerciseType;
  gameMode: GameModeId;
  name: LocalizedText;
  instructions: LocalizedText;
  iconName: string;
  defaultRewardPool: number;
  isActive: boolean;
  qsetCount: number;
  usedByModuleCount: number;
};

type LibraryQSetRow = QueryResultRow & {
  id: string;
  libraryId: string;
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  defaultRewardCoins: number;
};

type LibraryQuestionRow = QueryResultRow & {
  id: string;
  qsetId: string;
  position: number;
  content: Record<string, unknown>;
  rewardCoins: number;
  isActive: boolean;
};

function isPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === code;
}

export class PgSubmoduleLibraryRepository implements SubmoduleLibraryRepository {
  constructor(private readonly pool: Pool) {}

  async listLibrary(filter: { exerciseType?: ComposerExerciseType; q?: string } = {}): Promise<SubmoduleLibrarySummary[]> {
    const values: unknown[] = [];
    const conditions = ["sl.is_active = TRUE"];

    if (filter.exerciseType) {
      values.push(filter.exerciseType);
      conditions.push(`sl.exercise_type = $${values.length}`);
    }
    if (filter.q && filter.q.trim()) {
      values.push(`%${filter.q.trim()}%`);
      conditions.push(`(sl.slug ILIKE $${values.length} OR sl.name::text ILIKE $${values.length})`);
    }

    const result = await this.pool.query<LibraryRow>(
      `SELECT
         sl.id,
         sl.slug,
         sl.exercise_type AS "exerciseType",
         sl.game_mode AS "gameMode",
         sl.name,
         sl.instructions,
         sl.icon_name AS "iconName",
         sl.default_reward_pool AS "defaultRewardPool",
         sl.is_active AS "isActive",
         COUNT(DISTINCT slq.id)::int AS "qsetCount",
         COUNT(DISTINCT mvsl.module_version_id)::int AS "usedByModuleCount"
       FROM submodule_library sl
       LEFT JOIN submodule_library_q_sets slq ON slq.library_id = sl.id
       LEFT JOIN module_version_submodule_links mvsl ON mvsl.library_id = sl.id
       WHERE ${conditions.join(" AND ")}
       GROUP BY sl.id
       ORDER BY sl.created_at DESC, sl.slug ASC`,
      values,
    );
    return result.rows;
  }

  async getLibrary(libraryId: string): Promise<SubmoduleLibraryDetails | null> {
    const result = await this.pool.query<LibraryRow>(
      `SELECT
         sl.id,
         sl.slug,
         sl.exercise_type AS "exerciseType",
         sl.game_mode AS "gameMode",
         sl.name,
         sl.instructions,
         sl.icon_name AS "iconName",
         sl.default_reward_pool AS "defaultRewardPool",
         sl.is_active AS "isActive",
         COUNT(DISTINCT slq.id)::int AS "qsetCount",
         COUNT(DISTINCT mvsl.module_version_id)::int AS "usedByModuleCount"
       FROM submodule_library sl
       LEFT JOIN submodule_library_q_sets slq ON slq.library_id = sl.id
       LEFT JOIN module_version_submodule_links mvsl ON mvsl.library_id = sl.id
       WHERE sl.id = $1 AND sl.is_active = TRUE
       GROUP BY sl.id
       LIMIT 1`,
      [libraryId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const qSets = await this.listLibraryQSets(libraryId);
    return { ...row, qSets };
  }

  async createLibrary(input: CreateLibraryTemplateInput): Promise<SubmoduleLibraryDetails> {
    const gameMode = input.gameMode ?? gameModeForExerciseType(input.exerciseType);
    try {
      const inserted = await this.pool.query<{ id: string }>(
        `INSERT INTO submodule_library (
           slug, exercise_type, game_mode, name, instructions, icon_name, default_reward_pool
         )
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7)
         RETURNING id`,
        [
          input.slug.trim(),
          input.exerciseType,
          gameMode,
          JSON.stringify(input.name),
          JSON.stringify(input.instructions ?? {}),
          input.iconName.trim(),
          input.defaultRewardPool,
        ],
      );
      const created = await this.getLibrary(inserted.rows[0]!.id);
      if (!created) throw new Error("Created library template could not be reloaded.");
      return created;
    } catch (error) {
      if (isPgCode(error, "23505")) {
        throw new ComposerConflictError("A submodule library template with that slug already exists.", "DUPLICATE_TEMPLATE_SLUG");
      }
      throw error;
    }
  }

  async listLibraryQSets(libraryId: string): Promise<LibraryQSetSummary[]> {
    const qSetRows = await this.pool.query<LibraryQSetRow>(
      `SELECT
         id,
         library_id AS "libraryId",
         title,
         difficulty_index AS "difficultyIndex",
         position,
         default_reward_coins AS "defaultRewardCoins"
       FROM submodule_library_q_sets
       WHERE library_id = $1
       ORDER BY position ASC, created_at ASC`,
      [libraryId],
    );
    if (qSetRows.rows.length === 0) return [];

    const qSetIds = qSetRows.rows.map((row) => row.id);
    const questionRows = await this.pool.query<LibraryQuestionRow>(
      `SELECT
         id,
         qset_id AS "qsetId",
         position,
         content,
         reward_coins AS "rewardCoins",
         is_active AS "isActive"
       FROM submodule_library_questions
       WHERE qset_id = ANY($1::uuid[]) AND is_active = TRUE
       ORDER BY qset_id, position ASC`,
      [qSetIds],
    );

    const questionsByQSet = new Map<string, LibraryQuestionSpec[]>();
    for (const row of questionRows.rows) {
      const list = questionsByQSet.get(row.qsetId) ?? [];
      list.push({
        id: row.id,
        position: row.position,
        content: row.content,
        rewardCoins: row.rewardCoins,
        isActive: row.isActive,
      });
      questionsByQSet.set(row.qsetId, list);
    }

    return qSetRows.rows.map((row) => ({
      ...row,
      questions: questionsByQSet.get(row.id) ?? [],
    }));
  }

  async addLibraryQSet(libraryId: string, input: CreateLibraryQSetInput): Promise<LibraryQSetSummary> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const libExists = await client.query(`SELECT 1 FROM submodule_library WHERE id = $1 AND is_active = TRUE`, [libraryId]);
      if (!libExists.rowCount) {
        throw new ComposerNotFoundError("The submodule library template was not found.", "LIBRARY_TEMPLATE_NOT_FOUND");
      }

      const insertedSet = await client.query<LibraryQSetRow>(
        `INSERT INTO submodule_library_q_sets (
           library_id, title, difficulty_index, position, default_reward_coins
         )
         VALUES ($1, $2::jsonb, $3, $4, $5)
         RETURNING
           id,
           library_id AS "libraryId",
           title,
           difficulty_index AS "difficultyIndex",
           position,
           default_reward_coins AS "defaultRewardCoins"`,
        [
          libraryId,
          JSON.stringify(input.title),
          input.difficultyIndex,
          input.position,
          input.defaultRewardCoins ?? 0,
        ],
      );
      const qSet = insertedSet.rows[0]!;
      const questions: LibraryQuestionSpec[] = [];

      for (const question of input.questions ?? []) {
        const qRow = await client.query<LibraryQuestionRow>(
          `INSERT INTO submodule_library_questions (qset_id, position, content, reward_coins, is_active)
           VALUES ($1, $2, $3::jsonb, $4, $5)
           RETURNING id, qset_id AS "qsetId", position, content, reward_coins AS "rewardCoins", is_active AS "isActive"`,
          [
            qSet.id,
            question.position,
            JSON.stringify(question.content),
            question.rewardCoins,
            question.isActive ?? true,
          ],
        );
        const insertedQ = qRow.rows[0]!;
        questions.push({
          id: insertedQ.id,
          position: insertedQ.position,
          content: insertedQ.content,
          rewardCoins: insertedQ.rewardCoins,
          isActive: insertedQ.isActive,
        });
      }

      await client.query("COMMIT");
      return { ...qSet, questions };
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (isPgCode(error, "23505")) {
        throw new ComposerConflictError("A library QSet already exists at that position.", "DUPLICATE_QSET_POSITION");
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
