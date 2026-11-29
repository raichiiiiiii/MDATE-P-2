import type { RequestHandler, Response } from "express";
import type { ModuleComposerService } from "../../../application/training/ModuleComposerService.js";
import { ComposerError } from "../../../domain/training/ModuleComposer.js";
import {
  addLinkSchema,
  createDraftVersionSchema,
  createLibraryQSetSchema,
  createLibrarySchema,
  listLibraryQuerySchema,
  publishDraftSchema,
  updateLinkSchema,
} from "../validators/moduleComposerSchemas.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function singleParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && UUID_PATTERN.test(value) ? value : null;
}

function sendInvalidId(res: Response, label: string): void {
  res.status(400).json({ error: "INVALID_ID", message: `A valid ${label} is required.` });
}

function handleComposerError(res: Response, error: unknown, next: (err?: unknown) => void): void {
  if (error instanceof ComposerError) {
    res.status(error.statusCode).json({ error: error.code, message: error.message });
    return;
  }
  next(error);
}

export function createModuleComposerHandlers(service: ModuleComposerService) {
  const listLibraryController: RequestHandler = async (req, res, next) => {
    const parsed = listLibraryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_QUERY", message: parsed.error.issues[0]?.message ?? "Invalid query." });
      return;
    }
    try {
      const items = await service.listLibrary({
        exerciseType: parsed.data.exercise_type,
        q: parsed.data.q,
      });
      res.json({ data: items });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const getLibraryController: RequestHandler = async (req, res, next) => {
    const libraryId = singleParam(req.params.libraryId);
    if (!libraryId) {
      sendInvalidId(res, "libraryId");
      return;
    }
    try {
      res.json({ data: await service.getLibrary(libraryId) });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const createLibraryController: RequestHandler = async (req, res, next) => {
    const parsed = createLibrarySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const created = await service.createLibrary({
        slug: parsed.data.slug,
        exerciseType: parsed.data.exercise_type,
        gameMode: parsed.data.game_mode,
        name: parsed.data.name,
        instructions: parsed.data.instructions,
        iconName: parsed.data.icon_name,
        defaultRewardPool: parsed.data.default_reward_pool,
      });
      res.status(201).json({ data: created });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const addLibraryQSetController: RequestHandler = async (req, res, next) => {
    const libraryId = singleParam(req.params.libraryId);
    if (!libraryId) {
      sendInvalidId(res, "libraryId");
      return;
    }
    const parsed = createLibraryQSetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const created = await service.addLibraryQSet(libraryId, {
        title: parsed.data.title,
        difficultyIndex: parsed.data.difficulty_index,
        position: parsed.data.position,
        defaultRewardCoins: parsed.data.default_reward_coins,
        questions: parsed.data.questions.map((q) => ({
          position: q.position,
          content: q.content,
          rewardCoins: q.reward_coins,
          isActive: q.is_active,
        })),
      });
      res.status(201).json({ data: created });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const listDraftsController: RequestHandler = async (_req, res, next) => {
    try {
      res.json({ data: await service.listDrafts() });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const createDraftVersionController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    if (!moduleId) {
      sendInvalidId(res, "moduleId");
      return;
    }
    const parsed = createDraftVersionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const draft = await service.createDraftVersion(moduleId, parsed.data);
      res.status(201).json({ data: draft });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const listLinksController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    if (!moduleId || !versionId) {
      sendInvalidId(res, !moduleId ? "moduleId" : "versionId");
      return;
    }
    try {
      res.json({ data: await service.listLinks(versionId) });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const addLinkController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    if (!moduleId || !versionId) {
      sendInvalidId(res, !moduleId ? "moduleId" : "versionId");
      return;
    }
    const parsed = addLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const created = await service.addLink(versionId, {
        libraryId: parsed.data.library_id,
        position: parsed.data.position,
        rewardOverride: parsed.data.reward_override,
      });
      res.status(201).json({ data: created });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const updateLinkController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    const linkId = singleParam(req.params.linkId);
    if (!moduleId || !versionId || !linkId) {
      sendInvalidId(res, !moduleId ? "moduleId" : !versionId ? "versionId" : "linkId");
      return;
    }
    const parsed = updateLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const updated = await service.updateLink(versionId, linkId, {
        position: parsed.data.position,
        rewardOverride: parsed.data.reward_override,
        draftQSets: parsed.data.draft_q_sets?.map((set) => ({
          title: set.title,
          difficultyIndex: set.difficulty_index,
          position: set.position,
          rewardCoins: set.reward_coins,
          questions: set.questions.map((q) => ({
            position: q.position,
            content: q.content,
            rewardCoins: q.reward_coins,
            isActive: q.is_active,
          })),
        })),
      });
      res.json({ data: updated });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const removeLinkController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    const linkId = singleParam(req.params.linkId);
    if (!moduleId || !versionId || !linkId) {
      sendInvalidId(res, !moduleId ? "moduleId" : !versionId ? "versionId" : "linkId");
      return;
    }
    try {
      await service.removeLink(versionId, linkId);
      res.status(204).send();
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const publishDraftController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    if (!moduleId || !versionId) {
      sendInvalidId(res, !moduleId ? "moduleId" : "versionId");
      return;
    }
    const parsed = publishDraftSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_BODY", message: parsed.error.issues[0]?.message ?? "Invalid payload." });
      return;
    }
    try {
      const published = await service.publish(moduleId, versionId, parsed.data);
      res.json({ data: published });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  const previewTreeController: RequestHandler = async (req, res, next) => {
    const moduleId = singleParam(req.params.moduleId);
    const versionId = singleParam(req.params.versionId);
    if (!moduleId || !versionId) {
      sendInvalidId(res, !moduleId ? "moduleId" : "versionId");
      return;
    }
    const submoduleId = typeof req.query.submoduleId === "string" ? req.query.submoduleId : undefined;
    try {
      const tree = await service.previewRewardTree(moduleId, versionId, submoduleId);
      res.json({ data: tree });
    } catch (error) {
      handleComposerError(res, error, next);
    }
  };

  return {
    listLibraryController,
    getLibraryController,
    createLibraryController,
    addLibraryQSetController,
    listDraftsController,
    createDraftVersionController,
    listLinksController,
    addLinkController,
    updateLinkController,
    removeLinkController,
    publishDraftController,
    previewTreeController,
  };
}
