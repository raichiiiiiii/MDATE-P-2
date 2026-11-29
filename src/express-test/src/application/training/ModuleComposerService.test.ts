import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "node:test";
import type { Request, Response } from "express";

import {
  ComposerConflictError,
  ComposerNotFoundError,
  ComposerValidationError,
  gameModeForExerciseType,
  type CreateLibraryQSetInput,
  type CreateLibraryTemplateInput,
  type DraftCompositionState,
  type DraftModuleVersion,
  type DraftQSetSpec,
  type LibraryQSetSummary,
  type ModuleComposerRepository,
  type ModuleVersionLink,
  type SubmoduleLibraryDetails,
  type SubmoduleLibraryRepository,
} from "../../domain/training/ModuleComposer.js";
import { calculateModuleRewardTree } from "../../domain/training/RewardCalculator.js";
import type { PublishedModuleSummary } from "../../domain/training/TrainingContentRepository.js";
import { createModuleComposerHandlers } from "../../main/http/controllers/moduleComposerHandlers.js";
import { createFeatureFlagGuard } from "../../main/http/middleware/featureFlagGuard.js";
import { ModuleComposerService } from "./ModuleComposerService.js";

class InMemoryComposerStore implements SubmoduleLibraryRepository, ModuleComposerRepository {
  readonly libraries = new Map<string, SubmoduleLibraryDetails>();
  readonly versions = new Map<string, DraftModuleVersion>();
  readonly links = new Map<string, ModuleVersionLink>();
  readonly materializedSubmodules: Array<{
    id: string;
    moduleVersionId: string;
    libraryId: string;
    position: number;
    rewardPool: number;
    qSets: Array<{
      id: string;
      title: Record<string, string>;
      difficultyIndex: number;
      position: number;
      questions: Array<{ id: string; position: number; content: Record<string, unknown> }>;
    }>;
  }> = [];

  async listLibrary(filter: { exerciseType?: string; q?: string } = {}) {
    return [...this.libraries.values()]
      .filter((item) => (!filter.exerciseType || item.exerciseType === filter.exerciseType))
      .filter((item) => (!filter.q || item.slug.includes(filter.q)));
  }

  async getLibrary(libraryId: string) {
    return this.libraries.get(libraryId) ?? null;
  }

  async createLibrary(input: CreateLibraryTemplateInput): Promise<SubmoduleLibraryDetails> {
    for (const existing of this.libraries.values()) {
      if (existing.slug === input.slug) {
        throw new ComposerConflictError("Duplicate slug", "DUPLICATE_TEMPLATE_SLUG");
      }
    }
    const id = randomUUID();
    const created: SubmoduleLibraryDetails = {
      id,
      slug: input.slug,
      exerciseType: input.exerciseType,
      gameMode: input.gameMode ?? gameModeForExerciseType(input.exerciseType),
      name: input.name,
      instructions: input.instructions ?? {},
      iconName: input.iconName,
      defaultRewardPool: input.defaultRewardPool,
      isActive: true,
      qsetCount: 0,
      usedByModuleCount: 0,
      qSets: [],
    };
    this.libraries.set(id, created);
    return created;
  }

  async addLibraryQSet(libraryId: string, input: CreateLibraryQSetInput): Promise<LibraryQSetSummary> {
    const lib = this.libraries.get(libraryId);
    if (!lib) throw new ComposerNotFoundError("Missing library");
    const qSetId = randomUUID();
    const qSet: LibraryQSetSummary = {
      id: qSetId,
      libraryId,
      title: input.title,
      difficultyIndex: input.difficultyIndex,
      position: input.position,
      defaultRewardCoins: input.defaultRewardCoins ?? 0,
      questions: (input.questions ?? []).map((q) => ({ ...q, id: randomUUID() })),
    };
    lib.qSets.push(qSet);
    lib.qsetCount = lib.qSets.length;
    return qSet;
  }

  async listLibraryQSets(libraryId: string) {
    return this.libraries.get(libraryId)?.qSets ?? [];
  }

  async listDrafts() {
    return [...this.versions.values()].filter((v) => v.status === "draft");
  }

  async createDraftVersion(
    moduleId: string,
    input: { baseVersionId?: string; slug?: string; title?: Record<string, string>; description?: Record<string, string>; rewardCoins?: number },
  ): Promise<DraftModuleVersion> {
    const id = randomUUID();
    const version: DraftModuleVersion = {
      id,
      moduleId,
      slug: input.slug ?? `module-${moduleId.slice(0, 8)}`,
      versionNumber: [...this.versions.values()].filter((v) => v.moduleId === moduleId).length + 1,
      status: "draft",
      title: input.title ?? { en: "Draft Module" },
      description: input.description ?? {},
      supportedLanguages: ["en", "ms"],
      rewardCoins: input.rewardCoins ?? 0,
      createdAt: new Date().toISOString(),
    };
    this.versions.set(id, version);
    return version;
  }

  async listLinks(versionId: string) {
    return [...this.links.values()]
      .filter((l) => l.moduleVersionId === versionId)
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ ...l, library: this.libraries.get(l.libraryId) }));
  }

  async addLink(
    versionId: string,
    input: { libraryId: string; position: number; rewardOverride?: number | null },
  ): Promise<ModuleVersionLink> {
    const version = this.versions.get(versionId);
    if (!version) throw new ComposerNotFoundError("Version not found");
    if (version.status !== "draft") throw new ComposerValidationError("Not a draft");
    for (const existing of this.links.values()) {
      if (existing.moduleVersionId === versionId && existing.libraryId === input.libraryId) {
        throw new ComposerConflictError("Duplicate library_id in version", "DUPLICATE_VERSION_LINK");
      }
      if (existing.moduleVersionId === versionId && existing.position === input.position) {
        throw new ComposerConflictError("Duplicate position in version", "DUPLICATE_LINK_POSITION");
      }
    }
    const id = randomUUID();
    const link: ModuleVersionLink = {
      id,
      moduleVersionId: versionId,
      libraryId: input.libraryId,
      position: input.position,
      rewardOverride: input.rewardOverride ?? null,
      draftQSets: [],
      library: this.libraries.get(input.libraryId),
    };
    this.links.set(id, link);
    return link;
  }

  async updateLink(
    versionId: string,
    linkId: string,
    patch: { position?: number; rewardOverride?: number | null; draftQSets?: DraftQSetSpec[] },
  ): Promise<ModuleVersionLink> {
    const existing = this.links.get(linkId);
    if (!existing || existing.moduleVersionId !== versionId) {
      throw new ComposerNotFoundError("Link not found");
    }
    const updated: ModuleVersionLink = {
      ...existing,
      ...(patch.position !== undefined ? { position: patch.position } : {}),
      ...(patch.rewardOverride !== undefined ? { rewardOverride: patch.rewardOverride } : {}),
      ...(patch.draftQSets !== undefined ? { draftQSets: patch.draftQSets } : {}),
      library: this.libraries.get(existing.libraryId),
    };
    this.links.set(linkId, updated);
    return updated;
  }

  async removeLink(versionId: string, linkId: string) {
    const existing = this.links.get(linkId);
    if (!existing || existing.moduleVersionId !== versionId) {
      throw new ComposerNotFoundError("Link not found");
    }
    this.links.delete(linkId);
  }

  async getDraftComposition(moduleId: string, versionId: string): Promise<DraftCompositionState | null> {
    const version = this.versions.get(versionId);
    if (!version || version.moduleId !== moduleId) return null;
    const links = (await this.listLinks(versionId)).map((l) => ({
      ...l,
      library: this.libraries.get(l.libraryId)!,
    }));
    return { version, links };
  }

  async publishDraft(
    moduleId: string,
    versionId: string,
    resolvedModuleRewardCoins: number,
  ): Promise<PublishedModuleSummary> {
    const comp = await this.getDraftComposition(moduleId, versionId);
    if (!comp) throw new ComposerNotFoundError("Version not found");
    if (comp.version.status !== "draft") throw new ComposerValidationError("Not draft");
    if (comp.links.length === 0) throw new ComposerValidationError("No links");

    for (const v of this.versions.values()) {
      if (v.moduleId === moduleId && v.status === "published" && v.id !== versionId) {
        v.status = "archived";
      }
    }

    for (const link of comp.links) {
      const subId = randomUUID();
      const qSets: typeof this.materializedSubmodules[number]["qSets"] = [];
      let pos = 0;

      for (const libSet of link.library.qSets) {
        qSets.push({
          id: randomUUID(),
          title: libSet.title,
          difficultyIndex: libSet.difficultyIndex,
          position: pos++,
          questions: libSet.questions.map((q) => ({
            id: randomUUID(),
            position: q.position,
            content: q.content,
          })),
        });
      }

      for (const draftSet of [...link.draftQSets].sort((a, b) => a.position - b.position)) {
        qSets.push({
          id: randomUUID(),
          title: draftSet.title,
          difficultyIndex: draftSet.difficultyIndex,
          position: pos++,
          questions: (draftSet.questions ?? []).map((q) => ({
            id: randomUUID(),
            position: q.position,
            content: q.content,
          })),
        });
      }

      this.materializedSubmodules.push({
        id: subId,
        moduleVersionId: versionId,
        libraryId: link.libraryId,
        position: link.position,
        rewardPool: link.rewardOverride ?? link.library.defaultRewardPool,
        qSets,
      });
    }

    comp.version.status = "published";
    comp.version.rewardCoins = resolvedModuleRewardCoins;
    return {
      id: moduleId,
      slug: comp.version.slug,
      versionId: comp.version.id,
      versionNumber: comp.version.versionNumber,
      title: comp.version.title,
      description: comp.version.description,
      supportedLanguages: comp.version.supportedLanguages,
      submoduleCount: comp.links.length,
    };
  }
}

describe("ModuleComposerService", () => {
  test("addLink rejects duplicate library_id in the same draft version", async () => {
    const store = new InMemoryComposerStore();
    const service = new ModuleComposerService(store, store);
    const lib = await service.createLibrary({
      slug: "guess-animals",
      exerciseType: "try_to_guess",
      name: { en: "Guess Animals" },
      iconName: "magnify",
      defaultRewardPool: 30,
    });
    const draft = await service.createDraftVersion(randomUUID(), { title: { en: "Mod" } });
    await service.addLink(draft.id, { libraryId: lib.id, position: 0 });

    await assert.rejects(
      () => service.addLink(draft.id, { libraryId: lib.id, position: 1 }),
      ComposerConflictError,
    );
  });

  test("publish materializes 1 submodule per link, applies reward_override vs live default, and merges draft_q_sets after library qsets", async () => {
    const store = new InMemoryComposerStore();
    const service = new ModuleComposerService(store, store);
    const moduleId = randomUUID();

    const libA = await service.createLibrary({
      slug: "pair-food",
      exerciseType: "find_the_pair",
      name: { en: "Pair Food" },
      iconName: "puzzle",
      defaultRewardPool: 40,
    });
    await service.addLibraryQSet(libA.id, {
      title: { en: "Lib Set 1" },
      difficultyIndex: 0,
      position: 0,
      questions: [{ position: 0, content: { prompt: { en: "Apple" } }, rewardCoins: 5 }],
    });

    const libB = await service.createLibrary({
      slug: "story-park",
      exerciseType: "tell_me_more",
      name: { en: "Story Park" },
      iconName: "book",
      defaultRewardPool: 20,
    });
    await service.addLibraryQSet(libB.id, {
      title: { en: "Lib Story 1" },
      difficultyIndex: 0,
      position: 0,
      questions: [{ position: 0, content: { prompt: { en: "Describe park" } }, rewardCoins: 10 }],
    });

    const draft = await service.createDraftVersion(moduleId, { title: { en: "Composed Module" } });
    const linkA = await service.addLink(draft.id, { libraryId: libA.id, position: 0, rewardOverride: null });
    await service.addLink(draft.id, { libraryId: libB.id, position: 1, rewardOverride: 55 });

    // Add draft-local QSet to linkA
    await service.updateLink(draft.id, linkA.id, {
      draftQSets: [
        {
          title: { en: "Draft Extra Set" },
          difficultyIndex: 1,
          position: 0,
          rewardCoins: 15,
          questions: [{ position: 0, content: { prompt: { en: "Banana" } }, rewardCoins: 5 }],
        },
      ],
    });

    // Updating template default BEFORE publish updates linkA (rewardOverride === null)
    store.libraries.get(libA.id)!.defaultRewardPool = 65;

    const preview = await service.previewRewardTree(moduleId, draft.id);
    assert.equal(preview.submodules.length, 2);
    assert.equal(preview.module.rewardCoins, 120); // 65 (inherited) + 55 (override)
    assert.equal(preview.questionCount, 3);
    assert.equal(store.materializedSubmodules.length, 0); // preview performs zero writes

    const published = await service.publish(moduleId, draft.id);
    assert.equal(published.submoduleCount, 2);
    assert.equal(store.materializedSubmodules.length, 2);

    const [matA, matB] = store.materializedSubmodules;
    assert.equal(matA!.rewardPool, 65);
    assert.equal(matB!.rewardPool, 55);
    assert.deepEqual(
      matA!.qSets.map((s) => ({ title: s.title.en, position: s.position })),
      [
        { title: "Lib Set 1", position: 0 },
        { title: "Draft Extra Set", position: 1 },
      ],
    );

    // Materialized reward tree matches RewardCalculator output
    const tree = calculateModuleRewardTree(
      { id: draft.id, moduleVersionId: draft.id, rewardCoins: 120 },
      store.materializedSubmodules.map((s) => ({ id: s.id, moduleId: draft.id })),
      store.materializedSubmodules.flatMap((s) =>
        s.qSets.map((qs) => ({ id: qs.id, submoduleId: s.id, difficulty: qs.difficultyIndex, position: qs.position })),
      ),
      store.materializedSubmodules.flatMap((s) =>
        s.qSets.flatMap((qs) => qs.questions.map((q) => ({ id: q.id, qSetId: qs.id, position: q.position, isActive: true }))),
      ),
    );
    assert.equal(tree.allocatedCoins, 120);
    assert.equal(tree.questionCount, 3);
  });
});

describe("Module Composer HTTP handlers & ENABLE_MODULE_COMPOSER flag", () => {
  test("feature flag middleware blocks routes with 404 when disabled and passes through when enabled", () => {
    let enabled = false;
    const guard = createFeatureFlagGuard(() => enabled);

    let statusCode = 200;
    let passed = false;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;

    guard({} as Request, res, () => { passed = true; });
    assert.equal(statusCode, 404);
    assert.equal(passed, false);

    enabled = true;
    guard({} as Request, res, () => { passed = true; });
    assert.equal(passed, true);
  });

  test("handlers return 400 on invalid UUIDs and 201/200 for valid library/composer requests", async () => {
    const store = new InMemoryComposerStore();
    const service = new ModuleComposerService(store, store);
    const handlers = createModuleComposerHandlers(service);

    const runHandler = async (handler: typeof handlers.createLibraryController, req: Partial<Request>) => {
      const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
      const res = {
        status(code: number) {
          state.statusCode = code;
          return this;
        },
        json(payload: unknown) {
          state.body = payload;
          return this;
        },
        send() {
          return this;
        },
      } as unknown as Response;
      await handler(req as Request, res, () => {});
      return state;
    };

    const bad = await runHandler(handlers.getLibraryController, { params: { libraryId: "not-a-uuid" } });
    assert.equal(bad.statusCode, 400);

    const createdLib = await runHandler(handlers.createLibraryController, {
      body: {
        slug: "test-template",
        exercise_type: "try_to_guess",
        name: { en: "Test Template" },
        icon_name: "magnify",
        default_reward_pool: 25,
      },
    });
    assert.equal(createdLib.statusCode, 201);
  });
});
