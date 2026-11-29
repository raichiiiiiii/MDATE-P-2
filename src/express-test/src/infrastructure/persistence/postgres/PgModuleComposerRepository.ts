import type { Pool, QueryResultRow } from "pg";
import {
  ComposerConflictError,
  ComposerNotFoundError,
  ComposerValidationError,
  type DraftCompositionState,
  type DraftModuleVersion,
  type DraftQSetSpec,
  type ModuleComposerRepository,
  type ModuleVersionLink,
  type SubmoduleLibraryDetails,
} from "../../../domain/training/ModuleComposer.js";
import type { LocalizedText, PublishedModuleSummary } from "../../../domain/training/TrainingContentRepository.js";
import { PgSubmoduleLibraryRepository } from "./PgSubmoduleLibraryRepository.js";

type VersionRow = QueryResultRow & {
  id: string;
  moduleId: string;
  slug: string;
  versionNumber: number;
  status: "draft" | "published" | "archived";
  title: LocalizedText;
  description: LocalizedText;
  supportedLanguages: string[];
  rewardCoins: number;
  createdAt: string;
  linkCount?: number;
};

type LinkRow = QueryResultRow & {
  id: string;
  moduleVersionId: string;
  libraryId: string;
  position: number;
  rewardOverride: number | null;
  draftQSets: DraftQSetSpec[];
};

function isPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === code;
}

export class PgModuleComposerRepository implements ModuleComposerRepository {
  constructor(
    private readonly pool: Pool,
    private readonly libraryRepo: PgSubmoduleLibraryRepository,
  ) {}

  async listDrafts(): Promise<DraftModuleVersion[]> {
    const result = await this.pool.query<VersionRow>(
      `SELECT
         mv.id,
         mv.module_id AS "moduleId",
         tm.slug,
         mv.version_number AS "versionNumber",
         mv.status,
         mv.title,
         mv.description,
         mv.supported_languages AS "supportedLanguages",
         mv.reward_coins AS "rewardCoins",
         mv.created_at::text AS "createdAt",
         COUNT(mvsl.id)::int AS "linkCount"
       FROM module_versions mv
       JOIN training_modules tm ON tm.id = mv.module_id
       LEFT JOIN module_version_submodule_links mvsl ON mvsl.module_version_id = mv.id
       WHERE mv.status = 'draft' AND tm.archived_at IS NULL
       GROUP BY mv.id, tm.slug
       ORDER BY mv.created_at DESC`,
    );
    return result.rows;
  }

  async createDraftVersion(
    moduleId: string,
    input: {
      baseVersionId?: string;
      slug?: string;
      title?: LocalizedText;
      description?: LocalizedText;
      rewardCoins?: number;
    },
  ): Promise<DraftModuleVersion> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      const moduleRow = await client.query<{ id: string; slug: string }>(
        `SELECT id, slug FROM training_modules WHERE id = $1 AND archived_at IS NULL FOR UPDATE`,
        [moduleId],
      );

      let slug = input.slug?.trim();
      if (!moduleRow.rowCount) {
        slug = slug || `module-${moduleId.slice(0, 8)}`;
        await client.query(
          `INSERT INTO training_modules (id, slug) VALUES ($1, $2)`,
          [moduleId, slug],
        );
      } else {
        slug = moduleRow.rows[0]!.slug;
      }

      let baseTitle: LocalizedText = input.title ?? { en: "New Module Draft", ms: "Draf Modul Baharu" };
      let baseDescription: LocalizedText = input.description ?? { en: "", ms: "" };
      let baseReward = input.rewardCoins ?? 100;
      let baseLanguages = ["ms", "en"];

      if (input.baseVersionId) {
        const baseResult = await client.query<VersionRow>(
          `SELECT
             id, module_id AS "moduleId", title, description,
             supported_languages AS "supportedLanguages", reward_coins AS "rewardCoins"
           FROM module_versions
           WHERE id = $1 AND module_id = $2
           LIMIT 1`,
          [input.baseVersionId, moduleId],
        );
        const base = baseResult.rows[0];
        if (!base) {
          throw new ComposerNotFoundError("Base module version was not found.", "BASE_VERSION_NOT_FOUND");
        }
        if (!input.title) baseTitle = base.title;
        if (!input.description) baseDescription = base.description;
        if (input.rewardCoins === undefined) baseReward = base.rewardCoins;
        baseLanguages = base.supportedLanguages;
      }

      const nextVersionRow = await client.query<{ nextVersion: number }>(
        `SELECT COALESCE(MAX(version_number), 0)::int + 1 AS "nextVersion"
         FROM module_versions WHERE module_id = $1`,
        [moduleId],
      );
      const versionNumber = nextVersionRow.rows[0]!.nextVersion;

      const inserted = await client.query<VersionRow>(
        `INSERT INTO module_versions (
           module_id, version_number, status, title, description,
           supported_languages, reward_pool_points, reward_coins
         )
         VALUES ($1, $2, 'draft', $3::jsonb, $4::jsonb, $5::text[], $6, $6)
         RETURNING
           id, module_id AS "moduleId", $7::text AS slug, version_number AS "versionNumber",
           status, title, description, supported_languages AS "supportedLanguages",
           reward_coins AS "rewardCoins", created_at::text AS "createdAt"`,
        [
          moduleId,
          versionNumber,
          JSON.stringify(baseTitle),
          JSON.stringify(baseDescription),
          baseLanguages,
          baseReward,
          slug,
        ],
      );
      const draft = inserted.rows[0]!;

      if (input.baseVersionId) {
        await client.query(
          `INSERT INTO module_version_submodule_links (
             module_version_id, library_id, position, reward_override, draft_q_sets
           )
           SELECT $1, library_id, position, reward_override, draft_q_sets
           FROM module_version_submodule_links
           WHERE module_version_id = $2`,
          [draft.id, input.baseVersionId],
        );
      }

      await client.query("COMMIT");
      return draft;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (isPgCode(error, "23505")) {
        throw new ComposerConflictError("Module slug or version number conflict.", "DRAFT_CONFLICT");
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async listLinks(versionId: string): Promise<ModuleVersionLink[]> {
    const result = await this.pool.query<LinkRow>(
      `SELECT
         id,
         module_version_id AS "moduleVersionId",
         library_id AS "libraryId",
         position,
         reward_override AS "rewardOverride",
         draft_q_sets AS "draftQSets"
       FROM module_version_submodule_links
       WHERE module_version_id = $1
       ORDER BY position ASC, created_at ASC`,
      [versionId],
    );
    const enriched = await Promise.all(
      result.rows.map(async (row) => {
        const library = await this.libraryRepo.getLibrary(row.libraryId);
        return library ? { ...row, library } : row;
      }),
    );
    return enriched;
  }

  async addLink(
    versionId: string,
    input: { libraryId: string; position: number; rewardOverride?: number | null },
  ): Promise<ModuleVersionLink> {
    try {
      const version = await this.pool.query<{ status: string }>(
        `SELECT status FROM module_versions WHERE id = $1 LIMIT 1`,
        [versionId],
      );
      if (!version.rowCount) {
        throw new ComposerNotFoundError("Draft module version was not found.", "VERSION_NOT_FOUND");
      }
      if (version.rows[0]!.status !== "draft") {
        throw new ComposerValidationError("Only draft module versions can be edited.", "VERSION_NOT_DRAFT");
      }

      const inserted = await this.pool.query<LinkRow>(
        `INSERT INTO module_version_submodule_links (
           module_version_id, library_id, position, reward_override
         )
         VALUES ($1, $2, $3, $4)
         RETURNING
           id,
           module_version_id AS "moduleVersionId",
           library_id AS "libraryId",
           position,
           reward_override AS "rewardOverride",
           draft_q_sets AS "draftQSets"`,
        [versionId, input.libraryId, input.position, input.rewardOverride ?? null],
      );
      const link = inserted.rows[0]!;
      const library = await this.libraryRepo.getLibrary(link.libraryId);
      return library ? { ...link, library } : link;
    } catch (error) {
      if (isPgCode(error, "23505")) {
        throw new ComposerConflictError(
          "This library template or position is already used in the draft version.",
          "DUPLICATE_VERSION_LINK",
        );
      }
      if (isPgCode(error, "23503")) {
        throw new ComposerNotFoundError("Referenced module version or library template was not found.");
      }
      throw error;
    }
  }

  async updateLink(
    versionId: string,
    linkId: string,
    patch: { position?: number; rewardOverride?: number | null; draftQSets?: DraftQSetSpec[] },
  ): Promise<ModuleVersionLink> {
    const sets: string[] = [];
    const values: unknown[] = [versionId, linkId];

    if (patch.position !== undefined) {
      values.push(patch.position);
      sets.push(`position = $${values.length}`);
    }
    if (patch.rewardOverride !== undefined) {
      values.push(patch.rewardOverride);
      sets.push(`reward_override = $${values.length}`);
    }
    if (patch.draftQSets !== undefined) {
      values.push(JSON.stringify(patch.draftQSets));
      sets.push(`draft_q_sets = $${values.length}::jsonb`);
    }
    if (sets.length === 0) {
      throw new ComposerValidationError("At least one link update field is required.");
    }

    try {
      const updated = await this.pool.query<LinkRow>(
        `UPDATE module_version_submodule_links mvsl
         SET ${sets.join(", ")}
         FROM module_versions mv
         WHERE mvsl.module_version_id = $1
           AND mvsl.id = $2
           AND mv.id = mvsl.module_version_id
           AND mv.status = 'draft'
         RETURNING
           mvsl.id,
           mvsl.module_version_id AS "moduleVersionId",
           mvsl.library_id AS "libraryId",
           mvsl.position,
           mvsl.reward_override AS "rewardOverride",
           mvsl.draft_q_sets AS "draftQSets"`,
        values,
      );
      const link = updated.rows[0];
      if (!link) {
        throw new ComposerNotFoundError("Draft module link was not found.", "LINK_NOT_FOUND");
      }
      const library = await this.libraryRepo.getLibrary(link.libraryId);
      return library ? { ...link, library } : link;
    } catch (error) {
      if (isPgCode(error, "23505")) {
        throw new ComposerConflictError("Position is already occupied by another link.", "DUPLICATE_LINK_POSITION");
      }
      throw error;
    }
  }

  async removeLink(versionId: string, linkId: string): Promise<void> {
    const deleted = await this.pool.query(
      `DELETE FROM module_version_submodule_links mvsl
       USING module_versions mv
       WHERE mvsl.module_version_id = $1
         AND mvsl.id = $2
         AND mv.id = mvsl.module_version_id
         AND mv.status = 'draft'`,
      [versionId, linkId],
    );
    if (!deleted.rowCount) {
      throw new ComposerNotFoundError("Draft module link was not found.", "LINK_NOT_FOUND");
    }
  }

  async getDraftComposition(moduleId: string, versionId: string): Promise<DraftCompositionState | null> {
    const versionResult = await this.pool.query<VersionRow>(
      `SELECT
         mv.id,
         mv.module_id AS "moduleId",
         tm.slug,
         mv.version_number AS "versionNumber",
         mv.status,
         mv.title,
         mv.description,
         mv.supported_languages AS "supportedLanguages",
         mv.reward_coins AS "rewardCoins",
         mv.created_at::text AS "createdAt"
       FROM module_versions mv
       JOIN training_modules tm ON tm.id = mv.module_id
       WHERE mv.id = $1 AND mv.module_id = $2 AND tm.archived_at IS NULL
       LIMIT 1`,
      [versionId, moduleId],
    );
    const version = versionResult.rows[0];
    if (!version) return null;

    const links = await this.listLinks(versionId);
    const hydrated: Array<ModuleVersionLink & { library: SubmoduleLibraryDetails }> = [];
    for (const link of links) {
      if (!link.library) {
        throw new ComposerNotFoundError(`Library template ${link.libraryId} is unavailable.`);
      }
      hydrated.push({ ...link, library: link.library });
    }
    return { version, links: hydrated };
  }

  async publishDraft(
    moduleId: string,
    versionId: string,
    resolvedModuleRewardCoins: number,
  ): Promise<PublishedModuleSummary> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      const versionResult = await client.query<VersionRow>(
        `SELECT
           mv.id,
           mv.module_id AS "moduleId",
           tm.slug,
           mv.version_number AS "versionNumber",
           mv.status,
           mv.title,
           mv.description,
           mv.supported_languages AS "supportedLanguages",
           mv.reward_coins AS "rewardCoins",
           mv.created_at::text AS "createdAt"
         FROM module_versions mv
         JOIN training_modules tm ON tm.id = mv.module_id
         WHERE mv.id = $1 AND mv.module_id = $2 AND tm.archived_at IS NULL
         FOR UPDATE OF mv`,
        [versionId, moduleId],
      );
      const version = versionResult.rows[0];
      if (!version) {
        throw new ComposerNotFoundError("Module version was not found.", "VERSION_NOT_FOUND");
      }
      if (version.status !== "draft") {
        throw new ComposerValidationError("Only draft versions can be published.", "VERSION_NOT_DRAFT");
      }

      const linksResult = await client.query<LinkRow>(
        `SELECT
           id,
           module_version_id AS "moduleVersionId",
           library_id AS "libraryId",
           position,
           reward_override AS "rewardOverride",
           draft_q_sets AS "draftQSets"
         FROM module_version_submodule_links
         WHERE module_version_id = $1
         ORDER BY position ASC, created_at ASC`,
        [versionId],
      );
      if (linksResult.rows.length === 0) {
        throw new ComposerValidationError("Add at least one submodule link before publishing.", "EMPTY_DRAFT_LINKS");
      }

      // Archive any previously published version for this module before flipping status.
      await client.query(
        `UPDATE module_versions
         SET status = 'archived'
         WHERE module_id = $1 AND status = 'published' AND id <> $2`,
        [moduleId, versionId],
      );

      for (const link of linksResult.rows) {
        const library = await this.libraryRepo.getLibrary(link.libraryId);
        if (!library) {
          throw new ComposerNotFoundError(`Library template ${link.libraryId} was not found.`);
        }

        const submoduleSlug = `${library.slug}-${link.position}`;
        const subResult = await client.query<{ id: string }>(
          `INSERT INTO submodules (
             module_version_id, slug, exercise_type, game_mode, name, instructions, icon_name, position
           )
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)
           RETURNING id`,
          [
            versionId,
            submoduleSlug,
            library.exerciseType,
            library.gameMode,
            JSON.stringify(library.name),
            JSON.stringify(library.instructions),
            library.iconName,
            link.position,
          ],
        );
        const newSubmoduleId = subResult.rows[0]!.id;

        // Materialize library QSets first, then draft-local QSets in order.
        let nextPosition = 0;
        for (const libQSet of library.qSets) {
          const insertedSet = await client.query<{ id: string }>(
            `INSERT INTO q_sets (submodule_id, title, difficulty_index, position)
             VALUES ($1, $2::jsonb, $3, $4)
             RETURNING id`,
            [newSubmoduleId, JSON.stringify(libQSet.title), libQSet.difficultyIndex, nextPosition],
          );
          nextPosition += 1;
          const newQSetId = insertedSet.rows[0]!.id;

          for (const question of libQSet.questions) {
            await client.query(
              `INSERT INTO questions (q_set_id, position, content, is_active)
               VALUES ($1, $2, $3::jsonb, $4)`,
              [
                newQSetId,
                question.position,
                JSON.stringify(question.content),
                question.isActive ?? true,
              ],
            );
          }
        }

        const draftQSets = Array.isArray(link.draftQSets) ? link.draftQSets : [];
        const sortedDraftQSets = [...draftQSets].sort((a, b) => a.position - b.position);
        for (const draftSet of sortedDraftQSets) {
          const insertedSet = await client.query<{ id: string }>(
            `INSERT INTO q_sets (submodule_id, title, difficulty_index, position)
             VALUES ($1, $2::jsonb, $3, $4)
             RETURNING id`,
            [newSubmoduleId, JSON.stringify(draftSet.title), draftSet.difficultyIndex, nextPosition],
          );
          nextPosition += 1;
          const newQSetId = insertedSet.rows[0]!.id;

          for (const question of draftSet.questions ?? []) {
            await client.query(
              `INSERT INTO questions (q_set_id, position, content, is_active)
               VALUES ($1, $2, $3::jsonb, $4)`,
              [
                newQSetId,
                question.position,
                JSON.stringify(question.content),
                question.isActive ?? true,
              ],
            );
          }
        }
      }

      await client.query(
        `UPDATE module_versions
         SET status = 'published',
             published_at = CURRENT_TIMESTAMP,
             reward_coins = $2,
             reward_pool_points = $2
         WHERE id = $1`,
        [versionId, resolvedModuleRewardCoins],
      );

      await client.query("COMMIT");
      return {
        id: moduleId,
        slug: version.slug,
        versionId: version.id,
        versionNumber: version.versionNumber,
        title: version.title,
        description: version.description,
        supportedLanguages: version.supportedLanguages,
        submoduleCount: linksResult.rows.length,
      };
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
